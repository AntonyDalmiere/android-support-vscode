import { projectFolder } from '../../projectFolder';

import { createHash } from 'crypto';
import { existsSync, promises as fs } from 'fs';
import { glob } from 'glob';
import { homedir } from 'os';
import Path from 'path';
import { platform } from 'process';
import { container, singleton } from 'tsyringe';
import { ExtensionContext, workspace } from 'vscode';
import { RjarError } from '../../Error/RjarError';
import { IToolService } from './IToolService';
import { ProgressService } from '../ProgressService';
import { env as interpolateEnvVar } from 'string-env-interpolation';
import { GradleNotFoundError } from '../../Error/GradleNotFoundError';
import { AndroidJarSDKService } from './AndroidJarSDKService';

export { GradleService };

@singleton()
class GradleService extends IToolService {
    public toolName: string = 'gradle';

    public async getExecutablePath(): Promise<string> {
        let gradleString: string;
        switch (platform) {
            case 'win32':
                gradleString = 'gradlew.bat';
                break;
            default:
                gradleString = 'gradlew';
                break;
        }
        try {
            const resultat: string | undefined = (await workspace.findFiles(gradleString)).map(
                (u) => u.fsPath
            )[0];
            if (resultat == undefined) {
                throw new Error();
            }
            return resultat;
        } catch (e) {
            throw new Error("Can't find gradle wrapper in workspace root.");
        }
    }

    /**
     * Get the list of all jars needed for the compilation.
     * @returns List of classpath of all jar needed to compilation.
     */
    public async getNewClasspath(progressManager: ProgressService): Promise<Array<string>> {
        const androidJarSDKService = container.resolve(AndroidJarSDKService);
        /* Find android.jar location. */
        const p1 = androidJarSDKService.getExecutablePath();

        const p2 = new Promise<string[]>((res, rej) => {
            /* Find the gradle home. */
            const gradlehome = Path.join(this.getGradlePath(), 'caches');
            if (!existsSync(gradlehome)) {
                return rej(new GradleNotFoundError(`Can't locate gradle at ${gradlehome}`));
            }

            // Find dependencies in the same cache used by the wrapper.
            glob(
                '/**/*.jar',
                {
                    cwd: gradlehome,
                    absolute: true,
                    root: gradlehome,
                },
                (err: Error | null, matches: string[]) => {
                    if (err != undefined || matches.length == 0) {
                        return rej(`Can't locate any .jar in gradle at ${gradlehome}.`);
                    }
                    res(matches);
                }
            );
        });

        const p3 = new Promise<string[]>((res, rej) => {
            // Locate the resource classes generated for the project.
            glob(
                '/**/R.jar',
                {
                    cwd: projectFolder().uri.fsPath,
                    absolute: true,
                    root: projectFolder().uri.fsPath,
                },
                (err: Error | null, matches: string[]) => {
                    if (err != undefined || matches.length == 0) {
                        return rej(new RjarError("Can't locate R.jar in your project."));
                    }
                    res(matches);
                }
            );
        });
        try {
            const [androidJar, dependencies, resources] = await Promise.all([p1, p2, p3]);
            const jars = await Promise.all(resources.map((file) => this.resourceJar(file)));
            return [androidJar, ...dependencies, ...jars];
        } catch (e) {
            progressManager.cancelProgress(e instanceof Error ? e : String(e));
            return ['FAIL'];
        }
    }

    private readonly snapshots = new Map<string, Promise<string>>();
    private cacheReady?: Promise<string>;

    // Windows prevents Gradle from replacing R.jar while a JVM has it open.
    // Both language servers can share one immutable copy of each resource version.
    private async resourceJar(file: string): Promise<string> {
        if (platform !== 'win32') return file;
        const bytes = await fs.readFile(file);
        const version = createHash('sha256').update(bytes).digest('hex');
        const existing = this.snapshots.get(version);
        if (existing) return existing;

        this.cacheReady ??= this.prepareCache();
        const snapshot = this.cacheReady.then(async (root) => {
            const dir = await fs.mkdtemp(Path.join(root, 'snapshot-'));
            const target = Path.join(dir, 'R.jar');
            await fs.writeFile(target, bytes);
            return target;
        });
        this.snapshots.set(version, snapshot);
        try {
            return await snapshot;
        } catch (error) {
            this.snapshots.delete(version);
            throw error;
        }
    }

    private async prepareCache(): Promise<string> {
        const storage = container.resolve<ExtensionContext>('context').storageUri;
        if (!storage) throw new Error('Resource classes require an open workspace.');
        const root = Path.join(storage.fsPath, 'resource-jars');
        await fs.mkdir(root, { recursive: true });
        // Clear only our own snapshots left by previous sessions.
        for (const name of await fs.readdir(root)) {
            if (!/^snapshot-[a-zA-Z0-9]{6}$/.test(name)) continue;
            const dir = Path.join(root, name);
            await fs.unlink(Path.join(dir, 'R.jar')).catch(() => undefined);
            await fs.rmdir(dir).catch(() => undefined);
        }
        return root;
    }

    private getGradlePath(): string {
        // The manifest default must not mask GRADLE_USER_HOME on a fresh install.
        const config = workspace.getConfiguration('android', projectFolder().uri);
        const setting = config.inspect<string>('gradleHome');
        const override = setting?.workspaceFolderValue ?? setting?.workspaceValue ?? setting?.globalValue;
        if (override) return interpolateEnvVar(override, { ...process.env, HOMEDIR: homedir() });
        return process.env.GRADLE_USER_HOME || Path.join(homedir(), '.gradle');
    }
}
