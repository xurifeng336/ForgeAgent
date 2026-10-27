import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import {
    mkdir,
    rename,
    rm,
    stat
} from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { AgentRunTimeOptions } from '../agent/agent-runtime.js'
import ShellClient from '../clients/shell-client.js'
import { spawn } from 'node:child_process'

export interface UpgradePlatformInfo {
    url: string
}

export type UpgradeInfo = {
    "version": string
    "releaseNotes": string,
    "platforms": Record<string, UpgradePlatformInfo>
}

export interface UpgradeCheckSuccess {
    available: true
    downloaded: true
    alreadyDownloaded: boolean
    currentVersion: string
    latestVersion: string
    releaseNotes: string
    platform: string
    installerPath: string
}

export interface UpgradeCheckFailure {
    available: false
    reason: string
    currentVersion?: string
    latestVersion?: string
    platform?: string
}

export type UpgradeCheckResult =
    | UpgradeCheckSuccess
    | UpgradeCheckFailure


function compareVersions(a: string, b: string): number {
    const parse = (version: string): number[] =>
        version.replace(/^v/, '').split('.').map(Number)

    const av = parse(a)
    const bv = parse(b)

    for (let i = 0; i < Math.max(av.length, bv.length); i++) {
        const x = av[i] ?? 0
        const y = bv[i] ?? 0

        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
            throw new Error(`无效的版本号：${a} 或 ${b}`)
        }

        if (x !== y) {
            return x > y ? 1 : -1
        }
    }

    return 0
}


async function isCompleteFile(filePath: string): Promise<boolean> {
    try {
        const info = await stat(filePath)
        return info.isFile() && info.size > 0
    } catch {
        return false
    }
}

export async function checkForUpgrade(options:AgentRunTimeOptions): Promise<UpgradeCheckResult> {

    try {
        // 仅正式打包的 Electron 应用支持升级
        if (!options.isElectron || !options.isProduction) {
            return {
                available: false,
                reason: 'not-production-electron'
            }
        }

        const upgradeDir = ShellClient.getRuntimeUpgradeDirectory()
        await mkdir(upgradeDir, { recursive: true })

        // 1. 获取更新清单
        const response = await fetch('https://agent-update.363637.xyz')

        if (!response.ok) {
            return {
                available: false,
                reason: `upgrade-info-http-${response.status}`
            }
        }

        const upgradeInfo = await response.json() as UpgradeInfo

        // 2. 验证更新清单
        if (
            typeof upgradeInfo.version !== 'string' ||
            !/^\d+\.\d+\.\d+$/.test(upgradeInfo.version) ||
            typeof upgradeInfo.releaseNotes !== 'string' ||
            !upgradeInfo.platforms ||
            typeof upgradeInfo.platforms !== 'object'
        ) {
            return {
                available: false,
                reason: 'invalid-upgrade-info'
            }
        }

        const latestVersion = upgradeInfo.version

        // 3. 判断是否有新版本
        if (compareVersions(latestVersion, options.version) <= 0) {
            return {
                available: false,
                reason: 'already-latest',
                currentVersion: options.version,
                latestVersion
            }
        }

        // 4. 获取当前平台安装包
        const platform = `${os.platform()}-${os.arch()}` 
        const platformInfo = upgradeInfo.platforms[platform]

        if (!platformInfo?.url) {
            return {
                available: false,
                reason: 'unsupported-platform',
                currentVersion: options.version,
                latestVersion,
                platform
            }
        }

        const downloadUrl = new URL(platformInfo.url)

        if (downloadUrl.protocol !== 'https:') {
            return {
                available: false,
                reason: 'invalid-download-url'
            }
        }

        const extension = path.extname(downloadUrl.pathname)

        if (!extension) {
            return {
                available: false,
                reason: 'invalid-installer-extension'
            }
        }

        const fileName =
            `ForgeAgent-${latestVersion}-${platform}${extension}`

        const installerPath = path.join(upgradeDir, fileName)
        const tempPath = `${installerPath}.part`

        // 5. 如果已下载完成，直接复用
        if (await isCompleteFile(installerPath)) {
            return {
                available: true,
                downloaded: true,
                alreadyDownloaded: true,
                currentVersion: options.version,
                latestVersion,
                releaseNotes: upgradeInfo.releaseNotes,
                platform,
                installerPath
            }
        }

        // 清理上次中断的下载
        await rm(tempPath, { force: true })

        try {
            // 6. 下载到临时文件
            const downloadResponse = await fetch(downloadUrl)

            if (!downloadResponse.ok) {
                await rm(tempPath, { force: true }).catch(() => {})

                return {
                    available: false,
                    reason: `download-http-${downloadResponse.status}`
                }
            }

            if (!downloadResponse.body) {
                return {
                    available: false,
                    reason: 'empty-download-response'
                }
            }

            const reader = downloadResponse.body.getReader()
            const downloadStream = new Readable({
                async read() {
                    try {
                        const { done, value } = await reader.read()

                        if (done) {
                            this.push(null)
                            return
                        }

                        this.push(Buffer.from(value))
                    } catch (error) {
                        this.destroy(
                            error instanceof Error
                                ? error
                                : new Error(String(error))
                        )
                    }
                },
                destroy(error, callback) {
                    void reader.cancel().catch(() => {}).finally(() => {
                        callback(error)
                    })
                }
            })

            await pipeline(
                downloadStream,
                createWriteStream(tempPath, { flags: 'wx' })
            )

            // 7. 验证下载文件
            if (!(await isCompleteFile(tempPath))) {
                await rm(tempPath, { force: true })

                return {
                    available: false,
                    reason: 'invalid-downloaded-file'
                }
            }

            // 8. 下载完成后再改成正式文件名
            await rename(tempPath, installerPath)

            return {
                available: true,
                downloaded: true,
                alreadyDownloaded: false,
                currentVersion: options.version,
                latestVersion,
                releaseNotes: upgradeInfo.releaseNotes,
                platform,
                installerPath
            }
        } catch (error) {
            await rm(tempPath, { force: true }).catch(() => {})
            throw error
        }
    } catch (error) {
        return {
            available: false,
            reason: error instanceof Error
                ? error.message
                : 'upgrade-check-failed'
        }
    }
}

export async function runInstaller(installerPath:string,callback:{started:()=>void,completed:()=>void,error:(error:Error)=>void}) {
    if (process.platform !== 'win32') {
        callback.error(new Error('当前仅支持 Windows 安装'))
        return;
    }

    if (typeof installerPath !== 'string' || !installerPath.trim()) {
        callback.error(new Error('安装包路径无效')) 
        return
    }

    const resolvedPath = path.resolve(installerPath)

    if (path.extname(resolvedPath).toLowerCase() !== '.exe') {
        callback.error(new Error('安装包必须是 exe 文件'))
        return
    }

    const stat = await fs.stat(resolvedPath).catch(() => null)

    if (!stat?.isFile()) {
        callback.error(new Error('安装包不存在'))
        return
    }

    const child = spawn(resolvedPath, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false
    })

    child.once('error', (err) => {
        callback.error(err)
        console.error('启动安装程序失败:', err)
    })

    child.once('spawn', () => {
        child.unref()
        callback.started()
        // 在这里通知 Electron 主进程退出
    })
}