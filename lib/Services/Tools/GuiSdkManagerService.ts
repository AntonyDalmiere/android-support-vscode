import { container, singleton } from 'tsyringe';
import { ExtensionContext, ProgressLocation, QuickPickItem, QuickPickItemKind, window } from 'vscode';
import { groupSdkPackages } from './SdkPackages';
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
        const installed = new Set(manager.items.filter((item) => item.installed).map((item) => item.id));
        const picks: (QuickPickItem & { packageId?: string })[] = [];
        for (const group of groupSdkPackages(manager.items)) {
            picks.push({ kind: QuickPickItemKind.Separator, label: group.heading });
            for (const pkg of group.items) {
                picks.push({
                    packageId: pkg.id,
                    label: pkg.name,
                    description: pkg.installed ? 'Installed · ' + pkg.version : pkg.version,
                    detail: pkg.id,
                    picked: pkg.installed,
                });
            }
        }
        const selected = await window.showQuickPick(picks, {
            canPickMany: true,
            matchOnDetail: true,
            matchOnDescription: true,
            placeHolder: 'Check to install or uncheck to uninstall. Click OK to review changes.',
        });
        if (!selected) return;

        const wanted = new Set(selected.flatMap((item) => (item.packageId ? [item.packageId] : [])));
        const install = [...wanted].filter((id) => !installed.has(id));
        const uninstall = [...installed].filter((id) => !wanted.has(id));
        if (!install.length && !uninstall.length) return;

        const changes: string[] = [];
        if (uninstall.length) changes.push('Uninstall: ' + uninstall.join(', '));
        if (install.length) changes.push('Install: ' + install.join(', '));
        let action = 'Apply changes';
        if (!uninstall.length) action = 'Install packages';
        if (!install.length) action = 'Uninstall packages';
        const summary = changes.join(' · ') + ' · SDK: ' + manager.sdk;
        const choice = await window.showWarningMessage(summary, action, 'Cancel');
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
        window.showInformationMessage('Android SDK packages updated. ' + changes.join(' · '));
    }
}
