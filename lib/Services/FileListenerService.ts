'use strict';

import { ChildProcess, spawn } from "child_process";
import { workspace } from "vscode";
import { LanguageClient } from "vscode-languageclient";
import { BaseService } from "./BaseService";
import { injectable, singleton } from "tsyringe";
import { ProgressService } from "./ProgressService";
import { GradleService } from "./Tools/GradleService";

export { FileListenerService };

@singleton()
@injectable()
class FileListenerService extends BaseService {
    constructor(private progressManager: ProgressService, private gradleService: GradleService) {
        super();
    }
    private async onXMLChanged(client: LanguageClient) {
        this.progressManager.startProgress(undefined, "all");
        let process: ChildProcess;
        try {
            process = spawn(await this.gradleService.getExecutablePath(), ["--watch-fs", "--parallel", "--build-cache", "assembleRelease"], {
                cwd: workspace.workspaceFolders[0].uri.fsPath,
                shell: true
            });
        }
        catch (e: unknown) {
            if (e instanceof Error) {
                this.progressManager.cancelProgress(e);
            }
            else {
                this.progressManager.cancelProgress("Impossible to execute the gradle daemon.");
                return;
            }
        }
        process.on("exit", async (code: number) => {
            this.onProcessEnded(code, client, "assembleRelease");
        });
        process.on("close", async (code: number) => {
            this.onProcessEnded(code, client, "assembleRelease");
        });
        process.on("error", async () => {
            this.progressManager.cancelProgress("Can't run gradlew assembleRelease");
        });


    }


    private async onGradleConfigChanged(client: LanguageClient) {
        this.progressManager.startProgress(undefined, "all");
        let process: ChildProcess;
        try {
            process = spawn(await this.gradleService.getExecutablePath(), ["--watch-fs", "--parallel", "--build-cache", "dependencies"], {
                cwd: workspace.workspaceFolders[0].uri.fsPath,
                shell: true
            });
        }
        catch (e: unknown) {
            if (e instanceof Error) {
                this.progressManager.cancelProgress(e.message);
            }
            else {
                this.progressManager.cancelProgress("Impossible to execute the gradle daemon.");
                return;
            }
        }
        process.on("exit", async (code: number) => {
            this.onProcessEnded(code, client, "dependencies");
        });
        process.on("close", async (code: number) => {
            this.onProcessEnded(code, client, "dependencies");
        });
        process.on("error", async () => {
            this.progressManager.cancelProgress("Can't run gradlew dependencies");
        });
    }
    private async onProcessEnded(code: Number, client: LanguageClient, taskname: string): Promise<void> {
        if (code == 0) {
            let classpaths = await this.gradleService.getNewClasspath(this.progressManager);
            client.sendRequest("custom/classpathUpdate", classpaths);
        }
        else {
            this.progressManager.cancelProgress("Can't run gradlew " + taskname + ". Process exited with code" + +code);
        }
    }

    public setUpFileListener(client: LanguageClient): void {
        /** Setup file observer for xml ressouerce file */
        let watcherXML = workspace.createFileSystemWatcher("**/res/**/*.xml");
        watcherXML.onDidChange(() => { if (!this.progressManager.workInProgress) { this.onXMLChanged(client) } });
        watcherXML.onDidCreate(() => { if (!this.progressManager.workInProgress) { this.onXMLChanged(client) } });

        /** Setup file observer for gradle build. */
        let watcherGradle = workspace.createFileSystemWatcher("**/build.gradle");
        watcherGradle.onDidChange(() => { if (!this.progressManager.workInProgress) { this.onGradleConfigChanged(client) } });
        watcherGradle.onDidCreate(() => { if (!this.progressManager.workInProgress) { this.onGradleConfigChanged(client) } });
    }

}