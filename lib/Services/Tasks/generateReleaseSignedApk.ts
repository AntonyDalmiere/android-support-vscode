import { spawn } from "child_process";
import * as cli_color from "cli-color";
import { dirname } from "path";
import { container, registry } from "tsyringe";
import { CustomExecution, EventEmitter, Pseudoterminal, tasks, Uri, window, workspace } from "vscode";
import { BaseTask } from "./BaseTask";
import { FailingCustomTerminal } from "./FailingCustomTerminal";
import { GenerateReleaseApkTask } from "./generateReleaseApk";
import glob = require("glob");
import events = require("events");
import { unlinkSync } from "fs";
const replaceall = require("replaceall");

export { GenerateReleaseSignedApkTask };

@registry([
  {
    token: "BaseTask", useFactory: (async (/*c*/) => {
      let r = new GenerateReleaseSignedApkTask();
      await r.init(/*c.resolve(GradleService)*/);
      return r;
    })
  },
  {token: "GenerateReleaseSignedApkTask", useFactory: (async (/*c*/) => {
    let r = new GenerateReleaseSignedApkTask();
    await r.init(/*c.resolve(GradleService)*/);
    return r;
  })
}
])
class GenerateReleaseSignedApkTask extends BaseTask {
  constructor() {
    super('Generate a signed release apk ready to publish.');
  }

  async init() {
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
          return new FailingCustomTerminal("Task aborted.");
        }
        let keyalias = await window.showInputBox({
          prompt: "Set as keyalias",
          title: "The name of the alias that represents the signer's private key and certificate data within the KeyStore. If the KeyStore associated with the signer contains multiple keys, you must specify this option.",
          placeHolder: "Keyalias or leave blank if not needed."
        });
        if (keyalias === undefined) {
          return new FailingCustomTerminal("Task aborted.");
        }
        let kspass = await window.showInputBox({
          prompt: "Set as keystore password.",
          title: "The password for the KeyStore that contains the signer's private key and certificate. You must provide a password to open a KeyStore.",
          placeHolder: "Kestore password or leave blank if not needed.",
          password: true
        });
        if (kspass === undefined) {
          return new FailingCustomTerminal("Task aborted.");
        }
        let keypass = await window.showInputBox({
          prompt: "Set as signer's private key password.",
          title: "The password for the signer's private key, which is needed if the private key is password-protected.",
          placeHolder: "Password or leave blank if not needed.",
          password: true
        });
        if (keypass === undefined) {
          return new FailingCustomTerminal("Task aborted");
        };
        let keyStoreFile = keystoreFileArray[0].fsPath;
        let generateReleaseApk = await container.resolve<Promise<GenerateReleaseApkTask>>("GenerateReleaseApkTask");
        generateReleaseApk.showMessage = false;
        generateReleaseApk.disablePreTask();
        await this.onPreTask();
        let [_, generateReleaseApkExitCode] = await Promise.all([tasks.executeTask(generateReleaseApk), generateReleaseApk.waitForEnd()]);
        if (generateReleaseApkExitCode != 0) {
          return new FailingCustomTerminal("Can't generate APK.");
        }
        let outputZipalignedApk = Uri.joinPath(Uri.parse(dirname((await this.getOutputApk()).fsPath)), "signedAPK.apk");
        let commandLineZipalign : CommandInfo = this.buildZipalignCommandline({
          execPath: await this.getZipalignPath(),
          inputPath: (await this.getOutputApk()).fsPath,
          outputPath: outputZipalignedApk.fsPath
        });

