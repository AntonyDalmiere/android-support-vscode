import { container } from "tsyringe";
import { tasks } from "vscode";
import { BaseTask } from "./BaseTask";
import "./generateDebugApk";
import './cleanProjectTask';
import './generateReleaseApk';
import './generateReleaseSignedApk';
import './generateResourcesTask';
import './generateDebugApkAndInstall';

export { getAllTask, getAllTaskName, registerBuildTask };


async function getAllTask(): Promise<BaseTask[]> {
    let tasklst = container.resolveAll<Promise<BaseTask>>("BaseTask");
    return Promise.all(tasklst);
}

async function getAllTaskName(): Promise<string[]> {
    let ta = await tasks.fetchTasks({ type: "android" });
    return ta.map(t => {
        return t.definition.name;
    });
}

async function registerBuildTask(): Promise<void> {
    let taskToBeRegistered: BaseTask[] = await getAllTask();
    tasks.registerTaskProvider("android", {
        provideTasks: () => { return taskToBeRegistered },
        resolveTask: () => undefined
    });
}
