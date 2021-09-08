import { resolve } from "path";
import { inject, singleton } from "tsyringe";
import { Disposable, ExtensionContext, workspace } from "vscode";
import { LanguageClient, LanguageClientOptions, RevealOutputChannelOn, ServerOptions } from "vscode-languageclient";
import { BaseService } from "./BaseService";
import { FileListenerService } from "./FileListenerService";
import { ILanguageClientService } from "./ILanguageClientService";
import { LogService } from "./LogService";
import { ProgressService } from "./ProgressService";
import { GradleService } from "./Tools/GradleService";

export { KotlinLanguageClientService };

@singleton()
class KotlinLanguageClientService extends BaseService implements ILanguageClientService {
    private client: LanguageClient;
    // @ts-ignore
    constructor(@inject("context") private context: ExtensionContext, private logService: LogService, private fileListenerService: FileListenerService, private progressController: ProgressService, private gradleService: GradleService) {
        super();
        let startScriptPath = resolve(context.extensionPath, "kotlin-server", "bin", this.getExecName());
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
            outputChannel: logService.outputChannel,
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

    public async launchServer(): Promise<Disposable> {
        let disposable = this.client.start();
        this.client.onReady().then(() => { this.onClientReady() });
        return disposable;
    }

    private async onClientReady(): Promise<void> {
    }

    private getExecName(): string {
        switch (process.platform) {
            case 'win32':
                return "kotlin-language-server.bat";
            default:
                return "kotlin-language-server";
        }
    }
}