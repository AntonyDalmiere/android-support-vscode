import { promises as fs } from 'fs';
import { BaseService } from '../BaseService';
export abstract class IToolService extends BaseService {
    abstract readonly toolName: string;
    abstract getExecutablePath(): string | Promise<string>;
    public async isToolInstalled(): Promise<boolean> {
        try {
            return Boolean(await this.getExecutablePath());
        } catch {
            return false;
        }
    }
    public async markAsExecutable(): Promise<void> {
        if (process.platform === 'win32') return;
        const executable = await this.getExecutablePath();
        const { mode } = await fs.stat(executable);
        await fs.chmod(executable, mode | 0o500);
    }
}
