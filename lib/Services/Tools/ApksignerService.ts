import { dirname, join } from 'path';
import { toolEnv } from './Toolchain';
import glob = require('glob');
import { container, singleton } from 'tsyringe';
import { CommandInfo } from '../../Tasks/DoubleCommandCustomTerminal';
import { IToolService } from './IToolService';
import { AndroidSDKService } from './AndroidSDKService';

export { ApksignerService };

@singleton()
class ApksignerService extends IToolService {
    public toolName: string = 'apksigner';

    public getExecutablePath(): Promise<string> {
        return new Promise((res, rej) => {
            const androidSdkPath = container.resolve(AndroidSDKService).getExecutablePath();
            glob(
                '/**/apksigner?(.bat|.exe)',
                {
                    cwd: androidSdkPath,
                    absolute: true,
                    root: androidSdkPath,
                },
                (err: Error | null, matches: string[]) => {
                    if (err != undefined || matches.length == 0) {
                        rej(
                            `Can't locate apksigner at ${androidSdkPath || 'ANDROID_SDK_ROOT'} because of ${err?.message}.`
                        );
                    }
                    /* Add each apksigner in classpath. */
                    res(matches[0]);
                }
            );
        });
    }

    public async signApk(inputParameter: ApksignerCommandlineType): Promise<CommandInfo> {
        const env: Record<string, string> = {};
        const args = [
            '-jar',
            join(dirname(await this.getExecutablePath()), 'lib', 'apksigner.jar'),
            'sign',
            '--ks',
            inputParameter.keyStoreFile,
        ];
        if (inputParameter.keyalias) args.push('--ks-key-alias', inputParameter.keyalias);
        if (inputParameter.kspass) {
            env.ANDROID_STORE_PASS = inputParameter.kspass;
            args.push('--ks-pass', 'env:ANDROID_STORE_PASS');
        }
        if (inputParameter.keypass) {
            env.ANDROID_KEY_PASS = inputParameter.keypass;
            args.push('--key-pass', 'env:ANDROID_KEY_PASS');
        }
        args.push(inputParameter.outputPath);
        const javaHome = toolEnv().JAVA_HOME;
        if (!javaHome) throw new Error('Java is not configured.');
        return {
            execPath: join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'),
            args,
            env,
        };
    }
}

type ApksignerCommandlineType = {
    keyStoreFile: string;
    keypass: string;
    keyalias: string;
    kspass: string;
    outputPath: string;
};
