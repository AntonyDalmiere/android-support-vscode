import { Disposable, ExtensionContext } from "vscode";

export { ILanguageClientService };

type LauncherInfoType = {
    dirPath: string;
    execPath: string;
};

interface ILanguageClientService {
    launchServer(): Promise<Disposable>;
    launcherPath(context: ExtensionContext): LauncherInfoType;
    readonly name: string;
}