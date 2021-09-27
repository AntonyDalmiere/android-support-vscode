import { spawnSync } from "child_process";
import { join, resolve as path_resolve } from "path";
import { inject, injectable, Lifecycle, registry, singleton } from "tsyringe";
import { Disposable, ExtensionContext, workspace } from "vscode";
import { LanguageClient, LanguageClientOptions, RevealOutputChannelOn, ServerOptions } from "vscode-languageclient";
import { ILanguageClientService } from "./ILanguageClientService";
import { LogService } from "./LogService";

export { KotlinLanguageClientService };

@registry([
    { token: KotlinLanguageClientService, useClass: KotlinLanguageClientService, options: { lifecycle: Lifecycle.Singleton } },
    { token: "ILanguageClientService", useToken: KotlinLanguageClientService }
])
@singleton()
@injectable()
class KotlinLanguageClientService extends ILanguageClientService {
    public name: string = "kotlin";
    public client: LanguageClient;
    // @ts-ignore
    constructor(@inject("context") private context: ExtensionContext, private logService: LogService) {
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

    protected async onClientReady(): Promise<void> {
        try {
            super.onClientReady();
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