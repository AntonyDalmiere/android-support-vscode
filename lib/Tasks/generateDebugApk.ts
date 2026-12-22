import { Uri, workspace } from "vscode";
import { registry } from "tsyringe";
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

    // Gradle owns its outputs. Other APKs may be signed releases or belong to another module.
    protected async getOutputApk(): Promise<Uri> {
        const apks = await workspace.findFiles('**/build/outputs/apk/**/debug/*.apk');
        return apks.find(apk => apk.path.endsWith('/app-debug.apk')) || apks[0] || null;
    }

    async init(gradleService: GradleService) {
        super.execution = new SimpleExecution(await gradleService.getExecutablePath(), ["--watch-fs", "--parallel", "--build-cache", "assembleDebug"]);
        super.init(gradleService);
    }

}
