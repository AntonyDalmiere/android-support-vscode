import { projectFolder } from '../projectFolder';
import { BaseService } from './BaseService';
import { inject, singleton } from 'tsyringe';
import { ExtensionContext, window } from 'vscode';
import { normalize, resolve } from 'path';
import { rmdirSync, copyFile } from 'fs';
const copy = require('copy-template-dir');
const mvdir = require('mvdir');
import { promises as fs } from 'fs';

const templatePackageName: string[] = ['anto', 'tkt', 'foranto'];
const regexPackageName: RegExp = new RegExp('^([A-Za-z]{1}[A-Za-z\\d_]*\\.)+[A-Za-z][A-Za-z\\d_]*$');

export { NewProjectService };

@singleton()
class NewProjectService extends BaseService {
    private options: ProjectOption = {
        appname: 'MyApp',
        package: 'com.amazing.app',
    };
    constructor(@inject('context') private context: ExtensionContext) {
        super();
    }
    private async run(options: ProjectOption = this.options): Promise<void> {
        const templateRoot: string = resolve(this.context.extensionPath, 'template', 'newProject');
        const destFolder: string = normalize(projectFolder().uri.fsPath + '/');
        await new Promise<Array<string>>((res, rej) => {
            copy(templateRoot, destFolder, options, (err: any, createdFiles: string[]) => {
                if (err) {
                    rej();
                }
                res(createdFiles);
            });
        });

        const newPackageName: string[] = options.package.split('.');
        await new Promise<void>((res, rej) => {
            copyFile(
                resolve(templateRoot, 'gradle', 'wrapper', 'gradle-wrapper.jar'),
                resolve(destFolder, 'gradle', 'wrapper', 'gradle-wrapper.jar'),
                (err) => {
                    if (err) {
                        rej();
                    } else {
                        res();
                    }
                }
            );
        });
        const androidAndroidTestPathPrefix: string[] = ['app', 'src', 'androidTest', 'java'];
        await mvdir(
            resolve(destFolder, ...androidAndroidTestPathPrefix, ...templatePackageName),
            resolve(destFolder, ...androidAndroidTestPathPrefix, ...newPackageName)
        );

        const androidMainPathPrefix: string[] = ['app', 'src', 'main', 'java'];
        await mvdir(
            resolve(destFolder, ...androidMainPathPrefix, ...templatePackageName),
            resolve(destFolder, ...androidMainPathPrefix, ...newPackageName)
        );

        const androidPathPrefix: string[] = ['app', 'src', 'test', 'java'];
        await mvdir(
            resolve(destFolder, ...androidPathPrefix, ...templatePackageName),
            resolve(destFolder, ...androidPathPrefix, ...newPackageName)
        );

        rmdirSync(resolve(destFolder, ...androidAndroidTestPathPrefix, templatePackageName[0]), {
            recursive: true,
        });
        rmdirSync(resolve(destFolder, ...androidMainPathPrefix, templatePackageName[0]), { recursive: true });
        rmdirSync(resolve(destFolder, ...androidPathPrefix, templatePackageName[0]), { recursive: true });

        // A shell must be able to read the script as well as execute it.
        if (process.platform !== 'win32') {
            const wrapper = resolve(destFolder, 'gradlew');
            const { mode } = await fs.stat(wrapper);
            await fs.chmod(wrapper, mode | 0o500);
        }
    }

    private async prompt(): Promise<void> {
        const appname: string | undefined = await window.showInputBox({ title: 'Application name' });
        const packageName: string | undefined = await window.showInputBox({ title: 'Package name' });
        if (!appname) {
            throw new Error('You must specify an app name.');
        }
        if (!packageName) {
            throw new Error('You must specify a package name.');
        }
        if (!regexPackageName.test(packageName)) {
            throw new Error('Package name is not valid.');
        }
        this.options.appname = appname;
        this.options.package = packageName;
    }

    public async createNewProject(): Promise<boolean> {
        try {
            await this.prompt();
        } catch (e: unknown) {
            window.showWarningMessage((e as Error).message);
            return false;
        }
        try {
            await this.run();
        } catch (e: unknown) {
            window.showErrorMessage((e as Error).message);
            return false;
        }
        return true;
    }
}

type ProjectOption = {
    appname: string;
    package: string;
};
