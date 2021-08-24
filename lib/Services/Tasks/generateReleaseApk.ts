import { EventEmitter } from "stream";
import { instanceCachingFactory, registry } from "tsyringe";
import { ShellExecution } from "vscode";
import { GradleService } from "../GradleService";
import { BaseTask } from "./BaseTask";

export { GenerateReleaseApkTask };

@registry([
    {token:"BaseTask",useFactory: instanceCachingFactory(async(c) =>{
        let r = new GenerateReleaseApkTask();
        await r.init(c.resolve(GradleService));
        return r;
    })
    },
    {token:"GenerateReleaseApkTask",useFactory: instanceCachingFactory(async(c) =>{
        let r = new GenerateReleaseApkTask();
        await r.init(c.resolve(GradleService));
        return r;
    })
    }
])
class GenerateReleaseApkTask extends BaseTask{
    eventEmitter : EventEmitter = new EventEmitter();
    constructor(){
        super('Generate release apk.');
    }

    async init(gradleService : GradleService){
        super.init(gradleService);
        this.execution = new ShellExecution(await gradleService.findGradlePath(),["--watch-fs", "--parallel", "--build-cache", "assembleRelease"]);
    }

    public onTaskFinished(code : number){
        this.eventEmitter.emit("ended",code);
    }

    public waitForEnd (): Promise<number>{
        return new Promise((r) => {
            this.eventEmitter.on("ended",(code) => {
                r(code);
            })
        });
    }

}
