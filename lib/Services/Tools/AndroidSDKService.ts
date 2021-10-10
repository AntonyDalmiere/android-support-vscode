import { homedir } from "os";
import { workspace } from "vscode";
import { IToolService } from "./IToolService";
import { env as interpolateEnvVar } from "string-env-interpolation";
import { container, singleton } from "tsyringe";
import { promises as fs } from "fs"
import { LogService } from "../LogService";

export { AndroidSDKService };

@singleton()
class AndroidSDKService extends IToolService {
    toolName: "androidsdk";
    getExecutablePath(): string {
        let variableDict = process.env;
        variableDict["HOMEDIR"] = homedir();
        let emplacement = interpolateEnvVar(workspace.getConfiguration("android").get("sdkLocation"), variableDict);
        if (emplacement == undefined || emplacement == "") {
            throw new Error("Android SDK not found.");
        }
        return emplacement;
    }
    public markAsExecutable(): Promise<void> {
        throw new CantMarkAsExecutableError();
    }

    public async isToolInstalled(): Promise<boolean> {
        try {
            await fs.access(this.getExecutablePath());
            container.resolve(LogService).appendLine(`Android sdk folder at : ${this.getExecutablePath()}`);
            return true;
        }
        catch (_) {
            return false;
        }
    }

}

class CantMarkAsExecutableError extends Error {
    constructor() {
        super("Can't mark tool as executable. Maybe it's not a file.");
    }
}