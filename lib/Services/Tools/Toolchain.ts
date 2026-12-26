import { createHash, randomBytes } from 'crypto';
import { createWriteStream, existsSync, promises as fs, readFileSync, realpathSync } from 'fs';
import { get } from 'https';
import { homedir } from 'os';
import { join, delimiter, dirname, isAbsolute } from 'path';
import { execFile, spawn } from 'child_process';
import { pipeline } from 'stream';
import { promisify } from 'util';
import { URL } from 'url';
import { ExtensionContext, ProgressLocation, ViewColumn, window, workspace } from 'vscode';
import which from 'which';

// Release archives are pinned, including the digest. Never execute a downloaded installer.
const cliHashes: Record<string, string> = {
    linux: '2d2d50857e4eb553af5a6dc3ad507a17adf43d115264b1afc116f95c92e5e258',
    mac: '7bc5c72ba0275c80a8f19684fb92793b83a6b5c94d4d179fc5988930282d7e64',
    win: '4d6931209eebb1bfb7c7e8b240a6a3cb3ab24479ea294f3539429574b1eec862',
};
const releases = {
    17: {
        tag: '17.0.21.1+2',
        hashes: {
            linux_x64: '0b0ac5eab6db6abaec68c9913bcddb31321e5da411c45073d520d9c125e6f7b4',
            linux_aarch64: '1d808f4b558e9de63d8ba3ead21ffc8b9de204894eff3c19d52c1480aa17cc58',
            mac_x64: '63a1469b52a8063a9f70e539f815093f3a33ef71e6f901b5f43545dbe4e72858',
            mac_aarch64: '2a88ccb044a8fb00957be93245da6357c11b55717511509d147cbcc5d93b2109',
            windows_x64: 'eafba0944f777abdc74d5aad16049c9b5a1275b6ce99e2939ba9f7f3e6f08c87',
        } as Record<string, string>,
    },
    11: {
        tag: '11.0.33.1+1',
        hashes: {
            linux_x64: '3119b6dd17543e8e61fd0186f9325414bf2601270bf1edf8a314b9a51c5fb89d',
            linux_aarch64: '275b8e9f4c8892d6cbe1a2009e39124d46f8a22944c9b5722c81edd327947692',
            mac_x64: '2e1a185a9f09ce85a7d9f6c28c8aa8e913978e92017ca62209e36e51e215091e',
            mac_aarch64: '8e77a0b5f92b261a81d4a91ecb543f683425d6ffd97e254e39f842eb32aff190',
            windows_x64: 'e4018284a707cbf7b76ac0daaaa8cfad256fb3282a4b0c1d8b2da2e8f3d14fcb',
        } as Record<string, string>,
    },
};
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const exe = windows ? '.exe' : '';
const run = promisify(execFile);
const transfer = promisify(pipeline);
interface Paths {
    java: string;
    gradleJava: string;
    sdk: string;
}
let current: Paths | undefined;
let pending: Promise<boolean> | undefined;

// Only extension-owned processes inherit these settings. Other extensions and shells keep theirs.
export function toolEnv(gradle = false): NodeJS.ProcessEnv {
    if (!current) throw new Error('Android tools are not ready');
    const home = gradle ? current.gradleJava : current.java;
    const env = { ...process.env, JAVA_HOME: home, ANDROID_SDK_ROOT: current.sdk, ANDROID_HOME: current.sdk };
    const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
    const paths = [join(home, 'bin'), join(current.sdk, 'platform-tools'), process.env.PATH || ''];
    return { ...env, [pathKey]: paths.join(delimiter) };
}

function response(url: string, remaining = 6): Promise<import('http').IncomingMessage> {
    return new Promise((resolve, reject) => {
        if (remaining < 0 || new URL(url).protocol !== 'https:')
            return reject(new Error('Invalid download redirect'));
        const req = get(url, { headers: { 'User-Agent': 'Android-Full-Support' } }, (res) => {
            if (res.statusCode === 200) return resolve(res);
            res.resume();
            if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                return resolve(response(new URL(res.headers.location, url).href, remaining - 1));
            }
            reject(new Error('Download returned HTTP ' + res.statusCode));
        });
        req.setTimeout(60000, () => req.destroy(new Error('Download timed out')));
        req.on('error', reject);
    });
}

type Report = (percent: number, message: string) => void;

