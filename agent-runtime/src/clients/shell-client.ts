import { exec, type ExecOptions } from "node:child_process"
import { promisify } from "node:util"
import { getShellEnvironment, type ShellEnvironment } from "./shell-environment.js"
import path from "node:path"
import fs from 'node:fs/promises'
import os from 'node:os'
import skillClient from "./skill-client.js"
import { processManager } from "../utils/process-manager.js"
import { AgentRunMode } from "../agent/agent-runtime.js"

const execAsync = promisify(exec)

export type ShellResult = {
    success: boolean
    returncode: number
    stdout: string
    stderr: string
}


export default class ShellClient {

    public static getRuntimeUpgradeDirectory(): string {
        const appData = ShellClient.getRuntimeAppDataDirectory()
        const upgradeDir = path.join(appData, 'upgrade')
        return upgradeDir;
    }

    public static getRuntimeSkillsDirectory(): string {
        const appData = ShellClient.getRuntimeAppDataDirectory()
        const skillsDir = path.join(appData, 'skills')
        return skillsDir;
    }

     public static getRuntimeModelsDirectory(): string {
        const appData = ShellClient.getRuntimeAppDataDirectory()
        const modelsDir = path.join(appData, 'models')
        return modelsDir;
    }

    public static getRuntimeMcpConfigDirectory(): string {
        const appData = ShellClient.getRuntimeAppDataDirectory()
        const mcpConfigDir = path.join(appData, 'mcp')
        return mcpConfigDir;
    }

    public static getRuntimeTasksDirectory(): string {
        const appData = ShellClient.getRuntimeAppDataDirectory()
        const mcpConfigDir = path.join(appData, 'tasks')
        return mcpConfigDir;
    }

    /*
     windows: C:\Users\user\AppData\Roaming\
     mac:     /Users/user/Library/Application Support/
     linux:   /home/user/.config/
    
    */
    private static getRuntimeAppDataDirectory(): string {
        const home = os.homedir()
        const appDataDir = process.platform === 'win32'
                            ? process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
                            : process.platform === 'darwin'
                                ? path.join(home, 'Library', 'Application Support')
                                : process.env.XDG_CONFIG_HOME && path.isAbsolute(process.env.XDG_CONFIG_HOME)
                                    ? process.env.XDG_CONFIG_HOME
                                    : path.join(home, '.config')
        return path.join(appDataDir, 'ForgeAgent', 'runtime')
    }



    private static getRuntimeDependenciesDirectory(): string | null {
        const appData = ShellClient.getRuntimeAppDataDirectory()

        if (!appData) {
            throw new Error('未找到 APPDATA 环境变量')
        }

        return path.join(
            appData,
            'dependencies'
        )
    }

    public static async getRuntimeDependencyCommands(): Promise<string[]> {
        // 服务端
        if (process.platform === "linux" && AgentRunMode === "server") {
            return [
                "ffmpeg",
                "ffprobe",
                "magick",
                "node",
                "npm",
                "npx",
                "pandoc",
                "python",
                "uv",
                "uvx",
                "soffice",
                "yt-dlp"
            ]
        }
        if (process.platform !== 'win32') {
            return []
        }

        const dependenciesDir = this.getRuntimeDependenciesDirectory()

        if (!dependenciesDir) {
            return []
        }

        try {
            const dependencies = await fs.readdir(
                dependenciesDir,
                { withFileTypes: true }
            )

            const commands: string[] = []

            for (const dependency of dependencies) {
                if (!dependency.isDirectory()) {
                    continue
                }

                const dependencyPath = path.join(
                    dependenciesDir,
                    dependency.name
                )

                const files = await fs.readdir(
                    dependencyPath,
                    { withFileTypes: true }
                )

                for (const file of files) {
                    if (
                        file.isFile() && (file.name.toLowerCase().endsWith('.exe') || file.name.toLowerCase().endsWith('.cmd'))
                    ) {
                        commands.push(
                            path.basename(file.name,path.extname(file.name))
                        )
                    }
                }
            }

            return [...new Set(commands)].sort()

        } catch {
            return []
        }
    }

    public static async getRuntimeDependencyEnvPaths(): Promise<string[]> {
        const dependenciesDir = ShellClient.getRuntimeDependenciesDirectory()

        if (!dependenciesDir) {
            return []
        }

        try {
            const entries = await fs.readdir(
                dependenciesDir,
                { withFileTypes: true }
            )

            return entries
                .filter(entry => entry.isDirectory() && entry.name !== '.temp')
                .flatMap(entry => {
                    const dir = path.join(dependenciesDir, entry.name)

                    return entry.name.toLowerCase() === 'python'
                        ? [dir, path.join(dir, 'Scripts')]
                        : [dir]
                })
        } catch {
            return []
        }
    }

