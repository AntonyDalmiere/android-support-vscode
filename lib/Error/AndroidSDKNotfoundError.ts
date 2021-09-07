import { commands } from "vscode";
import { ClickableOption, FixableError } from "./FixableError";

export { AndroidSDKNotfoundError };

class AndroidSDKNotfoundError extends FixableError {
    public possibleFix: ClickableOption = [
        {
            name: "Set android SDK path",
            callback: function () {
                commands.executeCommand("workbench.action.openSettings", "android.sdkLocation");
            }
        }
    ];
}