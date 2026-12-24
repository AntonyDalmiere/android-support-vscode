// Runs in VS Code's extension host. Playwright answers the real Quick Input prompts.
const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');
const windows = process.platform === 'win32';
const exe = windows ? '.exe' : '';
const batch = windows ? '.bat' : '';
const { execFileSync } = require('node:child_process');
const { commands, workspace, window, Uri, languages, tasks } = vscode;
const execute = (id, ...args) => commands.executeCommand(id, ...args);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const managed = process.env.ANDROID_E2E_TOOLS;
const sdkRoot = managed ? path.join(managed, 'sdk') : process.env.ANDROID_SDK_ROOT;
const id = 'org.example.orbit.demo';

async function until(description, probe, ms = 30000) {
    const end = Date.now() + ms;
    do {
        const result = await probe();
        if (result) return result;
        await delay(350);
    } while (Date.now() < end);
    assert.fail('Timed out waiting for ' + description);
}

function bounded(promise, ms, label) {
    let timer;
    const limit = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timeout: ' + label)), ms);
    });
    return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

async function androidTask(command, name) {
    let listener;
    const finished = new Promise((resolve) => {
        listener = tasks.onDidEndTask(({ execution }) => {
            if (execution.task.definition.type === 'android' && name.test(execution.task.name)) resolve();
        });
    });
    try {
        await execute(command);
        await bounded(finished, 180000, command);
    } finally {
        listener.dispose();
    }
}

async function build(apk) {
    assert.ok(!fs.existsSync(apk), 'The workspace already contains a debug APK');
    await androidTask('android.builddebugapk', /generate debug apk/i);
    assert.ok(fs.existsSync(apk) && fs.statSync(apk).size > 0, 'No new app-debug.apk');
}

// Component commands create source only. Register it in the disposable test app.
function registerComponents(root) {
    const file = path.join(root, 'app/src/main/AndroidManifest.xml');
    const manifest = fs.readFileSync(file, 'utf8');
    const end = /\/>\s*<\/manifest>\s*$/;
    assert.match(manifest, end, 'Expected a self-closing starter application');
    fs.writeFileSync(
        file,
        manifest.replace(
            end,
            [
                '>',
                '        <activity android:name=".JavaActivity" android:exported="true" />',
                '        <activity android:name=".KotlinActivity" android:exported="true" />',
                '        <service android:name=".JavaService" android:exported="false" />',
                '        <service android:name=".KotlinService" android:exported="false" />',
                '    </application>',
                '</manifest>',
                '',
            ].join('\n')
        )
    );
}

async function emulatorTests(check, serial, apk, dir) {
    const tool = (...args) =>
        execFileSync(path.join(sdkRoot, 'platform-tools', 'adb' + exe), args, {
            encoding: 'utf8',
            timeout: 30000,
        }).trim();
    const shell = (...args) => tool('-s', serial, 'shell', ...args);
    let installed = false;
    await check('Install the verified APK through the extension on a clean emulator', async () => {
        // Gradle installDebug targets every connected device. Refuse mixed or physical targets.
        assert.match(serial, /^emulator-\d+$/);
        assert.deepEqual(
            tool('devices')
                .split(/\r?\n/)
                .slice(1)
                .map((s) => s.split(/\s+/)),
            [[serial, 'device']]
        );
        assert.equal(shell('getprop', 'ro.kernel.qemu'), '1');
        assert.equal(shell('pm', 'list', 'packages', id), '');
        const expected = fs.readFileSync(apk);
        await androidTask('android.generatedebugapkandinstallondevice', /install on device/i);
        const remote = shell('pm', 'path', id);
        assert.match(remote, /^package:\/data\/app\/[^\n]+\/base\.apk$/);
        const actual = path.join(dir, 'installed.apk');
        tool('-s', serial, 'pull', remote.slice('package:'.length), actual);
        assert.ok(expected.equals(fs.readFileSync(actual)), 'Installed APK differs from the verified build');
        installed = true;
    });
    for (const name of ['JavaActivity', 'KotlinActivity']) {
        await check('Launch ' + name + ' and verify it stays in the foreground', async () => {
            assert.ok(installed, 'Installation failed');
            const component = id + '/.' + name;
            const result = shell('am', 'start', '-W', '-S', '-n', component);
            assert.match(result, /^Status: ok\s*$/m);
            const pid = shell('pidof', id);
            assert.match(pid, /^\d+$/);
            await delay(1000);
            assert.equal(shell('pidof', id), pid, 'App terminated or restarted during startup');
            const resumed = shell('dumpsys', 'activity', 'activities')
                .split('\n')
                .filter((line) => /ResumedActivity/i.test(line));
            assert.ok(
                resumed.some((line) => line.includes(component)),
                'Expected ' + component + ' in ' + resumed.join('\n')
            );
        });
    }
}

