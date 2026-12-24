import { singleton } from 'tsyringe';
import { OutputChannel, ViewColumn, window } from 'vscode';
import 'source-map-support/register';

export { LogService };

@singleton()
class LogService {
    private readonly mainOutputChannel: OutputChannel;
    public readonly outputChannelKotlin: PrefixedOutputChannel;
    public readonly outputChannelJava: PrefixedOutputChannel;

    constructor() {
        this.mainOutputChannel = window.createOutputChannel('Android');
        this.outputChannelJava = new PrefixedOutputChannel('JAVA', this.mainOutputChannel);
        this.outputChannelKotlin = new PrefixedOutputChannel('KOTLIN', this.mainOutputChannel);
    }

    public appendLine(message: string) {
        this.mainOutputChannel.appendLine('▶ INFO ◀ ' + message);
    }
    public error(error: Error) {
        this.mainOutputChannel.appendLine('▶ ERROR ◀ ' + error.stack);
    }
}

class PrefixedOutputChannel implements OutputChannel {
    private readonly outputChannel: OutputChannel;
    public readonly name: string;

    constructor(name: string, outputChannel: OutputChannel) {
        this.outputChannel = outputChannel;
        this.name = name;
    }

    append(value: string): void {
        this.outputChannel.append(`▶ ${this.name} ◀  ${value}`);
    }

    appendLine(value: string): void {
        this.outputChannel.appendLine(`▶ ${this.name} ◀  ${value}`);
    }

    clear(): void {
        this.outputChannel.clear();
    }
    replace(value: string): void {
        this.outputChannel.replace(this.name + ': ' + value);
    }
    show(preserveFocus?: boolean): void;
    show(column?: ViewColumn, preserveFocus?: boolean): void;
    show(arg?: boolean | ViewColumn, preserveFocus?: boolean): void {
        if (typeof arg === 'number') this.outputChannel.show(arg, preserveFocus);
        else this.outputChannel.show(arg ?? preserveFocus);
    }
    hide(): void {
        this.outputChannel.hide();
    }
    dispose(): void {
        this.outputChannel.dispose();
    }
}
