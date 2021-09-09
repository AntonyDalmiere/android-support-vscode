'use strict';

import "reflect-metadata";
import 'source-map-support/register';
import { container, Lifecycle } from "tsyringe";
import { commands, ExtensionContext, tasks, window } from 'vscode';
import { FileListenerService } from "./Services/FileListenerService";
import { GradleService } from "./Services/Tools/GradleService";
import { JavaLanguageClientService } from "./Services/JavaLanguageClientService";
import { LogService } from "./Services/LogService";
import { ProgressService } from "./Services/ProgressService";
import { registerBuildTask } from "./Tasks/task";
import { ApksignerService } from "./Services/Tools/ApksignerService";
import { ILanguageClientService } from "./Services/ILanguageClientService";
import { KotlinLanguageClientService } from "./Services/KotlinLanguageClientService";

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
        window.showErrorMessage((e as Error).message);
    }
    container.register<ApksignerService>(ApksignerService, { useClass: ApksignerService }, { lifecycle: Lifecycle.Singleton });
    container.register<JavaLanguageClientService>(JavaLanguageClientService, { useClass: JavaLanguageClientService }, { lifecycle: Lifecycle.Singleton });
    container.register<KotlinLanguageClientService>(KotlinLanguageClientService, { useClass: KotlinLanguageClientService }, { lifecycle: Lifecycle.Singleton });

    commands.executeCommand('setContext', 'android.enabled', true);

    let logService: LogService = container.resolve(LogService);

    registerBuildTask();

    let javaLanguageClientService: ILanguageClientService = container.resolve(JavaLanguageClientService);
    let kotlinLanguageClientService: ILanguageClientService = container.resolve(KotlinLanguageClientService);


    let disposableLanguageServer1 = await javaLanguageClientService.launchServer();
    let disposableLanguageServer2 = await kotlinLanguageClientService.launchServer();

    logService.appendLine('Activated Android client.');
    // Options to control the language client
    context.subscriptions.push(disposableLanguageServer1);
    context.subscriptions.push(disposableLanguageServer2);

    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".builddebugapk", async () => { tasks.executeTask(await container.resolve("GenerateDebugApkTask")) }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".buildreleaseapk", async () => { tasks.executeTask(await container.resolve("GenerateReleaseApkTask")) }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".buildsignedreleaseapk", async () => { tasks.executeTask(await container.resolve("GenerateReleaseSignedApkTask")) }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".cleanproject", async () => { tasks.executeTask(await container.resolve("CleanProjectTask")) }));


}

// this method is called when your extension is deactivated
export function deactivate() {
}