function managedJdk() {
    const jdk = fs.readdirSync(managed).find((name) => name.startsWith('jdk-17.'));
    assert.ok(jdk, 'No managed JDK');
    return path.join(managed, jdk);
}

function verifyApk(apk) {
    // apksigner is a Java launcher. The extension deliberately leaves the host PATH alone.
    const env = { ...process.env };
    if (managed) {
        env.JAVA_HOME = managedJdk();
        env.PATH = path.join(env.JAVA_HOME, 'bin') + path.delimiter + env.PATH;
    }
    const bin = path.join(sdkRoot, 'build-tools', '30.0.3');
    const tool = (name, ...args) =>
        execFileSync(path.join(bin, name + exe), [...args, apk], {
            env,
            encoding: 'utf8',
            timeout: 30000,
            maxBuffer: 8 * 1024 * 1024,
        });
    execFileSync(
        path.join(env.JAVA_HOME, 'bin', 'java' + exe),
        ['-jar', path.join(bin, 'lib', 'apksigner.jar'), 'verify', '--verbose', apk],
        { env, timeout: 30000 }
    );
    tool('zipalign', '-c', '4');
    const info = tool('aapt', 'dump', 'badging');
    assert.ok(info.includes("package: name='" + id + "'"), 'Unexpected application ID');
    assert.match(info, /^application-debuggable/m);
    const files = tool('aapt', 'list').trim().split(/\r?\n/);
    for (const entry of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc'])
        assert.ok(files.includes(entry), entry);
    const archive = new AdmZip(apk);
    for (const entry of archive.getEntries()) {
        if (!entry.isDirectory) assert.equal(entry.getData().length, entry.header.size, entry.entryName);
    }
    // Android Gradle can put app code in classes2.dex and dependencies in classes.dex.
    const definitions = new Map();
    const dexFiles = files.filter((name) => /^classes\d*\.dex$/.test(name));
    for (const entry of dexFiles) {
        const dex = path.join(process.env.ANDROID_E2E_DIR, entry);
        fs.writeFileSync(dex, archive.readFile(entry));
        const dump = path.join(bin, 'dexdump' + exe);
        execFileSync(dump, ['-c', dex], { timeout: 15000 });
        // Inspect definitions, not references in the DEX string pool.
        const classes = execFileSync(dump, [dex], {
            encoding: 'utf8',
            timeout: 60000,
            maxBuffer: 256 * 1024 * 1024,
        });
        for (const match of classes.matchAll(/Class descriptor\s*:\s*'([^']+)'/g))
            definitions.set(match[1], entry);
    }
    assert.ok(definitions.size > 0, 'No class definitions in ' + dexFiles.join(', '));
    return definitions;
}

async function replace(editor, code) {
    const doc = editor.document;
    assert.ok(
        await editor.edit((edit) =>
            edit.replace(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), code)
        )
    );
    assert.ok(await doc.save());
}

