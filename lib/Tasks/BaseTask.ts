import { projectFolder } from '../projectFolder';
import { statSync } from 'fs';

import {
    commands,
    CustomExecution,
    env,
    Task,
    TaskGroup,
    TaskPanelKind,
    TaskRevealKind,
    tasks,
    Uri,
    window,
    workspace,
} from 'vscode';
import { GradleService } from '../Services/Tools/GradleService';
import { SimpleExecution } from './SimpleExecution';

export class BaseTask extends Task {
    declare public execution: CustomExecution;

    constructor(
        name: string,
        execution = new SimpleExecution('exit', ['2']),
        public showMessage: boolean = true
    ) {
        super(
            {
                type: 'android',
                name: name,
            },
            projectFolder(),
            name,
            'Gradle',
            execution,
            []
        );
        this.group = TaskGroup.Build;
        this.presentationOptions = {
            clear: true,
            focus: false,
            showReuseMessage: false,
            reveal: TaskRevealKind.Silent,
            panel: TaskPanelKind.Dedicated,
        };
        this.runOptions = {
            reevaluateOnRerun: true,
        };
    }

    async init(_gradleService: GradleService) {
        //Instance of SimpleExecution
        if (this.execution instanceof SimpleExecution) {
            this.execution.on('end', (code) => {
                this.onTaskFinished(code);
            });
            this.execution.beforeRun = this.onPreTask;
        }
    }

    public disablePreTask() {
        if (this.execution instanceof SimpleExecution) {
            this.execution.beforeRun = undefined;
        }
    }
    protected onPreTask(): Promise<void> {
        return new Promise<void>((res) => {
            res();
        });
    }

    public onTaskFinished(exitCode: number | null) {
        if (this.showMessage) {
            if (exitCode === null) {
                window.showInformationMessage(this.name + ' finished.');
            } else if (exitCode == 0) {
                window.showInformationMessage('Apk generated', 'Show').then(async (choice) => {
                    if (choice !== 'Show') return;
                    const outApk = await this.getOutputApk();
                    if (!outApk) {
                        window.showWarningMessage('No matching APK found.');
                        return;
                    }
                    switch (choice) {
                        case 'Show':
                            if (env.remoteName == 'wsl') {
                                await commands.executeCommand('remote-wsl.revealInExplorer', outApk);
                            } else {
                                await commands.executeCommand('revealFileInOS', outApk);
                            }
                            break;
                        default:
                            break;
                    }
                });
            } else {
                window.showErrorMessage('Error during task execution.', 'Retry').then((choice) => {
                    if (choice === 'Retry') {
                        tasks.executeTask(this);
                    }
                });
            }
        }
    }

    protected async getOutputApk(): Promise<Uri | undefined> {
        function compare(a: Uri, b: Uri) {
            const ad = statSync(a.fsPath).mtime;
            const bd = statSync(b.fsPath).mtime;
            return bd.getTime() - ad.getTime();
        }
        const apks: Uri[] = await workspace.findFiles('**/build/outputs/apk/**/*.apk', '/node_modules/', 6);
        if (apks.length == 0) {
            return undefined;
        }
        apks.sort(compare);
        return apks[0];
    }
}