async function installArchive(
    target: string,
    url: string,
    digest: string,
    label: string,
    report?: Report,
    jar?: string
) {
    if (!digest) throw new Error('No verified archive for ' + process.platform + '/' + process.arch);
    await fs.mkdir(dirname(target), { recursive: true });
    const temp = await fs.mkdtemp(join(dirname(target), '.download-'));
    try {
        const file = join(temp, url.endsWith('.zip') ? 'tools.zip' : 'jdk.tar.gz');
        report?.(0, 'Downloading ' + label);
        const res = await response(url);
        const hash = createHash('sha256');
        const size = Number(res.headers['content-length']);
        let received = 0;
        let previous = -1;
        res.on('data', (part: Buffer) => {
            hash.update(part);
            received += part.length;
            if (!report) return;
            const known = Number.isFinite(size) && size > 0;
            const mib = Math.floor(received / (1024 * 1024));
            const value = known ? Math.min(100, Math.floor((100 * received) / size)) : mib;
            if (value === previous) return;
            previous = value;
            const amount = known ? value + '%' : value + ' MiB';
            report(known ? value * 0.85 : 0, 'Downloading ' + label + ' · ' + amount);
        });
        await transfer(res, createWriteStream(file, { flags: 'wx' }));
        report?.(86, 'Verifying ' + label);
        if (hash.digest('hex') !== digest) throw new Error('SHA-256 mismatch for ' + url.split('/').pop());
        report?.(90, 'Extracting ' + label);
        const out = join(temp, 'unpacked');
        await fs.mkdir(out);
        if (jar) {
            await run(jar, ['xf', file], { cwd: out });
            if (!windows) {
                const bin = join(out, 'cmdline-tools', 'bin');
                for (const name of await fs.readdir(bin)) await fs.chmod(join(bin, name), 0o755);
            }
        } else {
            const tar = windows
                ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
                : '/usr/bin/tar';
            await run(tar, ['-xf', file, '-C', out], {
                env: windows ? process.env : { ...process.env, PATH: '/usr/bin:/bin' },
            });
        }
        const entries = await fs.readdir(out);
        if (entries.length !== 1) throw new Error('Unexpected archive layout');
        const root = join(out, entries[0]);
        const source = !jar && mac ? join(root, 'Contents', 'Home') : root;
        if (!existsSync(join(source, jar ? 'lib/sdkmanager-classpath.jar' : 'bin/javac' + exe))) {
            throw new Error('Incomplete tool archive');
        }
        // Publish only after verifying and extracting the complete archive.
        try {
            await fs.rename(source, target);
        } catch (error) {
            if (!existsSync(target)) throw error;
        }
    } finally {
        await (
            fs as typeof fs & {
                rm(path: string, options: { recursive: boolean; force: boolean }): Promise<void>;
            }
        ).rm(temp, { recursive: true, force: true });
    }
}

