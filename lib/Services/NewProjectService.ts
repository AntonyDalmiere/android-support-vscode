import { BaseService } from "./BaseService";
import { inject, singleton } from "tsyringe";
import { ExtensionContext, window, workspace } from "vscode";
import { renderToFolder } from 'template-file';
import { resolve, normalize } from "path";

export { NewProjectService };

@singleton()
class NewProjectService extends BaseService {
    private options: ProjectOption = {
        appname: "sdq",
        package: "dsq"
    };
    constructor(@inject("context") private context: ExtensionContext) {
        super();
    }
    public async run(options: ProjectOption = this.options): Promise<void> {
        let templateRoot: string = resolve(this.context.extensionPath, "template", "newProject");
        let destFolder: string = workspace.workspaceFolders[0].uri.fsPath;
        renderToFolder(normalize(templateRoot + "/**/*"), destFolder, options);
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