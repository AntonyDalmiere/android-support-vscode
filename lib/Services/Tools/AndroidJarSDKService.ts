import { container, singleton } from 'tsyringe';
import { AndroidSDKService } from './AndroidSDKService';
import { IToolService } from './IToolService';
import glob = require('glob');

export { AndroidJarSDKService };

@singleton()
class AndroidJarSDKService extends IToolService {
    toolName: string = 'android SDK';
    getExecutablePath(): Promise<string> {
        const emplacement = container.resolve(AndroidSDKService).getExecutablePath();
        return new Promise<string>((res, rej) => {
            glob(
                '/**/android.jar',
                {
                    cwd: emplacement,
                    absolute: true,
                    root: emplacement,
                },
                (err: Error | null, matches: string[]) => {
                    if (err != undefined || matches.length == 0) {
                        rej('Android.jar not found.');
                    }
                    /* Add each android.jar in classpath. */
                    res(matches[0]);
                }
            );
        });
    }
}