function javaVersion(home: string): number {
    try {
        if (
            !home ||
            !isAbsolute(home) ||
            !['java', 'javac', 'jar'].every((n) => existsSync(join(home, 'bin', n + exe)))
        )
            return 0;
        const match = readFileSync(join(home, 'release'), 'utf8').match(/^JAVA_VERSION="(\d+)/m);
        return match ? Number(match[1]) : 0;
    } catch {
        return 0;
    }
}

function findJava(root: string, major: 11 | 17): string | undefined {
    const homes = [process.env.JAVA_HOME, process.env['JAVA_HOME_' + major + '_X64']];
    const javac = which.sync('javac', { nothrow: true });
    if (javac) homes.push(dirname(dirname(realpathSync(javac))));
    homes.push(join(root, 'jdk-' + releases[major].tag));
    return homes.find((home) => !!home && javaVersion(home) === major);
}

async function installJava(root: string, major: 11 | 17, report: Report): Promise<string> {
    const { tag, hashes } = releases[major];
    const arch = process.arch === 'arm64' ? 'aarch64' : process.arch;
    const os = windows ? 'windows' : mac ? 'mac' : process.platform;
    const target = join(root, 'jdk-' + tag);
    const url =
        'https://github.com/adoptium/temurin' +
        major +
        '-binaries/releases/download/jdk-' +
        encodeURIComponent(tag) +
        '/OpenJDK' +
        major +
        'U-jdk_' +
        arch +
        '_' +
        os +
        '_hotspot_' +
        tag.replace('+', '_') +
        (windows ? '.zip' : '.tar.gz');
    await installArchive(target, url, hashes[os + '_' + arch], 'JDK ' + major, report);
    report(98, 'Checking JDK ' + major);
    if (javaVersion(target) !== major) throw new Error('Invalid JDK in ' + target);
    await run(join(target, 'bin', 'javac' + exe), ['-version']);
    return target;
}

function text(file: string): string {
    try {
        return readFileSync(file, 'utf8');
    } catch {
        return '';
    }
}

function projectNeeds() {
    const root = workspace.workspaceFolders?.[0]?.uri.fsPath || '';
    const app = root && (text(join(root, 'app/build.gradle')) || text(join(root, 'app/build.gradle.kts')));
    const api = app.match(/^\s*compileSdk(?:Version)?\s*(?:=|\()?\s*(\d{2,3})\b/m)?.[1] || '31';
    const build = app.match(/^\s*buildToolsVersion\s*=?\s*["'](\d+\.\d+\.\d+)["']/m)?.[1] || '30.0.3';
    const wrapper = root && text(join(root, 'gradle/wrapper/gradle-wrapper.properties'));
    const version = wrapper.match(/gradle-(\d+)\.(\d+)/);
    const legacy = !!version && (+version[1] < 7 || (+version[1] === 7 && +version[2] < 3));
    const local = root && text(join(root, 'local.properties')).match(/^sdk\.dir\s*=\s*(.+)$/m);
    const pinned = local ? local[1].trim().replace(/\\([\\: ])/g, '$1') : undefined;
    return { api, build, legacy, pinned };
}

function missing(sdk: string, api: string, build: string): string[] {
    const packages: string[] = [];
    if (!existsSync(join(sdk, 'platform-tools', 'adb' + exe))) packages.push('platform-tools');
    if (!existsSync(join(sdk, 'platforms', 'android-' + api, 'android.jar')))
        packages.push('platforms;android-' + api);
    const bin = join(sdk, 'build-tools', build);
    if (
        ![
            'zipalign' + exe,
            'apksigner' + (windows ? '.bat' : ''),
            'aapt' + exe,
            'aapt2' + exe,
            'lib/apksigner.jar',
        ].every((file) => existsSync(join(bin, file)))
    )
        packages.push('build-tools;' + build);
    return packages;
}

// Bump this identifier when Google publishes revised command-line tools terms.
const sdkTerms = '2026-04-28';
const sdkTermsKey = 'android.sdkTermsVersion';

export async function confirmSdkTerms(context: ExtensionContext): Promise<boolean> {
    if (context.globalState.get<string>(sdkTermsKey) === sdkTerms) return true;
    const panel = window.createWebviewPanel(
        'android.sdkLicense',
        'Android SDK License Agreement',
        ViewColumn.Active,
        { enableScripts: true, localResourceRoots: [] }
    );
    const nonce = randomBytes(16).toString('hex');
    const accepted = await new Promise<boolean>((resolve) => {
        panel.onDidDispose(() => resolve(false));
        panel.webview.onDidReceiveMessage((message) => {
            resolve(message === 'accept');
            panel.dispose();
        });
        panel.webview.html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'">
<style nonce="${nonce}">
body { max-width: 46rem; margin: 3rem auto; padding: 0 2rem; line-height: 1.6; }
button { padding: .5rem 1rem; color: var(--vscode-button-foreground); background: var(--vscode-button-background); border: 0; }
button:disabled { opacity: .5; }
</style></head><body>
<h1>Set up the Android SDK</h1>
<p>Review the <a href="https://developer.android.com/studio/terms">Android SDK License Agreement</a>
(${sdkTerms}) before downloading Android tools from Google. Individual packages may require additional licenses.</p>
<p><label><input id="agree" type="checkbox"> I have read and agree to the Android SDK License Agreement.</label></p>
<button id="install" disabled>Accept and install</button> <button id="cancel">Decline</button>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const agree = document.getElementById('agree');
const install = document.getElementById('install');
agree.onchange = () => { install.disabled = !agree.checked; };
install.onclick = () => { if (agree.checked) vscode.postMessage('accept'); };
document.getElementById('cancel').onclick = () => vscode.postMessage('decline');
</script></body></html>`;
    });
    if (accepted) await context.globalState.update(sdkTermsKey, sdkTerms);
    return accepted;
}

async function managerArgs(java: string, sdk: string, toolsRoot: string, report?: Report) {
    const cli = join(toolsRoot, 'cmdline-tools', 'latest');
    if (!existsSync(join(cli, 'lib/sdkmanager-classpath.jar'))) {
        const os = windows ? 'win' : mac ? 'mac' : process.platform;
        await installArchive(
            cli,
            'https://dl.google.com/android/repository/commandlinetools-' + os + '-11076708_latest.zip',
            cliHashes[os],
            'Android command-line tools',
            report,
            join(java, 'bin', 'jar' + exe)
        );
    }
    return [
        '-Dcom.android.sdklib.toolsdir=' + cli,
        '-cp',
        join(cli, 'lib', 'sdkmanager-classpath.jar'),
        'com.android.sdklib.tool.sdkmanager.SdkManagerCli',
        '--sdk_root=' + sdk,
    ];
}

export async function listSdkPackages(context: ExtensionContext) {
    if (!current || !(await confirmSdkTerms(context))) return undefined;
    const { java, sdk } = current;
    // Keep downloaded executables in extension storage, even for an external SDK.
    const toolsRoot = join(context.globalStoragePath, 'tools', 'sdk');
    const args = await managerArgs(java, sdk, toolsRoot);
    const invoke = (...flags: string[]) =>
        run(join(java, 'bin', 'java' + exe), [...args, ...flags], {
            cwd: sdk,
            env: toolEnv(),
            windowsHide: true,
            maxBuffer: 8 * 1024 * 1024,
            encoding: 'utf8',
        });
    const { stdout } = await invoke('--list');
    const [local, available] = stdout.split('Available Packages:');
    if (!available) throw new Error('Could not read the available Android SDK packages.');

    // Package paths identify components across sections, even when the catalog has a newer revision.
    const items = new Map<string, { label: string; description: string; detail: string; picked: boolean }>();
    function addPackages(section: string, picked: boolean) {
        for (const line of section.split(/\r?\n/)) {
            const [label, version, detail] = line.split('|').map((value) => value.trim());
            if (!detail || !/^[a-z][\w.;+-]*$/.test(label) || items.has(label)) continue;
            const description = picked ? 'Installed · ' + version : version;
            items.set(label, { label, description, detail, picked });
        }
    }
    addPackages(local.split(/Installed packages:/i)[1] || '', true);
    addPackages(available.split('Available Updates:')[0], false);

    async function checkPackages(packages: string[], expected: boolean) {
        const result = await invoke('--list_installed');
        const paths = new Set(result.stdout.split(/\r?\n/).map((line) => line.split('|')[0].trim()));
        const failed = packages.filter((id) => paths.has(id) !== expected);
        if (failed.length) {
            const action = expected ? 'install' : 'uninstall';
            throw new Error('SDK Manager could not ' + action + ': ' + failed.join(', '));
        }
    }

    return {
        sdk,
        items: [...items.values()],
        async install(packages: string[]) {
            await installPackages(java, sdk, packages, args);
            await checkPackages(packages, true);
        },
        async uninstall(packages: string[]) {
            await invoke('--uninstall', ...packages);
            // Removing the command-line tools themselves can also remove this sdkmanager.
            const jar = join(toolsRoot, 'cmdline-tools', 'latest', 'lib', 'sdkmanager-classpath.jar');
            if (existsSync(jar)) await checkPackages(packages, false);
        },
    };
}

async function installPackages(
    java: string,
    sdk: string,
    packages: string[],
    manager: string[],
    report?: Report
) {
    const args = [...manager, '--install', ...packages];
    const child = spawn(join(java, 'bin', 'java' + exe), args, {
        cwd: sdk,
        windowsHide: true,
        env: { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk },
    });
    const output = window.createOutputChannel('Android SDK installation');
    let transcript = '';
    let lastPercent = 0;
    let tail = '';
    let declined = false;
    let reviewing = false;
    const timer = setTimeout(() => child.kill(), 15 * 60 * 1000);
    try {
        await new Promise<void>((resolve, reject) => {
            child.on('error', reject);
            child.stdin.on('error', reject);
            child.on('close', (code) => {
                if (declined) reject(new Error('SDK license declined.'));
                else if (code !== 0)
                    reject(new Error('sdkmanager exited with ' + code + ': ' + transcript.slice(-500)));
                else resolve();
            });
            const receive = (chunk: Buffer) => {
                const message = chunk.toString();
                output.append(message);
                if (report) {
                    // sdkmanager redraws its progress bar with carriage returns, sometimes mid-chunk.
                    const lines = (tail + message).split(/[\r\n]/);
                    tail = (lines.pop() || '').slice(-120);
                    for (const line of [...lines, tail]) {
                        const match = line.match(/\]\s*(\d{1,3})%/);
                        if (!match) continue;
                        const percent = Number(match[1]);
                        if (percent <= lastPercent || percent > 100) continue;
                        lastPercent = percent;
                        report(percent, 'Installing Android SDK packages · ' + percent + '%');
                    }
                }

                transcript = (transcript + message).slice(-65536);
                if (reviewing || !/Accept\?\s*\(y\/N\)\s*:/i.test(transcript)) return;
                reviewing = true;
                transcript = '';
                output.show(true);
                // sdkmanager supplies the actual agreement. Never pipe a blanket yes to it.
                window
                    .showInformationMessage(
                        'Review the license in Android SDK installation output. Do you accept it?',
                        'Accept license',
                        'Decline'
                    )
                    .then((answer) => {
                        declined = answer !== 'Accept license';
                        reviewing = false;
                        if (child.exitCode === null) child.stdin.write(declined ? 'n\n' : 'y\n');
                        if (declined) child.kill();
                    });
            };
            child.stdout.on('data', receive);
            child.stderr.on('data', receive);
        });
    } finally {
        clearTimeout(timer);
        output.dispose();
    }
}

async function setup(context: ExtensionContext): Promise<boolean> {
    if ((workspace as { isTrusted?: boolean }).isTrusted === false) return false;
    const root = join(context.globalStoragePath, 'tools');
    const { api, build, legacy, pinned } = projectNeeds();
    const configured = workspace
        .getConfiguration('android')
        .get<string>('sdkLocation', '')
        .replace(/\$\{(\w+)\}/g, (_: string, name: string) =>
            name === 'HOMEDIR' ? homedir() : process.env[name] || ''
        );
    const managed = join(root, 'sdk');
    const candidates = [
        pinned,
        configured,
        process.env.ANDROID_HOME,
        process.env.ANDROID_SDK_ROOT,
        join(homedir(), 'Android', 'Sdk'),
        join(homedir(), 'Library', 'Android', 'sdk'),
        process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    ];
    const sdk =
        candidates.find((dir) => !!dir && isAbsolute(dir) && !missing(dir, api, build).length) || managed;
    if (pinned && pinned !== sdk) {
        throw new Error(
            'The project pins an incomplete SDK in local.properties. Remove sdk.dir to use automatic setup.'
        );
    }
    const packages = missing(sdk, api, build);
    const java = findJava(root, 17);
    const older = legacy ? findJava(root, 11) : undefined;
    const needed = [!java && 'JDK 17', legacy && !older && 'JDK 11 for Gradle', ...packages].filter(Boolean);
    if (needed.length) {
        const choice = await window.showInformationMessage(
            'Download missing Android tools into VS Code storage? ' + needed.join(', '),
            'Install tools',
            'Later'
        );
        if (choice !== 'Install tools') return false;
        if (packages.length && !(await confirmSdkTerms(context))) return false;
    }
    return window.withProgress(
        { location: ProgressLocation.Notification, title: 'Preparing Android tools' },
        async (progress) => {
            // Allocate a stage only for work this project needs. Leave room for final validation.
            const needLegacy = legacy && !older;
            const cli = join(sdk, 'cmdline-tools', 'latest', 'lib', 'sdkmanager-classpath.jar');
            const needCli = packages.length > 0 && !existsSync(cli);
            const stages = [!java, needLegacy, needCli, packages.length > 0].filter(Boolean).length;
            let completed = 0;
            let stage = 0;
            const report: Report = (percent, message) => {
                const next = Math.max(completed, Math.floor(percent));
                progress.report({ increment: next - completed, message });
                completed = next;
            };
            function nextStage(): Report {
                const index = stage++;
                return (percent, message) => report(2 + (95 * (index + percent / 100)) / stages, message);
            }

            report(2, 'Checking Java and Android SDK');
            const runtime = java || (await installJava(root, 17, nextStage()));
            const gradleJava = needLegacy ? await installJava(root, 11, nextStage()) : older || runtime;
            if (packages.length) {
                const args = await managerArgs(runtime, sdk, sdk, needCli ? nextStage() : undefined);
                const installing = nextStage();
                installing(0, 'Installing ' + packages.join(', '));
                await installPackages(runtime, sdk, packages, args, installing);
                report(98, 'Checking installed Android SDK components');
                const incomplete = missing(sdk, api, build);
                if (incomplete.length) throw new Error('Incomplete Android SDK: ' + incomplete.join(', '));
            }
            current = { java: runtime, gradleJava, sdk };
            report(100, 'Android tools ready');
            return true;
        }
    );
}

export function ensureTools(context: ExtensionContext): Promise<boolean> {
    if (!pending) {
        pending = setup(context)
            .catch((error) => {
                window.showErrorMessage(
                    'Android setup failed: ' + error.message + ' Retry with Android: Manage SDK.'
                );
                return false;
            })
            .finally(() => {
                pending = undefined;
            });
    }
    return pending;
}
