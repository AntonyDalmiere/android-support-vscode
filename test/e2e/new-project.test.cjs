// From the repo root after gulp bundleJs (see .github/workflows/project-e2e.yml):
// node --test test/e2e/new-project.test.cjs    # prefix with xvfb-run -a on headless Linux
const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { downloadAndUnzipVSCode } = require('@vscode/test-electron');

const windows = process.platform === 'win32';
const wrapper = windows ? 'gradlew.bat' : 'gradlew';
const root = process.env.ANDROID_E2E_EXTENSION || path.resolve(__dirname, '../..');
const appName = 'OrbitDemo';
const packageName = 'org.example.orbit.demo';
let executablePath;

before(async () => {
    fs.accessSync(path.resolve(root, require(path.join(root, 'package.json')).main));
    executablePath = await downloadAndUnzipVSCode(process.env.VSCODE_VERSION || 'stable');
    if (process.platform === 'darwin' && !fs.existsSync(executablePath)) {
        // Bundle and executable names can change independently of the test downloader.
        const download = path.resolve(executablePath, '../../../..');
        const app = fs.readdirSync(download).find((name) => name.endsWith('.app'));
        assert.ok(app, 'No VS Code application in ' + download);
        const contents = path.join(download, app, 'Contents');
        const plist = path.join(contents, 'Info.plist');
        const args = ['-extract', 'CFBundleExecutable', 'raw', '-o', '-', plist];
        const binary = execFileSync('/usr/bin/plutil', args, { encoding: 'utf8' }).trim();
        assert.equal(path.basename(binary), binary);
        executablePath = path.join(contents, 'MacOS', binary);
    }
    fs.accessSync(executablePath, fs.constants.X_OK);
});

