import { ChildProcess } from 'child_process';
import { EventEmitter, Pseudoterminal } from 'vscode';
import cli_color from 'cli-color';

export { CustomTerminal };

class CustomTerminal implements Pseudoterminal {
    private process: ChildProcess;
    private writeEmitter = new EventEmitter<string>();
    private closeEmitter = new EventEmitter<number>();

    constructor(process: ChildProcess) {
        this.process = process;
        process.on('error', (error) => this.writeEmitter.fire(error.message + '\r\n'));
        this.process.stdout?.on('data', (b: Buffer) => {
            this.writeEmitter.fire(
                cli_color.bgWhite.black('[INFO]') + ' ' + b.toString().replace(/\r?\n/g, '\r\n')
            );
        });
        this.process.stderr?.on('data', (b: Buffer) => {
            this.writeEmitter.fire(cli_color.red('[ERROR] ') + b.toString().replace(/\r?\n/g, '\r\n'));
        });
    }

    public open() {
        this.process.on('close', (code) => {
            this.closeEmitter.fire(code ?? 1);
        });
    }

    public close() {
        this.process.kill();
    }

    public onDidWrite = this.writeEmitter.event;
    public onDidClose = this.closeEmitter.event;
}
