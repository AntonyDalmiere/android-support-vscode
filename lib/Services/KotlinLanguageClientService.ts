import { spawnSync } from "child_process";
import { resolve as path_resolve, join } from "path";
import { inject, Lifecycle, registry, singleton } from "tsyringe";
import { Disposable, ExtensionContext, workspace } from "vscode";
import { LanguageClient, LanguageClientOptions, NotificationType, RevealOutputChannelOn, ServerOptions } from "vscode-languageclient";
import { BaseService } from "./BaseService";
import { FileListenerService } from "./FileListenerService";
import { ILanguageClientService } from "./ILanguageClientService";
import { LogService } from "./LogService";
import { ProgressService } from "./ProgressService";
import { GradleService } from "./Tools/GradleService";

export { KotlinLanguageClientService };

@registry([
    { token: KotlinLanguageClientService, useClass: KotlinLanguageClientService, options: { lifecycle: Lifecycle.Singleton } },
    { token: "ILanguageClientService", useToken: KotlinLanguageClientService }
])
@singleton()
class KotlinLanguageClientService extends BaseService implements ILanguageClientService {
    public name: string = "kotlin";
    private client: LanguageClient;
    // @ts-ignore
    constructor(@inject("context") private context: ExtensionContext, private logService: LogService, private fileListenerService: FileListenerService, private progressController: ProgressService, private gradleService: GradleService) {
        super();
        let startScriptPath = join(this.launcherPath(context).dirPath, this.launcherPath(context).execPath);
        if (this.isOSUnixoid()) {
            try {
                spawnSync("chmod", ["+x", startScriptPath]);
            }
            catch (e: unknown) {
                logService.error((e as Error));
            }
        }
        let clientOptions: LanguageClientOptions = {
            documentSelector: [
                { language: 'kotlin', scheme: 'file' }
            ],
            synchronize: {
                fileEvents: [
                    workspace.createFileSystemWatcher('**/*.kt'),
                    workspace.createFileSystemWatcher('**/*.kts')
                ]
            },
            //@ts-ignore
            outputChannel: logService.outputChannelKotlin,
            revealOutputChannelOn: RevealOutputChannelOn.Never
        };
        let serverOptions: ServerOptions = {
            command: startScriptPath,
            args: [],
            options: {
                cwd: workspace.workspaceFolders?.[0]?.uri?.fsPath
            }
        };

        this.client = new LanguageClient('kotlin', 'Kotlin Language Server', serverOptions, clientOptions);
    }

    launcherPath(context: ExtensionContext): { dirPath: string; execPath: string; } {
        return {
            dirPath: path_resolve(context.extensionPath, "dist", "kotlin-language-server", "kotlin-language-server", "server", "build", "install", "server", "bin"),
            execPath: this.getExecName()
        }
    }

    public async launchServer(): Promise<Disposable> {
        let disposable = this.client.start();
        this.client.onReady().then(() => { this.onClientReady() });

        return disposable;
    }

    private async onClientReady(): Promise<void> {
        try {
            this.client.onNotification(new NotificationType('kotlin/reportProgress'), () => {
                this.progressController.endProgress(this);
            });
            this.client.sendRequest("kotlin/getNewClasspath", JSON.stringify(await this.gradleService.getNewClasspath(this.progressController)))
        }
        catch (e) {
            console.error(e);
        }
    }

    private getExecName(): string {
        if (this.isOSUnixoid()) {
            return "kotlin-language-server";
        }
        else {
            return "kotlin-language-server.bat";
        }
    }

    private isOSUnixoid(): boolean {
        let platform = process.platform;
        return platform === "linux"
            || platform === "darwin"
            || platform === "freebsd"
            || platform === "openbsd";
    }
}