// Run after tsc. Exercise real downloads and sdkmanager with a controlled VS Code prompt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const Module = require('node:module');

test('No downloads without consent, no packages without a license, cached retry', async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'Android setup '));
    const before = { ...process.env };
    t.after(() => {
        process.env = before;
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    });
    for (const key of Object.keys(process.env)) {
        if (/^JAVA_HOME|^ANDROID_/i.test(key)) delete process.env[key];
    }
    Object.assign(process.env, { HOME: root, USERPROFILE: root, LOCALAPPDATA: root, PATH: root });
    const workspace = { isTrusted: false, getConfiguration: () => ({ get: () => '' }) };
    const prompts = [];
    const errors = [];
    const updates = [];
    let transcript = '';
    let consent = false;
    const state = new Map();
    const requests = [];
    const panels = [];
    let answer = 'decline';
    const window = {
        createWebviewPanel: () => {
            let dispose, receive;
            return {
                onDidDispose: (cb) => {
                    dispose = cb;
                },
                dispose: () => dispose(),
                webview: {
                    onDidReceiveMessage: (cb) => {
                        receive = cb;
                    },
                    set html(html) {
                        panels.push(html);
                        if (answer === 'close') dispose();
                        else receive(answer);
                    },
                },
            };
        },
        showInformationMessage: async (message) => {
            prompts.push(message);
            if (message.startsWith('Download missing')) return consent ? 'Install tools' : undefined;
            return 'Decline';
        },
        withProgress: (_, fn) => fn({ report: (update) => updates.push(update) }),
        createOutputChannel: () => ({
            append: (line) => {
                transcript += line;
            },
            dispose() {},
            show() {},
        }),
        showErrorMessage: (message) => {
            errors.push(message);
            console.log(message);
        },
    };
    const load = Module._load;
    const https = require('node:https');
    let ensureTools, confirmSdkTerms;
    try {
        Module._load = function (name, ...args) {
            if (name === 'vscode') return { window, workspace, ProgressLocation: {}, ViewColumn: {} };
            if (name === 'https')
                return {
                    get(url, ...options) {
                        requests.push(url);
                        assert.equal(
                            state.get('android.sdkTermsVersion'),
                            '2026-04-28',
                            'Network before consent'
                        );
                        return https.get(url, ...options);
                    },
                };
            return load.call(this, name, ...args);
        };
        ({ ensureTools, confirmSdkTerms } = require('../../out/lib/Services/Tools/Toolchain.js'));
    } finally {
        Module._load = load;
    }
    const context = {
        globalStoragePath: path.join(root, 'profile'),
        globalState: { get: (key) => state.get(key), update: async (key, value) => state.set(key, value) },
    };
    assert.equal(await ensureTools(context), false);
    assert.equal(prompts.length, 0);
    workspace.isTrusted = true;
    assert.equal(await ensureTools(context), false);
    assert.equal(prompts.length, 1);
    assert.equal(fs.existsSync(context.globalStoragePath), false);
    consent = true;
    for (answer of ['decline', 'close', 'unexpected']) {
        assert.equal(await ensureTools(context), false);
        assert.equal(state.size, 0);
        assert.equal(requests.length, 0);
        assert.equal(fs.existsSync(context.globalStoragePath), false);
    }
    assert.equal(panels.length, 3);
    assert.ok(panels[0].includes('https://developer.android.com/studio/terms'));
    assert.deepEqual(errors, []);
    state.set('android.sdkTermsVersion', 'obsolete');
    answer = 'close';
    assert.equal(await ensureTools(context), false);
    assert.equal(panels.length, 4);
    assert.equal(requests.length, 0);
    assert.equal(state.get('android.sdkTermsVersion'), 'obsolete');
    assert.equal(updates.length, 0, 'Setup must wait for consent');
    answer = 'accept';
    const first = ensureTools(context);
    assert.equal(ensureTools(context), first, 'Concurrent setup should share one operation');
    assert.equal(await first, false);
    assert.match(errors[0] || '', /license declined/i);
    assert.match(transcript, /Android Software Development Kit License Agreement/i);
    assert.ok(requests.some((url) => url.includes('dl.google.com/android/repository/commandlinetools-')));
    assert.ok(updates[0].increment > 0, 'The first update should show a determinate bar');
    let progress = 0;
    for (const { increment, message } of updates) {
        assert.ok(Number.isInteger(increment) && increment >= 0, message);
        progress += increment;
        assert.ok(progress < 100, 'Declining an SDK license must not complete setup');
    }
    const messages = updates.map(({ message }) => message);
    for (const label of ['JDK 17', 'Android command-line tools']) {
        const downloads = messages.filter((message) => message.startsWith('Downloading ' + label + ' · '));
        assert.ok(downloads.length > 1, 'Expected intermediate download updates for ' + label);
        assert.ok(messages.includes('Verifying ' + label));
        assert.ok(messages.includes('Extracting ' + label));
    }
    assert.ok(messages.some((message) => message.startsWith('Installing platform-tools')));
    assert.equal(await confirmSdkTerms(context), true);
    assert.equal(panels.length, 5, 'The same agreement should not be requested twice');
    assert.equal(prompts.length, 7);
    const tools = path.join(context.globalStoragePath, 'tools');
    assert.ok(fs.readdirSync(tools).some((name) => name.startsWith('jdk-17.')));
    assert.equal(fs.existsSync(path.join(tools, 'sdk/platforms/android-31/android.jar')), false);
    consent = false;
    assert.equal(await ensureTools(context), false);
    assert.match(prompts.at(-1), /platform-tools/);
    assert.doesNotMatch(prompts.at(-1), /JDK/);
    assert.equal(process.env.JAVA_HOME, undefined);
});
