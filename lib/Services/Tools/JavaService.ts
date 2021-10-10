import findJavaHome = require("find-java-home");
import { glob } from "glob";
import { container, singleton } from "tsyringe";
import { LogService } from "../LogService";
import { IToolService } from "./IToolService";

export { JavaService };

@singleton()
class JavaService extends IToolService {
    toolName: string = "java";
    getExecutablePath(): Promise<string> {
        return new Promise<string>((res, rej) => {
            findJavaHome({ allowJre: false }, (err, home: string) => {
                if (err) {
                    rej("Can't find java");
                }
                else {
                    glob("bin/java?(.exe)", { cwd: home, absolute: true }, (err, matches) => {
                        if (err || matches.length == 0) {
                            rej("Java installation corrupted.");
                        }
                        container.resolve(LogService).appendLine("Java found at : " + matches[0]);
                        res(matches[0]);
                    });
                }
            })
        });
    };
}
