import { BaseService } from "../BaseService";

export {IToolService};

abstract class IToolService extends BaseService{

    abstract readonly toolName : string;
    
    abstract getExecutablePath() : string | Promise<string>;

    public async buildCommandLine(...args : string[]) : Promise<string>{
        return await this.getExecutablePath() + " " + args.join(" ");
    }

    public async isToolInstalled(): Promise<boolean> {
        try{
            if(await this.getExecutablePath() != ""){
                return true;
            }
            return false;
        }
        catch{
            return false;
        }
    }
}

