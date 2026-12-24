import glob = require('glob');
import { container, singleton } from 'tsyringe';
import { AndroidSDKService } from './AndroidSDKService';
import { IToolService } from './IToolService';
import which from 'which';
import any from 'promise.any';

export { AdbService };

@singleton()
class AdbService extends IToolService {
    toolName: string = 'adb';
    getExecutablePath(): Promise<string> {
        const androidSdlLocationPath: Promise<string> = new Promise((res, rej) => {
            const androidSdkPath = container.resolve(AndroidSDKService).getExecutablePath();
            glob(
                '/**/adb?(.bat|.exe)',
                {
                    cwd: androidSdkPath,
                    absolute: true,
                    root: androidSdkPath,
                },
                (err: Error | null, matches: string[]) => {
                    if (err != undefined || matches.length == 0) {
                        rej(`Can't locate adb at ${androidSdkPath || 'ANDROID_SDK_ROOT'} because of ${err}.`);
                    }
                    res(matches[0]);
                }
            );
        });
        const pathLocation: Promise<string> = which('adb');
        return any([androidSdlLocationPath, pathLocation]);
    }
}
