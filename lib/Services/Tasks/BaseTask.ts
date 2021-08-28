import { statSync } from "fs";
import { CustomExecution, Task, TaskGroup, TaskRevealKind, Uri, window, workspace } from "vscode";
import { GradleService } from "../GradleService";
import { SimpleExecution } from "./SimpleExecution";


export class BaseTask extends Task {

    public execution : SimpleExecution | CustomExecution;
        // @ts-ignore
    constructor(name: string, execution = new SimpleExecution("exit", ["2"]), private showMessage : boolean = true) {
        super({
            "type": "android",
            "name": name
        },
            workspace.workspaceFolders[0],
            name,
            "Gradle",
            execution,
            []);
            this.group = TaskGroup.Build;
            this.presentationOptions = {
                clear : true,
                focus : false,
                showReuseMessage : false,
                reveal : TaskRevealKind.Silent
            }
    }

    // @ts-ignore
    async init(graldeService: GradleService) {
        if ("promiseEnd" in this.execution)
        {
            this.execution.promiseEnd.then((code : number) => {this.onTaskFinished(code)});
        }
    };

    public setHideMessage(){
        this.showMessage = false;
    }

    public onTaskFinished(exitCode: number | null) {
        if(this.showMessage){
            if(exitCode === null){
                window.showInformationMessage(this.name + " finished");
            }
            else if (exitCode == 0) {
                window.showInformationMessage("Operation success.");
            }
            else {
                window.showErrorMessage("Error during task execution.");
            }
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