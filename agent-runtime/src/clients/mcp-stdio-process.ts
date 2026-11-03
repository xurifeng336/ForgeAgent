import {spawn, type ChildProcessWithoutNullStreams} from "node:child_process"
import {getShellEnvironment,type ShellEnvironment} from "./shell-environment.js"
import ShellClient from "./shell-client.js"
import path from "node:path"
import type { McpConfig } from "./mcp-client.js"
import { processManager } from "../utils/process-manager.js"


export default class McpStdioProcess {

    private pendingRequests = new Map<string,
                                      {
                                            resolve: (data: string) => void
                                            reject: (error: Error) => void,
                                            timer: NodeJS.Timeout
                                       }
                                     >()
    private process: ChildProcessWithoutNullStreams | null = null
    private shellEnvironment: ShellEnvironment

    constructor(private readonly command: string,private readonly mcpConfig:McpConfig) {
        this.shellEnvironment = getShellEnvironment()
    }

    /**
     * 启动进程
     */
    public async  start(): Promise<void> {

        if (this.process) {
            console.error("mcp stdio process is already running")
            return;
        }

        let dependencyPaths = await ShellClient.getRuntimeDependencyEnvPaths()
        const mcpConfigEnv = this.mcpConfig.env ?? {}

        const env = {
            ...process.env,

            UV_DEFAULT_INDEX:'https://repo.huaweicloud.com/repository/pypi/simple',

            PIP_INDEX_URL:'https://repo.huaweicloud.com/repository/pypi/simple',

            npm_config_registry:'https://registry.npmmirror.com',

            // Python 标准输入输出统一使用 UTF-8
            PYTHONUTF8: '1',
            PYTHONIOENCODING: 'utf-8',

            ...mcpConfigEnv,
            
            PATH: [
                ...dependencyPaths,
                mcpConfigEnv.PATH ?? process.env.PATH ?? ''
            ].join(path.delimiter)
        }


        this.process = spawn(
            this.shellEnvironment.shell,
            [  ...this.shellEnvironment.shellArgs,
               this.shellEnvironment.commandArg,
               this.command
            ],
            {
                env,
                stdio: ["pipe", "pipe", "pipe"]
            }
        )

        processManager.register(this.process)

        this.process.stdout.on("data", (data) => {
            // console.log("mcp stdio process stdout:",data.toString())
          
            try{
                const message = JSON.parse(data.toString())
                const id = message.id
                const pending = this.pendingRequests.get(id)
                if (!pending) {
                    return
                }
                clearTimeout(pending.timer)
                this.pendingRequests.delete(id)
                pending.resolve(message)
            }catch(e){
                
            }
           
        })

        this.process.stderr.on("data", (data) => {
            console.error("mcp stdio process stderr:",data.toString())
        })

        this.process.on("exit", (code) => {
            console.log(`mcp stdio process exited with code: ${code}`)
        })

        this.process.on("error", (error) => {
            console.error(`mcp stdio process error: ${error}`)
        })
    }

    /**
     * 写入 stdin
     */
    public async write(data: Object,id:string): Promise<any> {

        if (!this.process) {
            throw new Error("mcp stdio process is not running")
        }

        return new Promise((resolve, reject) => {

            const timer = setTimeout(() => {
                this.pendingRequests.delete(id)
                reject(
                    new Error(
                        `mcp request timeout: ${id}`
                    )
                )
            }, 1000*60)

            this.pendingRequests.set(id, {
                resolve,
                reject,
                timer
            })

            this.process!.stdin.write(JSON.stringify(data) + "\n")
        })
    }



    /**
     * 判断进程是否正在运行
     */
    public isRunning(): boolean {
        return this.process !== null
    }

    /**
     * 关闭 stdin
     */
    public end(): void {

        if (!this.process) {
            return
        }

        this.process.stdin.end()
    }

    /**
     * 终止进程
     */
    public kill(signal: NodeJS.Signals = "SIGTERM"): void {

        if (!this.process) {
            return
        }

        this.process.kill(signal)
        this.process = null
    }

    /**
     * 获取底层 ChildProcess
     */
    public getProcess(): ChildProcessWithoutNullStreams | null {
        return this.process
    }

    /**
     * 获取 Shell 环境
     */
    public getEnvironment(): ShellEnvironment {
        return this.shellEnvironment
    }
}
