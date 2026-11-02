
import { ChildProcess, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'

const execFileAsync = promisify(execFile)

class ProcessManager {
  private processes = new Set<number>()
  private stopping = false

  // Node.js ChildProcess
  register(child: ChildProcess) {
    if (!child.pid) return child

    const pid = child.pid

    if (this.stopping) {
      void this.kill(pid)
      return child
    }

    this.processes.add(pid)

    child.once('exit', () => {
      this.processes.delete(pid)
    })

    return child
  }

  // node-pty IPty
  registerPty(pty: {
    pid: number
    onExit: (callback: (event: any) => void) => { dispose(): void }
  }) {
    const pid = pty.pid

    if (this.stopping) {
      void this.kill(pid)
      return pty
    }

    this.processes.add(pid)

    pty.onExit(() => {
      this.processes.delete(pid)
    })

    return pty
  }

  // 终止进程树
  async kill(pid: number) {
    if (os.platform() === 'win32') {
      try {
        await execFileAsync('taskkill', [
          '/PID', String(pid),
          '/T',
          '/F'
        ], {
          windowsHide: true,
          timeout: 10000
        })
      } catch {
        // 进程可能已经退出
      }
    } else {
      try {
        process.kill(pid, 'SIGTERM')
      } catch {}
    }
  }

  // 终止所有受管理进程
  async killAll() {
    if (this.stopping) return

    this.stopping = true

    const pids = [...this.processes]

    await Promise.all(
      pids.map(pid => this.kill(pid))
    )

    this.processes.clear()
  }
}

export const processManager = new ProcessManager()
