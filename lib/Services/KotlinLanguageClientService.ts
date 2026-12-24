import { toolEnv } from './Tools/Toolchain';
import { join, resolve as path_resolve } from 'path';
import { inject, injectable, Lifecycle, registry, singleton } from 'tsyringe';
import { Disposable, ExtensionContext, workspace } from 'vscode';
import {
    LanguageClient,
    LanguageClientOptions,
    RevealOutputChannelOn,
    ServerOptions,
} from 'vscode-languageclient';
import { ILanguageClientService } from './ILanguageClientService';
import { LogService } from './LogService';

export { KotlinLanguageClientService };

@registry([
    {
        token: KotlinLanguageClientService,
        useClass: KotlinLanguageClientService,
        options: { lifecycle: Lifecycle.Singleton },
    },
    { token: 'ILanguageClientService', useToken: KotlinLanguageClientService },
])
@singleton()
@injectable()
class KotlinLanguageClientService extends ILanguageClientService {
    public name: string = 'kotlin';
    public client: LanguageClient;

    constructor(@inject('context') context: ExtensionContext, logService: LogService) {
        super();
        const launcher = this.launcherPath(context);
        const clientOptions: LanguageClientOptions = {
            documentSelector: [{ language: 'kotlin', scheme: 'file' }],
            synchronize: {
                fileEvents: [
                    workspace.createFileSystemWatcher('**/*.kt'),
                    workspace.createFileSystemWatcher('**/*.kts'),
                ],
            },

            outputChannel: logService.outputChannelKotlin,
            revealOutputChannelOn: RevealOutputChannelOn.Never,
        };
        const serverOptions: ServerOptions = {
            command: launcher.execPath,
            args: [
                '-DkotlinLanguageServer.version=1.2.0',
                '-classpath',
                join(launcher.dirPath, 'lib', '*'),
                'org.javacs.kt.MainKt',
            ],
            options: {
                env: toolEnv(),
                cwd: workspace.workspaceFolders?.[0]?.uri?.fsPath,
            },
        };

        this.client = new LanguageClient('kotlin', 'Kotlin Language Server', serverOptions, clientOptions);
    }

    launcherPath(context: ExtensionContext): { dirPath: string; execPath: string } {
        return {
            dirPath: path_resolve(
                context.extensionPath,
                'dist',
                'kotlin-language-server',
                'kotlin-language-server',
                'server',
                'build',
                'install',
                'server'
            ),
            execPath: join(toolEnv().JAVA_HOME!, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'),
        };
    }

    public async launchServer(): Promise<Disposable> {
        const disposable = this.client.start();
        this.client.onReady().then(() => {
            this.onClientReady();
        });

        return disposable;
    }

    protected async onClientReady(): Promise<void> {
        try {
            super.onClientReady();
        } catch (e) {
            console.error(e);
        }
    }
}
