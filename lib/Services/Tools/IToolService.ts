import { spawn } from "child_process";
import { workspace } from "vscode";
import { BaseService } from "../BaseService";
import * as which from "which";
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

    public markAsExecutable(): Promise<void> {
        return Promise.resolve(this.getExecutablePath()).then((executablePath) => {
            new Promise<void>((res, rej) => {
                try {
                    //ensure we are on a system that support chmod
                    which.sync("chmod");
                }
                catch (_) {
                    //If it's not(ex: windows) , just quit the promise
                    res();
                    return;
                }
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

