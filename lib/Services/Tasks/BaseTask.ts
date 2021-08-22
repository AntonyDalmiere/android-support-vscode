import { CustomExecution, ShellExecution, Task, window, workspace } from "vscode";
import { GradleService } from "../GradleService";


export class BaseTask extends Task {
    
    constructor(name: string, execution: CustomExecution = new ShellExecution("exit",["2"])) {
        super({
            "type": "android",
            "name" : name
        },
            workspace.workspaceFolders[0],
            name,
            "Gradle",
            execution,
            []);
    }

    // @ts-ignore
    async init(graldeService : GradleService){
    };

    public onTaskFinished(exitCode: number) {
        if (exitCode == 0) {
            window.showInformationMessage("Operation success.");
        }
        else {
            window.showErrorMessage("Error during task execution.");
        }
    }
}