import { container } from 'tsyringe';
import { commands, tasks } from 'vscode';
import { GenerateResourcesTask } from '../Tasks/generateResourcesTask';
import { ClickableOption, FixableError } from './FixableError';

export { RjarError };

class RjarError extends FixableError {
    public possibleFix: ClickableOption = [
        {
            name: 'Rebuild project',
            callback: async function () {
                container
                    .resolve<Promise<GenerateResourcesTask>>('GenerateResourcesTask')
                    .then(function (generateResourcesTask) {
                        generateResourcesTask.showMessage = false;
                        generateResourcesTask.disablePreTask();
                        generateResourcesTask.onTaskFinished = function (exitCode: number) {
                            if (exitCode === 0) {
                                commands.executeCommand('workbench.action.reloadWindow');
                            }
                        };
                        tasks.executeTask(generateResourcesTask);
                    });
            },
        },
    ];
}
