import { Disposable } from "vscode";

export { ILanguageClientService };

interface ILanguageClientService {
    launchServer(): Promise<Disposable>;
}