import { Disposable, ExtensionContext } from 'vscode';
import { LanguageClient } from 'vscode-languageclient';
import { BaseService } from './BaseService';

export { ILanguageClientService };

type LauncherInfoType = {
    dirPath: string;
    execPath: string;
};

abstract class ILanguageClientService extends BaseService {
    abstract launchServer(): Promise<Disposable>;
    abstract launcherPath(context: ExtensionContext): LauncherInfoType;
    abstract readonly name: string;
    private callbackArray: Array<(languageClientService: ILanguageClientService) => any> = new Array();
    addEventListener(callback: (languageClientService: ILanguageClientService) => any): void {
        this.callbackArray.push(callback);
    }
    abstract client: LanguageClient;
    protected async onClientReady(): Promise<void> {
        this.callbackArray.forEach((callback) => {
            callback(this);
        });
    }
}
