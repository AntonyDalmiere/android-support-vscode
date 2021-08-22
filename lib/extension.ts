'use strict';

import "reflect-metadata";
import 'source-map-support/register';
import { container, Lifecycle } from "tsyringe";
import { ExtensionContext } from 'vscode';
import { FileListenerService } from "./Services/FileListenerService";
import { GradleService } from "./Services/GradleService";
import { LanguageClientService } from "./Services/LanguageClientService";
import { LogService } from "./Services/LogService";
import { ProgressService } from "./Services/ProgressService";





/** Called when extension is activated */
export async function activate(context: ExtensionContext) {
    container.register("context", {useValue: context});
    container.register<LogService>(LogService, {useClass: LogService}, { lifecycle: Lifecycle.Singleton });
    container.register<ProgressService>(ProgressService, {useClass: ProgressService}, { lifecycle: Lifecycle.Singleton });
    container.register<FileListenerService>(FileListenerService, {useClass: FileListenerService}, { lifecycle: Lifecycle.Singleton });
    container.register<GradleService>(GradleService, {useClass: GradleService}, { lifecycle: Lifecycle.Singleton });
    container.register<LanguageClientService>(LanguageClientService, {useClass: LanguageClientService}, { lifecycle: Lifecycle.Singleton });



    let logService : LogService = container.resolve(LogService);    
    
    container.resolve(GradleService).registerBuildTask();

    let languageClientService : LanguageClientService = container.resolve(LanguageClientService);
    let disposable = await languageClientService.launchServer();
    logService.appendLine('Activated Android client.');
    // Options to control the language client
    context.subscriptions.push(disposable);
  

}

// this method is called when your extension is deactivated
export function deactivate() {
}
