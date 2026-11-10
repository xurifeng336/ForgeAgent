
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'

import { ZipArchive } from 'archiver'

const archive = new ZipArchive({
    zlib: { level: 6 }
})

const output = fs.createWriteStream('dist.zip')

archive.on('error', err => {
    throw err
})

output.on('close', () => {
    console.log(`dist.zip 已生成，大小：${archive.pointer()} bytes`)

    try {
        execFileSync('powershell.exe', [
            '-NoProfile',
            '-ExecutionPolicy', 'Bypass',
            '-Command',
            'upload dist.zip'
        ], {
            stdio: 'inherit'
        })

        fs.unlinkSync('dist.zip')
        console.log('\ndist.zip 已清理')
    } catch (err) {
        fs.unlinkSync('dist.zip')
        console.error('上传失败：', err.message)
        process.exitCode = 1
    }
})

archive.pipe(output)
archive.directory('dist/', false)
archive.finalize()
