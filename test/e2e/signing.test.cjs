const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
require('reflect-metadata');

test('Signing passes passwords only through the signer environment and keeps paths intact', async () => {
    const load = Module._load;
    let ApksignerService;
    try {
        Module._load = function (name, ...args) {
            if (name === 'vscode') return {};
            if (name === './Toolchain') return { toolEnv: () => ({ JAVA_HOME: 'managed java' }) };
            return load.call(this, name, ...args);
        };
        ({ ApksignerService } = require('../../out/lib/Services/Tools/ApksignerService.js'));
    } finally {
        Module._load = load;
    }
    const signer = Object.create(ApksignerService.prototype);
    signer.getExecutablePath = async () => path.join('build tools', 'apksigner');
    const input = {
        keyalias: 'test alias',
        keyStoreFile: 'folder with spaces/demo.jks',
        outputPath: 'release build.apk',
        kspass: 'fixture store',
        keypass: 'fixture key',
    };
    const cmd = await signer.signApk(input);
    assert.equal(cmd.env.ANDROID_STORE_PASS, input.kspass);
    assert.equal(cmd.env.ANDROID_KEY_PASS, input.keypass);
    for (const value of [input.kspass, input.keypass]) assert.ok(!cmd.args.join(' ').includes(value));
    for (const value of [input.outputPath, input.keyalias, input.keyStoreFile])
        assert.ok(cmd.args.includes(value));
});
