import { statSync } from "fs";
import { CustomExecution, ShellExecution, Task, Uri, window, workspace } from "vscode";
import { GradleService } from "../GradleService";


export class BaseTask extends Task {

    constructor(name: string, execution: CustomExecution = new ShellExecution("exit", ["2"])) {
        super({
            "type": "android",
            "name": name
        },
            workspace.workspaceFolders[0],
            name,
            "Gradle",
            execution,
            []);
    }

    // @ts-ignore
    async init(graldeService: GradleService) {
    };

    public onTaskFinished(exitCode: number) {
        if (exitCode == 0) {
            window.showInformationMessage("Operation success.");
        }
        else {
            window.showErrorMessage("Error during task execution.");
        }
    }
    protected async getOutputApk(): Promise<Uri> {
        function compare(a: Uri, b: Uri) {
            let ad = statSync(a.fsPath).mtime;
            let bd = statSync(b.fsPath).mtime;
            return ad.getTime() - bd.getTime();
        }
        let apks: Uri[] = await workspace.findFiles("**/build/outputs/apk/**/*.apk", '/node_modules/', 6);
        if (apks.length == 0) {
            throw new Error("Can't find output apk.");
        }
        apks.sort(compare);
        return apks[0];
    }
}