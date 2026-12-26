const { test } = require('node:test');
const assert = require('node:assert/strict');
const { groupSdkPackages, parseSdkPackages } = require('../../out/lib/Services/Tools/SdkPackages.js');

test('An installed SDK package keeps its ID, display name and local revision', () => {
    const packages = parseSdkPackages(
        [
            'Installed packages:',
            'Path | Version | Description | Location',
            'platform-tools | 35.0.1 | Android SDK Platform-Tools | platform-tools/',
            'Available Packages:',
            'Path | Version | Description',
            'platform-tools | 36.0.0 | Android SDK Platform-Tools',
            'platforms;android-31 | 1 | Android SDK Platform 31',
            'Available Updates:',
            'platform-tools | 35.0.1 | 36.0.0',
        ].join('\r\n')
    );
    assert.deepEqual(packages, [
        { id: 'platform-tools', name: 'Android SDK Platform-Tools', version: '35.0.1', installed: true },
        { id: 'platforms;android-31', name: 'Android SDK Platform 31', version: '1', installed: false },
    ]);
    assert.throws(() => parseSdkPackages('Unable to fetch catalog'), /available Android SDK packages/);
});

test('SDK sections sort numeric versions within each family, keeping every package once', () => {
    const ids = [
        'vendor;new-tool',
        'sources;android-31',
        'cmake;3.9.0',
        'ndk;27.1',
        'cmake;3.22.1',
        'system-images;android-9;default;x86',
        'system-images;android-35;google_apis;x86_64',
        'platforms;android-9',
        'build-tools;30.0.3',
        'platforms;android-35',
        'system-images;android-35;google_apis;arm64-v8a',
        'build-tools;30.0.10',
        'platform-tools',
    ];
    const groups = groupSdkPackages(ids.map((id) => ({ id, name: id, installed: false, version: '1' })));
    assert.deepEqual(
        groups.map(({ heading, items }) => [heading, items.map((item) => item.id)]),
        [
            ['SDK Tools', ['platform-tools']],
            ['Android Platforms', ['platforms;android-35', 'platforms;android-9']],
            ['Build Tools', ['build-tools;30.0.10', 'build-tools;30.0.3']],
            ['Native Development', ['ndk;27.1', 'cmake;3.22.1', 'cmake;3.9.0']],
            [
                'System Images — API 35',
                [
                    'system-images;android-35;google_apis;arm64-v8a',
                    'system-images;android-35;google_apis;x86_64',
                ],
            ],
            ['System Images — API 9', ['system-images;android-9;default;x86']],
            ['Sources', ['sources;android-31']],
            ['Extras', ['vendor;new-tool']],
        ]
    );
});

test('Empty categories are hidden and identical names retain distinct paths', () => {
    const packages = parseSdkPackages('Available Packages:\nextras;a | 1 | Driver\nextras;b | 1 | Driver');
    const groups = groupSdkPackages(packages);
    assert.deepEqual(
        groups.map((group) => group.heading),
        ['Extras']
    );
    assert.deepEqual(
        groups[0].items.map((pkg) => pkg.id),
        ['extras;a', 'extras;b']
    );
    assert.deepEqual(groupSdkPackages([]), []);
});
