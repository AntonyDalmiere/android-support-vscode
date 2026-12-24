import { dirname } from 'path';
import { container, registry } from 'tsyringe';
import { CustomExecution, Pseudoterminal, tasks, Uri, window, workspace } from 'vscode';
import { ApksignerService } from '../Services/Tools/ApksignerService';
import { BaseTask } from './BaseTask';
import { FailingCustomTerminal } from './FailingCustomTerminal';
import { GenerateReleaseApkTask } from './generateReleaseApk';
import { DoubleCommandCustomTerminal, CommandInfo } from './DoubleCommandCustomTerminal';
import { ZipalignService } from '../Services/Tools/ZipalignService';
export { GenerateReleaseSignedApkTask };

@registry([
    {
        token: 'BaseTask',
        useFactory: async () => {
            const r = new GenerateReleaseSignedApkTask();
            await r.init();
            return r;
        },
    },
    {
        token: 'GenerateReleaseSignedApkTask',
        useFactory: async () => {
            const r = new GenerateReleaseSignedApkTask();
            await r.init();
            return r;
        },
    },
])
class GenerateReleaseSignedApkTask extends BaseTask {
    constructor() {
        super('Generate a signed release apk ready to publish.');
    }

    async init() {
        this.execution = new CustomExecution(async (): Promise<Pseudoterminal> => {
            const keystoreFileArray = await window.showOpenDialog({
                canSelectFiles: true,
                canSelectFolders: false,
                canSelectMany: false,
                filters: {
                    Keystore: ['jks'],
                },
                openLabel: 'Select Keystore file.',
                title: 'Chose a keystore files',
            });

            if (keystoreFileArray == undefined) {
                return new FailingCustomTerminal('Task aborted.');
            }
            const keyalias = await window.showInputBox({
                prompt: 'Set as keyalias',
                title: "The name of the alias that represents the signer's private key and certificate data within the KeyStore. If the KeyStore associated with the signer contains multiple keys, you must specify this option.",
                placeHolder: 'Keyalias or leave blank if not needed.',
            });
            if (keyalias === undefined) {
                return new FailingCustomTerminal('Task aborted.');
            }
            const kspass = await window.showInputBox({
                prompt: 'Set as keystore password.',
                title: "The password for the KeyStore that contains the signer's private key and certificate. You must provide a password to open a KeyStore.",
                placeHolder: 'Kestore password or leave blank if not needed.',
                password: true,
            });
            if (kspass === undefined) {
                return new FailingCustomTerminal('Task aborted.');
            }
            const keypass = await window.showInputBox({
                prompt: "Set as signer's private key password.",
                title: "The password for the signer's private key, which is needed if the private key is password-protected.",
                placeHolder: 'Password or leave blank if not needed.',
                password: true,
            });
            if (keypass === undefined) {
                return new FailingCustomTerminal('Task aborted');
            }
            const keyStoreFile = keystoreFileArray[0].fsPath;
            const generateReleaseApk =
                await container.resolve<Promise<GenerateReleaseApkTask>>('GenerateReleaseApkTask');
            generateReleaseApk.showMessage = false;
            generateReleaseApk.disablePreTask();

            const [, generateReleaseApkExitCode] = await Promise.all([
                tasks.executeTask(generateReleaseApk),
                generateReleaseApk.waitForEnd(),
            ]);
            if (generateReleaseApkExitCode != 0) {
                return new FailingCustomTerminal("Can't generate APK.");
            }
            const inputs = await workspace.findFiles('**/build/outputs/apk/**/release/*-unsigned.apk');
            if (inputs.length !== 1) return new FailingCustomTerminal('Expected one unsigned release APK.');
            const outputZipalignedApk = Uri.joinPath(Uri.file(dirname(inputs[0].fsPath)), 'signedAPK.apk');

            const commandLineZipalign: CommandInfo = await container.resolve(ZipalignService).zipalignApk({
                inputPath: inputs[0].fsPath,
                outputPath: outputZipalignedApk.fsPath,
            });

            const commandLineApkSigner = await container.resolve(ApksignerService).signApk({
                keyStoreFile: keyStoreFile,
                keypass: keypass,
                keyalias: keyalias,
                kspass: kspass,
                outputPath: outputZipalignedApk.fsPath,
            });

            const doubleCommandCustomTerminal = new DoubleCommandCustomTerminal(
                commandLineZipalign,
                commandLineApkSigner
            );

            doubleCommandCustomTerminal.on('end', (code) => {
                this.onTaskFinished(code);
            });
            return doubleCommandCustomTerminal;
        });
    }

    protected async getOutputApk(): Promise<Uri | undefined> {
        return (await workspace.findFiles('**/build/outputs/apk/**/release/signedAPK.apk'))[0];
    }
}
