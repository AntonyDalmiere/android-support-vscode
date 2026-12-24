import glob = require('glob');
import { container } from 'tsyringe';
import { CommandInfo } from '../../Tasks/DoubleCommandCustomTerminal';
import { AndroidSDKService } from './AndroidSDKService';
import { IToolService } from './IToolService';

export { ZipalignService };

class ZipalignService extends IToolService {
    public toolName: string = 'zipalign';
    public getExecutablePath(): string | Promise<string> {
        return new Promise((res, rej) => {
            const androidSdkPath = container.resolve(AndroidSDKService).getExecutablePath();
            glob(
                '/**/zipalign?(.bat|.exe)',
                {
                    cwd: androidSdkPath,
                    absolute: true,
                    root: androidSdkPath,
                },
                (err: Error | null, matches: string[]) => {
                    if (err != undefined || matches.length == 0) {
                        rej(
                            `Can't locate zipalign at ${androidSdkPath || 'ANDROID_SDK_ROOT'} because of ${err}.`
                        );
                    }
                    res(matches[0]);
                }
            );
        });
    }

    public async zipalignApk(inputParameter: ZipalignCommandlineType): Promise<CommandInfo> {
        return {
            execPath: await this.getExecutablePath(),
            args: ['-f', '-v', '4', inputParameter.inputPath, inputParameter.outputPath],
        };
    }
}

type ZipalignCommandlineType = {
    inputPath: string;
    outputPath: string;
};
