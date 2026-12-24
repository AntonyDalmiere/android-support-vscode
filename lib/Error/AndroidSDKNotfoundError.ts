import { commands, env, Uri } from 'vscode';
import { ClickableOption, FixableError } from './FixableError';

export { AndroidSDKNotfoundError };

class AndroidSDKNotfoundError extends FixableError {
    public possibleFix: ClickableOption = [
        {
            name: 'Download Android SDK',
            callback: async function () {
                await env.openExternal(Uri.parse('https://developer.android.com/studio/releases/sdk-tools'));
            },
        },
        {
            name: 'Set android SDK path',
            callback: async function () {
                await commands.executeCommand('workbench.action.openSettings', 'android.sdkLocation');
            },
        },
    ];
}
