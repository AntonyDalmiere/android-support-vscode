import glob = require("glob");
import { IToolService } from "./IToolService";
import { CommandInfo } from "../../Tasks/DoubleCommandCustomTerminal";
import { homedir } from "os";
import { workspace } from "vscode";
import { env as interpolateEnvVar } from "string-env-interpolation";


export { ZipalignService };

class ZipalignService extends IToolService {
  public toolName: string = "zipalign";
  public getExecutablePath(): string | Promise<string> {
    return new Promise((res, rej) => {
      let variableDict = process.env;
      variableDict["HOMEDIR"] = homedir();
      let androidSdkPath = interpolateEnvVar(workspace.getConfiguration("android").get("sdkLocation"), variableDict);
      if (androidSdkPath == undefined || androidSdkPath == "") {
        throw new Error("Android SDK not found.");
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
          rej(`Can't locate zipalign at ${androidSdkPath || "ANDROID_SDK_ROOT"} because of ${err}.`);
        }
        /* Add each apksigner in classpath. */
        res(matches[0]);
      });
    });
  }

  public async zipalignApk(inputParameter: ZipalignCommandlineType): Promise<CommandInfo> {
    return {
      execPath: await this.getExecutablePath(),
      args: ["-f", "-v", "4", inputParameter.inputPath, inputParameter.outputPath]
    }
  }

}

type ZipalignCommandlineType = {
  inputPath: string;
  outputPath: string;
};