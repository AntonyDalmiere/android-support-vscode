import { registry } from 'tsyringe';
import { window } from 'vscode';
import { GradleService } from '../Services/Tools/GradleService';
import { BaseTask } from './BaseTask';
import { SimpleExecution } from './SimpleExecution';

export { GenerateResourcesTask };

@registry([
    {
        token: 'BaseTask',
        useFactory: async (c) => {
            const r = new GenerateResourcesTask();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
    {
        token: 'GenerateResourcesTask',
        useFactory: async (c) => {
            const r = new GenerateResourcesTask();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
])
class GenerateResourcesTask extends BaseTask {
    constructor() {
        super('Generate debug resources.');
    }

    async init(gradleService: GradleService) {
        this.execution = new SimpleExecution(await gradleService.getExecutablePath(), [
            'processDebugResources',
        ]);
        super.init(gradleService);
    }

    public onTaskFinished(exitCode: number | null) {
        if (this.showMessage && exitCode !== null) {
            if (exitCode == 0) {
                window.showInformationMessage('Resources generated.');
            } else {
                window.showInformationMessage('Error during resources generation process.');
            }
        }
    }
}
