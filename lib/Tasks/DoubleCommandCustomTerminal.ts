import { toolEnv } from '../Services/Tools/Toolchain';
import { EventEmitter, Pseudoterminal } from 'vscode';
import { ChildProcess, spawn } from 'child_process';

export interface CommandInfo {
    execPath: string;
    args: string[];
    env?: Record<string, string>;
}

export class DoubleCommandCustomTerminal implements Pseudoterminal {
    private writeEmitter = new EventEmitter<string>();
    private closeEmitter = new EventEmitter<number>();
    public onDidWrite = this.writeEmitter.event;
    public onDidClose = this.closeEmitter.event;
    private child?: ChildProcess;
    private cancelled = false;
    constructor(
        private first: CommandInfo,
        private second: CommandInfo
    ) {}
    private run(command: CommandInfo): Promise<number> {
        return new Promise((resolve, reject) => {
            this.writeEmitter.fire('Executing ' + command.execPath + '\r\n');
            const child = spawn(command.execPath, command.args, {
                env: { ...toolEnv(), ...command.env },
                shell: false,
                windowsHide: true,
            });
            this.child = child;
            child.stdin.end();
            for (const stream of [child.stdout, child.stderr]) {
                stream.on('data', (chunk) =>
                    this.writeEmitter.fire(chunk.toString().replace(/\r?\n/g, '\r\n'))
                );
            }
            child.once('error', reject);
            child.once('close', (code) => resolve(code ?? 1));
        });
    }
    public async open() {
        let code = 1;
        try {
            code = await this.run(this.first);
            if (code === 0 && !this.cancelled) code = await this.run(this.second);
        } catch (error) {
            code = 1;
            this.writeEmitter.fire(String(error) + '\r\n');
        } finally {
            this.second.env = undefined;
            this.closeEmitter.fire(this.cancelled ? 1 : code);
        }
    }
    public close() {
        this.cancelled = true;
        this.child?.kill();
    }
    public on(_name: string, callback: (n: number) => void) {
        this.onDidClose(callback);
    }
}
