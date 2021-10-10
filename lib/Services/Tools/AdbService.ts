import glob = require("glob");
import { container, singleton } from "tsyringe";
import { AndroidSDKService } from "./AndroidSDKService";
import { IToolService } from "./IToolService";
import * as which from "which";
import * as any from "promise.any";

export { AdbService };

@singleton()
class AdbService extends IToolService {
    toolName: string = "adb";
    getExecutablePath(): Promise<string> {
        let androidSdlLocationPath: Promise<string> = new Promise((res, rej) => {
            let androidSdkPath = container.resolve(AndroidSDKService).getExecutablePath();
            glob("/**/adb?(.bat|.exe)", {
                cwd: androidSdkPath,
                absolute: true,
                root: androidSdkPath
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej(`Can't locate adb at ${androidSdkPath || "ANDROID_SDK_ROOT"} because of ${err}.`);
                }
                /* Add each apksigner in classpath. */
                res(matches[0]);
            });
        });
        let pathLocation: Promise<string> = which("adb");
        return any([androidSdlLocationPath, pathLocation]);
    }

}