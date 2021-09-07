import { unlinkSync } from "fs";
import { EventEmitter } from "stream";
import { registry } from "tsyringe";
import { Uri, workspace } from "vscode";
import { GradleService } from "../Services/Tools/GradleService";
import { BaseTask } from "./BaseTask";
import { SimpleExecution } from "./SimpleExecution";

export { GenerateReleaseApkTask };

@registry([
    {
        token: "BaseTask", useFactory: (async (c) => {
            let r = new GenerateReleaseApkTask();
            await r.init(c.resolve(GradleService));
            return r;
        })
    },
    {
        token: "GenerateReleaseApkTask", useFactory: (async (c) => {
            let r = new GenerateReleaseApkTask();
            await r.init(c.resolve(GradleService));
            return r;
        })
    }
])
class GenerateReleaseApkTask extends BaseTask {
    eventEmitter: EventEmitter = new EventEmitter();
    constructor() {
        super('Generate release apk.');
    }

    async init(gradleService: GradleService) {
        super.execution = new SimpleExecution(await gradleService.getExecutablePath(), ["--watch-fs", "--parallel", "--build-cache", "assembleRelease"]);
        super.init(gradleService);
    }

    public onTaskFinished(code: number) {
        super.onTaskFinished(code);
        this.eventEmitter.emit("ended", code);
    }

    public waitForEnd(): Promise<number> {
        return new Promise((r) => {
            this.eventEmitter.on("ended", (code) => {
                r(code);
            })
        });
    }

    protected onPreTask(): Promise<void> {
        return Promise.resolve(workspace.findFiles("**/build/outputs/**/*.apk")).then(
            (uris: Uri[]) => {
                uris.forEach((uri: Uri) => { unlinkSync(uri.fsPath) });
            }
        ).then(super.onPreTask)
    }
}
