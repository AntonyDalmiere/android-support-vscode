import { toolEnv } from './Tools/Toolchain';
import Path from 'path';
import 'source-map-support/register';
import { inject, injectable, Lifecycle, registry, singleton } from 'tsyringe';
import {
    ConfigurationChangeEvent,
    Disposable,
    ExtensionContext,
    IndentAction,
    languages,
    Position,
    Range,
    TextDocument,
    window,
    workspace,
} from 'vscode';
import {
    LanguageClient,
    LanguageClientOptions,
    NotificationType,
    RevealOutputChannelOn,
    ServerOptions,
} from 'vscode-languageclient';
import { decoration, loadStyles } from '../textMate';
import { ILanguageClientService } from './ILanguageClientService';
import { LogService } from './LogService';

export { JavaLanguageClientService };
@registry([
    {
        token: JavaLanguageClientService,
        useClass: JavaLanguageClientService,
        options: { lifecycle: Lifecycle.Singleton },
    },
    { token: 'ILanguageClientService', useToken: JavaLanguageClientService },
])
@singleton()
@injectable()
class JavaLanguageClientService extends ILanguageClientService {
    public name: string = 'java';
    public client: LanguageClient;
    private colors = new Map<string, SemanticColors>();

    constructor(
        @inject('context') private context: ExtensionContext,
        private logService: LogService
    ) {
        super();
        const clientOptions: LanguageClientOptions = {
            // Register the server for java documents
            documentSelector: [
                { scheme: 'file', language: 'java' },
                // { scheme: 'file', language: 'xml' },
                // { scheme: 'file', pattern: '**/build.gradle' }
            ],
            synchronize: {
                fileEvents: [workspace.createFileSystemWatcher('**/*.java')],
            },

            outputChannel: logService.outputChannelJava,
            revealOutputChannelOn: RevealOutputChannelOn.Never, // never
        };

        // Start the child java process
        const launcher = this.launcherPath(context);
        const exports = ['api', 'code', 'comp', 'main', 'tree', 'model', 'util'].map(
            (name) => '--add-exports=jdk.compiler/com.sun.tools.javac.' + name + '=ALL-UNNAMED'
        );
        const serverOptions: ServerOptions = {
            command: launcher.execPath,
            args: [
                ...exports,
                '--add-opens=jdk.compiler/com.sun.tools.javac.api=ALL-UNNAMED',
                '-classpath',
                Path.join(launcher.dirPath, 'classpath', '*'),
                'org.javacs.Main',
            ],
            options: { cwd: launcher.dirPath, env: toolEnv() },
        };

        this.enableJavadocSymbols();
        // Create the language client and start the client.
        this.client = new LanguageClient('java', 'Java Language Server', serverOptions, clientOptions);
    }

    launcherPath(context: ExtensionContext): { dirPath: string; execPath: string } {
        return {
            dirPath: Path.resolve(
                context.extensionPath,
                'dist',
                'java-language-server',
                'java-language-server',
                'dist'
            ),
            execPath: Path.join(
                toolEnv().JAVA_HOME!,
                'bin',
                process.platform === 'win32' ? 'java.exe' : 'java'
            ),
        };
    }

    public async launchServer(): Promise<Disposable> {
        const disposable = this.client.start();

        // Push the disposable to the context's subscriptions so that the
        // client can be deactivated on extension deactivation
        await loadStyles();
        this.applySemanticColors();
        this.client.onReady().then(() => {
            this.onClientReady();
        });
        return disposable;
    }

    protected async onClientReady(): Promise<void> {
        try {
            this.logService.appendLine('Client ready');
            this.client.onNotification(new NotificationType('java/colors'), (p: SemanticColors) => {
                this.cacheSemanticColors(p);
            });
            this.context.subscriptions.push(
                window.onDidChangeVisibleTextEditors(() => {
                    this.applySemanticColors();
                })
            );
            this.context.subscriptions.push(
                workspace.onDidCloseTextDocument((p) => {
                    this.forgetSemanticColors(p);
                })
            );
            this.context.subscriptions.push(
                workspace.onDidChangeConfiguration((p) => {
                    this.onChangeConfiguration(p);
                })
            );
            super.onClientReady();
        } catch (e: unknown) {
            if (e instanceof Error) {
                this.logService.error(e);
            } else {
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
        fontStyle: 'italic',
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
                console.warn('No semantic colors for ' + editor.document.uri);
                continue;
            }
            const decorate = (scope: string, ranges: RangeLike[]) => {
                const d = decoration(scope);
                if (d == null) {
                    console.warn(scope + ' is not defined in the current theme');
                    return;
                }
                editor.setDecorations(
                    d,
                    ranges.map((r) => this.asRange(r))
                );
            };
            decorate('variable', c.fields);
            editor.setDecorations(
                this.statics,
                c.statics.map((r) => {
                    return this.asRange(r);
                })
            );
        }
    }
    private forgetSemanticColors(doc: TextDocument) {
        this.colors.delete(doc.uri.toString());
    }
    // Load active color theme
    private async onChangeConfiguration(event: ConfigurationChangeEvent) {
        const colorizationNeedsReload: boolean =
            event.affectsConfiguration('workbench.colorTheme') ||
            event.affectsConfiguration('editor.tokenColorCustomizations');
        if (colorizationNeedsReload) {
            await loadStyles();
            this.applySemanticColors();
        }
    }

    private enableJavadocSymbols(): void {
        // Let's enable Javadoc symbols autocompletion, shamelessly copied from MIT licensed code at
        // https://github.com/Microsoft/vscode/blob/9d611d4dfd5a4a101b5201b8c9e21af97f06e7a7/extensions/typescript/src/typescriptMain.ts#L186
        languages.setLanguageConfiguration('java', {
            indentationRules: {
                // ^(.*\*/)?\s*\}.*$
                decreaseIndentPattern: /^(.*\*\/)?\s*\}.*$/,
                // ^.*\{[^}"']*$
                increaseIndentPattern: /^.*\{[^}"']*$/,
            },
            wordPattern:
                /(-?\d*\.\d\w*)|([^\`\~\!\@\#\%\^\&\*\(\)\-\=\+\[\{\]\}\\\|\;\:\'\"\,\.\<\>\/\?\s]+)/g,
            onEnterRules: [
                {
                    // e.g. /** | */
                    beforeText: /^\s*\/\*\*(?!\/)([^\*]|\*(?!\/))*$/,
                    afterText: /^\s*\*\/$/,
                    action: { indentAction: IndentAction.IndentOutdent, appendText: ' * ' },
                },
                {
                    // e.g. /** ...|
                    beforeText: /^\s*\/\*\*(?!\/)([^\*]|\*(?!\/))*$/,
                    action: { indentAction: IndentAction.None, appendText: ' * ' },
                },
                {
                    // e.g.  * ...|
                    beforeText: /^(\t|(\ \ ))*\ \*(\ ([^\*]|\*(?!\/))*)?$/,
                    action: { indentAction: IndentAction.None, appendText: '* ' },
                },
                {
                    // e.g.  */|
                    beforeText: /^(\t|(\ \ ))*\ \*\/\s*$/,
                    action: { indentAction: IndentAction.None, removeText: 1 },
                },
                {
                    // e.g.  *-----*/|
                    beforeText: /^(\t|(\ \ ))*\ \*[^/]*\*\/\s*$/,
                    action: { indentAction: IndentAction.None, removeText: 1 },
                },
            ],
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
