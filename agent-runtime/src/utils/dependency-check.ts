import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import yauzl from 'yauzl'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'

export interface DependencyItem {
    name: string
    version: string
    url: string
}

interface DependencyResult {
    name: string
    version: string
    installedVersion: string | null
    installed: boolean
    action: 'none' | 'install' | 'update'
    message?: string
}

const appData = process.env.APPDATA
    ?? path.join(os.homedir(), 'AppData', 'Roaming')

const dependenciesDir = path.join(
    appData,
    'ForgeAgent',
    'runtime',
    'dependencies'
)

async function exists(filePath: string): Promise<boolean> {
    try {
        await fs.access(filePath)
        return true
    } catch {
        return false
    }
}

async function readVersion(
    dependencyDir: string
): Promise<string | null> {
    try {
        const content = await fs.readFile(
            path.join(dependencyDir, 'version.json'),
            'utf8'
        )

        return JSON.parse(content).version ?? null
    } catch {
        return null
    }
}

async function downloadFile(
    url: string,
    destination: string
): Promise<void> {
    const response = await fetch(url)

    if (!response.ok || !response.body) {
        throw new Error(
            `下载失败：HTTP ${response.status} ${response.statusText}`
        )
    }

    await fs.mkdir(path.dirname(destination), {
        recursive: true
    })

    const file = await fs.open(destination, 'w')

    try {
        const reader = response.body.getReader()

        while (true) {
            const { done, value } = await reader.read()

            if (done) break

            await file.write(value)
        }
    } finally {
        await file.close()
    }
}

async function extractZip(
    archivePath: string,
    destination: string
): Promise<void> {

    await fs.mkdir(destination, { recursive: true })

    const zip = await yauzl.openPromise(archivePath, {
        autoClose: false
    })

    try {
        for await (const entry of zip.eachEntry()) {
            const name = entry.fileName.replace(/\\/g, '/')

            const targetPath = path.resolve(
                destination,
                ...name.split('/')
            )

            // 防止 ZIP 路径穿越
            const relativePath = path.relative(
                path.resolve(destination),
                targetPath
            )

            if (
                relativePath === '..' ||
                relativePath.startsWith(`..${path.sep}`) ||
                path.isAbsolute(relativePath)
            ) {
                throw new Error(`ZIP 包含非法路径：${entry.fileName}`)
            }

            if (name.endsWith('/')) {
                await fs.mkdir(targetPath, { recursive: true })
                continue
            }

            await fs.mkdir(path.dirname(targetPath), {
                recursive: true
            })

            await pipeline(
                await zip.openReadStreamPromise(entry),
                createWriteStream(targetPath)
            )
        }
    } finally {
        zip.close()
    }
}

const installPromiseMap = new Map<string,Promise<DependencyResult>>()

export async function installDependencyWithProtect(item: DependencyItem):Promise<DependencyResult>{
    const existing = installPromiseMap.get(item.name)
    if (existing) return existing

    const promise = installDependency(item)
                    .finally(() => {
                        installPromiseMap.delete(item.name)
                    })

    installPromiseMap.set(item.name, promise)
    return promise
}

async function installDependency(item: DependencyItem): Promise<DependencyResult> {

    await fs.mkdir(dependenciesDir, { recursive: true })

    if (!/^[a-zA-Z0-9_-]+$/.test(item.name)) {
        throw new Error(`非法依赖名称：${item.name}`)
    }

    const dependencyDir = path.join(
        dependenciesDir,
        item.name
    )

    const installedVersion = await readVersion(
        dependencyDir
    )

    // 版本一致，直接跳过
    if (installedVersion === item.version) {
        return {
            name: item.name,
            version: item.version,
            installedVersion,
            installed: true,
            action: 'none'
        }
    }

    const action = installedVersion
        ? 'update'
        : 'install'

    const tempDir = path.join(
        dependenciesDir,
        '.temp',
        `${item.name}-${randomUUID()}`
    )

    const archiveExt = path.extname(
        new URL(item.url).pathname
    )

    const archivePath = path.join(
        tempDir,
        `package${archiveExt}`
    )

    const extractDir = path.join(
        tempDir,
        'extract'
    )

    try {

        await fs.mkdir(tempDir, {
            recursive: true
        })

        // 下载
        await downloadFile(
            item.url,
            archivePath
        )

        // 解压
        if (archiveExt.toLowerCase() === '.zip') {

            await extractZip(
                archivePath,
                extractDir
            )

        } else if (archiveExt.toLowerCase() === '.7z') {

            // TODO：这里接你的 7z 解压实现
            throw new Error(
                '暂不支持 7z 解压'
            )

        } else {

            throw new Error(
                `不支持的压缩格式：${archiveExt}`
            )
        }

        /*
         * 解压后的目录结构约定：
         *
         */

        // 解压目录整体作为待安装目录
        const newDir = path.join(
            tempDir,
            'ready'
        )

        // 保留完整目录结构，包括文件和子目录
        await fs.rename(
            extractDir,
            newDir
        )

        // 写版本信息
        await fs.writeFile(
            path.join(newDir, 'version.json'),
            JSON.stringify({
                name: item.name,
                version: item.version
            }, null, 2),
            'utf8'
        )

        /*
         * 原子式替换
         *
         * dependencies/
         * └── pandoc/
         */

        const backupDir =
            `${dependencyDir}.backup`

        await fs.rm(
            backupDir,
            {
                recursive: true,
                force: true
            }
        )

        if (await exists(dependencyDir)) {
            await fs.rename(
                dependencyDir,
                backupDir
            )
        }

        try {

            await fs.rename(
                newDir,
                dependencyDir
            )

            await fs.rm(
                backupDir,
                {
                    recursive: true,
                    force: true
                }
            )

        } catch (error) {

            // 新版本安装失败，恢复旧版本
            if (await exists(backupDir)) {

                await fs.rename(
                    backupDir,
                    dependencyDir
                )
            }

            throw error
        }

        return {
            name: item.name,
            version: item.version,
            installedVersion,
            installed: true,
            action
        }

    } finally {

        await fs.rm(
            tempDir,
            {
                recursive: true,
                force: true
            }
        )
    }
}