import { workspace } from 'vscode';

export function projectFolder() {
    const folder = workspace.workspaceFolders?.[0];
    if (!folder) throw new Error('Open an Android project folder first.');
    return folder;
}
