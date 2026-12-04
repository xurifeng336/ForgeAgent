
import fs from "node:fs"
import path from "node:path"

export type ShellOS = "windows" | "linux" | "macos"

export type ShellName = "pwsh" | "powershell" | "cmd" | "bash" | "sh" | "zsh" | "fish"

export type ShellEnvironment = {
    os: ShellOS
    arch: string

    /**
     * 实际执行命令使用的 shell
     * Windows: pwsh.exe / powershell.exe / cmd.exe
     * Linux:   $SHELL / bash / sh
     * macOS:   $SHELL / zsh / bash / sh
     */
    shell: string

    /**
     * 给模型看的 Shell 名称
     */
    shellName: ShellName,

    shellArgs: string[],

     /**
     * 执行命令的参数，例如 -Command、/C、-c
     */
    commandArg : string
}

/**
 * 判断一个可执行文件是否存在
 */
function exists(filePath: string): boolean {
    try {
        return fs.existsSync(filePath)
    } catch {
        return false
    }
}

/**
 * 从 PATH 中寻找可执行文件
 *
 * Windows:
 *   where.exe
 *
 * Linux/macOS:
 *   which
 */
function findExecutable(name: string): string | null {

    const pathEnv = process.env.PATH

    if (!pathEnv) {
        return null
    }

    const paths = pathEnv.split(path.delimiter)

    for (const dir of paths) {

        if (!dir) {
            continue
        }

        if (process.platform === "win32") {

            const extensions = [
                ".exe",
                ".cmd",
                ".bat",
                ""
            ]

            for (const ext of extensions) {

                const filePath = path.join(
                    dir,
                    name.endsWith(ext) ? name : name + ext
                )

                if (exists(filePath)) {
                    return filePath
                }
            }

        } else {

            const filePath = path.join(dir, name)

            if (exists(filePath)) {
                return filePath
            }
        }
    }

    return null
}

/**
 * Windows Shell
 *
 * 优先级：
 *
 *   PowerShell 7
 *       ↓
 *   Windows PowerShell
 *       ↓
 *   CMD
 */
function getWindowsShell(): {
    shell: string
    shellName: ShellName,
    shellArgs: string[],
    commandArg: string
} {
    // 1. PowerShell 7
    const pwsh = findExecutable("pwsh")

    if (pwsh) {
        return {
            shell: pwsh,
            shellName: "pwsh",
            shellArgs: ["-ExecutionPolicy", "Bypass"],
            commandArg: "-Command"
        }
    }

    // 2. Windows PowerShell
    const powershell = findExecutable("powershell")

    if (powershell) {
        return {
            shell: powershell,
            shellName: "powershell",
            shellArgs: ["-ExecutionPolicy", "Bypass"],
            commandArg: "-Command"
        }
    }

    // 3. CMD
    return {
        shell: process.env.ComSpec ?? "cmd.exe",
        shellName: "cmd",
        shellArgs: [],
        commandArg: "/C"
    }
}

/**
 * Linux Shell
 *
 * 优先：
 *
 *   当前用户 SHELL
 *       ↓
 *   bash
 *       ↓
 *   sh
 */
function getLinuxShell(): {
    shell: string
    shellName: ShellName,
    shellArgs: string[],
    commandArg: string
} {

    const userShell = process.env.SHELL

    if (userShell && exists(userShell)) {

        return {
            shell: userShell,
            shellName: path.basename(userShell) as ShellName,
            shellArgs: [],
            commandArg: "-c"
        }
    }

    const bash = findExecutable("bash")

    if (bash) {
        return {
            shell: bash,
            shellName: "bash",
            shellArgs: [],
            commandArg: "-c"
        }
    }

    const sh = findExecutable("sh")

    if (sh) {
        return {
            shell: sh,
            shellName: "sh",
            shellArgs: [],
            commandArg: "-c"
        }
    }

    throw new Error(
        "No supported shell found on Linux"
    )
}

/**
 * macOS Shell
 *
 * 优先：
 *
 *   当前用户 SHELL
 *       ↓
 *   zsh
 *       ↓
 *   bash
 *       ↓
 *   sh
 */
function getMacShell(): {
    shell: string
    shellName: ShellName,
    shellArgs: string[],
    commandArg: string
} {

    const userShell = process.env.SHELL

    if (userShell && exists(userShell)) {

        return {
            shell: userShell,
            shellName: path.basename(userShell) as ShellName,
            shellArgs: [],
            commandArg: "-c"
        }
    }

    const zsh = findExecutable("zsh")

    if (zsh) {
        return {
            shell: zsh,
            shellName: "zsh",
            shellArgs: [],
            commandArg: "-c"
        }
    }

    const bash = findExecutable("bash")

    if (bash) {
        return {
            shell: bash,
            shellName: "bash",
            shellArgs: [],
            commandArg: "-c"
        }
    }

    const sh = findExecutable("sh")

    if (sh) {
        return {
            shell: sh,
            shellName: "sh",
            shellArgs: [],
            commandArg: "-c"
        }
    }

    throw new Error(
        "No supported shell found on macOS"
    )
}

/**
 * 获取当前 Runtime 的 Shell 环境
 */
export function getShellEnvironment(): ShellEnvironment {

    switch (process.platform) {

        case "win32": {
            const shell = getWindowsShell()

            return {
                os: "windows",
                arch: process.arch,
                ...shell
            }
        }

        case "linux": {
            const shell = getLinuxShell()

            return {
                os: "linux",
                arch: process.arch,
                ...shell
            }
        }

        case "darwin": {
            const shell = getMacShell()

            return {
                os: "macos",
                arch: process.arch,
                ...shell
            }
        }

        default:
            throw new Error(
                `Unsupported platform: ${process.platform}`
            )
    }
}
