import { BaseService } from "../BaseService";
import { env as interpolateEnvVar } from "string-env-interpolation";
import { workspace } from "vscode";
import process = require("process");
import { homedir } from "os";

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
}

