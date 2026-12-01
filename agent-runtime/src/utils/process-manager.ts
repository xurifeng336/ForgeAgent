
import { ChildProcess, execFile,exec } from 'node:child_process'
import { promisify } from 'node:util'
import os from 'node:os'


const execAsync = promisify(exec);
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
            console.log(`Successfully killed process tree with PID ${pid} on Windows.`)
        } catch(error) {
            // 进程可能已经退出
            console.error(`Failed to kill process tree with PID ${pid} on Windows:`, error)
        }
    } else {
        try {
            const childPids = await this.getUnixProcessTree(pid);
            // 先杀子进程，再杀父进程
            for (const childPid of childPids) {
                try {
                    process.kill(childPid, 'SIGTERM');
                } catch {
                    // 进程可能已经退出
                }
            }
            if (childPids.length > 0) {
                console.log(`Successfully killed child processes of PID ${pid} on unix:`, childPids.join(','));
            }
        } catch (error) {
            console.error(`Failed to get Unix process tree for PID ${pid}:`, error);
        } finally {
            // 无论进程树查询是否成功，都尝试终止主进程
            try {
                process.kill(pid, 'SIGTERM');
                console.log(`Successfully killed process of PID ${pid} on unix.`)
            } catch {
                // 进程可能已经退出
            }
        }
    }
  }

  // 获取 Unix 进程树
  private async getUnixProcessTree(pid: number): Promise<number[]> {
      const { stdout } = await execAsync('ps -eo pid,ppid');

      const children = new Map<number, number[]>();

      for (const line of stdout.trim().split('\n').slice(1)) {
          const [childPid, parentPid] = line.trim().split(/\s+/).map(Number);

          if (childPid === undefined ||
              parentPid === undefined ||
              !Number.isInteger(childPid) ||
              !Number.isInteger(parentPid)) {
              continue;
          }

          if (!children.has(parentPid)) {
              children.set(parentPid, []);
          }

          children.get(parentPid)!.push(childPid);
      }

      const result: number[] = [];
      const visited = new Set<number>();

      // 深度优先遍历，确保子进程排在父进程前面
      const traverse = (parentPid: number) => {
          for (const childPid of children.get(parentPid) ?? []) {
              if (visited.has(childPid)) {
                  continue;
              }

              visited.add(childPid);

              traverse(childPid);

              result.push(childPid);
          }
      };

      traverse(pid);

      return result;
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
