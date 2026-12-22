// Runs in VS Code's extension host. Playwright answers the real Quick Input prompts.
const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { commands, workspace, window, Uri, languages, tasks } = vscode;
const execute = (id, ...args) => commands.executeCommand(id, ...args);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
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

async function build(apk) {
    assert.ok(!fs.existsSync(apk), 'The workspace already contains a debug APK');
    let listener;
    const finished = new Promise(resolve => {
        listener = tasks.onDidEndTask(({ execution }) => {
            if (execution.task.definition.type === 'android' && /generate debug apk/i.test(execution.task.name)) resolve();
        });
    });
    try {
        await execute('android.builddebugapk');
        await bounded(finished, 180000, 'Generate debug apk task');
        assert.ok(fs.existsSync(apk) && fs.statSync(apk).size > 0, 'No new app-debug.apk');
    } finally {
        listener.dispose();
    }
}

function verifyApk(apk) {
    const bin = path.join(process.env.ANDROID_SDK_ROOT, 'build-tools', '30.0.3');
    const tool = (name, ...args) => execFileSync(path.join(bin, name), [...args, apk],
        { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
    tool('apksigner', 'verify', '--verbose');
    tool('zipalign', '-c', '4');
    const info = tool('aapt', 'dump', 'badging');
    assert.ok(info.includes("package: name='" + id + "'"), 'Unexpected application ID');
    assert.match(info, /^application-debuggable/m);
    const files = tool('aapt', 'list').trim().split(/\r?\n/);
    for (const entry of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc']) assert.ok(files.includes(entry), entry);
    execFileSync('unzip', ['-tqq', apk], { timeout: 15000 });
    // Android Gradle can put app code in classes2.dex and dependencies in classes.dex.
    const definitions = new Map();
    const dexFiles = files.filter(name => /^classes\d*\.dex$/.test(name));
    for (const entry of dexFiles) {
        const dex = path.join(process.env.ANDROID_E2E_DIR, entry);
        fs.writeFileSync(dex, execFileSync('unzip', ['-p', apk, entry], { maxBuffer: 64 * 1024 * 1024 }));
        const dump = path.join(bin, 'dexdump');
        execFileSync(dump, ['-c', dex], { timeout: 15000 });
        // Inspect definitions, not references in the DEX string pool.
        const classes = execFileSync('bash', ['-o', 'pipefail', '-c',
            '"$1" "$2" | grep -F "Class descriptor"', 'dex-classes', dump, dex],
            { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
        for (const match of classes.matchAll(/Class descriptor\s*:\s*'([^']+)'/g)) definitions.set(match[1], entry);
    }
    assert.ok(definitions.size > 0, 'No class definitions in ' + dexFiles.join(', '));
    return definitions;
}

async function replace(editor, code) {
    const doc = editor.document;
    assert.ok(await editor.edit(edit => edit.replace(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), code)));
    assert.ok(await doc.save());
}

async function languageTests(check, folder, kotlin) {
    const lang = kotlin ? 'Kotlin' : 'Java';
    const name = lang + 'Probe';
    const filename = path.join(folder, name + (kotlin ? '.kt' : '.java'));
    const method = 'measureOrbit' + lang;
    const code = kotlin ? [
        'package ' + id, 'class ' + name + ' {',
        '    fun ' + method + '(): Int = 42',
        '    fun sample(): Int = this.' + method + '()', '}'
    ] : [
        'package ' + id + ';', 'public class ' + name + ' {',
        '    public int ' + method + '() { return 42; }',
        '    public int sample() { return this.' + method + '(); }', '}'
    ];
    const valid = code.join('\n') + '\n';
    const prefix = 'this.measureOrb';
    fs.writeFileSync(filename, valid, { flag: 'wx' });
    const uri = Uri.file(filename);
    const editor = await window.showTextDocument(uri);
    const doc = editor.document;
    assert.equal(doc.languageId, lang.toLowerCase());
    const errors = () => languages.getDiagnostics(uri).filter(d => d.severity === vscode.DiagnosticSeverity.Error && d.range.start.line === 3);
    await check(lang + ' diagnoses an unresolved method and clears it after correction', async () => {
        try {
            await replace(editor, valid.replace('this.' + method, 'this.doesNotExistE2E'));
            await until(lang + ' unresolved method diagnostic', () => errors().some(d => /doesNotExistE2E/i.test(d.message + doc.getText(d.range))), 60000);
        } finally {
            await replace(editor, valid);
        }
        await until(lang + ' diagnostic recovery', () => errors().length === 0);
    });
    await check(lang + ' navigates from the invocation to the declaration', async () => {
        const cursor = doc.positionAt(valid.lastIndexOf(method) + 2);
        await until(lang + ' definition on line 3', async () => {
            const hits = await execute('vscode.executeDefinitionProvider', uri, cursor);
            return hits?.some(hit => {
                const target = hit.targetUri || hit.uri;
                const range = hit.targetSelectionRange || hit.range || hit.targetRange;
                return target?.fsPath === filename && range?.start.line === 2 && doc.getText(range).includes(method);
            });
        });
    });
    await check(lang + ' offers the declared member in autocomplete', async () => {
        const partial = valid.replace('this.' + method, prefix);
        try {
            await replace(editor, partial);
            const cursor = doc.positionAt(partial.indexOf(prefix) + prefix.length);
            await until(lang + ' member ' + method, async () => {
                const list = await execute('vscode.executeCompletionItemProvider', uri, cursor);
                return list?.items.some(item => {
                    const label = typeof item.label === 'string' ? item.label : item.label.label;
                    return label.split('(')[0] === method && [vscode.CompletionItemKind.Method, vscode.CompletionItemKind.Function].includes(item.kind);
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
    assert.equal(root, path.join(dir, 'project'));
    assert.equal(fs.realpathSync(root), root);
    assert.ok(path.basename(dir).startsWith('android-vscode-') && path.dirname(dir) === require('node:os').tmpdir());
    const emit = event => fs.appendFileSync(path.join(dir, 'events'), JSON.stringify(event) + '\n');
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
        await until('successful SDK initialization', () => fs.existsSync(path.join(dir, 'ready')), 300000);
        const folder = path.join(root, 'app/src/main/java', ...id.split('.'));
        assert.ok(fs.statSync(folder).isDirectory());
        const outputs = path.join(root, 'app/build/outputs/apk');
        const apk = path.join(outputs, 'debug/app-debug.apk');
        const release = path.join(outputs, 'release/keep-me.apk');
        fs.mkdirSync(path.dirname(release), { recursive: true });
        fs.writeFileSync(release, 'unrelated release', { flag: 'wx' });
        await check('Build debug APK using the extension task', () => build(apk));
        await check('Verify signing, alignment, package ID, debug flag, resources and DEX', () => verifyApk(apk));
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
                    assert.equal(editor.document.uri.fsPath, path.join(folder, file));
                    await execute('leaveSnippet');
                    assert.ok(await editor.document.save());
                    const text = fs.readFileSync(path.join(folder, file), 'utf8');
                    const base = type === 'Activity' ? 'AppCompatActivity' : 'Service';
                    assert.match(text, new RegExp('class\\s+' + name + '\\s*' + (ext === 'java' ? 'extends\\s+' : ':\\s*') + base + '\\b'));
                    assert.ok(text.includes(type === 'Activity' ? 'onCreate(' : 'onBind('));
                    assert.doesNotMatch(text, /\$\{|TM_FILENAME/);
                    assert.equal(text.match(/^package\s+([\w.]+)/m)?.[1], id, file + ' package');
                    for (const [, layout] of text.matchAll(/\bR\.layout\.(\w+)/g)) {
                        assert.ok(fs.existsSync(path.join(root, 'app/src/main/res/layout', layout + '.xml')), 'Missing layout ' + layout);
                    }
                });
            }
        }
        await check('Rebuild and find both generated Java components in the APK', async () => {
            // Do not allow a stale APK to pass when compilation fails.
            if (fs.existsSync(apk)) fs.renameSync(apk, path.join(dir, 'first.apk'));
            await build(apk);
            const definitions = verifyApk(apk);
            for (const component of ['JavaActivity', 'JavaService']) {
                const descriptor = 'L' + id.replaceAll('.', '/') + '/' + component + ';';
                assert.ok(definitions.has(descriptor), component + ' missing from ' + [...new Set(definitions.values())].join(', '));
                emit({ start: component + ' defined in ' + definitions.get(descriptor) });
            }
        });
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
