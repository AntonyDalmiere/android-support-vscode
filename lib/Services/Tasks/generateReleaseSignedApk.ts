import { spawn } from "child_process";
import { instanceCachingFactory, registry } from "tsyringe";
import { CustomExecution, Pseudoterminal, Uri, window, workspace } from "vscode";
import { GradleService } from "../GradleService";
import { BaseTask } from "./BaseTask";
import { CustomTerminal } from "./CustomTerminal";
import glob = require("glob");
import { statSync } from "fs";

export { GenerateReleaseSignedApkTask };

@registry([
  {
    token: "BaseTask", useFactory: instanceCachingFactory(async (c) => {
      let r = new GenerateReleaseSignedApkTask();
      await r.init(c.resolve(GradleService));
      return r;
    })
  }])
class GenerateReleaseSignedApkTask extends BaseTask {
  constructor() {
    super('Generate a signed release apk ready to publish.');
  }

  async init(gradleService: GradleService) {
    super.init(gradleService);
    this.execution = new CustomExecution(
      async (): Promise<Pseudoterminal> => {
        let keystoreFileArray = await window.showOpenDialog({
          canSelectFiles: true,
          canSelectFolders: false,
          canSelectMany: false,
          filters: {
            "Keystore": ["jks"]
          },
          openLabel: "Select Keystore file.",
          title: "Chose a keystore files"
        });
        if (keystoreFileArray == undefined) {
          return new Promise((_, rej) => { rej() });
        }
        let keyStoreFile = keystoreFileArray[0].fsPath;
        return new CustomTerminal(spawn("echo", ["a"]));
      }
    );
  }

    

  private async getApksignerPath() : Promise<string> {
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

  private async getZipalignPath() : Promise<string> {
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

  private async getOutputApk() : Promise<string> {
    function compare(a : Uri,b : Uri){
      let ad = statSync(a.fsPath).mtime;
      let bd = statSync(b.fsPath).mtime;
      return ad.getTime() - bd.getTime();
    }
    let apks : Uri[] = await workspace.findFiles("**/build/outputs/apk/*.apk",'/node_modules/',5);
    if(apks.length == 0){
      throw new Error("Can't find output apk.");
    }
    apks.sort(compare);
    return apks[0].fsPath;
  }
}