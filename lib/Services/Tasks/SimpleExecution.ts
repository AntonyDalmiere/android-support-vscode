import { ChildProcess, spawn } from "child_process";
import { EventEmitter } from "events";
import { CustomExecution, Pseudoterminal, workspace } from "vscode";
import { CustomTerminal } from "./CustomTerminal";
import { FailingCustomTerminal } from "./FailingCustomTerminal";

export { SimpleExecution };

class SimpleExecution extends CustomExecution {
    public beforeRun : () => Promise<void>;
    private eventEmitter = new EventEmitter();
    constructor(command: string, args: string[]) {
        super(async (): Promise<Pseudoterminal> => {
            if( this.beforeRun != null )
            {
                try{
                    await this.beforeRun();
                }
                catch(e : unknown) {
                    return new FailingCustomTerminal("Error executing " + command + " " + this.beforeRun.arguments.join(" ") + "because of " + (e as Error).message);
                }
            }
            let process: ChildProcess = spawn(command, args, {
                shell: true,
                cwd: workspace.workspaceFolders[0].uri.fsPath
            });

            process.on("close", (code) => { this.eventEmitter.emit('close', code) })
            return new CustomTerminal(process);
        });
    }

    public on(_evtName : string,callback: (n: number) => void) {
        this.eventEmitter.on("close", (code) => {
            console.log("close emitted");
            callback(code)
        }
        )
    }
}