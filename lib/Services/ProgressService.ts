'use strict';

import { EventEmitter } from "events";
import { singleton } from "tsyringe";
import { ProgressLocation, window } from "vscode";
import { BaseService } from "./BaseService";
import { FixableError } from "../Error/FixableError";
import { LogService } from "./LogService";

export { ProgressService, START_MESSAGE };

const START_MESSAGE: string = "Compiling new asset";

@singleton()
class ProgressService extends BaseService {

    private _workInProgress: boolean = false;
    private eventEmitter: EventEmitter;

    constructor(private logService: LogService) {
        super();
        this.eventEmitter = new EventEmitter();
        this.eventEmitter.on("start", (name: string) => {
            this.logService.appendLine("started progress");
            window.withProgress({
                location: ProgressLocation.Window,
                title: name,
                cancellable: false
            }, () => {
                let promise = new Promise((res) => {
                    this.eventEmitter.on("stop", res);
                });
                return promise;
            })
        });
    }

    public startProgress(name?: string) {
        this._workInProgress = true;
        this.eventEmitter.emit("start", name ?? START_MESSAGE);
    }
    public endProgress() {
        this.eventEmitter.emit("stop");
        this._workInProgress = false;
    }
    public cancelProgress(e: Error | string) {
        this.endProgress();
        let errorMsg: string = "Error during recompiling assets.";
        if (e instanceof Error) {
            errorMsg = e.message;
        }
        if (typeof e === "string") {
            errorMsg = e;
        }
        if (!(e instanceof FixableError)) {
            window.showErrorMessage(errorMsg);
        }
        else {
            let userOption = e.possibleFix;
            let labelList: string[] = userOption.map(option => option.name);
            window.showErrorMessage(errorMsg, ...labelList)
                .then((userChoice: string) => {
                    let matchingOpt = userOption.filter(option => option.name === userChoice);
                    if (matchingOpt.length == 0) {
                        return;
                    }
                    matchingOpt[0].callback();
                });
        }
    }

    public get workInProgress() {
        return this._workInProgress;
    }
}