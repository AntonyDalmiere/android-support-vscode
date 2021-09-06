import events = require("events");
import { EventEmitter, Pseudoterminal } from "vscode";
import * as cli_color from "cli-color";
import { spawn } from "child_process";
const replaceall = require("replaceall");

export { DoubleCommandCustomTerminal, CommandInfo }

class DoubleCommandCustomTerminal implements Pseudoterminal {
    private writeEmitter = new EventEmitter<string>();
    private closeEmitter = new EventEmitter<number>();
    private eventEmitter = new events.EventEmitter();

    constructor(private command1: CommandInfo, private command2: CommandInfo) {

    }

    public open() {
        let log = (data: string) => {
            this.writeEmitter.fire(data.toString() + "\r\n");
        }
        log(cli_color.blue("Executing " + this.command1.execPath));
        let exec_1 = spawn(this.command1.execPath, this.command1.args, {
            shell: true
        });
        exec_1.stdout.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.bgWhite.black("[INFO]") + " " + replaceall("\n", "\n\r\r", b.toString()) + "\n\r") });
        exec_1.stderr.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.red("[ERROR] ") + " " + replaceall("\n", "\n\r\r", b.toString()) + "\n\r") });

        exec_1.stderr.on('close', (codeProcess1: number) => {
            if (codeProcess1 != 0) {
                cli_color.red("Error during  " + this.command1.execPath)
                this.closeEmitter.fire(codeProcess1);
                this.eventEmitter.emit("close", codeProcess1);
                return;
            }
            log(cli_color.blue("Executing " + this.command2.execPath));
            let exec_2 = spawn(this.command2.execPath, this.command2.args, {
                shell: true
            });
            exec_2.stdout.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.bgWhite.black("[INFO]") + " " + replaceall("\n", "\n\r\r", b.toString()) + "\n\r") });
            exec_2.stderr.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.red("[ERROR] ") + replaceall("\n", "\n\r\r", b.toString()) + "\n\r") });
            exec_2.on("close", (exitcode) => {
                if (exitcode == 0) {
                    log(cli_color.green("Successful generated apk."));
                } else {
                    log(cli_color.red("Compilation failed."));
                }
                this.closeEmitter.fire(exitcode);
                this.eventEmitter.emit("close", exitcode);
            })
        });
    }

    public close() {
    }

    public on(_evtName: string, callback: (n: number) => void) {
        this.eventEmitter.on("close", (code) => {
            callback(code)
        }
        )
    }

    public onDidWrite = this.writeEmitter.event;
    public onDidClose = this.closeEmitter.event;
}

type CommandInfo = {
    execPath: string,
    args: string[]
}
