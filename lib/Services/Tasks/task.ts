import requireDir = require("require-dir");
import { container } from "tsyringe";
import { Task } from "vscode";
import { BaseTask } from "./BaseTask";

export { getAllTask, getAllTaskName };

requireDir(".");


async function getAllTask() : Promise<Task[]>{
    let tasklst = container.resolveAll<Promise<BaseTask>>("BaseTask");
    return Promise.all(tasklst);
}

async function getAllTaskName() : Promise<string[]>{
    let tasks = await getAllTask();
    return tasks.map(task => {
        return task.name;
    });
}

