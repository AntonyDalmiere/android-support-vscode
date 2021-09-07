import { ChildProcess } from "child_process";
import { EventEmitter, Pseudoterminal } from "vscode";
import * as cli_color from "cli-color";
const replaceall = require("replaceall");

export { CustomTerminal };

class CustomTerminal implements Pseudoterminal {
  private process: ChildProcess;
  private writeEmitter = new EventEmitter<string>();
  private closeEmitter = new EventEmitter<number>();

  constructor(process: ChildProcess) {
    this.process = process;
    this.process.stdout.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.bgWhite.black("[INFO]") + " " + replaceall("\n", "\n\r\r", b.toString()) + "\n\r") });
    this.process.stderr.on("data", (b: Buffer) => { this.writeEmitter.fire(cli_color.red("[ERROR] ") + replaceall("\n", "\n\r\r", b.toString()) + "\n\r") });

  }

  public open() {
    this.process.on("close", (code) => { this.closeEmitter.fire(code) });
  }

  public close() {
    this.process.kill();
  }

  public onDidWrite = this.writeEmitter.event;
  public onDidClose = this.closeEmitter.event;

}