async function openWizard(t, sdk = false) {
    // Use one canonical path for VS Code, Gradle and Kotlin, including Windows 8.3 temp paths.
    const base = windows && process.env.RUNNER_TEMP ? process.env.RUNNER_TEMP : os.tmpdir();
    const temp = fs.realpathSync.native(base);
    const dir = fs.mkdtempSync(path.join(temp, 'android-vscode-'));
    const workspace = path.join(dir, sdk ? 'project' : 'empty workspace');
    fs.mkdirSync(workspace);
    let page;
    let child;
    let app;
    let log = '';
    t.after(async () => {
        try {
            if (!t.passed) {
                t.diagnostic(
                    log
                        .split('\n')
                        .filter((line) => !/dbus|DevTools listening/.test(line))
                        .join('\n')
                        .slice(-1200)
                );
                const logs = path.join(dir, 'profile', 'logs');
                if (fs.existsSync(logs)) {
                    for (const name of fs.readdirSync(logs, { recursive: true })) {
                        if (!/(renderer|exthost)\.log$/.test(name)) continue;
                        const lines = fs.readFileSync(path.join(logs, name), 'utf8').split('\n');
                        t.diagnostic(
                            lines
                                .filter((line) => /android-support|\[error\]/i.test(line))
                                .join('\n')
                                .slice(-1600)
                        );
                    }
                }
            }
            if (page && !t.passed && !page.isClosed()) {
                t.diagnostic(
                    (
                        await page
                            .locator('body')
                            .innerText({ timeout: 2000 })
                            .catch(() => '')
                    ).slice(-1000)
                );
                const file = path.join(os.tmpdir(), 'android-e2e-' + path.basename(dir) + '.png');
                await page
                    .screenshot({ path: file, timeout: 5000 })
                    .then(() => t.diagnostic(file))
                    .catch(() => {});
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
            child?.stderr?.destroy();
            // Stop only this job's Gradle daemons before removing the private JDK on Windows.
            const hasWrapper = fs.existsSync(path.join(workspace, wrapper));
            if (windows && sdk && process.env.GITHUB_ACTIONS && hasWrapper) {
                const cache = process.env.GRADLE_USER_HOME;
                if (cache && path.resolve(cache) === path.join(temp, 'gradle-e2e')) {
                    spawnSync(wrapper, ['--stop'], { cwd: workspace, shell: true, timeout: 30000 });
                }
            }
            fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        }
    });

    const env = { ...process.env };
    delete env.NODE_PATH;
    if (windows) {
        env.TMP = temp;
        env.TEMP = temp;
    }
    // Prevent VS Code from importing login shell variables into an isolated macOS profile.
    if (process.platform === 'darwin') env.VSCODE_CLI = '1';
    if (sdk) {
        assert.ok(env.ANDROID_SDK_ROOT, 'Set ANDROID_SDK_ROOT to run SDK tests');
        env.ANDROID_E2E_DIR = dir;
        if (env.ANDROID_E2E_MANAGED === '1') {
            // Supply only licenses already accepted on this runner. No SDK files or JDK.
            const tools = path.join(
                dir,
                'profile',
                'User',
                'globalStorage',
                'antonydalmiere.android-support',
                'tools'
            );
            assert.ok(
                fs.statSync(path.join(env.ANDROID_SDK_ROOT, 'licenses', 'android-sdk-license')).size,
                'Managed tests require an already licensed SDK on the runner'
            );
            fs.cpSync(path.join(env.ANDROID_SDK_ROOT, 'licenses'), path.join(tools, 'sdk/licenses'), {
                recursive: true,
            });
            const mask = path.join(dir, 'no-tools');
            fs.mkdirSync(mask);
            for (const command of ['java', 'javac', 'adb', 'gradle', 'sdkmanager']) {
                fs.writeFileSync(
                    path.join(mask, command + (windows ? '.cmd' : '')),
                    windows ? '@exit /b 127\r\n' : '#!/bin/sh\nexit 127\n',
                    { mode: 0o755 }
                );
            }
            for (const key of Object.keys(env)) {
                if (/^JAVA_HOME|^ANDROID_(HOME|SDK_ROOT)$/i.test(key)) delete env[key];
            }
            const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
            env[pathKey] = mask + path.delimiter + env[pathKey];
            env.ANDROID_E2E_TOOLS = tools;
        }
    } else {
        env.ANDROID_SDK_ROOT = path.join(dir, 'no-sdk');
        delete env.ANDROID_HOME;
    }
    child = spawn(
        executablePath,
        [
            '--extensionDevelopmentPath=' + root,
            ...(sdk ? ['--extensionTestsPath=' + path.join(__dirname, 'android-host.cjs')] : []),
            '--extensions-dir=' + path.join(dir, 'extensions'),
            '--user-data-dir=' + path.join(dir, 'profile'),
            '--remote-debugging-port=0',
            '--disable-workspace-trust',
            '--disable-gpu',
            '--skip-welcome',
            '--skip-release-notes',
            '--locale=en',
            ...(process.env.GITHUB_ACTIONS ? ['--no-sandbox'] : []),
            workspace,
        ],
        { env, stdio: ['ignore', 'ignore', 'pipe'] }
    );
    const endpoint = await new Promise((resolve, reject) => {
        // Windows can launch Electron without forwarding its stderr.
        const portFile = path.join(dir, 'profile', 'DevToolsActivePort');
        const poll = setInterval(() => {
            if (!fs.existsSync(portFile)) return;
            const [port, route] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
            if (/^\d+$/.test(port) && route?.startsWith('/devtools/browser/')) {
                clearInterval(poll);
                clearTimeout(timeout);
                resolve('ws://127.0.0.1:' + port + route);
            }
        }, 200);
        const timeout = setTimeout(() => {
            clearInterval(poll);
            reject(new Error('VS Code did not start'));
        }, 60000);
        t.after(() => clearInterval(poll));
        child.once('error', (error) => {
            clearTimeout(timeout);
            reject(error);
        });
        child.once('exit', (code) => {
            clearTimeout(timeout);
            reject(new Error('VS Code exited: ' + code));
        });
        child.stderr.on('data', (chunk) => {
            log = (log + chunk).slice(-8000);
            const match = log.match(
                /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/
            );
            if (match) {
                clearTimeout(timeout);
                clearInterval(poll);
                resolve(match[1]);
            }
        });
    });
    app = await chromium.connectOverCDP(endpoint, { timeout: 20000 });
    const context = app.contexts()[0];
    const deadline = Date.now() + 30000;
    while (!page && Date.now() < deadline) {
        page = context.pages().find((p) => p.url().includes('workbench.html'));
        if (!page) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(page, 'No workbench. Windows: ' + context.pages().map((p) => p.url()));
    page.setDefaultTimeout(20000);
    page.on('pageerror', (error) => t.diagnostic(error.message));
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
        if (
            await command.waitFor({ timeout: 2500 }).then(
                () => true,
                () => false
            )
        )
            break;
        if (Date.now() > readyBy) assert.fail('Android: New Project missing from Command Palette');
        await page.keyboard.press('Escape');
        await picker.waitFor({ state: 'hidden' });
    }
    await command.click();
    await picker.getByText('Application name', { exact: true }).waitFor();
    await input.fill(appName);
    await input.press('Enter');
    await picker.getByText('Package name', { exact: true }).waitFor();
    return { page, input, workspace, dir, tools: env.ANDROID_E2E_TOOLS };
}

for (const [scenario, value, warning] of [
    ['invalid package', 'org.bad-name.demo', 'Package name is not valid.'],
    ['cancelled package prompt', null, 'You must specify a package name.'],
]) {
    test(scenario + ' leaves the workspace untouched', async (t) => {
        const { page, input, workspace } = await openWizard(t);
        if (value !== null) await input.fill(value);
        await input.press(value === null ? 'Escape' : 'Enter');
        // Wait for the extension to finish validation before checking for side effects.
        await page.getByText(warning, { exact: true }).first().waitFor();
        assert.deepEqual(fs.readdirSync(workspace), []);
    });
}

test('New Project generates a consistent Gradle project and relocates all Java packages', async (t) => {
    const { page, input, workspace } = await openWizard(t);
    const file = (...parts) => path.join(workspace, ...parts);
    const read = (name) => fs.readFileSync(file(name), 'utf8');
    await input.fill(packageName);
    await input.press('Enter');

    // The generator sets the executable bit after moving sources and removing the template package.
    const deadline = Date.now() + 20000;
    const generated = () =>
        fs.existsSync(file('app/src/test/java/org/example/orbit/demo/ExampleUnitTest.java')) &&
        !fs.existsSync(file('app/src/test/java/anto')) &&
        fs.existsSync(file(wrapper)) &&
        (windows || (fs.statSync(file(wrapper)).mode & 0o500) === 0o500);
    while (!generated() && Date.now() < deadline) {
        if (page.isClosed()) assert.fail('VS Code closed while creating the project');
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(generated(), 'Generation did not finish. Workspace contains ' + fs.readdirSync(workspace));
    fs.accessSync(file(wrapper), windows ? fs.constants.R_OK : fs.constants.R_OK | fs.constants.X_OK);
    assert.ok(read('settings.gradle').includes('rootProject.name = "' + appName + '"'));
    assert.ok(read('app/build.gradle').includes('applicationId "' + packageName + '"'));
    const manifest = read('app/src/main/AndroidManifest.xml');
    assert.ok(manifest.includes('package="' + packageName + '"'));
    assert.ok(manifest.includes('@style/Theme.' + appName + '"'));
    for (const [set, sample] of [
        ['main'],
        ['test', 'ExampleUnitTest.java'],
        ['androidTest', 'ExampleInstrumentedTest.java'],
    ]) {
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
    assert.deepEqual(
        fs.readFileSync(file(jar)),
        fs.readFileSync(path.join(root, 'template/newProject', jar))
    );
});

// ANDROID_E2E=1 runs against the real SDK, Gradle wrapper and both server distributions.
if (process.env.ANDROID_E2E === '1') {
    test('Android SDK and language tools', { timeout: 1050000 }, async (t) => {
        const { page, input, dir, tools } = await openWizard(t, true);
        await input.fill(packageName);
        await input.press('Enter');
        if (process.env.ANDROID_E2E_MANAGED === '1') {
            const prompt = page.getByText(/Download missing Android tools into VS Code storage/).first();
            await prompt.waitFor({ timeout: 60000 });
            assert.match(await prompt.innerText(), /JDK 17.*platform-tools.*android-31.*30\.0\.3/);
            await page
                .getByRole('button', { name: /Install tools/i })
                .first()
                .click();
            // Exercise the extension's local screen in an isolated profile using the runner's existing licenses.
            let license;
            const deadline = Date.now() + 30000;
            while (!license && Date.now() < deadline) {
                for (const frame of page.frames()) {
                    if (
                        await frame
                            .locator('#agree')
                            .isVisible()
                            .catch(() => false)
                    ) {
                        license = frame;
                        break;
                    }
                }
                if (!license) await new Promise((resolve) => setTimeout(resolve, 150));
            }
            assert.ok(license, 'Expected Android SDK agreement before setup');
            const checkbox = license.getByRole('checkbox', { name: /I have read and agree/ });
            const install = license.getByRole('button', { name: 'Accept and install' });
            assert.equal(await checkbox.isChecked(), false);
            assert.equal(await install.isDisabled(), true);
            assert.equal(
                await license.getByRole('link').getAttribute('href'),
                'https://developer.android.com/studio/terms'
            );
            await checkbox.check();
            assert.equal(await install.isEnabled(), true);
            await install.click();
            const setup = page.locator('.notifications-toasts .monaco-list-row').filter({
                hasText: 'Preparing Android tools',
            });
            await setup.locator('.monaco-progress-container.discrete').waitFor({ timeout: 30000 });
        }
        const status = page.locator('.notifications-toasts .notification-list-item-message');
        const result = status
            .filter({ hasText: /Project created successfully|[Cc]an't |not found|[Ee]rror during|[Ff]ailed/ })
            .first();
        await result.waitFor({ timeout: 600000 });
        const message = await result.innerText();
        if (!message.includes('Project created successfully')) {
            // Replay only for diagnostics, after the extension itself has already failed.
            const replay = spawnSync(
                windows ? 'gradlew.bat' : './gradlew',
                ['processDebugResources', '--console=plain'],
                {
                    cwd: path.join(dir, 'project'),
                    shell: windows,
                    timeout: 90000,
                    encoding: 'utf8',
                }
            );
            console.error(
                'Resource failure: ' + message,
                replay.status,
                replay.error?.message,
                replay.stdout?.slice(-900),
                replay.stderr?.slice(-2400)
            );
            assert.fail(message);
        }
        if (process.env.ANDROID_E2E_MANAGED === '1') {
            await t.test('Manage SDK previews, installs and removes selected packages', async () => {
                const sdk = path.join(tools, 'sdk');
                const platform = (api) => path.join(sdk, 'platforms', 'android-' + api, 'android.jar');
                const picker = page.locator('.quick-input-widget:visible');
                const dialog = page
                    .locator('.notifications-toasts .notification-list-item')
                    .filter({ hasText: ' · SDK: ' })
                    .first();
                async function openManager() {
                    await page.keyboard.press('F1');
                    await input.fill('>Android: Manage SDK');
                    await picker
                        .locator('.monaco-list-row')
                        .filter({ hasText: 'Android: Manage SDK' })
                        .first()
                        .click();
                    await page
                        .getByRole('button', { name: /Open SDK Manager/i })
                        .first()
                        .click({ timeout: 15000 });
                }
                async function review() {
                    await picker.getByRole('button', { name: /^OK$/i }).click();
                    await dialog.waitFor();
                    const summary = await dialog.locator('.notification-list-item-message').innerText();
                    assert.ok(summary.toLowerCase().includes(sdk.toLowerCase()), summary);
                    return summary;
                }
                async function apply(name, operation) {
                    await dialog.getByRole('button', { name }).click();
                    const message = 'Android SDK packages updated. ' + operation + ': platforms;android-33';
                    const done = status.filter({ hasText: new RegExp(RegExp.escape(message) + '$') }).first();
                    await done.waitFor({ timeout: 120000 });
                }
                async function findPackage(id, query = id) {
                    await input.fill(query, { timeout: 60000 });
                    // A highlighted substring inside android-33-ext5 also matches getByText('...33').
                    // Match the entire detail line so only the exact package can be selected.
                    const detail = page.locator('.quick-input-list-label-meta', {
                        hasText: new RegExp('^' + RegExp.escape(id) + '$'),
                    });
                    const row = picker.locator('.monaco-list-row').filter({ has: detail });
                    await row.waitFor({ timeout: 15000 });
                    return row;
                }
                const checked = (row) =>
                    row.evaluate((element) => {
                        const checkbox = element.querySelector('input[type="checkbox"]');
                        if (checkbox) return checkbox.checked;
                        const target = element.querySelector('[aria-checked]') || element;
                        return target.getAttribute('aria-checked') === 'true';
                    });
                assert.ok(fs.existsSync(platform(31)));
                assert.ok(!fs.existsSync(platform(33)));
                await openManager();
                await picker.getByText('SDK Tools', { exact: true }).waitFor({ timeout: 60000 });
                const toolsRow = await findPackage('platform-tools');
                assert.equal(await checked(toolsRow), true);
                const installed = await findPackage('platforms;android-31', 'Android SDK Platform 31');
                assert.match(await installed.innerText(), /Android SDK Platform 31/);
                assert.equal(await checked(installed), true);
                assert.match(await installed.innerText(), /Installed/);
                await installed.click();
                const available = await findPackage('platforms;android-33');
                assert.equal(await checked(available), false);
                await available.click();
                const mixed = await review();
                assert.ok(mixed.includes('Install: platforms;android-33 · SDK:'), mixed);
                assert.ok(mixed.includes('Uninstall: platforms;android-31 · Install:'), mixed);
                await dialog.getByRole('button', { name: /Cancel/ }).click();
                await dialog.waitFor({ state: 'hidden' });
                assert.ok(fs.existsSync(platform(31)));
                assert.ok(!fs.existsSync(platform(33)));

                await openManager();
                const fresh = await findPackage('platforms;android-33');
                await fresh.click();
                const adding = await review();
                assert.ok(adding.includes('Install: platforms;android-33 · SDK:'), adding);
                assert.doesNotMatch(adding, /Uninstall:/);
                await apply(/Install packages/, 'Install');
                assert.ok(fs.existsSync(platform(33)));

                await openManager();
                const added = await findPackage('platforms;android-33');
                assert.equal(await checked(added), true);
                await added.click();
                const removing = await review();
                assert.ok(removing.includes('Uninstall: platforms;android-33 · SDK:'), removing);
                assert.doesNotMatch(removing, /Install:|android-31|platform-tools|build-tools/);
                await apply(/Uninstall packages/, 'Uninstall');
                assert.ok(!fs.existsSync(platform(33)));
                assert.ok(fs.existsSync(platform(31)));
            });
        }
        fs.writeFileSync(path.join(dir, 'ready'), '');
        const journal = path.join(dir, 'events');
        let seen = 0;
        let count = 0;
        let last = Date.now();
        while (true) {
            assert.ok(!page.isClosed(), 'Extension host exited before reporting its results');
            assert.ok(Date.now() - last < 230000, 'No response from the extension host');
            const lines = fs.existsSync(journal)
                ? fs.readFileSync(journal, 'utf8').split('\n').slice(0, -1)
                : [];
            while (seen < lines.length) {
                const event = JSON.parse(lines[seen++]);
                last = Date.now();
                if (event.done) {
                    fs.writeFileSync(path.join(dir, 'collected'), '');
                    const expected =
                        (process.env.ANDROID_E2E_EMULATOR ? 19 : 16) +
                        (process.env.ANDROID_E2E_MANAGED === '1' ? 1 : 0);
                    assert.equal(count, expected, 'Missing SDK, emulator or language test results');
                    return;
                }
                if (event.prompt) {
                    const title = 'Filename of the ' + event.prompt;
                    await page
                        .locator('.quick-input-widget:visible')
                        .getByText(title, { exact: true })
                        .waitFor({ timeout: 15000 });
                    await input.fill(event.file);
                    await input.press('Enter');
                } else if (event.name) {
                    count++;
                    await t.test(event.name, () => {
                        if (event.error) {
                            console.error(event.error);
                            assert.fail(event.error);
                        }
                    });
                } else {
                    console.log('Checking ' + event.start);
                }
            }
            await new Promise((resolve) => setTimeout(resolve, 150));
        }
    });
}
