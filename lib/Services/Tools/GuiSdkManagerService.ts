import { IToolService } from "./IToolService";
import { dirname, resolve } from "path";
import { container, singleton } from "tsyringe";
import { ExtensionContext } from "vscode";
import { ChildProcess, spawn } from "child_process";
import { JavaService } from "./JavaService";
import { AndroidSDKService } from "./AndroidSDKService";
import isWindows = require("is-windows")
export { GuiSdkManagerService };

@singleton()
class GuiSdkManagerService extends IToolService {
    toolName: string = "guisdkmanager";
    getExecutablePath(): string {
        let extensionpath: string = (container.resolve("context") as ExtensionContext).extensionPath;
        let sdkmanagerJarPath: string = resolve(extensionpath, "sdktools", isWindows() ? "windows" : "linux", "lib", "sdkmanager.jar");
        return sdkmanagerJarPath;
    }

    public async launch() {
        return new Promise<void>(async (res) => {
            let java_path = await container.resolve(JavaService).getExecutablePath();

            // let toolsdir = resolve(dirname(this.getExecutablePath()), "..");
            let toolsdir = resolve(container.resolve(AndroidSDKService).getExecutablePath(), "tools");
            let arch = (await new Promise<string>((res) => {
                let archqueryResult: string = "";
                let archqueryProcess: ChildProcess = spawn(java_path, [
                    "-jar",
                    resolve(dirname(this.getExecutablePath()), "archquery.jar")
                ], { shell: true });
                archqueryProcess.stdout.on("data", (buffer: Buffer) => { archqueryResult += buffer.toString() });
                archqueryProcess.stderr.on("data", (buffer: Buffer) => { archqueryResult += buffer.toString() });
                archqueryProcess.on("exit", () => { res(archqueryResult) });
            })).trim();
            let swtPath: string = resolve(dirname(this.getExecutablePath()), arch, "swt.jar");
            let classpaths: Array<string> = [
                this.getExecutablePath(),
                resolve(dirname(this.getExecutablePath()), "swtmenubar.jar"),
                swtPath
            ];

            let args = [
                "-Dcom.android.sdkmanager.toolsdir=" + toolsdir,
                "-classpath",
                "\"" + classpaths.join(":") + "\"",
                "com.android.sdkmanager.Main"
            ];
            let a = spawn(java_path, args, { shell: true });
            // a.stdout.on("data", (b: Buffer) => console.log(b.toString()));
            // a.stderr.on("data", (b: Buffer) => console.log(b.toString()));
            // console.log(args.join(" "));
            a.on("close", () => { res })
        });
    }

}

