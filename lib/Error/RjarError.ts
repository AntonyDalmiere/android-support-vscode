import { container } from "tsyringe";
import { tasks } from "vscode";
import { GenerateDebugApkTask } from "../Services/Tasks/generateDebugApk";
import { ClickableOption, GradleError } from "./GradleError";

export {RjarError};

class RjarError extends GradleError{
    public possibleFix : ClickableOption = [
        {
            name : "Rebuild project",
            callback : function(){
                container.resolve<Promise<GenerateDebugApkTask>>("GenerateDebugApkTask")
                .then(function(generateDebugApkTask){
                    generateDebugApkTask.showMessage = false;
                    generateDebugApkTask.disablePreTask();
                    tasks.executeTask(generateDebugApkTask);
                })
            }
        }
    ];
}