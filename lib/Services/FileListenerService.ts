import { projectFolder } from '../projectFolder';

import { toolEnv } from './Tools/Toolchain';
import { spawn } from 'child_process';
import { workspace } from 'vscode';
import { BaseService } from './BaseService';
import { injectable, singleton } from 'tsyringe';
import { ProgressService } from './ProgressService';
import { GradleService } from './Tools/GradleService';
import { ILanguageClientService } from './ILanguageClientService';

export { FileListenerService };

const GRADLE_GLOB = '**/build.gradle';
const XML_GLOB = '**/res/**/*.xml';

@singleton()
@injectable()
class FileListenerService extends BaseService {
    constructor(
        private progressManager: ProgressService,
        private gradleService: GradleService
    ) {
        super();
    }

    private async refresh(client: ILanguageClientService, task: 'dependencies' | 'processDebugResources') {
        this.progressManager.startProgress(undefined, client);
        try {
            const command = await this.gradleService.getExecutablePath();
            const child = spawn(command, ['--watch-fs', '--parallel', '--build-cache', task], {
                cwd: projectFolder().uri.fsPath,
                env: toolEnv(true),
                shell: process.platform === 'win32',
                stdio: 'ignore',
            });
            const exitCode = await new Promise<number>((resolve, reject) => {
                child.once('error', reject);
                child.once('close', (code) => resolve(code ?? 1));
            });
            await this.onProcessEnded(exitCode, client, task);
        } catch (error) {
            this.progressManager.cancelProgress(error instanceof Error ? error : String(error));
        }
    }
    private async onProcessEnded(
        code: number,
        client: ILanguageClientService,
        taskname: string
    ): Promise<void> {
        if (code == 0) {
            const classpaths = await this.gradleService.getNewClasspath(this.progressManager);
            client.client.sendRequest('custom/classpathUpdate', classpaths);
        } else {
            this.progressManager.cancelProgress(
                "Can't run gradlew " + taskname + '. Process exited with code ' + code
            );
        }
    }

    public setUpFileListener(clients: Array<ILanguageClientService>): void {
        /** Setup file observer for XML resources */
        const watcherXML = workspace.createFileSystemWatcher(XML_GLOB);
        watcherXML.onDidChange(() => {
            if (!this.progressManager.workInProgress) {
                clients.forEach((client) => this.refresh(client, 'processDebugResources'));
            }
        });
        watcherXML.onDidCreate(() => {
            if (!this.progressManager.workInProgress) {
                clients.forEach((client) => this.refresh(client, 'processDebugResources'));
            }
        });

        /** Setup file observer for gradle build. */
        const watcherGradle = workspace.createFileSystemWatcher(GRADLE_GLOB);
        watcherGradle.onDidChange(() => {
            if (!this.progressManager.workInProgress) {
                clients.forEach((client) => this.refresh(client, 'dependencies'));
            }
        });
        watcherGradle.onDidCreate(() => {
            if (!this.progressManager.workInProgress) {
                clients.forEach((client) => this.refresh(client, 'dependencies'));
            }
        });
    }
}
