'use strict';

import { existsSync } from "fs";
import { glob } from 'glob';
import { homedir } from "os";
import * as Path from "path";
import { platform } from "process";
import { singleton } from "tsyringe";
import { workspace } from "vscode";
import { RjarError } from "../../Error/RjarError";
import { IToolService } from "./IToolService";
import { ProgressService } from "../ProgressService";
import { env as interpolateEnvVar} from "string-env-interpolation";
import { AndroidSDKNotfoundError } from "../../Error/AndroidSDKNotfoundError";
import { GradleNotFoundError } from "../../Error/GradleNotFoundError";

export { GradleService };

@singleton()
class GradleService extends IToolService  {
    public toolName: string = "gradle";

    public async getExecutablePath(): Promise<string> {
        let gradleString: string;
        switch (platform) {
            case 'win32':
                gradleString = "gradlew.bat";
                break;
            default:
                gradleString = "gradlew";
                break;
        }
        try {
            return (await workspace.findFiles(gradleString)).map(u => u.fsPath)[0];
        }
        catch (e) {
            throw new Error("Can't find gradle wrapper in workspace root.");
        }
    }
    
    /**
     * Get the list of all jars needed for the compilation.
     * @returns List of classpath of all jar needed to compilation.
     */
    public async getNewClasspath(progressManager: ProgressService): Promise<Array<string>> {

        /* Find android.jar location. */
        let p1 = new Promise<string[]>((res, rej) => {
            /* the path of the android sdk */
            let androidSdkPath: string = IToolService.getAndroidSDKPath(); 

            /* if androidSDK is not found , we show an error dialog. */
            if (androidSdkPath == undefined) {
                rej(new AndroidSDKNotfoundError("Can't locate android SDK."));
            }
            glob("/**/android.jar", {
                cwd: androidSdkPath,
                absolute: true,
                root: androidSdkPath
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej(new AndroidSDKNotfoundError(`Can't locate android.jar in ${androidSdkPath?.toString()}.`));
                }
                /* Add each android.jar in classpath. */
                res(matches);
            });
        });

        let p2 = new Promise<string[]>((res, rej) => {
            /* Find the gradle home. */
            let gradlehome = Path.join(this.getGradlePath(), "caches");
            /* SHow an error message if the user doesn't have gradle */
            if (!existsSync(gradlehome)) {
                rej(new GradleNotFoundError(`Can't locate gradle at ${gradlehome}`));
            }

            /* Locate all user's dependency */
            glob("/**/*.jar", {
                cwd: gradlehome,
                absolute: true,
                root: gradlehome
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej(`Can't locate any .jar in gradle at ${gradlehome}.`);
                }
                res(matches);
            });
        });

        let p3 = new Promise<string[]>((res, rej) => {
            /* Locate user's ressource */
            glob("/**/R.jar", {
                cwd: workspace.workspaceFolders[0].uri.fsPath,
                absolute: true,
                root: workspace.workspaceFolders[0].uri.fsPath
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej(new RjarError("Can't locate R.jar in your project."));
                }
                res(matches);
            });
        });
        try {
            let [a, b, c]: [string[], string[], string[]] = (await Promise.all([p1, p2, p3]));
            return [...a, ...b, ...c];
        }
        catch (e) {
            progressManager.cancelProgress(e);
            return ["FAIL"];
        }
    }

    private getGradlePath() : string{
        let variableDict = process.env;
        variableDict["HOMEDIR"] = homedir();
        return interpolateEnvVar(workspace.getConfiguration("android").get("gradleHome"),variableDict);
    }
}

