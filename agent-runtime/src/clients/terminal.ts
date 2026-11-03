import pty, { type IPty } from 'node-pty'
import ShellClient from './shell-client.js'
import path from 'node:path'
import { getShellEnvironment, type ShellEnvironment } from './shell-environment.js'
import { processManager } from '../utils/process-manager.js'

export default class Terminal{

    private buffer: string[] = []

    private bufferSize = 0

    private readonly MAX_BUFFER_SIZE = 20 * 1024

    private ptyProcess:IPty|null = null;

    private dataCallBacks:Map<string, (...args: any[]) => void> = new Map<string, (...args: any[]) => void>()

    private readonly shellEnvironment: ShellEnvironment

    constructor(private readonly workspacePath: string) {
        this.shellEnvironment = getShellEnvironment()
    }

    public async start(){

        if(this.ptyProcess){
            console.error("terminal is already running")
            return;
        }

        const dependencyPaths = await ShellClient.getRuntimeDependencyEnvPaths()

        const env: NodeJS.ProcessEnv = {
            ...process.env,
            
            UV_DEFAULT_INDEX:'https://repo.huaweicloud.com/repository/pypi/simple',

            PIP_INDEX_URL:'https://repo.huaweicloud.com/repository/pypi/simple',

            npm_config_registry:'https://registry.npmmirror.com',

            PYTHONUTF8: '1',
            PYTHONIOENCODING: 'utf-8',
        }

        // Windows 环境变量名不区分大小写，统一 PATH 键
        const originalPathKey = Object.keys(env).find(
            key => key.toLowerCase() === 'path'
        )

        const originalPath = originalPathKey
            ? env[originalPathKey]
            : ''

        for (const key of Object.keys(env)) {
            if (key.toLowerCase() === 'path') {
                delete env[key]
            }
        }

        env.PATH = [
            ...dependencyPaths,
            originalPath ?? ''
        ].join(path.delimiter)


        this.ptyProcess = pty.spawn(
            this.shellEnvironment.shell,
            this.shellEnvironment.shellArgs, 
            {
                name:'xterm-color',
                cwd:this.workspacePath,
                env
            }
        )

        processManager.registerPty(this.ptyProcess)

        this.ptyProcess.onData(data => {
            this.dataCallBacks.get('data')?.(data)
            this.appendHistory(data)
        })

        this.ptyProcess.onExit(()=>{
            this.dataCallBacks.get("exit")?.()
        })
    }

    public getHistory(){
        return this.buffer.join('')
    }

    private appendHistory(data:string){
        // 单次输出超过限制，只保留最后部分
        if (data.length > this.MAX_BUFFER_SIZE) {
            data = data.slice(-this.MAX_BUFFER_SIZE)
        }
        this.buffer.push(data)
        this.bufferSize += data.length
        while (this.bufferSize > this.MAX_BUFFER_SIZE) {
            const removed = this.buffer.shift()
            if (removed) {
                this.bufferSize -= removed.length
            }
        }
    }

    public write(data:any){
        this.ptyProcess?.write(data)
    }

    public resize(cols: number, rows: number) {
        this.ptyProcess?.resize(cols, rows)
    }

    public on(event: "data"|"exit", callback: (...args: any[]) => void) {
        this.dataCallBacks.set(event, callback)
    }
}
