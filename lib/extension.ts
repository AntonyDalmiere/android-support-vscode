'use strict';

import 'reflect-metadata';
import 'source-map-support/register';
import { container, Lifecycle } from 'tsyringe';
import { commands, ExtensionContext, window, workspace } from 'vscode';
import { NewActivity } from './Command/NewActivity';
import { NewService } from './Command/NewService';
import { FileListenerService } from './Services/FileListenerService';
import './Services/JavaLanguageClientService';
import './Services/KotlinLanguageClientService';
import { LogService } from './Services/LogService';
import { ProgressService } from './Services/ProgressService';
import { AdbService } from './Services/Tools/AdbService';
import { AndroidJarSDKService } from './Services/Tools/AndroidJarSDKService';
import { AndroidSDKService } from './Services/Tools/AndroidSDKService';
import { ApksignerService } from './Services/Tools/ApksignerService';
import { GradleService } from './Services/Tools/GradleService';
import { GuiSdkManagerService } from './Services/Tools/GuiSdkManagerService';
import { JavaService } from './Services/Tools/JavaService';
import { bootstrap } from './bootstrap';
import { NewProjectService } from './Services/NewProjectService';
import { ensureTools, toolEnv } from './Services/Tools/Toolchain';

const COMMAND_ID_PREFIX = 'android';

/** Called when extension is activated */
export async function activate(context: ExtensionContext) {
    container.register('context', { useValue: context });
    container.register<LogService>(LogService, { useClass: LogService }, { lifecycle: Lifecycle.Singleton });
    container.register<ProgressService>(
        ProgressService,
        { useClass: ProgressService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<FileListenerService>(
        FileListenerService,
        { useClass: FileListenerService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<GradleService>(
        GradleService,
        { useClass: GradleService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<ApksignerService>(
        ApksignerService,
        { useClass: ApksignerService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<AndroidJarSDKService>(
        AndroidJarSDKService,
        { useClass: AndroidJarSDKService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<AndroidSDKService>(
        AndroidSDKService,
        { useClass: AndroidSDKService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<AdbService>(AdbService, { useClass: AdbService }, { lifecycle: Lifecycle.Singleton });
    container.register<JavaService>(
        JavaService,
        { useClass: JavaService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<GuiSdkManagerService>(
        GuiSdkManagerService,
        { useClass: GuiSdkManagerService },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<NewActivity>(
        NewActivity,
        { useClass: NewActivity },
        { lifecycle: Lifecycle.Singleton }
    );
    container.register<NewService>(NewService, { useClass: NewService }, { lifecycle: Lifecycle.Singleton });
    container.register<NewProjectService>(
        NewProjectService,
        { useClass: NewProjectService },
        { lifecycle: Lifecycle.Singleton }
    );

    let ready = false;
    let opening: Promise<boolean> | undefined;
    async function openProject(): Promise<boolean> {
        if (ready) return true;
        if (!opening) {
            opening = bootstrap()
                .then((result) => (ready = result))
                .finally(() => {
                    opening = undefined;
                });
        }
        return opening;
    }

    const hasProject = async () => (await workspace.findFiles('**/AndroidManifest.xml', null, 1)).length > 0;
    context.subscriptions.push(
        commands.registerCommand(COMMAND_ID_PREFIX + '.launchsdkmanagergui', async () => {
            if (!(await ensureTools(context))) return;
            if (!ready && (await hasProject())) await openProject();
            const action = await window.showInformationMessage(
                'Android SDK ready at ' + toolEnv().ANDROID_HOME,
                'Open SDK Manager'
            );
            if (action) {
                try {
                    await container.resolve(GuiSdkManagerService).launch();
                } catch (e) {
                    window.showErrorMessage(e instanceof Error ? e.message : String(e));
                }
            }
        })
    );

    if (await hasProject()) {
        if (await ensureTools(context)) await openProject();
    } else {
        context.subscriptions.push(
            commands.registerCommand(COMMAND_ID_PREFIX + '.createproject', async () => {
                if (!(await container.resolve(NewProjectService).createNewProject())) return;
                if ((await ensureTools(context)) && (await openProject())) {
                    window.showInformationMessage('Project created successfully');
                }
            })
        );
    }
}
