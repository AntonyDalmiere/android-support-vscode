import { projectFolder } from './projectFolder';
import { toolEnv } from './Services/Tools/Toolchain';
import { spawn } from 'child_process';
import glob = require('glob');
import { container } from 'tsyringe';
import { window, commands, tasks, ProgressLocation, ExtensionContext, CancellationToken } from 'vscode';
import { NewActivity } from './Command/NewActivity';
import { NewService } from './Command/NewService';
import { AndroidComponentNotfoundError } from './Error/AndroidComponentNotfoundError';
import { AndroidSDKNotfoundError } from './Error/AndroidSDKNotfoundError';
import { FixableError } from './Error/FixableError';
import { JavaNotFoundError } from './Error/JavaNotFoundError';
import { RjarError } from './Error/RjarError';
import { FileListenerService } from './Services/FileListenerService';
import { ILanguageClientService } from './Services/ILanguageClientService';
import { LogService } from './Services/LogService';
import { ProgressService } from './Services/ProgressService';
import { AdbService } from './Services/Tools/AdbService';
import { AndroidJarSDKService } from './Services/Tools/AndroidJarSDKService';
import { AndroidSDKService } from './Services/Tools/AndroidSDKService';
import { ApksignerService } from './Services/Tools/ApksignerService';
import { GradleService } from './Services/Tools/GradleService';
import { JavaService } from './Services/Tools/JavaService';
import { ZipalignService } from './Services/Tools/ZipalignService';
import { GenerateResourcesTask } from './Tasks/generateResourcesTask';
import { registerBuildTask } from './Tasks/task';

const COMMAND_ID_PREFIX = 'android';

export { bootstrap };

async function bootstrap(): Promise<boolean> {
    const context: ExtensionContext = container.resolve<ExtensionContext>('context');
    const intializeResult: InitializeResult = await initialize();
    if (isError(intializeResult)) {
        if (isFixableError(intializeResult)) {
            const userOption = intializeResult.possibleFix;
            const labelList: string[] = userOption.map((option) => option.name);
            await window.showWarningMessage(intializeResult.message, ...labelList).then((userChoice) => {
                const matchingOpt = userOption.filter((option) => option.name === userChoice);
                if (matchingOpt.length == 0) {
                    return Promise.resolve();
                }
                return matchingOpt[0].callback();
            });
        } else {
            window.showErrorMessage(intializeResult.message);
        }
        return false;
    }
    if (isCancel(intializeResult)) {
        console.log('Start canceled');
        return false;
    }

    container.resolve(ProgressService);

    commands.executeCommand('setContext', 'android.enabled', true);

    const logService: LogService = container.resolve(LogService);

    registerBuildTask();

    const languageServices: Array<ILanguageClientService> =
        container.resolveAll<ILanguageClientService>('ILanguageClientService');

    languageServices.forEach((languageService: ILanguageClientService) => {
        languageService.launchServer().then(function (disposable) {
            context.subscriptions.push(disposable);
        });
    });
    container.resolve(FileListenerService).setUpFileListener(languageServices);

    logService.appendLine('Activated Android client.');

    context.subscriptions.push(
        commands.registerCommand(COMMAND_ID_PREFIX + '.builddebugapk', async () => {
            tasks.executeTask(await container.resolve('GenerateDebugApkTask'));
        })
    );
    context.subscriptions.push(
        commands.registerCommand(COMMAND_ID_PREFIX + '.buildreleaseapk', async () => {
            tasks.executeTask(await container.resolve('GenerateReleaseApkTask'));
        })
    );
    context.subscriptions.push(
        commands.registerCommand(COMMAND_ID_PREFIX + '.buildsignedreleaseapk', async () => {
            tasks.executeTask(await container.resolve('GenerateReleaseSignedApkTask'));
        })
    );
    context.subscriptions.push(
        commands.registerCommand(COMMAND_ID_PREFIX + '.cleanproject', async () => {
            tasks.executeTask(await container.resolve('CleanProjectTask'));
        })
    );
    context.subscriptions.push(
        commands.registerCommand(COMMAND_ID_PREFIX + '.generatedebugapkandinstallondevice', async () => {
            tasks.executeTask(await container.resolve('GenerateDebugApkAndInstallOnDevice'));
        })
    );
    context.subscriptions.push(
        commands.registerCommand(
            COMMAND_ID_PREFIX + '.createactivity',
            container.resolve(NewActivity).getCommandFunction()
        )
    );
    context.subscriptions.push(
        commands.registerCommand(
            COMMAND_ID_PREFIX + '.createservice',
            container.resolve(NewService).getCommandFunction()
        )
    );
    return true;
}

type InitialieationSucces = 'ok';
type InitialieationFailure = Error;
type InitializationCancel = 'cancel';
type InitializeResult = InitialieationSucces | InitialieationFailure | InitializationCancel;

