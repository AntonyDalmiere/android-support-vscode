import * as Path from "path";
import { inject, Lifecycle, registry, singleton } from "tsyringe";
import { ConfigurationChangeEvent, Disposable, ExtensionContext, IndentAction, languages, Position, Range, TextDocument, window, workspace } from 'vscode';
import { LanguageClient, LanguageClientOptions, NotificationType, RevealOutputChannelOn, ServerOptions } from "vscode-languageclient";
import { ProgressService } from "./ProgressService";
import { decoration, loadStyles } from "../textMate";
import { BaseService } from "./BaseService";
import { FileListenerService } from "./FileListenerService";
import { GradleService } from "./Tools/GradleService";
import { LogService } from "./LogService";
import { ILanguageClientService } from "./ILanguageClientService";
import 'source-map-support/register';

export { JavaLanguageClientService };
@registry([
    { token: JavaLanguageClientService, useClass: JavaLanguageClientService, options: { lifecycle: Lifecycle.Singleton } },
    { token: "ILanguageClientService", useToken: JavaLanguageClientService }
])
@singleton()
class JavaLanguageClientService extends BaseService implements ILanguageClientService {
    public name: string = "java";
    private client: LanguageClient;
    private colors = new Map<string, SemanticColors>();
    // private context : ExtensionContext;
    constructor(@inject("context") private context: ExtensionContext, private logService: LogService, private fileListenerService: FileListenerService, private progressController: ProgressService, private gradleService: GradleService) {
        super();
        let clientOptions: LanguageClientOptions = {
            // Register the server for java documents
            documentSelector: [
                { scheme: 'file', language: 'java' },
                // { scheme: 'file', language: 'xml' },
                // { scheme: 'file', pattern: '**/build.gradle' }
            ],
            synchronize: {
                fileEvents: [
                    workspace.createFileSystemWatcher('**/*.java'),
                ]
            },
            //@ts-ignore
            outputChannel: logService.outputChannelJava,
            revealOutputChannelOn: RevealOutputChannelOn.Never // never
        }

        // Start the child java process
        let serverOptions: ServerOptions = {
            command: Path.join(this.launcherPath(context).dirPath, this.launcherPath(context).execPath),
            args: [],
            options: { cwd: this.launcherPath(context).dirPath }
        }

        this.enableJavadocSymbols();
        // Create the language client and start the client.
        this.client = new LanguageClient('java', 'Java Language Server', serverOptions, clientOptions);
    }

    launcherPath(context: ExtensionContext): { dirPath: string; execPath: string; } {
        return {
            dirPath: Path.resolve(context.extensionPath, "dist", "java-language-server", "java-language-server", "dist"),
            execPath: this.platformSpecificLangServer()
        }
    }

    public async launchServer(): Promise<Disposable> {
        let disposable = this.client.start();

        // Push the disposable to the context's subscriptions so that the 
        // client can be deactivated on extension deactivation
        await loadStyles();
        this.applySemanticColors();
        this.client.onReady().then(() => { this.onClientReady() });
        return disposable;
    }

    private async onClientReady(): Promise<void> {
        try {
            this.logService.appendLine("Client ready");
            this.client.onNotification(new NotificationType('java/reportProgress'), () => {
                this.progressController.endProgress(this);
            });
            this.client.onNotification(new NotificationType('java/colors'), (p: SemanticColors) => { this.cacheSemanticColors(p) });
            this.context.subscriptions.push(window.onDidChangeVisibleTextEditors(() => { this.applySemanticColors() }));
            this.context.subscriptions.push(workspace.onDidCloseTextDocument((p) => { this.forgetSemanticColors(p) }));
            this.context.subscriptions.push(workspace.onDidChangeConfiguration((p) => { this.onChangeConfiguration(p) }))
            this.fileListenerService.setUpFileListener(this.client);
            this.progressController.startProgress();
            this.client.sendRequest("custom/classpathUpdate", await this.gradleService.getNewClasspath(this.progressController));

        }
        catch (e: unknown) {
            if (e instanceof Error) {
                this.logService.error(e);
            }
            else {
                throw e;
            }
        }
    }

