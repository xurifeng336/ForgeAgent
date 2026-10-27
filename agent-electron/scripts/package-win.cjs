const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')

const appDir = path.resolve(__dirname, '..')
const rootDir = path.resolve(appDir, '..')
const runtimeDir = path.join(rootDir, 'node_modules', 'agent-runtime')
const backupDir = path.join(rootDir, 'node_modules', '.agent-runtime-workspace-backup')
const sourceDir = path.join(rootDir, 'agent-runtime')

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })

  if (result.error) throw result.error

  if (result.status !== 0) {
    throw new Error(`${command} 执行失败，退出码：${result.status}`)
  }
}

async function exists(file) {
  try {
    await fs.lstat(file)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function main() {
  // 先编译 Electron
  run('npm', ['run', 'build'], appDir)

  if (!(await exists(runtimeDir))) {
    throw new Error(`找不到 Runtime 依赖目录：${runtimeDir}`)
  }

  if (await exists(backupDir)) {
    throw new Error(`备份目录已存在，为避免覆盖，停止执行：${backupDir}`)
  }

  // 在系统临时目录准备独立的 Runtime 包，避免 npm workspace 干扰
  const stageDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'agent-runtime-package-'),
  )

  let movedOriginal = false
  let installedTemporary = false

  try {
    await fs.cp(
      path.join(sourceDir, 'dist'),
      path.join(stageDir, 'dist'),
      { recursive: true },
    )

    await fs.copyFile(
      path.join(sourceDir, 'package.json'),
      path.join(stageDir, 'package.json'),
    )

    // 复用已安装的依赖，避免重新下载或重新编译 node-pty
    const sourceNodeModules = path.join(sourceDir, 'node_modules')
    if (!(await exists(sourceNodeModules))) {
      throw new Error(`找不到 Runtime 的依赖目录：${sourceNodeModules}`)
    }

    await fs.cp(
      sourceNodeModules,
      path.join(stageDir, 'node_modules'),
      { recursive: true },
    )

    // 清理开发依赖；在系统临时目录执行，不操作 Workspace 根目录
    run(
      'npm',
      [
        'prune',
        '--omit=dev',
        '--package-lock=false',
        '--ignore-scripts',
      ],
      stageDir,
    )

    // 确认关键生产依赖存在
    for (const name of ['socket.io', 'express', 'openai', 'node-pty']) {
      const packagePath = path.join(stageDir, 'node_modules', name, 'package.json')
      if (!(await exists(packagePath))) {
        throw new Error(`Runtime 缺少生产依赖：${name}`)
      }
    }

    // 备份 Workspace Junction
    await fs.rename(runtimeDir, backupDir)
    movedOriginal = true

    // 安装临时的普通 Runtime 目录
    await fs.mkdir(runtimeDir)
    installedTemporary = true

    await fs.cp(stageDir, runtimeDir, { recursive: true })

    console.log('Runtime 打包目录已准备完成，包含 dist 和生产依赖')

    const args = process.argv.slice(2)
    const targets = args.length ? args : ['--win']

    run(
      'npx',
      [
        'electron-builder',
        ...targets,
        '--publish',
        'never',
        '--config',
        'electron-builder.yml',
      ],
      appDir,
    )
  } finally {
    // 删除临时 Runtime，并恢复原始 Junction
    if (installedTemporary && await exists(runtimeDir)) {
      await fs.rm(runtimeDir, { recursive: true, force: true })
    }

    if (movedOriginal && await exists(backupDir)) {
      await fs.rename(backupDir, runtimeDir)
      console.log('已恢复原始 Runtime Workspace Junction')
    }

    await fs.rm(stageDir, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})