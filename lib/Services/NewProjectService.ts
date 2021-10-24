import { BaseService } from "./BaseService";
import { inject, singleton } from "tsyringe";
import { ExtensionContext, window, workspace } from "vscode";
import { normalize, resolve } from "path";
const copy = require('copy-template-dir');

export { NewProjectService };

@singleton()
class NewProjectService extends BaseService {
    private options: ProjectOption = {
        appname: "MyApp",
        package: "com.amazing.app"
    };
    constructor(@inject("context") private context: ExtensionContext) {
        super();
    }
    public async run(options: ProjectOption = this.options): Promise<void> {
        let templateRoot: string = resolve(this.context.extensionPath, "template", "newProject");
        let destFolder: string = normalize(workspace.workspaceFolders[0].uri.fsPath + "/");
        await new Promise<Array<string>>((res, rej) => {
            copy(templateRoot, destFolder, options, (err: any, createdFiles: string[]) => {
                if (err) {
                    rej();
                }
                res(createdFiles);
            });
        });
    }

    public async prompt(): Promise<void> {
        let appname: string | undefined = await window.showInputBox({ title: "Application name" });
        let packageName: string | undefined = await window.showInputBox({ title: "Package name" });
        if (!appname) {
            throw new Error("You must specify an app name.");
        }
        if (!packageName) {
            throw new Error("You must specify a package name.");
        }
        this.options.appname = appname;
        this.options.package = packageName;
    }
}

type ProjectOption = {
    appname: string;
    package: string;
};