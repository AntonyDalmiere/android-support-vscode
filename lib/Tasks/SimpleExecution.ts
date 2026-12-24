import { projectFolder } from '../projectFolder';
import { toolEnv } from '../Services/Tools/Toolchain';
import { ChildProcess, spawn } from 'child_process';
import { EventEmitter } from 'events';
import { CustomExecution, Pseudoterminal } from 'vscode';
import { CustomTerminal } from './CustomTerminal';
import { FailingCustomTerminal } from './FailingCustomTerminal';

export { SimpleExecution };

class SimpleExecution extends CustomExecution {
    public beforeRun?: () => Promise<void>;
    private eventEmitter = new EventEmitter();
    constructor(command: string, args: string[]) {
        super(async (): Promise<Pseudoterminal> => {
            if (this.beforeRun != null) {
                try {
                    await this.beforeRun();
                } catch (e: unknown) {
                    return new FailingCustomTerminal(
                        'Error executing ' + command + ' ' + args.join(' ') + 'because of ' + e
                    );
                }
            }
            const child: ChildProcess = spawn(command, args, {
                env: toolEnv(true),
                shell: toolEnv(true).OS === 'Windows_NT',
                cwd: projectFolder().uri.fsPath,
            });

            child.on('close', (code) => this.eventEmitter.emit('close', code ?? 1));
            return new CustomTerminal(child);
        });
    }

    public on(_evtName: string, callback: (n: number) => void) {
        this.eventEmitter.on('close', (code) => {
            callback(code);
        });
    }
}