async function languageTests(check, folder, kotlin) {
    const lang = kotlin ? 'Kotlin' : 'Java';
    const name = lang + 'Probe';
    const filename = path.join(folder, name + (kotlin ? '.kt' : '.java'));
    const method = 'measureOrbit' + lang;
    const code = kotlin
        ? [
              'package ' + id,
              'class ' + name + ' {',
              '    fun ' + method + '(): Int = 42',
              '    fun sample(): Int = this.' + method + '()',
              '}',
          ]
        : [
              'package ' + id + ';',
              'public class ' + name + ' {',
              '    public int ' + method + '() { return 42; }',
              '    public int sample() { return this.' + method + '(); }',
              '}',
          ];
    const valid = code.join('\n') + '\n';
    const prefix = 'this.measureOrb';
    fs.writeFileSync(filename, valid, { flag: 'wx' });
    const uri = Uri.file(filename);
    const editor = await window.showTextDocument(uri);
    const doc = editor.document;
    assert.equal(doc.languageId, lang.toLowerCase());
    const errors = () =>
        languages
            .getDiagnostics(uri)
            .filter((d) => d.severity === vscode.DiagnosticSeverity.Error && d.range.start.line === 3);
    // Resolve the valid document before editing, so the first edit cannot race server startup.
    await check(lang + ' navigates from the invocation to the declaration', async () => {
        const cursor = doc.positionAt(valid.lastIndexOf(method) + 2);
        await until(lang + ' definition on line 3', async () => {
            const hits = await execute('vscode.executeDefinitionProvider', uri, cursor);
            return hits?.some((hit) => {
                const target = hit.targetUri || hit.uri;
                const range = hit.targetSelectionRange || hit.range || hit.targetRange;
                return (
                    target?.fsPath &&
                    path.relative(target.fsPath, filename) === '' &&
                    range?.start.line === 2 &&
                    doc.getText(range).includes(method)
                );
            });
        });
    });
    await check(lang + ' diagnoses an unresolved method and clears it after correction', async () => {
        try {
            await replace(editor, valid.replace('this.' + method, 'this.doesNotExistE2E'));
            await until(
                lang + ' unresolved method diagnostic',
                () => errors().some((d) => /doesNotExistE2E/i.test(d.message + doc.getText(d.range))),
                60000
            );
        } finally {
            await replace(editor, valid);
        }
        assert.equal(doc.getText(), valid);
        try {
            await until(lang + ' diagnostic recovery', () => errors().length === 0, 60000);
        } catch (error) {
            const remaining = errors().map((d) => d.source + ': ' + d.message);
            throw new Error(error.message + ' - ' + remaining.join(', '), { cause: error });
        }
    });
    await check(lang + ' offers the declared member in autocomplete', async () => {
        const partial = valid.replace('this.' + method, prefix);
        try {
            await replace(editor, partial);
            const cursor = doc.positionAt(partial.indexOf(prefix) + prefix.length);
            await until(lang + ' member ' + method, async () => {
                const list = await execute('vscode.executeCompletionItemProvider', uri, cursor);
                return list?.items.some((item) => {
                    const label = typeof item.label === 'string' ? item.label : item.label.label;
                    return (
                        label.split('(')[0] === method &&
                        [vscode.CompletionItemKind.Method, vscode.CompletionItemKind.Function].includes(
                            item.kind
                        )
                    );
                });
            });
        } finally {
            await replace(editor, valid);
        }
    });
}