    public toolsSchema():any[]{
        return [
            {
                name: "executeShell",
                description: "在工作区目录中执行 shell 命令。",
                inputSchema: {
                    type: "object",
                    properties: {
                        command: {
                            type: "string",
                            description: "要执行的 shell 命令。"
                        }
                    },
                    required: ["command"],
                }
            }
        ]
    }

    private readonly workspacePath: string
    private readonly shellEnvironment: ShellEnvironment

    constructor(workspacePath: string) {
        this.workspacePath = workspacePath
        this.shellEnvironment = getShellEnvironment()
    }

    public isWriteCommand(command: string): boolean {
        const patterns = [
            // PowerShell
            /\bSet-Content\b/i,
            /\bAdd-Content\b/i,
            /\bOut-File\b/i,
            /\bNew-Item\b/i,
            /\bRemove-Item\b/i,
            /\bCopy-Item\b/i,
            /\bMove-Item\b/i,
            /\bRename-Item\b/i,

            // Linux / macOS
            /(^|[;&|]\s*)rm\b/i,
            /(^|[;&|]\s*)mv\b/i,
            /(^|[;&|]\s*)cp\b/i,
            /(^|[;&|]\s*)mkdir\b/i,
            /(^|[;&|]\s*)touch\b/i,
            /(^|[;&|]\s*)tee\b/i,

            // 重定向
            />\s*[^>]/,
            />>/,
        ]

        return patterns.some(pattern =>
            pattern.test(command)
        )
    }

    public async runWithName(name: string,aguments:{command: string,
                                                    onProcess?: (pid: number | undefined) => void}
                            ): Promise<ShellResult>{
        return await this.executeShell(aguments.command,300,aguments.onProcess)
    }

    public async executeShell(command: string, timeout: number = 300,onProcess?:(pid:number|undefined)=>void): Promise<ShellResult> {

        let actualCommand = command
        if (this.shellEnvironment.shellName === "powershell" || this.shellEnvironment.shellName === "pwsh") {
            actualCommand = `
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force;
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false);
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false);
$OutputEncoding = [Console]::OutputEncoding;

$PSDefaultParameterValues['Get-Content:Encoding'] = 'UTF8';
$PSDefaultParameterValues['Set-Content:Encoding'] = 'UTF8';
$PSDefaultParameterValues['Out-File:Encoding'] = 'UTF8';

${command}
`
        }

        let dependencyPaths = await ShellClient.getRuntimeDependencyEnvPaths()

        const env:any = {
            ...process.env,

            UV_DEFAULT_INDEX:'https://repo.huaweicloud.com/repository/pypi/simple',

            PIP_INDEX_URL:'https://repo.huaweicloud.com/repository/pypi/simple',

            npm_config_registry:'https://registry.npmmirror.com',
            
            // skill配置的环境变量
            ...await skillClient.getAllSkillEnvs(),

            // Python 标准输入输出统一使用 UTF-8
            PYTHONUTF8: '1',
            PYTHONIOENCODING: 'utf-8',

            PATH: [
                ...dependencyPaths,
                process.env.PATH ?? ''
            ].join(path.delimiter)
        }

        try {
            
            const promise = execAsync(
                actualCommand,
                {
                    cwd: this.workspacePath,
                    shell: this.shellEnvironment.shell,
                    env, // 注入环境变量
                    // timeout 单位：秒
                    timeout: timeout * 1000,
                    // 最大输出 10MB
                    maxBuffer: 10 * 1024 * 1024,
                }
            )


            processManager.register(promise.child)
            onProcess?.(promise.child.pid)
            
            const result = await promise

            return {
                success: true,
                returncode: 0,
                stdout: result.stdout.toString(),
                stderr: result.stderr.toString()
            }

        } catch (error: any) {
            // console.log("shell error:", error)
            return {
                success: false,
                returncode:
                    typeof error?.code === "number"
                        ? error.code
                        : -1,

                stdout:
                    typeof error?.stdout === "string"
                        ? error.stdout
                        : "",

                stderr:
                    typeof error?.stderr === "string"
                        ? error.stderr
                        : error?.message ?? String(error)
            }
        }
    }

    public getEnvironment(): ShellEnvironment {
        return this.shellEnvironment
    }
}