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
        const installed = new Set(manager.items.filter((item) => item.picked).map((item) => item.label));
        const selected = await window.showQuickPick(manager.items, {
            canPickMany: true,
            matchOnDetail: true,
            placeHolder: 'Check to install or uncheck to uninstall. Press Enter to review changes.',
        });
        if (!selected) return;

        const wanted = new Set(selected.map((item) => item.label));
        const install = [...wanted].filter((id) => !installed.has(id));
        const uninstall = [...installed].filter((id) => !wanted.has(id));
        if (!install.length && !uninstall.length) return;

        const changes = ['SDK: ' + manager.sdk];
        if (install.length) changes.push('Install: ' + install.join(', '));
        if (uninstall.length) changes.push('Uninstall: ' + uninstall.join(', '));
        let action = 'Apply changes';
        if (!uninstall.length) action = 'Install packages';
        if (!install.length) action = 'Uninstall packages';
        const choice = await window.showWarningMessage(
            'Apply Android SDK changes?',
            { modal: true, detail: changes.join('\n\n') },
            action
        );
        if (choice !== action) return;

        await window.withProgress(
            { location: ProgressLocation.Notification, title: 'Updating Android SDK packages' },
            async (progress) => {
                // Keep the installed packages if downloading or licensing a replacement fails.
                if (install.length) {
                    progress.report({ message: 'Installing ' + install.join(', ') });
                    await manager.install(install);
                }
                if (uninstall.length) {
                    progress.report({ message: 'Uninstalling ' + uninstall.join(', ') });
                    await manager.uninstall(uninstall);
                }
            }
        );
        window.showInformationMessage('Android SDK packages updated.');
    }
}
