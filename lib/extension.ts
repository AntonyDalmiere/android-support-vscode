'use strict';

import "reflect-metadata";
import 'source-map-support/register';
import { container, Lifecycle } from "tsyringe";
import { commands, ExtensionContext, tasks, window, workspace } from 'vscode';
import { FileListenerService } from "./Services/FileListenerService";
import { GradleService } from "./Services/Tools/GradleService";
import { LogService } from "./Services/LogService";
import { ProgressService } from "./Services/ProgressService";
import { registerBuildTask } from "./Tasks/task";
import { ApksignerService } from "./Services/Tools/ApksignerService";
import { ILanguageClientService } from "./Services/ILanguageClientService";
import "./Services/JavaLanguageClientService";
import "./Services/KotlinLanguageClientService";
import glob = require("glob");
import { GenerateResourcesTask } from "./Tasks/generateResourcesTask";
const COMMAND_ID_PREFIX = "android";



/** Called when extension is activated */
export async function activate(context: ExtensionContext) {

    container.register("context", { useValue: context });
    container.register<LogService>(LogService, { useClass: LogService }, { lifecycle: Lifecycle.Singleton });
    container.register<ProgressService>(ProgressService, { useClass: ProgressService }, { lifecycle: Lifecycle.Singleton });
    container.register<FileListenerService>(FileListenerService, { useClass: FileListenerService }, { lifecycle: Lifecycle.Singleton });
    container.register<GradleService>(GradleService, { useClass: GradleService }, { lifecycle: Lifecycle.Singleton });
    try {
        if (!container.resolve(GradleService).isToolInstalled()) {
            throw new Error("Gradle not found in the project.");
        }
        await container.resolve(GradleService).markAsExecutable();
    }
    catch (e: unknown) {
        window.showErrorMessage("Can't interact with gradle.\n" + (e as Error).message);
    }
    try {
        await checkRJar();
    }
    catch (e: unknown) {
        window.showErrorMessage("Can't generate resouces.");
    }
    container.resolve(ProgressService);
    container.register<ApksignerService>(ApksignerService, { useClass: ApksignerService }, { lifecycle: Lifecycle.Singleton });


    commands.executeCommand('setContext', 'android.enabled', true);

    let logService: LogService = container.resolve(LogService);

    registerBuildTask();

    let languageServices: Array<ILanguageClientService> = container.resolveAll<ILanguageClientService>("ILanguageClientService");


    languageServices.forEach((languageService: ILanguageClientService) => {
        languageService.launchServer().then(function (disposable) {
            context.subscriptions.push(disposable);
        });
    });
    container.resolve(FileListenerService).setUpFileListener(languageServices);

    logService.appendLine('Activated Android client.');

    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".builddebugapk", async () => { tasks.executeTask(await container.resolve("GenerateDebugApkTask")) }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".buildreleaseapk", async () => { tasks.executeTask(await container.resolve("GenerateReleaseApkTask")) }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".buildsignedreleaseapk", async () => { tasks.executeTask(await container.resolve("GenerateReleaseSignedApkTask")) }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".cleanproject", async () => { tasks.executeTask(await container.resolve("CleanProjectTask")) }));


}

// this method is called when your extension is deactivated
export function deactivate() {
}

async function checkRJar() {
    let rJarPresent: boolean = await new Promise((res) => {
        glob("/**/R.jar", {
            cwd: workspace.workspaceFolders[0].uri.fsPath,
            absolute: true,
            root: workspace.workspaceFolders[0].uri.fsPath
        }, (err: Error, matches: string[]) => {
            if (err != undefined || matches.length == 0) {
                res(false);
            }
            res(true);
        })
    });
    console.log("R.JAR is present : " + rJarPresent);
    if (!rJarPresent) {
        let generateResourcesTask = await container.resolve<Promise<GenerateResourcesTask>>("GenerateResourcesTask");
        await new Promise<void>((res, rej) => {
            generateResourcesTask.showMessage = false;
            generateResourcesTask.disablePreTask();
            generateResourcesTask.onTaskFinished = function (exitCode: number) {
                if (exitCode === 0) {
                    res();
                }
                else {
                    rej();
                }
            };
            tasks.executeTask(generateResourcesTask);
        })
    }
}
