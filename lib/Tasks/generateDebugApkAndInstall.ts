import { container, registry } from 'tsyringe';
import { window } from 'vscode';
import { LogService } from '../Services/LogService';
import { GradleService } from '../Services/Tools/GradleService';
import { BaseTask } from './BaseTask';
import { SimpleExecution } from './SimpleExecution';

export { GenerateDebugApkAndInstallOnDevice };

@registry([
    {
        token: 'BaseTask',
        useFactory: async (c) => {
            const r = new GenerateDebugApkAndInstallOnDevice();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
    {
        token: 'GenerateDebugApkAndInstallOnDevice',
        useFactory: async (c) => {
            const r = new GenerateDebugApkAndInstallOnDevice();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
])
class GenerateDebugApkAndInstallOnDevice extends BaseTask {
    constructor() {
        super('Install on device.');
    }

    async init(gradleService: GradleService) {
        this.execution = new SimpleExecution(await gradleService.getExecutablePath(), [
            '--watch-fs',
            '--parallel',
            '--build-cache',
            'installDebug',
        ]);
        super.init(gradleService);
    }

    public onTaskFinished(exitCode: number | null) {
        container.resolve(LogService).appendLine('Apk builded with output code ' + exitCode?.toString());
        if (exitCode !== null && exitCode != 0) {
            window.showWarningMessage("Can't install app on device.");
        }
    }
}
