// From the repo root after gulp bundleJs (see .github/workflows/project-e2e.yml):
// node --test test/e2e/new-project.test.cjs    # prefix with xvfb-run -a on headless Linux
const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { downloadAndUnzipVSCode } = require('@vscode/test-electron');

const root = path.resolve(__dirname, '../..');
const appName = 'OrbitDemo';
const packageName = 'org.example.orbit.demo';
let executablePath;

before(async () => {
    fs.accessSync(path.resolve(root, require('../../package.json').main));
    executablePath = await downloadAndUnzipVSCode(process.env.VSCODE_VERSION || 'stable');
});

async function openWizard(t, sdk = false) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'android-vscode-'));
    const workspace = path.join(dir, sdk ? 'project' : 'empty workspace');
    fs.mkdirSync(workspace);
    let child, app, page;
    let log = '';
    t.after(async () => {
        try {
            if (!t.passed) {
                t.diagnostic(log.split('\n').filter(line => !/dbus|DevTools listening/.test(line)).join('\n').slice(-1200));
                const logs = path.join(dir, 'profile', 'logs');
                if (fs.existsSync(logs)) {
                    for (const name of fs.readdirSync(logs, { recursive: true })) {
                        if (!/(renderer|exthost)\.log$/.test(name)) continue;
                        const lines = fs.readFileSync(path.join(logs, name), 'utf8').split('\n');
                        t.diagnostic(lines.filter(line => /android-support|\[error\]/i.test(line)).join('\n').slice(-1600));
                    }
                }
            }
            if (page && !t.passed && !page.isClosed()) {
                t.diagnostic((await page.locator('body').innerText({ timeout: 2000 }).catch(() => '')).slice(-1000));
                const file = path.join(os.tmpdir(), 'android-e2e-' + path.basename(dir) + '.png');
                await page.screenshot({ path: file, timeout: 5000 }).then(() => t.diagnostic(file)).catch(() => {});
            }
            if (app) await app.close();
        } finally {
            if (child && child.pid && child.exitCode === null && !child.signalCode) {
                const exited = once(child, 'exit');
                child.kill();
                const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
                await exited;
                clearTimeout(timer);
            }
            fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
        }
    });

    const env = { ...process.env };
    delete env.NODE_PATH;
    if (sdk) {
        assert.ok(env.ANDROID_SDK_ROOT, 'Set ANDROID_SDK_ROOT to run SDK tests');
        env.ANDROID_E2E_DIR = dir;
    } else {
        env.ANDROID_SDK_ROOT = path.join(dir, 'no-sdk');
        delete env.ANDROID_HOME;
    }
    child = spawn(executablePath, [
        '--extensionDevelopmentPath=' + root,
        ...(sdk ? ['--extensionTestsPath=' + path.join(__dirname, 'android-host.cjs')] : []),
        '--extensions-dir=' + path.join(dir, 'extensions'),
        '--user-data-dir=' + path.join(dir, 'profile'),
        '--remote-debugging-port=0', '--disable-workspace-trust',
        '--disable-gpu', '--skip-welcome', '--skip-release-notes', '--locale=en',
        ...(process.env.GITHUB_ACTIONS ? ['--no-sandbox'] : []), workspace
    ], { env, stdio: ['ignore', 'ignore', 'pipe'] });
    const endpoint = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('VS Code did not start')), 30000);
        child.once('error', error => { clearTimeout(timeout); reject(error); });
        child.once('exit', code => { clearTimeout(timeout); reject(new Error('VS Code exited: ' + code)); });
        child.stderr.on('data', chunk => {
            log = (log + chunk).slice(-8000);
            const match = log.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/);
            if (match) {
                clearTimeout(timeout);
                resolve(match[1]);
            }
        });
    });
    app = await chromium.connectOverCDP(endpoint, { timeout: 20000 });
    const context = app.contexts()[0];
    const deadline = Date.now() + 30000;
    while (!page && Date.now() < deadline) {
        page = context.pages().find(p => p.url().includes('workbench.html'));
        if (!page) await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(page, 'No workbench. Windows: ' + context.pages().map(p => p.url()));
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => t.diagnostic(error.message));
    await page.locator('.monaco-workbench').waitFor();
    const picker = page.locator('.quick-input-widget:visible');
    const input = picker.locator('input:visible').first();
    // The command palette snapshots contributions when opened, before extension
    // discovery has necessarily finished on a clean profile. Refresh until ready.
    const command = picker.locator('.monaco-list-row').filter({ hasText: 'Android: New Project' }).first();
    const readyBy = Date.now() + 30000;
    for (;;) {
        await page.keyboard.press('F1');
        await input.fill('>Android');
        if (await command.waitFor({ timeout: 2500 }).then(() => true, () => false)) break;
        if (Date.now() > readyBy) assert.fail('Android: New Project missing from Command Palette');
        await page.keyboard.press('Escape');
        await picker.waitFor({ state: 'hidden' });
    }
    await command.click();
    await picker.getByText('Application name', { exact: true }).waitFor();
    await input.fill(appName);
    await input.press('Enter');
    await picker.getByText('Package name', { exact: true }).waitFor();
    return { page, input, workspace, dir };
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
        && fs.existsSync(file('gradlew')) && (fs.statSync(file('gradlew')).mode & 0o500) === 0o500;
    while (!generated() && Date.now() < deadline) {
        if (page.isClosed()) assert.fail('VS Code closed while creating the project');
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(generated(), 'Generation did not finish. Workspace contains ' + fs.readdirSync(workspace));
    fs.accessSync(file('gradlew'), fs.constants.R_OK | fs.constants.X_OK);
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

// ANDROID_E2E=1 runs against the real SDK, Gradle wrapper and both server distributions.
if (process.env.ANDROID_E2E === '1') {
    test('Android SDK and language tools', { timeout: 750000 }, async t => {
        const { page, input, dir } = await openWizard(t, true);
        await input.fill(packageName);
        await input.press('Enter');
        const status = page.locator('.notifications-toasts .notification-list-item-message');
        const result = status.filter({ hasText: /Project created successfully|[Cc]an't |not found|[Ee]rror during|[Ff]ailed/ }).first();
        await result.waitFor({ timeout: 270000 });
        const message = await result.innerText();
        if (!message.includes('Project created successfully')) {
            // Replay only for diagnostics, after the extension itself has already failed.
            const replay = spawnSync('./gradlew', ['processDebugResources', '--console=plain'], {
                cwd: path.join(dir, 'project'), timeout: 90000, encoding: 'utf8'
            });
            console.error('Resource failure: ' + message, replay.status, replay.error?.message,
                replay.stdout?.slice(-900), replay.stderr?.slice(-2400));
            assert.fail(message);
        }
        fs.writeFileSync(path.join(dir, 'ready'), '');
        const journal = path.join(dir, 'events');
        let seen = 0;
        let count = 0;
        let last = Date.now();
        while (true) {
            assert.ok(!page.isClosed(), 'Extension host exited before reporting its results');
            assert.ok(Date.now() - last < 230000, 'No response from the extension host');
            const lines = fs.existsSync(journal) ? fs.readFileSync(journal, 'utf8').split('\n').slice(0, -1) : [];
            while (seen < lines.length) {
                const event = JSON.parse(lines[seen++]);
                last = Date.now();
                if (event.done) {
                    fs.writeFileSync(path.join(dir, 'collected'), '');
                    assert.equal(count, 15, 'Expected all 15 SDK and language checks to report');
                    return;
                }
                if (event.prompt) {
                    const title = 'Filename of the ' + event.prompt;
                    await page.locator('.quick-input-widget:visible').getByText(title, { exact: true }).waitFor({ timeout: 15000 });
                    await input.fill(event.file);
                    await input.press('Enter');
                } else if (event.name) {
                    count++;
                    await t.test(event.name, () => { if (event.error) assert.fail(event.error); });
                } else {
                    console.log('Checking ' + event.start);
                }
            }
            await new Promise(resolve => setTimeout(resolve, 150));
        }
    });
}
