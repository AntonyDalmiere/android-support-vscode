import { unlinkSync } from "fs";
import { registry } from "tsyringe";
import { Uri, workspace } from "vscode";
import { GradleService } from "../Services/Tools/GradleService";
import { BaseTask } from "./BaseTask";
import { SimpleExecution } from "./SimpleExecution";

export { GenerateDebugApkTask };

@registry([
    {
        token: "BaseTask", useFactory: (async (c) => {
            let r = new GenerateDebugApkTask();
            await r.init(c.resolve(GradleService));
            return r;
        })
    },
    {
        token: "GenerateDebugApkTask", useFactory: (async (c) => {
            let r = new GenerateDebugApkTask();
            await r.init(c.resolve(GradleService));
            return r;
        })
    }
])
class GenerateDebugApkTask extends BaseTask {
    constructor() {
        super('Generate debug apk.');
    }

    protected onPreTask(): Promise<void> {
        return Promise.resolve(workspace.findFiles("**/build/outputs/**/*.apk")).then(
            (uris: Uri[]) => {
                uris.forEach((uri: Uri) => { unlinkSync(uri.fsPath) });
            }
        ).then(super.onPreTask)
    }

    async init(gradleService: GradleService) {
        super.execution = new SimpleExecution(await gradleService.getExecutablePath(), ["--watch-fs", "--parallel", "--build-cache", "assembleDebug"]);
        super.init(gradleService);
    }

}
