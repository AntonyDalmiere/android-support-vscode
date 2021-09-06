import glob = require("glob");
import { singleton } from "tsyringe";
import { workspace } from "vscode";
import { IToolService } from "./IToolService";
import { CommandInfo } from "../../Tasks/DoubleCommandCustomTerminal";

export { ApksignerService };

@singleton()
class ApksignerService extends IToolService {
    public toolName: string = "apksigner";

    public getExecutablePath(): Promise<string> {
        return new Promise((res, rej) => {
            let androidSdkPath: string = workspace.getConfiguration("android").get("sdkLocation");
            if (androidSdkPath == undefined || androidSdkPath.length == 0) {
                androidSdkPath = process.env.ANDROID_SDK_ROOT;
            }

            /* if androidSDK is not found , we show an error dialog. */
            if (androidSdkPath == undefined) {
                rej("Can't find android SDK.");
            }
            glob("/**/apksigner", {
                cwd: androidSdkPath,
                absolute: true,
                root: androidSdkPath
            }, (err: Error, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    rej(`Can't locate apksigner at ${androidSdkPath || "ANDROID_SDK_ROOT"} because of ${err.message}.`);
                }
                /* Add each apksigner in classpath. */
                res(matches[0]);
            });
        });
    }

     public async signApk(inputParameter : ApksignerCommandlineType ) : Promise<CommandInfo> {
        let keyaliasPart = "";
        if (inputParameter.keyalias !== "") {
          keyaliasPart = `--ks-key-alias ${inputParameter.keyalias}`;
        }
        let kspassPart = "";
        if (inputParameter.kspass !== "") {
          kspassPart = `--ks-pass pass:${inputParameter.kspass}`;
        }
        let keypassPart = "";
        if (inputParameter.keypass !== "") {
          keypassPart = `--key-pass pass:${inputParameter.keypass}`;
        }
        let kspartfile = `--ks ${inputParameter.keyStoreFile}`;
        return {
          execPath : await this.getExecutablePath(),
          args : ["sign",kspartfile,keypassPart, kspassPart, keyaliasPart, inputParameter.outputPath ]};
    }
}


type ApksignerCommandlineType = {
    keyStoreFile: string;
    keypass: string;
    keyalias: string;
    kspass: string;
    outputPath : string;
};