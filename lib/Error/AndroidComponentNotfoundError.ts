import { container } from 'tsyringe';
import { GuiSdkManagerService } from '../Services/Tools/GuiSdkManagerService';
import { ClickableOption, FixableError } from './FixableError';

export { AndroidComponentNotfoundError };

class AndroidComponentNotfoundError extends FixableError {
    public possibleFix: ClickableOption = [
        {
            name: 'Install missing components',
            callback: async function () {
                await container.resolve(GuiSdkManagerService).launch();
            },
        },
    ];
}