    // Apply semantic colors using custom notification
    private asRange(r: RangeLike): Range {
        return new Range(this.asPosition(r.start), this.asPosition(r.end));
    }
    private asPosition(p: PositionLike) {
        return new Position(p.line, p.character);
    }
    private statics = window.createTextEditorDecorationType({
        fontStyle: 'italic'
    });
    private cacheSemanticColors(event: SemanticColors) {
        this.colors.set(event.uri, event);
        this.applySemanticColors();
    }
    private applySemanticColors() {
        for (const editor of window.visibleTextEditors) {
            if (editor.document.languageId != 'java') continue;
            const c = this.colors.get(editor.document.uri.toString());
            if (c == null) {
                console.warn('No semantic colors for ' + editor.document.uri)
                continue;
            }
            function decorate(scope: string, ranges: RangeLike[]) {
                const d = decoration(scope);
                if (d == null) {
                    console.warn(scope + ' is not defined in the current theme');
                    return;
                }
                editor.setDecorations(d, (ranges.map((r) => { return this.asRange(r) }) as Range[]));
            }
            decorate('variable', c.fields);
            editor.setDecorations(this.statics, c.statics.map((r) => { return this.asRange(r) }));
        }
    }
    private forgetSemanticColors(doc: TextDocument) {
        this.colors.delete(doc.uri.toString());
    }
    // Load active color theme
    private async onChangeConfiguration(event: ConfigurationChangeEvent) {
        let colorizationNeedsReload: boolean = event.affectsConfiguration('workbench.colorTheme')
            || event.affectsConfiguration('editor.tokenColorCustomizations')
        if (colorizationNeedsReload) {
            await loadStyles()
            this.applySemanticColors()
        }
    }


    private platformSpecificLangServer(): string {
        switch (process.platform) {
            case 'win32':
                return 'lang_server_windows.sh';

            case 'darwin':
                return 'lang_server_mac.sh';

            case 'linux':
                return 'lang_server_linux.sh';
        }

        throw `unsupported platform: ${process.platform}`;
    }


    private enableJavadocSymbols(): void {
        // Let's enable Javadoc symbols autocompletion, shamelessly copied from MIT licensed code at
        // https://github.com/Microsoft/vscode/blob/9d611d4dfd5a4a101b5201b8c9e21af97f06e7a7/extensions/typescript/src/typescriptMain.ts#L186
        languages.setLanguageConfiguration('java', {
            indentationRules: {
                // ^(.*\*/)?\s*\}.*$
                decreaseIndentPattern: /^(.*\*\/)?\s*\}.*$/,
                // ^.*\{[^}"']*$
                increaseIndentPattern: /^.*\{[^}"']*$/
            },
            wordPattern: /(-?\d*\.\d\w*)|([^\`\~\!\@\#\%\^\&\*\(\)\-\=\+\[\{\]\}\\\|\;\:\'\"\,\.\<\>\/\?\s]+)/g,
            onEnterRules: [
                {
                    // e.g. /** | */
                    beforeText: /^\s*\/\*\*(?!\/)([^\*]|\*(?!\/))*$/,
                    afterText: /^\s*\*\/$/,
                    action: { indentAction: IndentAction.IndentOutdent, appendText: ' * ' }
                },
                {
                    // e.g. /** ...|
                    beforeText: /^\s*\/\*\*(?!\/)([^\*]|\*(?!\/))*$/,
                    action: { indentAction: IndentAction.None, appendText: ' * ' }
                },
                {
                    // e.g.  * ...|
                    beforeText: /^(\t|(\ \ ))*\ \*(\ ([^\*]|\*(?!\/))*)?$/,
                    action: { indentAction: IndentAction.None, appendText: '* ' }
                },
                {
                    // e.g.  */|
                    beforeText: /^(\t|(\ \ ))*\ \*\/\s*$/,
                    action: { indentAction: IndentAction.None, removeText: 1 }
                },
                {
                    // e.g.  *-----*/|
                    beforeText: /^(\t|(\ \ ))*\ \*[^/]*\*\/\s*$/,
                    action: { indentAction: IndentAction.None, removeText: 1 }
                }
            ]
        });
    }
}

interface SemanticColors {
    uri: string;
    fields: RangeLike[];
    statics: RangeLike[];
}

interface RangeLike {
    start: PositionLike;
    end: PositionLike;
}

interface PositionLike {
    line: number;
    character: number;
}
