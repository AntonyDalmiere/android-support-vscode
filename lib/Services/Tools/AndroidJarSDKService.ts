import { homedir } from "os";
import { workspace } from "vscode";
import { IToolService } from "./IToolService";
import { env as interpolateEnvVar } from "string-env-interpolation";
import glob = require("glob");
import { singleton } from "tsyringe";

export { AndroidJarSDKService };

@singleton()
class AndroidJarSDKService extends IToolService {
    toolName: string = "android SDK";
    getExecutablePath(): Promise<string> {
        let variableDict = process.env;
        variableDict["HOMEDIR"] = homedir();
        let emplacement = interpolateEnvVar(workspace.getConfiguration("android").get("sdkLocation"), variableDict);
        if (emplacement == undefined || emplacement == "") {
            throw new Error("Android SDK not found.");
        }
        return new Promise<string>((res, rej) => {
            glob("/**/android.jar", {
                cwd: emplacement,
                absolute: true,
                root: emplacement
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej("Android.jar not found.");
                }
                /* Add each android.jar in classpath. */
                res(matches[0]);
            });
        })

    }

}