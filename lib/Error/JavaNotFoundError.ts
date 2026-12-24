import { env, Uri } from 'vscode';
import { ClickableOption, FixableError } from './FixableError';

export { JavaNotFoundError };

class JavaNotFoundError extends FixableError {
    public possibleFix: ClickableOption = [
        {
            name: 'Download JDK',
            callback: async function () {
                await env.openExternal(Uri.parse('https://www.oracle.com/java/technologies/downloads/'));
            },
        },
    ];
}
