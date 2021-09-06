import glob = require("glob");
import { workspace } from "vscode";
import { IToolService } from "./IToolService";
import { CommandInfo } from "../../Tasks/DoubleCommandCustomTerminal";

export { ZipalignService };

class ZipalignService extends IToolService {
    public toolName: string = "zipalign";
    public getExecutablePath(): string | Promise<string> {
        return new Promise((res, rej) => {
            let androidSdkPath: string = workspace.getConfiguration("android").get("sdkLocation");
            if (androidSdkPath == undefined || androidSdkPath.length == 0) {
              androidSdkPath = process.env.ANDROID_SDK_ROOT;
            }
      
            /* if androidSDK is not found , we show an error dialog. */
            if (androidSdkPath == undefined) {
              rej("Can't find android SDK.");
            }
            glob("/**/zipalign", {
              cwd: androidSdkPath,
              absolute: true,
              root: androidSdkPath
            }, (err: Error, matches: string[]) => {
              if (err != undefined || matches.length == 0) {
                rej(`Can't locate zipalign at ${androidSdkPath || "ANDROID_SDK_ROOT"} because of ${err.message}.`);
              }
              /* Add each apksigner in classpath. */
              res(matches[0]);
            });
          });
    }

    public async zipalignApk(inputParameter : ZipalignCommandlineType ) : Promise<CommandInfo> {
        return {
            execPath : await this.getExecutablePath(),
            args : ["-f","-v", "4", inputParameter.inputPath, inputParameter.outputPath]
          }
    } 

}

type ZipalignCommandlineType = {
    inputPath: string;
    outputPath: string;
  };