import { EventEmitter, Pseudoterminal } from 'vscode';

export { FailingCustomTerminal };

class FailingCustomTerminal implements Pseudoterminal {
    private closeEmitter = new EventEmitter<number>();
    private writeEmitter = new EventEmitter<string>();
    private errorMsg: string = '';
    constructor(errorMsg?: string) {
        if (errorMsg !== undefined) {
            this.writeEmitter.fire(errorMsg);
            this.errorMsg = errorMsg;
        }
        this.closeEmitter.fire(2);
    }

    public open() {
        this.writeEmitter.fire(this.errorMsg);
        this.closeEmitter.fire(2);
    }

    public close() {
        this.closeEmitter.fire(2);
    }

    public onDidClose = this.closeEmitter.event;
    public onDidWrite = this.writeEmitter.event;
}
