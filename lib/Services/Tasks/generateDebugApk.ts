import { instanceCachingFactory, registry } from "tsyringe";
import { ShellExecution } from "vscode";
import { GradleService } from "../GradleService";
import { BaseTask } from "./BaseTask";

export { GenerateDebugApkTask };

@registry([
    {token:"BaseTask",useFactory: instanceCachingFactory(async(c) =>{
        let r = new GenerateDebugApkTask();
        await r.init(c.resolve(GradleService));
        return r;
    })
    }])
class GenerateDebugApkTask extends BaseTask{
    constructor(){
        super('Generate debug apk.');
    }

    async init(gradleService : GradleService){
        super.init(gradleService);
        this.execution = new ShellExecution(await gradleService.findGradlePath(),["--watch-fs", "--parallel", "--build-cache", "assembleDebug"]);
    }

}