function isOk(initializeResult: InitializeResult): initializeResult is InitialieationSucces {
    return initializeResult === 'ok';
}
function isCancel(initializeResult: InitializeResult): initializeResult is InitializationCancel {
    return initializeResult === 'cancel';
}
function isError(initializeResult: InitializeResult): initializeResult is InitialieationFailure {
    return !isOk(initializeResult) && !isCancel(initializeResult);
}
function isFixableError(initializeResult: InitialieationFailure): initializeResult is FixableError {
    return 'possibleFix' in initializeResult;
}
async function initialize(): Promise<InitializeResult> {
    return window.withProgress(
        { location: ProgressLocation.Notification, title: 'Initialize Android', cancellable: true },
        async (progress, token) => {
            let completed = 0;
            const report = (percent: number, message: string) => {
                progress.report({ increment: percent - completed, message });
                completed = percent;
            };
            return initializeProject(token, report);
        }
    );
}

async function initializeProject(
    token: CancellationToken,
    report: (percent: number, message: string) => void
): Promise<InitializeResult> {
    report(5, 'Checking Java');
    try {
        if (!(await container.resolve(JavaService).isToolInstalled())) {
            throw new Error("Can't find java at JAVA_HOME.");
        }
    } catch (e: unknown) {
        return new JavaNotFoundError((e as Error).message);
    }
    if (token.isCancellationRequested) {
        return 'cancel';
    }
    report(10, 'Checking Android SDK');
    try {
        if (!(await container.resolve(AndroidSDKService).isToolInstalled())) {
            throw new Error('Android SDK not found.');
        }
    } catch (e: unknown) {
        return new AndroidSDKNotfoundError((e as Error).message);
    }
    if (token.isCancellationRequested) {
        return 'cancel';
    }
    try {
        report(15, 'Checking android.jar');
        if (!(await container.resolve(AndroidJarSDKService).isToolInstalled())) {
            throw new Error('Android.jar not found.');
        }
        if (token.isCancellationRequested) {
            return 'cancel';
        }
        report(20, 'Checking apksigner');
        if (!(await container.resolve(ApksignerService).isToolInstalled())) {
            throw new Error('apksigner not found.');
        }
        if (token.isCancellationRequested) {
            return 'cancel';
        }
        report(25, 'Checking zipalign');
        if (!(await container.resolve(ZipalignService).isToolInstalled())) {
            throw new Error('zipalign not found.');
        }
        if (token.isCancellationRequested) {
            return 'cancel';
        }
        report(30, 'Checking adb');
        if (!(await container.resolve(AdbService).isToolInstalled())) {
            throw new Error('adb not found.');
        }
    } catch (e: unknown) {
        return new AndroidComponentNotfoundError((e as Error).message);
    }
    if (token.isCancellationRequested) {
        return 'cancel';
    }
    report(35, 'Checking the Gradle wrapper');
    try {
        if (!(await container.resolve(GradleService).isToolInstalled())) {
            return new Error('Gradle not found in the project.');
        }
        if (token.isCancellationRequested) {
            return 'cancel';
        }
        report(40, 'Preparing the Gradle wrapper');
        await container.resolve(GradleService).markAsExecutable();
    } catch (e: unknown) {
        return new Error("Can't interact with gradle.\n" + (e as Error).message);
    }
    if (token.isCancellationRequested) {
        return 'cancel';
    }
    report(45, 'Generating Android resources');
    try {
        await checkRJar();
    } catch (e: unknown) {
        return new RjarError("Can't generate resources.");
    }
    if (token.isCancellationRequested) {
        return 'cancel';
    }
    report(75, 'Downloading Gradle dependencies');
    try {
        await downloadDependencies(container.resolve(GradleService), container.resolve(LogService));
    } catch (e: unknown) {
        return new Error("Can't update app dependencies.");
    }
    if (token.isCancellationRequested) return 'cancel';
    report(100, 'Android project ready');
    return 'ok';
}
async function checkRJar() {
    const rJarPresent: boolean = await new Promise((res) => {
        glob(
            '/**/R.jar',
            {
                cwd: projectFolder().uri.fsPath,
                absolute: true,
                root: projectFolder().uri.fsPath,
            },
            (err: Error | null, matches: string[]) => {
                if (err != undefined || matches.length == 0) {
                    return res(false);
                }
                res(true);
            }
        );
    });

    if (!rJarPresent) {
        const generateResourcesTask =
            await container.resolve<Promise<GenerateResourcesTask>>('GenerateResourcesTask');
        await new Promise<void>((res, rej) => {
            generateResourcesTask.showMessage = false;
            generateResourcesTask.disablePreTask();
            generateResourcesTask.onTaskFinished = function (exitCode: number) {
                if (exitCode === 0) {
                    res();
                } else {
                    rej();
                }
            };
            tasks.executeTask(generateResourcesTask);
        });
    }
}

async function downloadDependencies(gradleService: GradleService, logService: LogService) {
    return gradleService.getExecutablePath().then((gradleExecutablePath) => {
        return new Promise<void>((res, rej) => {
            const process = spawn(
                gradleExecutablePath,
                ['--watch-fs', '--parallel', '--build-cache', 'dependencies'],
                {
                    cwd: projectFolder().uri.fsPath,
                    env: toolEnv(true),
                    shell: toolEnv(true).OS === 'Windows_NT',
                }
            );
            process.stdout.on('data', (b: Buffer) => logService.appendLine(b.toString()));
            process.stderr.on('data', (b: Buffer) => logService.appendLine(b.toString()));
            process.on('close', async (code: number) => {
                if (code === 0) {
                    res();
                } else {
                    rej();
                }
            });
            process.on('error', async () => {
                rej("Can't run gradlew dependencies");
            });
        });
    });
}
