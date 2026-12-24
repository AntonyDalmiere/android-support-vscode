import { join } from 'path';
import { singleton } from 'tsyringe';
import { IToolService } from './IToolService';
import { toolEnv } from './Toolchain';

@singleton()
export class JavaService extends IToolService {
    toolName = 'java';
    async getExecutablePath(): Promise<string> {
        return join(toolEnv().JAVA_HOME!, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    }
}
