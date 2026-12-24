import { container, singleton } from 'tsyringe';
import { ExtensionContext, ProgressLocation, window } from 'vscode';
import { listSdkPackages } from './Toolchain';

@singleton()
export class GuiSdkManagerService {
    public async launch() {
        const context = container.resolve<ExtensionContext>('context');
        const manager = await window.withProgress(
            {
                location: ProgressLocation.Notification,
                title: 'Loading Android SDK packages',
            },
            () => listSdkPackages(context)
        );
        if (!manager) return;
        if (!manager.items.length)
            throw new Error('No Android SDK packages available. Check your connection.');
        const selected = await window.showQuickPick(manager.items, {
            canPickMany: true,
            matchOnDetail: true,
            placeHolder: 'Select packages to install in ' + manager.sdk,
        });
        if (!selected || !selected.length) return;
        const packages = selected.map((item) => item.label);
        const choice = await window.showInformationMessage(
            'Install ' + packages.join(', ') + ' in ' + manager.sdk + '?',
            'Install packages',
            'Cancel'
        );
        if (choice !== 'Install packages') return;
        await window.withProgress(
            { location: ProgressLocation.Notification, title: 'Installing Android SDK packages' },
            () => manager.install(packages)
        );
        window.showInformationMessage('Android SDK packages installed.');
    }
}
