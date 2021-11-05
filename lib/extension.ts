'use strict';

import "reflect-metadata";
import 'source-map-support/register';
import { container, Lifecycle } from "tsyringe";
import { commands, ExtensionContext, window, workspace } from 'vscode';
import { NewActivity } from "./Command/NewActivity";
import { NewService } from "./Command/NewService";
import { FileListenerService } from "./Services/FileListenerService";
import "./Services/JavaLanguageClientService";
import "./Services/KotlinLanguageClientService";
import { LogService } from "./Services/LogService";
import { ProgressService } from "./Services/ProgressService";
import { AdbService } from "./Services/Tools/AdbService";
import { AndroidJarSDKService } from "./Services/Tools/AndroidJarSDKService";
import { AndroidSDKService } from "./Services/Tools/AndroidSDKService";
import { ApksignerService } from "./Services/Tools/ApksignerService";
import { GradleService } from "./Services/Tools/GradleService";
import { GuiSdkManagerService } from "./Services/Tools/GuiSdkManagerService";
import { JavaService } from "./Services/Tools/JavaService";
import { bootstrap } from "./bootstrap";
import { NewProjectService } from "./Services/NewProjectService";
import sleep from 'sleep-promise';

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
    container.register<NewActivity>(NewActivity, { useClass: NewActivity }, { lifecycle: Lifecycle.Singleton });
    container.register<NewService>(NewService, { useClass: NewService }, { lifecycle: Lifecycle.Singleton });
    container.register<NewProjectService>(NewProjectService, { useClass: NewProjectService }, { lifecycle: Lifecycle.Singleton });

    context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".launchsdkmanagergui", async () => {
        try {
            await container.resolve(GuiSdkManagerService).launch();
        } catch (e) {
            window.showErrorMessage(e.message);
        }
    }));

    let projectAlreadyExist: boolean = (await workspace.findFiles("**/AndroidManifest.xml", null, 1)).length > 0;
    if (projectAlreadyExist) {
        await bootstrap();
    }
    else {
        context.subscriptions.push(commands.registerCommand(COMMAND_ID_PREFIX + ".createproject", async () => {
            let projectCreated = await container.resolve(NewProjectService).createNewProject();
            if (projectCreated) {
                await sleep(500)
                let projectOpened: boolean = await bootstrap();
                if (projectOpened) {
                    window.showInformationMessage("Project created successfully");
                }
            }
        }));

    }

}
// this method is called when your extension is deactivated
export function deactivate() {
}
