import { app, BrowserWindow, session ,ipcMain} from 'electron'
import AgentRuntime from 'agent-runtime'
import { join } from 'node:path'
import { Resvg, initWasm } from '@resvg/resvg-wasm'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

let resvgInitPromise: Promise<void> | undefined

function initializeResvg() {
  if (!resvgInitPromise) {
    resvgInitPromise = (async () => {
      const wasmPath = require.resolve('@resvg/resvg-wasm/index_bg.wasm')
      const wasmBuffer = await readFile(wasmPath)

      await initWasm(wasmBuffer)
    })().catch(error => {
      resvgInitPromise = undefined
      throw error
    })
  }

  return resvgInitPromise
}

app.setName('深蓝矩阵')

// 1. 单实例锁：必须在 Runtime 初始化之前获取
const gotTheLock = app.requestSingleInstanceLock()

console.log('PID:', process.pid, 'gotTheLock:', gotTheLock)

if (!gotTheLock) {

  console.log('准备退出第二个实例')
  app.quit()

} else {

  console.log('第一个实例继续运行')

  let mainWindow: BrowserWindow | null = null
  // 2. 只有第一个实例才会启动 Runtime
  const agentRuntime = new AgentRuntime({
    version: app.getVersion(),
    isProduction: app.isPackaged,
    isElectron: true
  })

  agentRuntime.start(8972)

  // 3. 用户再次启动时，激活已有窗口
  app.on('second-instance', () => {
    if (!mainWindow) return

    if (mainWindow.isMinimized()) {
      mainWindow.restore()
    }

    mainWindow.show()
    mainWindow.focus()
  })

  const preloadPath = join(__dirname, '../preload/index.mjs')
  function createWindow(): void {
    mainWindow = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 1280,
      minHeight: 800,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: '#242424',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    })

    mainWindow.on('ready-to-show', () => {
      mainWindow?.show()

      session.defaultSession.webRequest.onHeadersReceived(
        (details, callback) => {
          const headers = details.responseHeaders ?? {}

          for (const key of Object.keys(headers)) {
            const name = key.toLowerCase()
            if (
              name === 'x-frame-options' ||
              name === 'content-security-policy'
            ) {
              delete headers[key]
            }
          }

          callback({ responseHeaders: headers })
        }
      )

    })

    mainWindow.on('closed', () => {
      mainWindow = null
    })

    const uiUrl = app.isPackaged ? 'https://agent-ui.363637.xyz/agent' 
                                 : 'http://localhost:8875/agent'
    mainWindow.loadURL(uiUrl)
    
  }

  // 4. Electron 就绪后创建窗口
  app.whenReady().then(() => {
    createWindow()
  })

  let isExiting = false

  app.on('window-all-closed', async () => {
    if (process.platform === 'darwin' || isExiting) return

    isExiting = true

    try {
      await agentRuntime.stop()
    } catch (error) {
      console.error('Runtime shutdown error:', error)
    } finally {
      app.quit()
    }
  })

  ipcMain.handle('preview:capture-page', async (_event, rect, selection?) => {

    await initializeResvg()

    console.log(rect,selection)
    if (!mainWindow || mainWindow.isDestroyed()) {
      throw new Error('主窗口不存在')
    }

    if (!rect || typeof rect !== 'object') {
      throw new Error('截图区域参数无效')
    }

    const { x, y, width, height } = rect

    if (
      ![x, y, width, height].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0
    ) {
      throw new Error('截图区域参数无效')
    }

    // 1. Electron 截取原始区域
    const image = await mainWindow.webContents.capturePage({
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height)
    })

    // 不需要标注时直接返回原图
    if (!selection) {
      return image.toDataURL()
    }

    const {
      x: sx,
      y: sy,
      width: sw,
      height: sh
    } = selection

    if (
      ![sx, sy, sw, sh].every(Number.isFinite) ||
      sw <= 0 ||
      sh <= 0
    ) {
      throw new Error('选区参数无效')
    }

    // 2. 获取截图的实际像素尺寸
    const size = image.getSize()
    const pngBase64 = image.toPNG().toString('base64')

    // 3. 将 CSS 坐标映射到截图像素
    const scaleX = size.width / width
    const scaleY = size.height / height

    const left = sx * scaleX
    const top = sy * scaleY
    const boxWidth = sw * scaleX
    const boxHeight = sh * scaleY

    // 4. 将原图和红框合并为一张 SVG
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg"
          width="${size.width}"
          height="${size.height}"
          viewBox="0 0 ${size.width} ${size.height}">
        <image
          href="data:image/png;base64,${pngBase64}"
          x="0"
          y="0"
          width="${size.width}"
          height="${size.height}"
        />
        <rect
          x="${left}"
          y="${top}"
          width="${boxWidth}"
          height="${boxHeight}"
          fill="#ff3030"
          fill-opacity="0.12"
          stroke="#ff3030"
          stroke-width="${Math.max(2, 3 * scaleX)}"
        />
      </svg>
    `

    console.log(selection)

    // 5. 渲染为最终 PNG
    const output = new Resvg(svg).render().asPng()

    return `data:image/png;base64,${Buffer.from(output).toString('base64')}`
  })
}