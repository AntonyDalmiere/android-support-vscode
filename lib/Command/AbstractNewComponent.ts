import { commands, Uri, window, workspace, WorkspaceEdit } from "vscode";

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
            let filename: string | undefined = await window.showInputBox({ prompt: "Create", title: "Filename of the " + this.nameOfComponent, placeHolder: this.sampleFilename });
            if (filename == undefined || filename.length <= 3) {
                return;
            }
            let extension: string = filename.split('.').pop();
            let language: "java" | "kotlin";
            switch (extension) {
                case "java":
                    language = "java";
                    break;
                case "kt":
                case "kts":
                case "ktx":
                    language = "kotlin";
                    break;
                default:
                    let manuallySelectedLanguage: string | undefined = await window.showQuickPick(["java", "kotlin"], { canPickMany: false, title: "Choose the language" });
                    if (manuallySelectedLanguage == undefined) {
                        return;
                    }
                    if (manuallySelectedLanguage != "java" && manuallySelectedLanguage != "kotlin") {
                        window.showWarningMessage("Supported languages are : java and kotlin.");
                        return;
                    }
                    language = manuallySelectedLanguage;
                    break;
            }
            let newFileUri: Uri = Uri.joinPath(folderUri, filename);
            let we = new WorkspaceEdit();
            we.createFile(newFileUri, { overwrite: true });
            await workspace.applyEdit(we);
            await window.showTextDocument(newFileUri);
            await commands.executeCommand("editor.action.insertSnippet", { langId: language, name: this.snippetName });
        };
    }
}
