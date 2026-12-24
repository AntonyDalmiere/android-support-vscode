import { EventEmitter } from 'stream';
import { registry } from 'tsyringe';
import { Uri, workspace } from 'vscode';
import { GradleService } from '../Services/Tools/GradleService';
import { BaseTask } from './BaseTask';
import { SimpleExecution } from './SimpleExecution';

export { GenerateReleaseApkTask };

@registry([
    {
        token: 'BaseTask',
        useFactory: async (c) => {
            const r = new GenerateReleaseApkTask();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
    {
        token: 'GenerateReleaseApkTask',
        useFactory: async (c) => {
            const r = new GenerateReleaseApkTask();
            await r.init(c.resolve(GradleService));
            return r;
        },
    },
])
class GenerateReleaseApkTask extends BaseTask {
    eventEmitter: EventEmitter = new EventEmitter();
    constructor() {
        super('Generate release apk.');
    }

    async init(gradleService: GradleService) {
        this.execution = new SimpleExecution(await gradleService.getExecutablePath(), [
            '--watch-fs',
            '--parallel',
            '--build-cache',
            'assembleRelease',
        ]);
        super.init(gradleService);
    }

    public onTaskFinished(code: number) {
        super.onTaskFinished(code);
        this.eventEmitter.emit('ended', code);
    }

    public waitForEnd(): Promise<number> {
        return new Promise((r) => {
            this.eventEmitter.once('ended', (code) => {
                r(code);
            });
        });
    }

    protected async getOutputApk(): Promise<Uri | undefined> {
        return (await workspace.findFiles('**/build/outputs/apk/**/release/*-release*.apk'))[0];
    }
}
