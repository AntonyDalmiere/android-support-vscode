import { ChildProcess, spawn } from "child_process";
import EventEmitter = require("events");
import glob = require("glob");
import { container } from "tsyringe";
import { window, commands, tasks, ProgressLocation, workspace, ExtensionContext, CancellationToken } from "vscode";
import { NewActivity } from "./Command/NewActivity";
import { NewService } from "./Command/NewService";
import { AndroidComponentNotfoundError } from "./Error/AndroidComponentNotfoundError";
import { AndroidSDKNotfoundError } from "./Error/AndroidSDKNotfoundError";
import { FixableError } from "./Error/FixableError";
import { JavaNotFoundError } from "./Error/JavaNotFoundError";
import { RjarError } from "./Error/RjarError";
import { FileListenerService } from "./Services/FileListenerService";
import { ILanguageClientService } from "./Services/ILanguageClientService";
import { LogService } from "./Services/LogService";
import { ProgressService } from "./Services/ProgressService";
import { AdbService } from "./Services/Tools/AdbService";
import { AndroidJarSDKService } from "./Services/Tools/AndroidJarSDKService";
import { AndroidSDKService } from "./Services/Tools/AndroidSDKService";
import { ApksignerService } from "./Services/Tools/ApksignerService";
import { GradleService } from "./Services/Tools/GradleService";
import { GuiSdkManagerService } from "./Services/Tools/GuiSdkManagerService";
import { JavaService } from "./Services/Tools/JavaService";
import { ZipalignService } from "./Services/Tools/ZipalignService";
import { GenerateResourcesTask } from "./Tasks/generateResourcesTask";
import { registerBuildTask } from "./Tasks/task";

const COMMAND_ID_PREFIX = "android";

export { bootstrap };

async function bootstrap(): Promise<boolean> {
    let context: ExtensionContext = container.resolve<ExtensionContext>("context");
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
        return false;
    }
    if (isCancel(intializeResult)) {
        console.log("Start canceled");
        return false;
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
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".createactivity", container.resolve(NewActivity).getCommandFunction()));
    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".createservice", container.resolve(NewService).getCommandFunction()));
    return true;
}


type InitialieationSucces = "ok";
type InitialieationFailure = Error;
type InitializationCancel = "cancel";
type InitializeResult = InitialieationSucces | InitialieationFailure | InitializationCancel;

function isOk(initializeResult: InitializeResult): initializeResult is InitialieationSucces {
    return initializeResult === "ok";
}
function isCancel(initializeResult: InitializeResult): initializeResult is InitializationCancel {
    return initializeResult === "cancel";
}
function isError(initializeResult: InitializeResult): initializeResult is InitialieationFailure {
    return !isOk(initializeResult) && !isCancel(initializeResult);
}
function isFixableError(initializeResult: InitialieationFailure): initializeResult is FixableError {
    return "possibleFix" in initializeResult;
}
async function initialize(): Promise<InitializeResult> {
    let evtEmitter = new EventEmitter();
    let cancelled: boolean = false;
    window.withProgress({ location: ProgressLocation.Notification, title: "Initialize Android", cancellable: true },
        (progress, cancelToken: CancellationToken) => {
            return new Promise<void>((res) => {
                let interval = setInterval(() => {
                    if (Math.random() < 0.35) {
                        evtEmitter.emit("fake", Math.floor(Math.random() * 4));
                    }
                }, 3500);
                cancelToken.onCancellationRequested(_ => {
                    cancelled = true;
                    evtEmitter.emit("end");
                });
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
    if (cancelled) {
        return "cancel";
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
    if (cancelled) {
        return "cancel";
    }
    try {
        if (!(await container.resolve(AndroidJarSDKService).isToolInstalled())) {
            throw new Error("Android.jar not found.");
        }
        if (cancelled) {
            return "cancel";
        }
        evtEmitter.emit("androidsdk", "Check android SDK ◔");
        if (!(await container.resolve(ApksignerService).isToolInstalled())) {
            throw new Error("apksigner not found.");
        }
        if (cancelled) {
            return "cancel";
        }
        evtEmitter.emit("androidsdk", "Check android SDK ◑");

        if (!(await container.resolve(ZipalignService).isToolInstalled())) {
            throw new Error("zipalign not found.");
        }
        if (cancelled) {
            return "cancel";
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
    if (cancelled) {
        return "cancel";
    }
    evtEmitter.emit("0", "Initalise gradle 1/2.");
    try {
        if (!(await container.resolve(GradleService).isToolInstalled())) {
            evtEmitter.emit("end");
            return new Error("Gradle not found in the project.");
        }
        if (cancelled) {
            return "cancel";
        }
        evtEmitter.emit("1", "Initalise gradle 2/2.");
        await container.resolve(GradleService).markAsExecutable();
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new Error("Can't interact with gradle.\n" + (e as Error).message);
    }
    if (cancelled) {
        return "cancel";
    }
    evtEmitter.emit("2", "Generate resources.");
    try {
        await checkRJar();
    }
    catch (e: unknown) {
        evtEmitter.emit("end");
        return new RjarError("Can't generate resouces.");
    }
    if (cancelled) {
        return "cancel";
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
