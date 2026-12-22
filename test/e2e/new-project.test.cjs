// From the repo root after gulp bundleJs (see .github/workflows/project-e2e.yml):
// node --test test/e2e/new-project.test.cjs    # prefix with xvfb-run -a on headless Linux
const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');
const { downloadAndUnzipVSCode } = require('@vscode/test-electron');

const root = path.resolve(__dirname, '../..');
const appName = 'OrbitDemo';
const packageName = 'org.example.orbit.demo';
let executablePath;

before(async () => {
    fs.accessSync(path.resolve(root, require('../../package.json').main));
    executablePath = await downloadAndUnzipVSCode(process.env.VSCODE_VERSION || 'stable');
});

async function openWizard(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'android-vscode-'));
    const workspace = path.join(dir, 'empty workspace');
    fs.mkdirSync(workspace);
    let app, page;
    t.after(async () => {
        try {
            if (page && !t.passed && !page.isClosed()) {
                const file = path.join(os.tmpdir(), 'android-e2e-' + path.basename(dir) + '.png');
                await page.screenshot({ path: file, timeout: 5000 }).then(() => t.diagnostic(file)).catch(() => {});
            }
            if (app) await app.close();
        } finally {
            fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
        }
    });

    // Only the project generator is under test. Isolate settings and prevent SDK discovery.
    const env = { ...process.env, ANDROID_SDK_ROOT: path.join(dir, 'no-sdk') };
    delete env.ANDROID_HOME;
    delete env.NODE_PATH;
    app = await electron.launch({
        executablePath, env, timeout: 45000,
        args: [
            '--extensionDevelopmentPath=' + root,
            '--extensions-dir=' + path.join(dir, 'extensions'),
            '--user-data-dir=' + path.join(dir, 'profile'),
            '--disable-extensions', '--disable-workspace-trust', '--disable-gpu',
            '--skip-welcome', '--skip-release-notes', '--locale=en', workspace
        ]
    });
    page = await app.firstWindow();
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => t.diagnostic(error.message));
    await page.locator('.monaco-workbench').waitFor();
    await page.keyboard.press('F1');
    const picker = page.locator('.quick-input-widget:visible');
    const input = picker.locator('input:visible').first();
    await input.fill('>Android: New Project');
    await picker.locator('.monaco-list-row').filter({ hasText: 'Android: New Project' }).first().click();
    await picker.getByText('Application name', { exact: true }).waitFor();
    await input.fill(appName);
    await input.press('Enter');
    await picker.getByText('Package name', { exact: true }).waitFor();
    return { page, input, workspace };
}

for (const [scenario, value, warning] of [
    ['invalid package', 'org.bad-name.demo', 'Package name is not valid.'],
    ['cancelled package prompt', null, 'You must specify a package name.']
]) {
    test(scenario + ' leaves the workspace untouched', async t => {
        const { page, input, workspace } = await openWizard(t);
        if (value !== null) await input.fill(value);
        await input.press(value === null ? 'Escape' : 'Enter');
        // Wait for the extension to finish validation before checking for side effects.
        await page.getByText(warning, { exact: true }).first().waitFor();
        assert.deepEqual(fs.readdirSync(workspace), []);
    });
}

test('New Project generates a consistent Gradle project and relocates all Java packages', async t => {
    const { page, input, workspace } = await openWizard(t);
    const file = (...parts) => path.join(workspace, ...parts);
    const read = name => fs.readFileSync(file(name), 'utf8');
    await input.fill(packageName);
    await input.press('Enter');

    // The generator sets the executable bit after moving sources and removing the template package.
    const deadline = Date.now() + 20000;
    const generated = () => fs.existsSync(file('app/src/test/java/org/example/orbit/demo/ExampleUnitTest.java'))
        && !fs.existsSync(file('app/src/test/java/anto'))
        && fs.existsSync(file('gradlew')) && (fs.statSync(file('gradlew')).mode & 0o100);
    while (!generated() && Date.now() < deadline) {
        if (page.isClosed()) assert.fail('VS Code closed while creating the project');
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(generated(), 'Generation did not finish. Workspace contains ' + fs.readdirSync(workspace));
    assert.ok(read('settings.gradle').includes('rootProject.name = "' + appName + '"'));
    assert.ok(read('app/build.gradle').includes('applicationId "' + packageName + '"'));
    const manifest = read('app/src/main/AndroidManifest.xml');
    assert.ok(manifest.includes('package="' + packageName + '"'));
    assert.ok(manifest.includes('@style/Theme.' + appName + '"'));
    for (const [set, sample] of [['main'], ['test', 'ExampleUnitTest.java'], ['androidTest', 'ExampleInstrumentedTest.java']]) {
        const base = file('app/src', set, 'java');
        const target = path.join(base, ...packageName.split('.'));
        assert.ok(fs.statSync(target).isDirectory(), set);
        assert.ok(!fs.existsSync(path.join(base, 'anto/tkt/foranto')), set);
        if (sample) {
            const source = fs.readFileSync(path.join(target, sample), 'utf8');
            assert.ok(source.includes('package ' + packageName + ';'), sample);
            assert.doesNotMatch(source, /{{package}}/);
        }
    }
    const jar = 'gradle/wrapper/gradle-wrapper.jar';
    assert.deepEqual(fs.readFileSync(file(jar)), fs.readFileSync(path.join(root, 'template/newProject', jar)));
});
