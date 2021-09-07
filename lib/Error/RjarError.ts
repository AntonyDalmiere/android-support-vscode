import { container } from "tsyringe";
import { tasks } from "vscode";
import { GenerateDebugApkTask } from "../Tasks/generateDebugApk";
import { ClickableOption, FixableError } from "./FixableError";

export { RjarError };

class RjarError extends FixableError {
    public possibleFix: ClickableOption = [
        {
            name: "Rebuild project",
            callback: function () {
                container.resolve<Promise<GenerateDebugApkTask>>("GenerateDebugApkTask")
                    .then(function (generateDebugApkTask) {
                        generateDebugApkTask.showMessage = false;
                        generateDebugApkTask.disablePreTask();
                        tasks.executeTask(generateDebugApkTask);
                    })
            }
        }
    ];
}