import { homedir } from "os";
import { workspace } from "vscode";
import { IToolService } from "./IToolService";
import { env as interpolateEnvVar } from "string-env-interpolation";
import { singleton } from "tsyringe";

export { AndroidSDKService };

@singleton()
class AndroidSDKService extends IToolService {
    toolName: "androidsdk";
    getExecutablePath(): string {
        let variableDict = process.env;
        variableDict["HOMEDIR"] = homedir();
        let emplacement = interpolateEnvVar(workspace.getConfiguration("android").get("sdkLocation"), variableDict);
        if (emplacement == undefined || emplacement == "") {
            throw new Error("Android SDK not found.");
        }
        return emplacement;
    }

}