exports.run = async function run() {
    const dir = process.env.ANDROID_E2E_DIR;
    const root = workspace.workspaceFolders[0].uri.fsPath;
    // Never run destructive regression probes in a developer's checkout.
    const temporary = fs.realpathSync.native(require('node:os').tmpdir());
    const expected = path.join(temporary, path.basename(dir), 'project');
    assert.ok(path.basename(dir).startsWith('android-vscode-'));
    assert.equal(path.relative(expected, fs.realpathSync.native(root)), '');
    assert.equal(path.relative(expected, fs.realpathSync.native(path.join(dir, 'project'))), '');
    const emit = (event) => fs.appendFileSync(path.join(dir, 'events'), JSON.stringify(event) + '\n');
    async function check(name, fn) {
        emit({ start: name });
        try {
            await bounded(Promise.resolve().then(fn), 210000, name);
            emit({ name });
        } catch (e) {
            emit({ name, error: String(e.stack || e).slice(0, 1200) });
        }
    }
    try {
        await until('successful SDK initialization', () => fs.existsSync(path.join(dir, 'ready')), 650000);
        if (managed)
            await check(
                'Provision a private JDK and Android tools without changing the host environment',
                () => {
                    assert.equal(process.env.JAVA_HOME, undefined);
                    assert.equal(process.env.ANDROID_HOME, undefined);
                    assert.equal(process.env.ANDROID_SDK_ROOT, undefined);
                    assert.match(
                        execFileSync(path.join(managedJdk(), 'bin/javac' + exe), ['-version'], {
                            encoding: 'utf8',
                        }),
                        /^javac 17/
                    );
                    for (const file of [
                        'cmdline-tools/latest/bin/sdkmanager' + batch,
                        'platform-tools/adb' + exe,
                        'platforms/android-31/android.jar',
                        'build-tools/30.0.3/apksigner' + batch,
                        'build-tools/30.0.3/zipalign' + exe,
                    ])
                        fs.accessSync(path.join(sdkRoot, file));
                }
            );
        const folder = path.join(root, 'app/src/main/java', ...id.split('.'));
        assert.ok(fs.statSync(folder).isDirectory());
        const outputs = path.join(root, 'app/build/outputs/apk');
        const apk = path.join(outputs, 'debug/app-debug.apk');
        const release = path.join(outputs, 'release/keep-me.apk');
        fs.mkdirSync(path.dirname(release), { recursive: true });
        fs.writeFileSync(release, 'unrelated release', { flag: 'wx' });
        await check('Build debug APK using the extension task', () => build(apk));
        await check('Verify signing, alignment, package ID, debug flag, resources and DEX', () =>
            verifyApk(apk)
        );
        await check('Debug build preserves unrelated release APKs', () => {
            assert.equal(fs.readFileSync(release, 'utf8'), 'unrelated release');
        });
        const create = async (type, file) => {
            emit({ prompt: type, file });
            await bounded(execute('android.create' + type.toLowerCase(), Uri.file(folder)), 20000, file);
        };
        for (const ext of ['java', 'kt']) {
            for (const type of ['Activity', 'Service']) {
                const name = (ext === 'java' ? 'Java' : 'Kotlin') + type;
                const file = name + '.' + ext;
                await check('Create ' + file + ' from the folder command', async () => {
                    await create(type, file);
                    const editor = window.activeTextEditor;
                    assert.equal(path.relative(editor.document.uri.fsPath, path.join(folder, file)), '');
                    await execute('leaveSnippet');
                    assert.ok(await editor.document.save());
                    const text = fs.readFileSync(path.join(folder, file), 'utf8');
                    const base = type === 'Activity' ? 'AppCompatActivity' : 'Service';
                    assert.match(
                        text,
                        new RegExp(
                            'class\\s+' +
                                name +
                                '\\s*' +
                                (ext === 'java' ? 'extends\\s+' : ':\\s*') +
                                base +
                                '\\b'
                        )
                    );
                    assert.ok(text.includes(type === 'Activity' ? 'onCreate(' : 'onBind('));
                    assert.doesNotMatch(text, /\$\{|TM_FILENAME/);
                    assert.equal(text.match(/^package\s+([\w.]+)/m)?.[1], id, file + ' package');
                    for (const [, layout] of text.matchAll(/\bR\.layout\.(\w+)/g)) {
                        assert.ok(
                            fs.existsSync(path.join(root, 'app/src/main/res/layout', layout + '.xml')),
                            'Missing layout ' + layout
                        );
                    }
                });
            }
        }
        const serial = process.env.ANDROID_E2E_EMULATOR;
        let definitions;
        function assertComponents(language) {
            assert.ok(definitions, 'Component build failed');
            for (const type of ['Activity', 'Service']) {
                const component = language + type;
                const descriptor = 'L' + id.replaceAll('.', '/') + '/' + component + ';';
                assert.ok(
                    definitions.has(descriptor),
                    component + ' missing from ' + [...new Set(definitions.values())].join(', ')
                );
                emit({ start: component + ' defined in ' + definitions.get(descriptor) });
            }
        }
        await check('Rebuild and find both generated Java components in the APK', async () => {
            if (fs.existsSync(apk)) fs.renameSync(apk, path.join(dir, 'first.apk'));
            if (serial || process.env.ANDROID_E2E_APK) registerComponents(root);
            await build(apk);
            definitions = verifyApk(apk);
            assertComponents('Java');
        });
        await check('Find both generated Kotlin components in the APK', () => assertComponents('Kotlin'));
        if (process.env.ANDROID_E2E_APK && definitions) fs.copyFileSync(apk, process.env.ANDROID_E2E_APK);
        if (serial) await emulatorTests(check, serial, apk, dir);
        await check('Duplicate component names preserve user source', async () => {
            const file = path.join(folder, 'Existing.java');
            const original = 'package ' + id + ';\nclass Existing { int keepMe = 42; }\n';
            fs.writeFileSync(file, original, { flag: 'wx' });
            await create('Activity', 'Existing.java');
            assert.equal(fs.readFileSync(file, 'utf8'), original);
            assert.equal((await workspace.openTextDocument(Uri.file(file))).getText(), original);
        });
        for (const kotlin of [false, true]) await languageTests(check, folder, kotlin);
    } catch (error) {
        emit({ name: 'Android host', error: String(error.stack || error) });
    } finally {
        emit({ done: true });
        await until('test results collected', () => fs.existsSync(path.join(dir, 'collected')), 20000);
    }
};
