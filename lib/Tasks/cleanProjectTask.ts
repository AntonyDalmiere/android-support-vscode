import { registry } from 'tsyringe';
import { window } from 'vscode';
import { GradleService } from '../Services/Tools/GradleService';
import { BaseTask } from './BaseTask';
import { SimpleExecution } from './SimpleExecution';

export { CleanProjectTask };

@registry([
    {
        token: 'BaseTask',
        useFactory: async (c) => {
            const r = new CleanProjectTask();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
    {
        token: 'CleanProjectTask',
        useFactory: async (c) => {
            const r = new CleanProjectTask();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
])
class CleanProjectTask extends BaseTask {
    constructor() {
        super('Clean project.');
    }

    async init(gradleService: GradleService) {
        this.execution = new SimpleExecution(await gradleService.getExecutablePath(), ['clean']);
        super.init(gradleService);
    }

    public onTaskFinished(exitCode: number | null) {
        if (this.showMessage && exitCode !== null) {
            if (exitCode == 0) {
                window.showInformationMessage('Project cleaned.');
            } else {
                window.showInformationMessage('Error during project cleaning.');
            }
        }
    }
}
