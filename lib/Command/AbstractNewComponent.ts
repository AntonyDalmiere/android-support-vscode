import { commands, Position, Selection, Uri, window, workspace, WorkspaceEdit } from 'vscode';

type commandFunction = (_: Uri) => Promise<void>;

export { AbstractNewComponent };
abstract class AbstractNewComponent {
    abstract nameOfComponent: string;
    abstract sampleFilename: string;
    abstract snippetName: string;

    public getCommandFunction(): commandFunction {
        return async (folderUri: Uri) => {
            if (folderUri == null) {
                return;
            }
            const filename: string | undefined = await window.showInputBox({
                prompt: 'Create',
                title: 'Filename of the ' + this.nameOfComponent,
                placeHolder: this.sampleFilename,
            });
            if (filename == undefined || filename.length <= 3) {
                return;
            }
            const extension: string = filename.split('.').pop() ?? '';
            let language: 'java' | 'kotlin';
            switch (extension) {
                case 'java':
                    language = 'java';
                    break;
                case 'kt':
                case 'kts':
                case 'ktx':
                    language = 'kotlin';
                    break;
                default:
                    const manuallySelectedLanguage: string | undefined = await window.showQuickPick(
                        ['java', 'kotlin'],
                        { canPickMany: false, title: 'Choose the language' }
                    );
                    if (manuallySelectedLanguage == undefined) {
                        return;
                    }
                    if (manuallySelectedLanguage != 'java' && manuallySelectedLanguage != 'kotlin') {
                        window.showWarningMessage('Supported languages are : java and kotlin.');
                        return;
                    }
                    language = manuallySelectedLanguage;
                    break;
            }
            const newFileUri: Uri = Uri.joinPath(folderUri, filename);
            if (workspace.textDocuments.some((doc) => doc.uri.toString() === newFileUri.toString())) {
                window.showWarningMessage('A file named ' + filename + ' is already open.');
                return;
            }
            const we = new WorkspaceEdit();
            we.createFile(newFileUri, { overwrite: false, ignoreIfExists: false });
            // File creation must be exclusive. Never insert a snippet into an existing editor.
            if (!(await workspace.applyEdit(we))) {
                window.showWarningMessage(
                    'Could not create ' + filename + '. Check whether the file already exists.'
                );
                return;
            }
            const editor = await window.showTextDocument(newFileUri);
            const match = folderUri.path.match(/\/src\/[^/]+\/(?:java|kotlin)\/(.+?)\/?$/);
            if (match) {
                const packageName = match[1].replace(/\//g, '.');
                const declaration = 'package ' + packageName + (language === 'java' ? ';' : '') + '\n\n';
                if (!(await editor.edit((edit) => edit.insert(new Position(0, 0), declaration)))) return;
                editor.selection = new Selection(2, 0, 2, 0);
            }
            await commands.executeCommand('editor.action.insertSnippet', {
                langId: language,
                name: this.snippetName,
            });
        };
    }
}
