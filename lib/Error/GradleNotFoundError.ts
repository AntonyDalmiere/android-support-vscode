import { commands } from "vscode";
import { ClickableOption, FixableError } from "./FixableError";

export { GradleNotFoundError };

class GradleNotFoundError extends FixableError{
    public possibleFix : ClickableOption = [
        {
            name : "Set home path path",
            callback : function(){
                commands.executeCommand("workbench.action.openSettings", "android.gradleHome");
            }
        }
    ];
}