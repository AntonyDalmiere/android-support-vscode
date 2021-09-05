import { statSync } from "fs";
// import { dirname } from "path";
import { commands, CustomExecution, env, Task, TaskGroup, TaskPanelKind, TaskRevealKind, tasks, Uri, window, workspace } from "vscode";
import { GradleService } from "../GradleService";
import { SimpleExecution } from "./SimpleExecution";


export class BaseTask extends Task {
    public execution: SimpleExecution | CustomExecution;
    // @ts-ignore
    constructor(name: string, execution = new SimpleExecution("exit", ["2"]), protected showMessage: boolean = true) {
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
            clear: true,
            focus: false,
            showReuseMessage: false,
            reveal: TaskRevealKind.Silent,
            panel: TaskPanelKind.Dedicated
        }
        this.runOptions = {
            reevaluateOnRerun: true
        }
    }

    // @ts-ignore
    async init(graldeService: GradleService) {
        //Instance of SimpleExecution
        if ("on" in this.execution) {
            this.execution.on("end", (code) => { this.onTaskFinished(code) });
            this.execution.beforeRun = this.onPreTask;
        }
    };

    public setHideMessage() {
        this.showMessage = false;
    }

    public disablePreTask(){
        if("on" in this.execution){
            this.execution.beforeRun = null;
        }
    }
    protected onPreTask () : Promise<void>{
        return new Promise<void>( (res)=>{
            console.log(this.name + " " + new Date().toLocaleTimeString() );
            res();
        }   );
    }

    public onTaskFinished(exitCode: number | null) {
        if (this.showMessage) {
            if (exitCode === null) {
                window.showInformationMessage(this.name + " finished.");
            }
            else if (exitCode == 0) {
                window.showInformationMessage("Apk generated", "Show").then(
                    async (choice) => {
                        let outApk: Uri = (await this.getOutputApk());
                        switch (choice) {
                            case "Show":
                                if(env.remoteName == "wsl"){
                                    await commands.executeCommand("remote-wsl.revealInExplorer", outApk);
                                }
                                else{
                                    await commands.executeCommand("revealFileInOS", outApk);
                                }
                                break;
                            default:
                                break;

                        }
                    }
                )
            }
            else {
                window.showErrorMessage("Error during task execution.", "Retry").then(
                    (choice) => {
                        if (choice === "Retry") {
                            tasks.executeTask(this);
                        }
                    }
                );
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
            return null;
        }
        apks.sort(compare);
        apks.forEach((uri) => {console.log(uri.toString() + " " + statSync(uri.fsPath).mtime.toLocaleDateString() + " " + statSync(uri.fsPath).mtime.toLocaleTimeString())});
        return apks[0];
    }


}