import requireDir = require("require-dir");
import { container } from "tsyringe";
import { tasks } from "vscode";
import { BaseTask } from "./BaseTask";

export { getAllTask, getAllTaskName };

requireDir(".");


async function getAllTask() : Promise<BaseTask[]>{
    let tasklst = container.resolveAll<Promise<BaseTask>>("BaseTask");
    return Promise.all(tasklst);
}

async function getAllTaskName() : Promise<string[]>{
    let ta = await tasks.fetchTasks({type : "android"});
    return ta.map(t => {
        return t.definition.name;
    });
}

