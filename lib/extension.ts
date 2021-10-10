'use strict';

import "reflect-metadata";
import 'source-map-support/register';
import { container, Lifecycle } from "tsyringe";
import { commands, ExtensionContext, ProgressLocation, tasks, window, workspace } from 'vscode';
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
import { ChildProcess, spawn } from "child_process";
import { EventEmitter } from "stream";
import { AndroidJarSDKService } from "./Services/Tools/AndroidJarSDKService";
import { ZipalignService } from "./Services/Tools/ZipalignService";
import { AndroidSDKService } from "./Services/Tools/AndroidSDKService";
import { AdbService } from "./Services/Tools/AdbService";
import { JavaService } from "./Services/Tools/JavaService";
import { GuiSdkManagerService } from "./Services/Tools/GuiSdkManagerService";
const COMMAND_ID_PREFIX = "android";



/** Called when extension is activated */
export async function activate(context: ExtensionContext) {

    container.register("context", { useValue: context });
    container.register<LogService>(LogService, { useClass: LogService }, { lifecycle: Lifecycle.Singleton });
    container.register<ProgressService>(ProgressService, { useClass: ProgressService }, { lifecycle: Lifecycle.Singleton });
    container.register<FileListenerService>(FileListenerService, { useClass: FileListenerService }, { lifecycle: Lifecycle.Singleton });
    container.register<GradleService>(GradleService, { useClass: GradleService }, { lifecycle: Lifecycle.Singleton });
    container.register<ApksignerService>(ApksignerService, { useClass: ApksignerService }, { lifecycle: Lifecycle.Singleton });
    container.register<AndroidJarSDKService>(AndroidJarSDKService, { useClass: AndroidJarSDKService }, { lifecycle: Lifecycle.Singleton });
    container.register<AndroidSDKService>(AndroidSDKService, { useClass: AndroidSDKService }, { lifecycle: Lifecycle.Singleton });
    container.register<AdbService>(AdbService, { useClass: AdbService }, { lifecycle: Lifecycle.Singleton });
    container.register<JavaService>(JavaService, { useClass: JavaService }, { lifecycle: Lifecycle.Singleton });
    container.register<GuiSdkManagerService>(GuiSdkManagerService, { useClass: GuiSdkManagerService }, { lifecycle: Lifecycle.Singleton });


    let intializeResult: InitializeResult = await initialize();
    if (isError(intializeResult)) {
        window.showErrorMessage("FATAL ERROR : " + intializeResult.reason);
        return;
    }

    container.resolve(ProgressService);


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
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".generatedebugapkandinstallondevice", async () => { tasks.executeTask(await container.resolve("GenerateDebugApkAndInstallOnDevice")) }));


}

// this method is called when your extension is deactivated
export function deactivate() {
}

type InitialieationSucces = "ok";
type InitialieationFailure = {
    reason: string
};
type InitializeResult = InitialieationSucces | InitialieationFailure;

function isOk(initializeResult: InitializeResult): initializeResult is InitialieationSucces {
    return initializeResult === "ok";
}
function isError(initializeResult: InitializeResult): initializeResult is InitialieationFailure {
    return !isOk(initializeResult);
}
async function initialize(): Promise<InitializeResult> {
    let evtEmitter = new EventEmitter();
    window.withProgress({ location: ProgressLocation.Notification },
        (progress) => {
            return new Promise<void>((res) => {
                let interval = setInterval(() => {
                    if (Math.random() < 0.35) {
                        evtEmitter.emit("fake", Math.floor(Math.random() * 4));
                    }
                }, 3500);
                evtEmitter.on("java", (message: string) => progress.report({ message, increment: 5 }));
                evtEmitter.on("androidsdk", (message: string) => progress.report({ message, increment: 5 }));
                evtEmitter.on("0", (message: string) => progress.report({ message, increment: 10 }));
                evtEmitter.on("1", (message: string) => progress.report({ message, increment: 20 }));
                evtEmitter.on("2", (message: string) => progress.report({ message, increment: 20 }));
                evtEmitter.on("3", (message: string) => progress.report({ message, increment: 15 }));
                evtEmitter.on("fake", (nbr: number) => progress.report({ increment: nbr }));
                evtEmitter.on("end", () => {
                    clearInterval(interval);
                    res();
                });

            });
        });

    evtEmitter.emit("java", "Check Java existence.");
    try {
        if (!(await checkJava(container.resolve(LogService)))) {
            throw new Error("Can't find java at JAVA_HOME.");
        }
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return {
            "reason": (e as Error).message
        };
    }
    evtEmitter.emit("androidsdk", "Check android SDK");
    try {
        if (!container.resolve(AndroidSDKService).isToolInstalled()) {
            throw new Error("Android SDK not found.");
        }
        if (!container.resolve(AndroidJarSDKService).isToolInstalled()) {
            throw new Error("Android.jar not found.");
        }
        if (!container.resolve(ApksignerService).isToolInstalled()) {
            throw new Error("apksigner not found.");
        }
        if (!container.resolve(ZipalignService).isToolInstalled()) {
            throw new Error("zipalign not found.");
        }
        if (!container.resolve(AdbService).isToolInstalled()) {
            throw new Error("adb not found.");
        }
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return {
            "reason": (e as Error).message
        };
    }
    evtEmitter.emit("0", "Initalise gradle 1/2.");
    try {
        if (!(await container.resolve(GradleService).isToolInstalled())) {
            evtEmitter.emit("end");
            return {
                "reason": "Gradle not found in the project."
            }
        }
        evtEmitter.emit("1", "Initalise gradle 2/2.");
        await container.resolve(GradleService).markAsExecutable();
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return {
            "reason": "Can't interact with gradle.\n" + (e as Error).message
        }
    }
    evtEmitter.emit("2", "Generate resources.");
    try {
        await checkRJar();
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return {
            "reason": "Can't generate resouces."
        };
    }
    evtEmitter.emit("3", "Download dependecies.");
    try {
        await downloadDependencies(container.resolve(GradleService), container.resolve(LogService));
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return {
            "reason": "Can't update app dependencies."
        };
    }
    evtEmitter.emit("end");
    return "ok";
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

async function downloadDependencies(gradleService: GradleService, logService: LogService) {
    console.log("redownload gradle cache");
    return gradleService.getExecutablePath().then((gradleExecutablePath) => {
        return new Promise<void>((res, rej) => {
            let process: ChildProcess;
            process = spawn(gradleExecutablePath, ["--watch-fs", "--parallel", "--build-cache", "dependencies"], {
                cwd: workspace.workspaceFolders[0].uri.fsPath,
                shell: true
            });
            process.stdout.on("data", (b: Buffer) => logService.appendLine(b.toString()));
            process.stderr.on("data", (b: Buffer) => logService.appendLine(b.toString()));
            process.on("exit", async (code: number) => {
                if (code === 0) {
                    res();
                }
                else {
                    rej();
                }
            });
            process.on("close", async (code: number) => {
                if (code === 0) {
                    res();
                }
                else {
                    rej();
                }
            });
            process.on("error", async () => {
                rej("Can't run gradlew dependencies");
            });
        })
    })

}

function checkJava(logService: LogService): Promise<boolean> {
    return new Promise<boolean>((res) => {
        findJavaHome({ allowJre: false }, (err, home) => {
            if (err) {
                res(false);
            }
            else {
                logService.appendLine(`JAVA_HOME : ${home}`);
                res(true);
            }
        })
    })
}