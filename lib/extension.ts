'use strict';

import "reflect-metadata";
import 'source-map-support/register';
import { container, Lifecycle } from "tsyringe";
import { commands, ExtensionContext, ProgressLocation, tasks, Uri, window, workspace, WorkspaceEdit } from 'vscode';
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
import { FixableError } from "./Error/FixableError";
import { JavaNotFoundError } from "./Error/JavaNotFoundError";
import { AndroidSDKNotfoundError } from "./Error/AndroidSDKNotfoundError";
import { AndroidComponentNotfoundError } from "./Error/AndroidComponentNotfoundError";
import { RjarError } from "./Error/RjarError";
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
        if (isFixableError(intializeResult)) {
            let userOption = intializeResult.possibleFix;
            let labelList: string[] = userOption.map(option => option.name);
            await window.showWarningMessage(intializeResult.message, ...labelList)
                .then((userChoice: string) => {
                    let matchingOpt = userOption.filter(option => option.name === userChoice);
                    if (matchingOpt.length == 0) {
                        return Promise.resolve();
                    }
                    return matchingOpt[0].callback();
                });
        }
        else {
            window.showErrorMessage(intializeResult.message);
        }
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
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".launchsdkmanagergui", () => { container.resolve(GuiSdkManagerService).launch() }));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".createactivity", async (folderUri: Uri) => {
        if (folderUri == null) {
            return;
        }
        let filename: string | undefined = await window.showInputBox({ prompt: "Create", title: "Filename of the activity", placeHolder: "MyActivity.java" });
        if (filename == undefined || filename.length <= 3) {
            return;
        }
        let extension: string = filename.split('.').pop();
        let language: "java" | "kotlin";
        switch (extension) {
            case "java":
                language = "java";
                break;
            case "kt":
            case "kts":
            case "ktx":
                language = "kotlin";
                break;
            default:
                let manuallySelectedLanguage: string | undefined = await window.showQuickPick(["java", "kotlin"], { canPickMany: false, title: "Choose the language" });
                if (manuallySelectedLanguage == undefined) {
                    return;
                }
                if (manuallySelectedLanguage != "java" && manuallySelectedLanguage != "kotlin") {
                    window.showWarningMessage("Supported languages are : java and kotlin.");
                    return;
                }
                language = manuallySelectedLanguage;
                break;
        }
        let newFileUri: Uri = Uri.joinPath(folderUri, filename);
        let we = new WorkspaceEdit();
        we.createFile(newFileUri, { overwrite: true });
        await workspace.applyEdit(we);
        await window.showTextDocument(newFileUri);
        await commands.executeCommand("editor.action.insertSnippet", { langId: language, name: "Activity" });
    }));

}

// this method is called when your extension is deactivated
export function deactivate() {
}

type InitialieationSucces = "ok";
type InitialieationFailure = Error;
type InitializeResult = InitialieationSucces | InitialieationFailure;

function isOk(initializeResult: InitializeResult): initializeResult is InitialieationSucces {
    return initializeResult === "ok";
}
function isError(initializeResult: InitializeResult): initializeResult is InitialieationFailure {
    return !isOk(initializeResult);
}
function isFixableError(initializeResult: InitialieationFailure): initializeResult is FixableError {
    return "possibleFix" in initializeResult;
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
                evtEmitter.on("androidsdk", (message: string) => progress.report({ message, increment: 3 }));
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
        if (!(await container.resolve(JavaService).isToolInstalled())) {
            throw new Error("Can't find java at JAVA_HOME.");
        }
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new JavaNotFoundError((e as Error).message);
    }
    evtEmitter.emit("androidsdk", "Check android SDK ⭘");
    try {
        if (!(await container.resolve(AndroidSDKService).isToolInstalled())) {
            throw new Error("Android SDK not found.");
        }
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new AndroidSDKNotfoundError((e as Error).message);
    }

    try {
        if (!(await container.resolve(AndroidJarSDKService).isToolInstalled())) {
            throw new Error("Android.jar not found.");
        }
        evtEmitter.emit("androidsdk", "Check android SDK ◔");
        if (!(await container.resolve(ApksignerService).isToolInstalled())) {
            throw new Error("apksigner not found.");
        }
        evtEmitter.emit("androidsdk", "Check android SDK ◑");

        if (!(await container.resolve(ZipalignService).isToolInstalled())) {
            throw new Error("zipalign not found.");
        }
        evtEmitter.emit("androidsdk", "Check android SDK ◕");
        console.log(await container.resolve(AdbService).getExecutablePath());
        if (!(await container.resolve(AdbService).isToolInstalled())) {
            throw new Error("adb not found.");
        }
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new AndroidComponentNotfoundError((e as Error).message);
    }

    evtEmitter.emit("0", "Initalise gradle 1/2.");
    try {
        if (!(await container.resolve(GradleService).isToolInstalled())) {
            evtEmitter.emit("end");
            return new Error("Gradle not found in the project.");
        }
        evtEmitter.emit("1", "Initalise gradle 2/2.");
        await container.resolve(GradleService).markAsExecutable();
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new Error("Can't interact with gradle.\n" + (e as Error).message);
    }
    evtEmitter.emit("2", "Generate resources.");
    try {
        await checkRJar();
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new RjarError("Can't generate resouces.");
    }
    evtEmitter.emit("3", "Download dependecies.");
    try {
        await downloadDependencies(container.resolve(GradleService), container.resolve(LogService));
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new Error("Can't update app dependencies.");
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
