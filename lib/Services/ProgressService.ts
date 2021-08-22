'use strict';

import { EventEmitter } from "events";
import { singleton } from "tsyringe";
import { ProgressLocation, window } from "vscode";
import { BaseService } from "./BaseService";
import { LogService } from "./LogService";

export {ProgressService,START_MESSAGE};

const START_MESSAGE : string = "Compiling new asset";

@singleton()
class ProgressService extends BaseService {

    private eventEmitter: EventEmitter;

    constructor(private logService : LogService) {
        super();
        this.eventEmitter = new EventEmitter();
        this.eventEmitter.on("start",(name : string) => {
            this.logService.appendLine("started progress");
            window.withProgress({
                location : ProgressLocation.Window,
                title : name,
                cancellable : false
            },() => {
                let promise = new Promise((res) => {
                    this.eventEmitter.on("stop",res);
                });
                return promise;
            })
        });
    }

    public startProgress(name? : string){
        this.eventEmitter.emit("start",name ?? START_MESSAGE);
    }
    public endProgress(){
        this.eventEmitter.emit("stop");
    }
    public cancelProgress(e : Error | string){
        this.endProgress();
        let errorMsg : string = "Error during recompiling assets.";
        if(e instanceof Error){
            errorMsg = e.message;
        }
        if(typeof e === "string"){
            errorMsg = e;
        }
        window.showErrorMessage(errorMsg);
    }
}