        let commandLineApkSigner : CommandInfo = this.buildApkSignerCommandline({
          execPath: await this.getApksignerPath(),
          keyStoreFile: keyStoreFile,
          keyalias: keyalias,
          keypass: keypass,
          kspass: kspass,
          outputPath: outputZipalignedApk.fsPath
        });
        let doubleCommandCustomTerminal = new DoubleCommandCustomTerminal(
          commandLineZipalign ,
          commandLineApkSigner
        );
        doubleCommandCustomTerminal.on("end",(code) => {
          this.onTaskFinished(code);
        });
        return doubleCommandCustomTerminal;
      }
    );
    
  }


  private buildZipalignCommandline(inputParameter: ZipalignCommandlineType) : CommandInfo {
    return {
      execPath : inputParameter.execPath,
      args : ["-f","-v", "4", inputParameter.inputPath, inputParameter.outputPath]
    }
  }

  private buildApkSignerCommandline(inputParameter: ApksignerCommandlineType) : CommandInfo{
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
    let execPath: string = `"${inputParameter.execPath}"`;
    return {
      execPath : execPath,
      args : ["sign",kspartfile,keypassPart, kspassPart, keyaliasPart, inputParameter.outputPath ]};
  }


  protected onPreTask() : Promise<void>{
    return Promise.resolve(workspace.findFiles("**/build/outputs/**/*.apk")).then(
        (uris : Uri[]) => {
            uris.forEach((uri : Uri) => {unlinkSync(uri.fsPath)});
        }
    ).then(super.onPreTask)
}

  private async getApksignerPath(): Promise<string> {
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

  private async getZipalignPath(): Promise<string> {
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
}

type ApksignerCommandlineType = BaseCommandlineType & {
  keyStoreFile: string;
  keypass: string;
  keyalias: string;
  kspass: string;
};

type ZipalignCommandlineType = BaseCommandlineType & {
  inputPath: string
};

type BaseCommandlineType = {
  execPath: string;
  outputPath: string;
}

type CommandInfo = {
  execPath: string,
  args: string[]
}


class DoubleCommandCustomTerminal implements Pseudoterminal {
  private writeEmitter = new EventEmitter<string>();
  private closeEmitter = new EventEmitter<number>();
  private  eventEmitter = new events.EventEmitter();

  constructor(private command1: CommandInfo, private command2: CommandInfo) {
   
  }

  public open() {
    let log = (data : string) => {
      this.writeEmitter.fire(data.toString() + "\r\n");
    }
    log(cli_color.blue("Executing " + this.command1.execPath ));
    let exec_1 = spawn(this.command1.execPath,this.command1.args,{
      shell : true
    });
    exec_1.stdout.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.bgWhite.black("[INFO]") + " " + replaceall("\n","\n\r\r",b.toString()) + "\n\r") });
    exec_1.stderr.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.red("[ERROR] ") + " " + replaceall("\n","\n\r\r",b.toString()) + "\n\r")  });

    exec_1.stderr.on('close', (codeProcess1 : number) => {
      if(codeProcess1 != 0){
        cli_color.red("Error during  " + this.command1.execPath )
        this.closeEmitter.fire(codeProcess1);
        this.eventEmitter.emit("close",codeProcess1);
        return;
      }
      log(cli_color.blue("Executing " + this.command2.execPath ));
      let exec_2 = spawn(this.command2.execPath,this.command2.args,{
        shell : true
      });
      exec_2.stdout.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.bgWhite.black("[INFO]") + " " + replaceall("\n","\n\r\r",b.toString()) + "\n\r") });
      exec_2.stderr.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.red("[ERROR] ") + replaceall("\n","\n\r\r",b.toString()) + "\n\r")  });
      exec_2.on("close",(exitcode) => {
        if(exitcode == 0){
          log(cli_color.green("Successful generated apk." ));
        }else{
          log(cli_color.red("Compilation failed." ));
        }
        this.closeEmitter.fire(exitcode);
        this.eventEmitter.emit("close",exitcode);
      })
    });
  }

  public close() {
  }

  public on(_evtName : string,callback: (n: number) => void) {
    this.eventEmitter.on("close", (code) => {
        callback(code)
    }
    )
  }

  public onDidWrite = this.writeEmitter.event;
  public onDidClose = this.closeEmitter.event;
}
