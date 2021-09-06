'use strict';

import { existsSync } from "fs";
import { glob } from 'glob';
import { homedir } from "os";
import * as Path from "path";
import { platform } from "process";
import { singleton } from "tsyringe";
import { tasks, workspace } from "vscode";
import { BaseService } from "./BaseService";
import { RjarError } from "../Error/RjarError";
import { ProgressService } from "./ProgressService";
import { BaseTask } from "../Tasks/BaseTask";
import { getAllTask } from "../Tasks/task";

export { GradleService };

@singleton()
class GradleService extends BaseService {
    /**
     * Get the list of all jars needed for the compilation.
     * @returns List of classpath of all jar needed to compilation.
     */
    public async getNewClasspath(progressManager: ProgressService): Promise<Array<string>> {

        /* Find android.jar location. */
        let p1 = new Promise<string[]>((res, rej) => {
            /* the path of the android sdk */
            let androidSdkPath: string = workspace.getConfiguration("android").get("sdkLocation");
            if (androidSdkPath == undefined || androidSdkPath.length == 0) {
                androidSdkPath = process.env.ANDROID_SDK_ROOT;
            }

            /* if androidSDK is not found , we show an error dialog. */
            if (androidSdkPath == undefined) {
                rej("Can't locate android SDK.");
            }
            glob("/**/android.jar", {
                cwd: androidSdkPath,
                absolute: true,
                root: androidSdkPath
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej(`Can't locate android.jar at ${androidSdkPath || "ANDROID_SDK_ROOT"} because of ${err.message}.`);
                }
                /* Add each android.jar in classpath. */
                res(matches);
            });
        });

        let p2 = new Promise<string[]>((res, rej) => {
            /* Find the gradle home. */
            let gradlehome = Path.join(homedir(), ".gradle", "caches");
            /* SHow an error message if the user doesn't have gradle */
            if (!existsSync(gradlehome)) {
                rej(`Can't locate gradle at ${gradlehome}`);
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
}

