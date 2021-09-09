import { spawn } from "child_process";
import { homedir } from "os";
import { env as interpolateEnvVar } from "string-env-interpolation";
import { workspace } from "vscode";
import { BaseService } from "../BaseService";
import process = require("process");

export { IToolService };

abstract class IToolService extends BaseService {

    abstract readonly toolName: string;

    abstract getExecutablePath(): string | Promise<string>;

    public async buildCommandLine(...args: string[]): Promise<string> {
        return await this.getExecutablePath() + " " + args.join(" ");
    }

    public async isToolInstalled(): Promise<boolean> {
        try {
            if (await this.getExecutablePath() != "") {
                return true;
            }
            return false;
        }
        catch {
            return false;
        }
    }

    protected static getAndroidSDKPath(): string {
        let variableDict = process.env;
        variableDict["HOMEDIR"] = homedir();
        return interpolateEnvVar(workspace.getConfiguration("android").get("sdkLocation"), variableDict);
    }

    public markAsExecutable(): Promise<void> {
        return Promise.resolve(this.getExecutablePath()).then((executablePath) => {
            new Promise<void>((res, rej) => {
                let process = spawn("chmod", ["+x", executablePath], {
                    cwd: workspace.workspaceFolders[0].uri.fsPath
                });
                process.on("close", (code) => {
                    switch (code) {
                        case 0:
                            res();
                            return;
                        default:
                            rej();
                            return;
                    }
                });
            })
        });
    }
}

