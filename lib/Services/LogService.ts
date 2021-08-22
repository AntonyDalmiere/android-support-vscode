import { singleton } from "tsyringe";
import { OutputChannel, window } from "vscode";
import 'source-map-support/register';

export { LogService };

@singleton()
class LogService {
    public readonly outputChannel: OutputChannel;
    constructor() {
        this.outputChannel = window.createOutputChannel("Java");
    }

    public appendLine(message: string) {
        this.outputChannel.appendLine(message);
    }
    public error(error : Error){
        this.outputChannel.append("[Error] " + error.stack);
    }

}