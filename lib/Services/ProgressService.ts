'use strict';

import { EventEmitter } from 'events';
import { container, injectable, singleton } from 'tsyringe';
import { ProgressLocation, window } from 'vscode';
import { BaseService } from './BaseService';
import { FixableError } from '../Error/FixableError';
import { ILanguageClientService } from './ILanguageClientService';
import { NotificationType } from 'vscode-jsonrpc';
import { GradleService } from './Tools/GradleService';

export { ProgressService, START_MESSAGE };

const START_MESSAGE: string = 'Compiling new asset';

@singleton()
@injectable()
class ProgressService extends BaseService {
    private get _workInProgress(): boolean {
        return Object.values(this.occupedLanguageService).some(Boolean);
    }

    private eventEmitter: EventEmitter;
    private occupedLanguageService: Dictionary<boolean> = {};

    constructor(private gradleService: GradleService) {
        super();
        this.eventEmitter = new EventEmitter();

        this.eventEmitter.on('start', this.updateProgress.bind(this));
        this.eventEmitter.on('stop', this.updateProgress.bind(this));
        container
            .resolveAll<ILanguageClientService>('ILanguageClientService')
            .forEach((languageService: Readonly<ILanguageClientService>) => {
                this.occupedLanguageService[languageService.name] = false;
                languageService.addEventListener(async (_languageService) => {
                    _languageService.client.onNotification(
                        new NotificationType('custom/reportProgress'),
                        () => {
                            this.endProgress(_languageService);
                        }
                    );
                    this.startProgress(undefined, _languageService);
                    _languageService.client.sendRequest(
                        'custom/classpathUpdate',
                        await this.gradleService.getNewClasspath(this)
                    );
                });
            });
    }

    private updateProgress(): void {
        const occupedLanguageArray: Array<string> = Object.keys(this.occupedLanguageService).filter(
            (l) => this.occupedLanguageService[l]
        );
        if (occupedLanguageArray.length == 0) {
            return;
        }
        window.withProgress(
            {
                location: ProgressLocation.Window,
                title: '[' + occupedLanguageArray.join('/') + '] ' + START_MESSAGE,
                cancellable: false,
            },
            () => {
                const promise = new Promise((res) => {
                    this.eventEmitter.on('stop', res);
                    this.eventEmitter.on('start', res);
                });
                return promise;
            }
        );
    }
    public startProgress(
        name: string = START_MESSAGE,
        languageClientService: ILanguageClientService | 'all'
    ) {
        if (languageClientService == 'all') {
            Object.keys(this.occupedLanguageService).map((languaneName: Readonly<string>) => {
                this.occupedLanguageService[languaneName] = true;
            });
        } else {
            this.occupedLanguageService[languageClientService.name] = true;
            name = languageClientService.name + ' : ' + name;
        }
        this.eventEmitter.emit('start', name);
    }
    public endProgress(languageClientService: Readonly<ILanguageClientService> | null) {
        if (languageClientService == null) {
            Object.keys(this.occupedLanguageService).map(
                (languageName: Readonly<string>) => (this.occupedLanguageService[languageName] = false)
            );
        } else {
            console.log('end progress of : ' + languageClientService.name);
            this.occupedLanguageService[languageClientService.name] = false;
        }
        this.eventEmitter.emit('stop');
    }
    public cancelProgress(e: Error | string) {
        this.endProgress(null);
        let errorMsg: string = 'Error during recompiling assets.';
        if (e instanceof Error) {
            errorMsg = e.message;
        }
        if (typeof e === 'string') {
            errorMsg = e;
        }
        if (!(e instanceof FixableError)) {
            window.showErrorMessage(errorMsg);
        } else {
            const userOption = e.possibleFix;
            const labelList: string[] = userOption.map((option) => option.name);
            window.showErrorMessage(errorMsg, ...labelList).then((userChoice) => {
                const matchingOpt = userOption.filter((option) => option.name === userChoice);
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

interface Dictionary<T> {
    [Key: string]: T;
}
