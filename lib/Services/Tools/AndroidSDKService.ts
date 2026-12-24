import { toolEnv } from './Toolchain';
import { IToolService } from './IToolService';
import { container, singleton } from 'tsyringe';
import { promises as fs } from 'fs';
import { LogService } from '../LogService';

export { AndroidSDKService };

@singleton()
class AndroidSDKService extends IToolService {
    readonly toolName = 'androidsdk';
    getExecutablePath(): string {
        return toolEnv().ANDROID_SDK_ROOT!;
    }
    public markAsExecutable(): Promise<void> {
        throw new CantMarkAsExecutableError();
    }

    public async isToolInstalled(): Promise<boolean> {
        try {
            await fs.access(this.getExecutablePath());
            container.resolve(LogService).appendLine(`Android sdk folder at : ${this.getExecutablePath()}`);
            return true;
        } catch (_) {
            return false;
        }
    }
}

class CantMarkAsExecutableError extends Error {
    constructor() {
        super("Can't mark tool as executable. Maybe it's not a file.");
    }
}
