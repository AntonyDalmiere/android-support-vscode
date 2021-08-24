import { ChildProcess } from "child_process";
import { EventEmitter, Pseudoterminal } from "vscode";

export{CustomTerminal};

class CustomTerminal implements Pseudoterminal{
    private process : ChildProcess;
    private writeEmitter = new EventEmitter<string>();
    private closeEmitter = new EventEmitter<number>();
  
    constructor(process : ChildProcess){
      this.process = process;
      this.process.stdout.on("data",(b : Buffer) => {this.writeEmitter.fire(b.toString())});
    }

    public open(){
      this.process.on("close",(code) => {this.closeEmitter.fire(code)});
    }

    public close(){
      this.process.kill();
    }
    
    public onDidWrite = this.writeEmitter.event;
    public onDidClose = this.closeEmitter.event;
  
  }