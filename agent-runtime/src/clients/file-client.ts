import fs from "node:fs/promises"
import path from "node:path"
import { execFile } from 'child_process'
import { promisify } from 'util'
import type ModelProcessorClient from "./model-processor-client.js"
import ExcelJS from 'exceljs'
import { OfficeParser, type OfficeContentNode } from 'officeparser'
import pptxgenjs from 'pptxgenjs'
import satori from 'satori'
import { v4 as uuidv4 } from 'uuid'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import ShellClient from "./shell-client.js"
import { RESOURCES_DIR } from "../utils/path-utils.js"
import * as docx from 'docx'
import { Resvg, initWasm } from '@resvg/resvg-wasm'
import { readFile } from 'node:fs/promises'
import { spawn } from "node:child_process"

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

const notoSanData = await fs.readFile( path.join(RESOURCES_DIR,'fonts/NotoSansCJK-Regular-1.otf'))

const execFileAsync = promisify(execFile)

type WriteMode = "overwrite" | "append"

export interface SpreadsheetContent {
    sheets: {
        name: string
        range: string
        rows: (string | number | boolean | null)[][]
    }[]
}

export interface SpreadsheetWriteContent {
    sheets: {
        name: string
        rows: (string | number | boolean | null)[][]
    }[]
}

export interface PresentationContent {
    slides: {
        number: number
        text: string[]
    }[]
}

export type FileContentType =
    | 'text'
    | 'markdown'
    | 'image'
    | 'audio'
    | 'document'      // Word  专用结构化内容
    | 'pdf'           // pdf   专用结构
    | 'spreadsheet'   // Excel 专用结构化内容 (docx的已经通过pandoc转为markdown了)
    | 'presentation'  // PPT   专用结构化内容

export interface FileResult {

    success: boolean

    type?: FileContentType

    /**
     * text / markdown: 普通字符串
     *
     * image / audio: base64
     */
    content?: string

    /**
     * Monaco 使用的语言
     *
     * 例如：
     * typescript
     * javascript
     * python
     * json
     * plaintext
     * markdown
     */
    language?: string

    /**
     * image / audio 使用
     *
     * 例如：
     * image/png
     * image/jpeg
     * audio/mpeg
     */
    mimeType?: string

    /**
     * 是否经过转换
     *
     * 例如：
     * .docx -> markdown
     * .pptx -> markdown
     */
    transformed?: boolean

    error?: string,

    suggestion?: any,

    path?:string
}

function extractNodeText(nodes: OfficeContentNode[]): string[] {
    const result: string[] = []

    for (const node of nodes) {
        if (node.children?.length) {
            result.push(...extractNodeText(node.children))
        } else if (node.text?.trim()) {
            result.push(node.text.trim())
        }
    }

    return result
}



export default class FileClient {

    constructor(private readonly workspacePath: string,private readonly modelProcessorClient:ModelProcessorClient) {
    }

    private async remotionBuild(remotionPath:string){
        const resourcesPath = (process as any).resourcesPath

        if (resourcesPath) {
            const esbuildPath = path.join(
                resourcesPath,
                'app.asar.unpacked',
                'node_modules',
                '@esbuild',
                `${process.platform}-${process.arch}`,
                process.platform === 'win32' ? 'esbuild.exe' : 'bin/esbuild',
            )

            if (!existsSync(esbuildPath)) {
                throw new Error(`esbuild 二进制文件不存在: ${esbuildPath}`)
            }

            process.env.ESBUILD_BINARY_PATH = esbuildPath
        }

        // 必须在设置 ESBUILD_BINARY_PATH 之后再导入
        const { build } = await import('vite')
        const { default: react } = await import('@vitejs/plugin-react')


        const runtimeDir = path.resolve(
            path.dirname(fileURLToPath(import.meta.url)),
            '..',
        )
        
        const runtimeRequire = createRequire(
            path.join(runtimeDir, 'package.json'),
        )
        
        // 修改为当前测试工作区的实际路径
        const workspacePath = path.resolve(
            remotionPath
        )
        
        function resolveRuntimePackage(id: string) {
            return runtimeRequire.resolve(id)
        }
        
        console.log('Runtime:', runtimeDir)
        console.log('Workspace:', workspacePath)
        
        await build({
            root: workspacePath,
        
            // 不读取工作区自己的 Vite 配置
            configFile: false,
        
            // 使用 Runtime 提供的 React 插件
            plugins: [react()],
        
            // 工作区不安装依赖，显式解析到 Runtime 的 node_modules
            resolve: {
                dedupe: ['react', 'react-dom'],
        
                alias: [
                    {
                        find: /^react$/,
                        replacement: resolveRuntimePackage('react'),
                    },
                    {
                        find: /^react\/jsx-runtime$/,
                        replacement: resolveRuntimePackage('react/jsx-runtime'),
                    },
                    {
                        find: /^react\/jsx-dev-runtime$/,
                        replacement: resolveRuntimePackage('react/jsx-dev-runtime'),
                    },
                    {
                        find: /^react-dom$/,
                        replacement: resolveRuntimePackage('react-dom'),
                    },
                    {
                        find: /^react-dom\/client$/,
                        replacement: resolveRuntimePackage('react-dom/client'),
                    },
                    {
                        find: /^remotion$/,
                        replacement: resolveRuntimePackage('remotion'),
                    },
                    {
                        find: /^@remotion\/player$/,
                        replacement: resolveRuntimePackage('@remotion/player'),
                    },
                ],
            },
        
            // 使用相对资源路径，适配 Preview Server 的多层 URL
            base: './',
        
            build: {
                outDir: path.join(workspacePath, 'dist'),
                emptyOutDir: true,
            },
        })
    }

    public tools(){
        return [
            {
                name: "read",
                description: "读取并解析指定文件的内容。用于查看、分析、总结或确认文件内容。需要 读取/重新读取 文件内容时，必须优先使用 file.read，不要使用 shell、Python 或其他命令自行读取文件。除普通文本和代码文件外，file.read 也负责处理常见文档格式，包括 Word（.doc、.docx）、Excel（.xls、.xlsx）、PowerPoint（.ppt、.pptx）以及其他支持的文档格式，工具会自动解析或转换文档内容后返回。需要读取文档内容时也必须使用 file.read，不要通过 shell 解压、解析 XML 或使用 Python 自行提取文档内容。图片不使用此工具，需要理解或识别图片内容时使用 file.imageRead。",
                inputSchema: {
                    type: "object",
                    properties: {
                        path: {
                            type: "string",
                            description: "文件的完整绝对路径。必须使用绝对路径，不要使用相对路径。"
                        }
                    },
                    required: [
                        "path"
                    ]
                }
            },
            {
                name: "write",
                description: "写入文本文件。文件不存在时会创建文件；mode 为 overwrite 时覆盖现有文件，mode 为 append 时追加到文件末尾。用于创建新文件或完整写入文件内容。需要写入文件内容时，必须使用 file.write，不要通过 shell 创建或写入文件。",
                inputSchema: {
                    type: "object",
                    properties: {
                        path: {
                            type: "string",
                            description: "文件的完整绝对路径。必须使用绝对路径，不要使用相对路径。"
                        },
                        content: {
                            type: "string",
                            description: "要写入文件的完整文本内容。"
                        },
                        mode: {
                            type: "string",
                            enum: [
                                "overwrite",
                                "append"
                            ],
                            default: "overwrite",
                            description: "写入模式。overwrite：覆盖整个文件；append：追加到文件末尾。"
                        }
                    },
                    required: [
                        "path",
                        "content"
                    ]
                }
            },
            {
                name: "edit",
                description: "修改现有文本文件中的指定内容。使用 oldContent 精确定位需要修改的内容，并使用 newContent 替换它。默认只替换第一次匹配的内容。如果需要修改已有文件中的代码或文本，应优先使用此工具，而不是通过 shell 执行字符串替换命令。",
                inputSchema: {
                    type: "object",
                    properties: {
                        path: {
                            type: "string",
                            description: "文件的完整绝对路径。必须使用绝对路径，不要使用相对路径。"
                        },
                        oldContent: {
                            type: "string",
                            description: "需要被替换的原始文本，必须与文件中的内容完全一致。"
                        },
                        newContent: {
                            type: "string",
                            description: "用于替换 oldContent 的新文本。"
                        }
                    },
                    required: [
                        "path",
                        "oldContent",
                        "newContent"
                    ]
                }
            },
            {
                name: 'imageRead',
                description: '批量读取并理解工作区中的图片。该工具会调用视觉模型对图片进行一次完整分析，并返回图片中的文字、代码、日志、表格、图表、界面状态、重要视觉信息以及其他对后续任务有用的内容。当需要查看、理解或提取图片内容时使用此工具。',
                inputSchema: {
                    type: 'object',
                    properties: {
                        paths: {
                            type: 'array',
                            items: {
                                type: 'string',
                                description: '图片文件的完整绝对路径。必须使用绝对路径，不要使用相对路径。'
                            },
                            minItems: 1,
                            maxItems: 10,
                            description: '需要读取的图片文件绝对路径数组。'
                        }
                    },
                    required: [
                        'paths'
                    ],
                }
            },
            {
                name: "writeDocx",
                description: `通过 JavaScript 和 docx 库创建并生成 DOCX 文档。
运行环境已注入模块：
 - 通过 import * as docx from 'docx' 注入了 docx。
 - fs（node:fs/promises 文件系统模块）。
 - path（node:path 路径处理模块）。
禁止重复 import 或 require docx/fs/path。
代码运行在异步函数内部，支持 await。

参数使用规则：
 - 首次创建文档时，传入 code，Runtime 会自动保存源码并执行，返回 codePath。
 - 后续修改文档时，可通过 file_edit 修改 codePath 对应的源码文件，最后传入 codePath 重新执行。
 - code 和 codePath 必须二选一，不能同时提供。
`,
                parameters: {
                    type: "object",
                    properties: {
                        code: {
                            type: "string",
                            description: "创建并生成 DOCX 文档的 JavaScript 源码。不要使用 Markdown 代码围栏。"
                        },
                        codePath: {
                            type: "string",
                            description: "已有 JavaScript 源码文件路径。用于重新执行。"
                        }
                    },
                    required: [],
                    additionalProperties: false
                }
            },
            {
                name: "writeExcel",
                description: `
使用 ExcelJS 通过 JavaScript 代码创建并写入 Excel 文件。
Runtime 已注入 ExcelJS，无需 import 或 require。
你可以自由设计工作簿、工作表、数据、公式、样式、单元格格式、合并单元格、冻结窗格、条件格式、数据验证等。
请生成完整可执行的 JavaScript 代码，并最终使用 workbook.xlsx.writeFile() 将文件保存到工作区。
不要假设固定的表格结构或样式。代码执行失败时，Runtime 会返回错误信息，请根据错误自行修正代码。

参数使用规则：
 - 首次创建文档时，传入 code，Runtime 会自动保存源码并执行，返回 codePath。
 - 后续修改文档时，可通过 file_edit 修改 codePath 对应的源码文件，最后传入 codePath 重新执行。
 - code 和 codePath 必须二选一，不能同时提供。
`,
                inputSchema: {
                    type: "object",
                    properties: {
                        code: {
                            type: "string",
                            description: "完整的 ExcelJS JavaScript 代码。Runtime 会注入名为 ExcelJS 的模块，因此无需 import 或 require。代码应创建 Workbook，并最终调用 workbook.xlsx.writeFile() 将生成的 Excel 文件保存到工作区。"
                        },
                        codePath: {
                            type: "string",
                            description: "已有 JavaScript 源码文件路径。用于重新执行。"
                        }
                    },
                    required: [],
                }
            },
            {
                name: 'writePptx',
                description: `
执行 JavaScript 代码生成 PowerPoint（PPTX）文件。Runtime 已提供 pptxgenjs，可直接使用 new pptxgenjs() 创建演示文稿。
模型应根据任务自行设计幻灯片的布局、样式和内容。

参数使用规则：
 - 首次创建文档时，传入 code，Runtime 会自动保存源码并执行，返回 codePath。
 - 后续修改文档时，可通过 file_edit 修改 codePath 对应的源码文件，最后传入 codePath 重新执行。
 - code 和 codePath 必须二选一，不能同时提供。

`,
                inputSchema: {
                    type: 'object',
                    properties: {
                        code: {
                            type: 'string',
                            description: `
完整、可执行的 JavaScript 代码，用于使用 pptxgenjs 生成 PowerPoint 文件。

Runtime 已提供名为 pptxgenjs 的 PptxGenJS 构造函数，可以直接使用：
const pptx = new pptxgenjs()

代码必须自行完成完整的 PPTX 生成过程，包括：
1. 创建 PPTX 实例
2. 设置页面尺寸、主题等属性
3. 创建幻灯片
4. 添加文本、图片、表格、图形、图表等内容
5. 设置布局、字体、颜色、间距和视觉样式
6. 根据实际内容自由设计每一页的布局
7. 最后调用 pptx.writeFile() 将 PPTX 文件保存到指定路径

要求：
- 不需要 import 或 require pptxgenjs。
- Runtime 已经提供 pptxgenjs，直接使用 new pptxgenjs()。
- 必须由代码自行调用 pptx.writeFile() 保存最终文件。
- 不要只生成简单的文字页面，应根据内容进行完整的视觉设计。
- 不要求使用固定模板，可以自由设计不同页面的布局和视觉表现。
- 代码必须是完整的 JavaScript，可直接执行。
- 如果代码执行失败，错误信息会返回给 Agent，Agent 可以根据错误修改代码后重新执行。
                            `.trim()
                        },
                        codePath: {
                            type: "string",
                            description: "已有 JavaScript 源码文件路径。用于重新执行。"
                        }
                    },
                    required: []
                }
            },
            {
                name: 'renderImage',
                description: `
根据用户需求生成或设计图片，适用于海报、封面、宣传图、配图、Logo 等视觉内容的创作。

使用方式：
 - 使用 Satori 将结构化 UI 元素渲染为 SVG，再通过 Resvg 转换为 PNG 图片并保存到本地文件。
 - Satori 负责布局、文字和样式渲染，Resvg 负责 SVG 栅格化。
 - 运行环境已注入 satori（Satori 函数）、Resvg（渲染器类）、fontData（Noto Sans CJK 中文字体 Buffer）和 fs（node:fs/promises 文件系统模块），无需 import 或 require。
 - code 为可直接执行的 JavaScript 异步代码片段，支持 await。使用 {type, props} 结构构建元素，通过 satori(element, {width, height, fonts}) 生成 SVG，再用 new Resvg(svg).render().asPng() 生成 PNG，最后通过 await fs.writeFile(绝对路径, png) 保存文件，并 return 图片的绝对路径。

参数使用规则：
 - 首次创建时，传入 code，Runtime 会自动保存源码并执行，返回 codePath。
 - 后续修改时，可通过 file_edit 修改 codePath 对应的源码文件，最后传入 codePath 重新执行。
 - code 和 codePath 必须二选一，不能同时提供。

注意：
- 运行环境已支持中文，不要额外检查字体文件。
- 应优先通过本工具生成完整的最终图片，不要使用 Shell 或 ImageMagick 替代图片生成与合成流程。
               `,
                parameters: {
                    type: 'object',
                    properties: {
                        code: {
                            type: 'string',
                            description: '可直接执行的 JavaScript 代码，使用已注入变量完成图片生成和保存，末尾 return 输出文件的绝对路径。'
                        },
                        codePath: {
                            type: "string",
                            description: "已有 JavaScript 源码文件路径。用于重新执行。"
                        }
                    },
                    required: [],
                    additionalProperties: false
                }
            },
            {
                name: 'renderShortVideo',
                description: `
生成短视频动画项目，使用 React + Remotion 编写视频内容，并生成可预览的项目源码。

适用场景：
- 制作产品宣传视频、科技感动画、数据可视化、生日祝福 等短视频。
- 根据用户提供的图片、视频、音频素材制作短视频。
- 将文案、故事、介绍内容制作成带动画效果的视频。

参数说明：
- projectPath：用户指定的视频项目输出目录。Runtime 会在该目录下自动创建 remotion 子目录。
- refferResource：需要使用的本地素材绝对路径数组。Runtime 会将素材复制到 remotion/public 目录，素材文件名保持不变；如果存在同名文件，后复制的文件会覆盖之前的文件。
- code：完整的 React TSX 组件源码，使用 Remotion API 实现动画效果。
   - 必须默认导出名为 Promo 的 React 函数组件，使用以下形式：
      export default function Promo() { ... }
   - 必须命名导出 videoConfig 用于定义视频参数，格式如下：
      export const videoConfig = {
         durationInFrames: 450,
         fps: 30,
         width: 1920,
         height: 1080,
      }
      durationInFrames：视频总帧数。
      fps：视频帧率。
      width、height：视频画面宽度和高度。
- codePath：已有 React TSX 源码文件路径。用于重新执行。

参数使用规则：
 - 首次创建时，传入 code，Runtime 会自动保存源码并执行，返回 codePath。
 - 后续修改时，通过 file_edit 修改 codePath 对应的源码文件，最后传入 codePath 重新执行，不要使用 code 参数。
 - code 和 codePath 必须二选一，不能同时提供。
 - projectPath 和 refferResource 必须始终传入，不能省略。

要求：
- 引用 public 目录中的素材时，使用素材文件相对路径，禁止使用 Remotion 的 staticFile() 函数。例如 <img src="./product.png" />
- 默认按照 1920x1080、30 FPS 视频设计。
- 完成后，直接向用户提供 Runtime 返回的预览 HTML 文件 。
    - 不要自己拼接预览地址。
    - 让用户自行验收效果。不要主动调用无头浏览器、截图工具或其他工具进行视觉检查或截图验证。
- 不要主动导出视频，视频导出应该由 Runtime 完成。用户要求生成视频时，应当理解为生成视频源码的任务，而不是直接生成最终导出的视频文件。
- 当修改已有视频源码时，必须重新调用 file.renderShortVideo，以触发 Runtime 重新构建并生成最新预览。
            `.trim(),
                parameters: {
                    type: 'object',
                    properties: {
                        projectPath: {
                            type: 'string',
                            description: '用户指定的视频项目输出目录的绝对路径。'
                        },
                        refferResource: {
                            type: 'array',
                            items: {
                                type: 'string'
                            },
                            description: '引用素材的本地绝对路径数组，包括图片、视频和音频文件；没有素材时传空数组。'
                        },
                        code: {
                            type: 'string',
                            description: '完整的 React TSX 组件源码。不要包含 Markdown 代码围栏。'
                        },
                        codePath: {
                            type: "string",
                            description: "已有 React TSX 源码文件路径。用于重新执行。"
                        }
                    },
                    required: [
                        'projectPath',
                        'refferResource',
                    ]
                }
            },
        ]
    }

    async runWithName(name: string,aguments: any): Promise<FileResult>{
        if(name === "read"){
            return await this.read(aguments)
        }else if(name === "write"){
            return await this.write(aguments)
        }else if(name === "edit"){
            return await this.edit(aguments)
        }else if(name === "imageRead"){
            const { paths } = aguments;
            if(!Array.isArray(paths) || paths.length === 0){
                return {
                    success: false,
                    error: "请传入 paths 参数，指定要读取的图片文件路径数组。"
                }
            }

            if(paths.length > 10){
                return {
                    success: false,
                    error: "请传入不超过 10 个图片路径。"
                }
            }

            const res: FileResult = {
                success: true,
            }

            const resContent = await Promise.all( paths.map(async (filePath: string) => {
                if( typeof filePath !== "string" || !filePath.trim() ){
                    return {
                        success: false,
                        path: String(filePath),
                        error: "无效的图片路径：" + filePath
                    }
                }

                try{
                    const readResult = await this.modelProcessorClient.imageRead({path: filePath})
                    return {
                        ...readResult,
                        path: filePath
                    }
                }catch(e){
                    return {
                        success: false,
                        path: filePath,
                        error: "读取图片失败：" + String(e)
                    }
                }
            }))

            res.content = JSON.stringify(resContent)
            return res;
        }else if(name === "writeDocx"){
            return this.writeDocx(aguments);
        }else if(name === "writeExcel"){
            return this.writeExcel(aguments);
        }else if(name === "writePptx"){
            return this.writePptx(aguments);
        }else if(name === "renderImage"){
            return this.renderImage(aguments);
        }else if(name === "renderShortVideo"){
            return this.renderShortVideo(aguments);
        }
        return {
            success: false,
            error: "不支持的操作："+name
        }
    }

    revealInFileManager(filePath: string):FileResult {
        const platform = process.platform
        if (platform === 'win32') {
            const fullPath = path.resolve(filePath)
            const child = spawn('explorer.exe', ['/select,', fullPath], {
                detached: true,
                stdio: 'ignore'
            })
            child.unref()
        } else if (platform === 'darwin') {
            execFile('open', ['-R', filePath])
        } else {
            execFile('xdg-open', [path.dirname(filePath)])
        }
        return {
            success:true,
            content:"打开成功"
        }
    }

    async read(params:{path: string}): Promise<FileResult> {

        const filePath = params.path

        try {

            const ext = path.extname(filePath).toLowerCase()
            const fileName = path.basename(filePath).toLowerCase()


            // ==================================================
            // Markdown
            // ==================================================
            if (
                ext === '.md'       ||
                ext === '.markdown' ||
                ext === '.mdown'    ||
                ext === '.mkd'
            ) {
                const content = await fs.readFile(filePath, 'utf8')
                return {
                    success: true,
                    type: 'markdown',
                    language: 'markdown',
                    content,
                    transformed: false
                }
            }


            // ==================================================
            // doc -> Markdown
            // ==================================================
            if (
                ext === '.docx' ||
                ext === '.doc'  ||
                ext === '.odt'  
            ) {

                const dependencyPaths = await ShellClient.getRuntimeDependencyEnvPaths()
                
                const env = {
                    ...process.env,
                    PATH: [
                        ...dependencyPaths,
                        process.env.PATH ?? ''
                    ].join(path.delimiter)
                }

                const { stdout } = await execFileAsync(
                    'pandoc',
                    [
                        filePath,
                        '-t',
                        'markdown'
                    ],
                    {   env,
                        maxBuffer: 20 * 1024 * 1024
                    }
                )

                return {
                    success: true,
                    type: 'document',
                    // language: 'markdown',
                    content: stdout,
                    transformed: true
                }
            }

            // ==================================================
            // excel -> spreadsheet
            // ==================================================
            if(
                ext === '.xlsx' ||
                ext === '.csv'  
            ){
               try {
                    const workbook = new ExcelJS.Workbook()

                    if (ext === '.xlsx') {
                        await workbook.xlsx.readFile(filePath)
                    } else {
                        await workbook.csv.readFile(filePath)
                    }

                    const content: SpreadsheetContent = {
                        sheets: workbook.worksheets.map(sheet => {
                            const rows: SpreadsheetContent['sheets'][number]['rows'] = []

                            let maxRow = 0
                            let maxCol = 0

                            sheet.eachRow({ includeEmpty: true }, row => {
                                const values: (string | number | boolean | null)[] = []

                                maxRow = Math.max(maxRow, row.number)

                                for (let col = 1; col <= sheet.columnCount; col++) {
                                    const cell = row.getCell(col)
                                    const value = cell.value

                                    maxCol = Math.max(maxCol, col)

                                    if (value === null || value === undefined) {
                                        values.push(null)
                                    } else if (
                                        typeof value === 'string' ||
                                        typeof value === 'number' ||
                                        typeof value === 'boolean'
                                    ) {
                                        values.push(value)
                                    } else if (value instanceof Date) {
                                        // 日期统一使用 ISO 格式
                                        values.push(
                                            Number.isNaN(value.getTime())
                                                ? null
                                                : value.toISOString()
                                        )
                                    } else if (
                                        typeof value === 'object' &&
                                        'result' in value
                                    ) {
                                        // 公式单元格：读取缓存结果
                                        const result = value.result

                                        if (result instanceof Date) {
                                            values.push(
                                                Number.isNaN(result.getTime())
                                                    ? null
                                                    : result.toISOString()
                                            )
                                        } else if (
                                            typeof result === 'string' ||
                                            typeof result === 'number' ||
                                            typeof result === 'boolean'
                                        ) {
                                            values.push(result)
                                        } else {
                                            values.push(null)
                                        }
                                    } else {
                                        // 富文本、超链接等特殊单元格
                                        values.push(cell.text || null)
                                    }
                                }

                                rows.push(values)
                            })

                            // 计算实际数据范围
                            const range =
                                maxRow > 0 && maxCol > 0
                                    ? `A1:${sheet.getColumn(maxCol).letter}${maxRow}`
                                    : ''

                            return {
                                name: sheet.name,
                                range,
                                rows
                            }
                        })
                    }

                    return {
                        success: true,
                        type: 'spreadsheet',
                        content: JSON.stringify(content),
                        transformed: true
                    }
                } catch (error: unknown) {
                    return {
                        success: false,
                        error: `Failed to read spreadsheet: ${
                            error instanceof Error ? error.message : String(error)
                        }`
                    }
                }
            }

            // ==================================================
            // ppt -> presentation
            // ==================================================
            if( ext === '.pptx' ||
                ext === '.ppt'  
                ){
                // officeparser 不支持旧版 .ppt 二进制格式
                if (ext === '.ppt') {
                    return {
                        success: false,
                        error: 'Unsupported file format: .ppt. Please convert it to .pptx first.'
                    }
                }

                try {
                    const ast = await OfficeParser.parseOffice(filePath, {
                        ignoreSlideMasters: true
                    })

                    const content: PresentationContent = {
                        slides: ast.content
                            .filter(node => node.type === 'slide')
                            .map((slide, index) => ({
                                number: index + 1,
                                text: extractNodeText(slide.children ?? [])
                            }))
                    }

                    return {
                        success: true,
                        type: 'presentation',
                        content: JSON.stringify(content),
                        transformed: true
                    }
                } catch (error: unknown) {
                    return {
                        success: false,
                        error: `Failed to read presentation: ${
                            error instanceof Error ? error.message : String(error)
                        }`
                    }
                }
            }

            if(ext === '.pdf'){
               const ast = await OfficeParser.parseOffice(filePath, {
                    extractAttachments: false, // 暂时先不开图片提取，太耗 token
                    ocr: false,                // 和 ocr 识别       太耗 token
                    ocrConfig: {
                        language: 'eng+chi_sim',
                        preserveLayout: true
                    },
                    pdfParserConfig: {
                        detectColumns: true
                    }
                })

                const { value, messages } = await ast.to('markdown')
                return {
                    success: true,
                    type: 'pdf',
                    // language: 'markdown',
                    content:value,
                    transformed: true
                }
            }

            // ==================================================
            // Image
            // ==================================================

            const imageMimeTypes: Record<string, string> = {
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.gif': 'image/gif',
                '.webp': 'image/webp',
                '.bmp': 'image/bmp',
                '.ico': 'image/x-icon',
                '.avif': 'image/avif',
                '.svg': 'image/svg+xml'
            }

            const imageMimeType = imageMimeTypes[ext]
            if (imageMimeType) {
                const buffer = await fs.readFile(filePath)
                return {
                    success: true,
                    type: 'image',
                    mimeType: imageMimeType,
                    content: buffer.toString('base64'),
                    transformed: false
                }
            }


            // ==================================================
            // Audio
            // ==================================================
            const audioMimeTypes: Record<string, string> = {
                '.mp3': 'audio/mpeg',
                '.wav': 'audio/wav',
                '.ogg': 'audio/ogg',
                '.oga': 'audio/ogg',
                '.m4a': 'audio/mp4',
                '.aac': 'audio/aac',
                '.flac': 'audio/flac',
                '.webm': 'audio/webm'
            }
            const audioMimeType = audioMimeTypes[ext]
            if (audioMimeType) {
                const buffer = await fs.readFile(filePath)
                return {
                    success: true,
                    type: 'audio',
                    mimeType: audioMimeType,
                    content: buffer.toString('base64'),
                    transformed: false
                }
            }


            // ==================================================
            // Text / Code
            // ==================================================
            const language = this.getLanguage(fileName, ext)
            if (language) {
                const content = await fs.readFile(filePath,'utf8')
                return {
                    success: true,
                    type: 'text',
                    language,
                    content,
                    transformed: false
                }
            }


            // ==================================================
            // Unsupported
            // ==================================================
            return {
                success: false,
                error: `Unsupported file type: ${ext || fileName}`
            }

        } catch (e: any) {
            return {
                success: false,
                error: e.stderr || e.message || String(e)
            }
        }
    }

    private getLanguage(fileName: string,ext: string): string | undefined {

        // ==================================================
        // 特殊文件
        // ==================================================

        const specialFiles: Record<string, string> = {

            'dockerfile': 'dockerfile',
            'makefile': 'makefile',

            '.gitignore': 'plaintext',
            '.gitattributes': 'plaintext',
            '.gitmodules': 'ini',

            '.npmrc': 'ini',
            '.yarnrc': 'ini',

            '.prettierrc': 'json',
            '.eslintrc': 'json'
        }

        if (specialFiles[fileName]) {
            return specialFiles[fileName]
        }


        // ==================================================
        // 普通扩展名
        // ==================================================

        const languages: Record<string, string> = {

            // JavaScript
            '.js': 'javascript',
            '.jsx': 'javascript',
            '.mjs': 'javascript',
            '.cjs': 'javascript',

            // TypeScript
            '.ts': 'typescript',
            '.tsx': 'typescript',

            // Vue
            '.vue': 'vue',

            // Java / JVM
            '.java': 'java',
            '.kt': 'kotlin',
            '.kts': 'kotlin',
            '.scala': 'scala',

            // Python
            '.py': 'python',

            // C / C++
            '.c': 'c',
            '.h': 'c',
            '.cpp': 'cpp',
            '.cc': 'cpp',
            '.cxx': 'cpp',
            '.hpp': 'cpp',

            // C#
            '.cs': 'csharp',

            // Go
            '.go': 'go',

            // Rust
            '.rs': 'rust',

            // PHP
            '.php': 'php',

            // Ruby
            '.rb': 'ruby',

            // Swift
            '.swift': 'swift',

            // Shell
            '.sh': 'shell',
            '.bash': 'shell',
            '.zsh': 'shell',

            // PowerShell
            '.ps1': 'powershell',

            // Windows Batch
            '.bat': 'bat',
            '.cmd': 'bat',

            // CSS
            '.css': 'css',
            '.scss': 'scss',
            '.less': 'less',

            // JSON
            '.json': 'json',
            '.jsonc': 'json',

            // XML
            '.xml': 'xml',

            // YAML
            '.yaml': 'yaml',
            '.yml': 'yaml',

            // TOML
            '.toml': 'ini',

            // SQL
            '.sql': 'sql',

            // GraphQL
            '.graphql': 'graphql',
            '.gql': 'graphql',

            // Plain text
            '.txt': 'plaintext',
            '.text': 'plaintext',
            '.log': 'plaintext',

            // Environment
            '.env': 'plaintext',

            // Config
            '.ini': 'ini',
            '.conf': 'ini',
            '.cfg': 'ini',

            // CSV
            '.csv': 'plaintext',

            // JSON Lines
            '.jsonl': 'plaintext',

            // html
            '.html': 'html',
            '.htm': 'html',
        }

        return languages[ext]
    }

    async write(params:{path: string,content: string,mode: WriteMode}): Promise<FileResult> {

        if(params.content.includes("<content_released>")){
            return {
                success: false,
                path:params.path,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"如果当前任务是修改已有文件，请根据当前对话中的 path 调用 file_read 读取原文件内容，再基于原内容完成修改并重新调用当前工具。如果是新建文件，请重新生成完整的文件内容。不要再次提交占位符。"
            }
        }

        try {

            await fs.mkdir(path.dirname(params.path),{ recursive: true })

            if (params.mode === "append") {

                await fs.appendFile(
                    params.path,
                    params.content,
                    "utf8"
                )

            } else {

                await fs.writeFile(
                    params.path,
                    params.content,
                    "utf8"
                )
            }

            return {
                success: true,
                path:params.path,
                content: `文件${params.mode === "append" ? "追加" : "写入"}成功`
            }

        } catch (e) {

            return {
                success: false,
                path:params.path,
                error: String(e)
            }
        }
    }

    async runtimeWrite(params:{path: string,content: string,mode: WriteMode}): Promise<FileResult> {
        try {

            await fs.mkdir(path.dirname(params.path),{ recursive: true })

            if (params.mode === "append") {

                await fs.appendFile(
                    params.path,
                    params.content,
                    "utf8"
                )

            } else {

                await fs.writeFile(
                    params.path,
                    params.content,
                    "utf8"
                )
            }

            return {
                success: true,
                content: `文件${params.mode === "append" ? "追加" : "写入"}成功`
            }

        } catch (e) {

            return {
                success: false,
                error: String(e)
            }
        }
    }


    async list(params: { path: string }) {
        try {
            const entries = await fs.readdir(params.path, {
                withFileTypes: true
            })

            const result = await Promise.all(
                entries.map(async item => {
                    const fullPath = path.join(params.path, item.name)
                    const stat = await fs.stat(fullPath)

                    return {
                        name: item.name,
                        type: item.isDirectory() ? "directory" : "file",
                        birthtime: stat.birthtimeMs
                    }
                })
            )

            result.sort((a, b) => {
                // . 开头的文件或文件夹优先
                const aHidden = a.name.startsWith('.')
                const bHidden = b.name.startsWith('.')

                if (aHidden !== bHidden) {
                    return aHidden ? -1 : 1
                }

                // 创建时间倒序：最新的在前
                return b.birthtime - a.birthtime
            })

            return {
                success: true,
                result: result.map(({ name, type }) => ({
                    name,
                    type
                }))
            }
        } catch (e) {
            return {
                success: false,
                error: String(e)
            }
        }
    }

    async edit(params: {
        path: string
        oldContent: string
        newContent: string
    }): Promise<FileResult> {

        if( params.oldContent.includes("<content_released>") || params.newContent.includes("<content_released>")){
            return {
                success: false,
                path:params.path,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"请根据当前对话中的 path 调用 file_read 读取原文件内容，再基于原内容完成修改并重新调用当前工具。不要再次提交占位符。"
            }
        }

        try {

            if (!params.oldContent.trim()) {
                return {
                    success: false,
                    path:params.path,
                    error: "oldContent 不能为空"
                }
            }

            const content = await fs.readFile(params.path, "utf8")

            const lineEnding = content.includes("\r\n")
                ? "\r\n"
                : "\n"

            const fileLines = content.split(/\r\n|\r|\n/)

            const oldLines = params.oldContent
                .replace(/\r\n/g, "\n")
                .replace(/\r/g, "\n")
                .split("\n")

            const normalizeLine = (line: string) => {
                return line.trim()
            }

            let startIndex = -1

            for (let i = 0; i <= fileLines.length - oldLines.length; i++) {

                let matched = true

                for (let j = 0; j < oldLines.length; j++) {

                    if (
                        normalizeLine(fileLines[i + j] as string) !==
                        normalizeLine(oldLines[j] as string)
                    ) {
                        matched = false
                        break
                    }
                }

                if (matched) {
                    startIndex = i
                    break
                }
            }

            if (startIndex === -1) {
                return {
                    success: false,
                    path:params.path,
                    error: "目标内容不存在，文件未修改"
                }
            }

            const newLines = params.newContent
                .replace(/\r\n/g, "\n")
                .replace(/\r/g, "\n")
                .split("\n")

            fileLines.splice(
                startIndex,
                oldLines.length,
                ...newLines
            )

            await fs.writeFile(
                params.path,
                fileLines.join(lineEnding),
                "utf8"
            )

            return {
                success: true,
                path:params.path,
                content: "文件修改成功"
            }

        } catch (e) {
            return {
                success: false,
                path:params.path,
                error: String(e)
            }
        }
    }

    async writeDocx(params: { code?:string,codePath?:string }): Promise<FileResult> {

        if (!params.code && !params.codePath) {
            return {
                success: false,
                error: "必须提供 code 或 codePath 参数。"
            }
        }

        if (params.code && params.codePath) {
            return {
                success: false,
                error: "code 和 codePath 不能同时提供，请选择其中一个。"
            }
        }

        if(params.code?.includes("<content_released>")){
            return {
                success: false,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"请根据当前对话中的 codePath 或源码路径，调用 file_read 读取上一版完整源码。读取成功后，基于原代码完成用户要求的修改，再重新调用当前工具。不要再次提交占位符。"
            }
        }

       

        // 历史代码统一保存到当前 Workspace
        const historyPath = path.join(
            this.workspacePath,
            '.agent',
            'generated',
            'codes',
            'write_docx',
        )
        // 4. 保存本次代码的历史版本
        const versionId = uuidv4()
        let historyFilePath = undefined

        try {

            // 如果提供了code，则保存到历史版本文件中
            if(params.code){
                historyFilePath =  path.join(historyPath,`${versionId}.js`)
                await fs.mkdir(historyPath, { recursive: true })
                await fs.writeFile(historyFilePath, params.code, 'utf8')
            }else{
                historyFilePath =  params.codePath
            }
           
            const code = params.code ?? (await fs.readFile(params.codePath!, 'utf8'))

            const execute = new Function(
                'docx',
                'fs',
                'path',
                `
                "use strict";

                return (async () => {
                    ${code}
                })();
                `
            )

            await execute(docx,fs,path)

            return {
                success: true,
                content: JSON.stringify({
                    result:"docx 文件写入成功",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        } catch (error: any) {
            return {
                success: false,
                error: error?.stack || error?.message || String(error),
                content: JSON.stringify({
                    result:"docx 文件写入失败",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        }
    }

    async writeExcel(params: { code?:string,codePath?:string }): Promise<FileResult> {

        if (!params.code && !params.codePath) {
            return {
                success: false,
                error: "必须提供 code 或 codePath 参数。"
            }
        }

        if (params.code && params.codePath) {
            return {
                success: false,
                error: "code 和 codePath 不能同时提供，请选择其中一个。"
            }
        }

        if(params.code?.includes("<content_released>")){
            return {
                success: false,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"请根据当前对话中的 codePath 或源码路径，调用 file_read 读取上一版完整源码。读取成功后，基于原代码完成用户要求的修改，再重新调用当前工具。不要再次提交占位符。"
            }
        }

        // 历史代码统一保存到当前 Workspace
        const historyPath = path.join(
            this.workspacePath,
            '.agent',
            'generated',
            'codes',
            'write_excel',
        )
        // 4. 保存本次代码的历史版本
        const versionId = uuidv4()
        let historyFilePath = undefined



        try {
            // 如果提供了code，则保存到历史版本文件中
            if(params.code){
                historyFilePath =  path.join(historyPath,`${versionId}.js`)
                await fs.mkdir(historyPath, { recursive: true })
                await fs.writeFile(historyFilePath, params.code, 'utf8')
            }else{
                historyFilePath =  params.codePath
            }
           
            const code = params.code ?? (await fs.readFile(params.codePath!, 'utf8'))

            const execute = new Function(
                'ExcelJS',
                `
                "use strict";

                return (async () => {
                    ${code}
                })();
                `
            )

            await execute(ExcelJS)

            return {
                success: true,
                content: JSON.stringify({
                    result:"Excel 文件写入成功",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        } catch (error: any) {
            return {
                success: false,
                error: error?.stack || error?.message || String(error),
                content: JSON.stringify({
                    result:"Excel 文件写入失败",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        }
    }

    async writePptx(params: { code? : string,codePath?:string }): Promise<FileResult> {

        if (!params.code && !params.codePath) {
            return {
                success: false,
                error: "必须提供 code 或 codePath 参数。"
            }
        }

        if (params.code && params.codePath) {
            return {
                success: false,
                error: "code 和 codePath 不能同时提供，请选择其中一个。"
            }
        }

        if(params.code?.includes("<content_released>")){
            return {
                success: false,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"请根据当前对话中的 codePath 或源码路径，调用 file_read 读取上一版完整源码。读取成功后，基于原代码完成用户要求的修改，再重新调用当前工具。不要再次提交占位符。"
            }
        }

        // 历史代码统一保存到当前 Workspace
        const historyPath = path.join(
            this.workspacePath,
            '.agent',
            'generated',
            'codes',
            'write_pptx',
        )
        // 4. 保存本次代码的历史版本
        const versionId = uuidv4()
        let historyFilePath = undefined

        try {
            // 如果提供了code，则保存到历史版本文件中
            if(params.code){
                historyFilePath =  path.join(historyPath,`${versionId}.js`)
                await fs.mkdir(historyPath, { recursive: true })
                await fs.writeFile(historyFilePath, params.code, 'utf8')
            }else{
                historyFilePath =  params.codePath
            }
           
            const code = params.code ?? (await fs.readFile(params.codePath!, 'utf8'))

            const execute = new Function(
                'pptxgenjs',
                `
                "use strict";

                return (async () => {
                    ${code}
                })();
                `
            )

            await execute(pptxgenjs)

            return {
                success: true,
                content: JSON.stringify({
                    result:"pptx 写入成功",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        } catch (error: any) {
            return {
                success: false,
                error: error?.stack || error?.message || String(error),
                content: JSON.stringify({
                    result:"pptx 写入失败",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        }
    }

    async renderImage(params: { code?: string,codePath?:string }): Promise<FileResult> {

        if (!params.code && !params.codePath) {
            return {
                success: false,
                error: "必须提供 code 或 codePath 参数。"
            }
        }

        if (params.code && params.codePath) {
            return {
                success: false,
                error: "code 和 codePath 不能同时提供，请选择其中一个。"
            }
        }

        await initializeResvg()

        if(params.code?.includes("<content_released>")){
            return {
                success: false,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"请根据当前对话中的 codePath 或源码路径，调用 file_read 读取上一版完整源码。读取成功后，基于原代码完成用户要求的修改，再重新调用当前工具。不要再次提交占位符。"
            }
        }

        // 历史代码统一保存到当前 Workspace
        const historyPath = path.join(
            this.workspacePath,
            '.agent',
            'generated',
            'codes',
            'render_image',
        )
        // 4. 保存本次代码的历史版本
        const versionId = uuidv4()
        let historyFilePath = undefined
       
        try {

             // 如果提供了code，则保存到历史版本文件中
            if(params.code){
                historyFilePath =  path.join(historyPath,`${versionId}.js`)
                await fs.mkdir(historyPath, { recursive: true })
                await fs.writeFile(historyFilePath, params.code, 'utf8')
            }else{
                historyFilePath =  params.codePath
            }

            const code = params.code ?? (await fs.readFile(params.codePath!, 'utf8'))

            const execute = new Function(
                'satori',
                'Resvg',
                'fontData',
                'fs',
                `
                return (async () => {
                    ${code}
                })()
                `
            )

            const result = await execute(
                satori,
                Resvg,
                notoSanData,
                fs
            )

            return {
                success: true,
                content: JSON.stringify({
                    result:"图片生成成功",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        } catch (error: any) {
            return {
                success: false,
                error: error?.stack || error?.message || String(error),
                content: JSON.stringify({
                    result:"图片生成失败",
                    codePath: historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                })
            }
        }
    }

    async renderShortVideo(params: {
        projectPath: string
        refferResource: string[]
        code?: string,
        codePath?: string
    }): Promise<FileResult> {

        if (!params.code && !params.codePath) {
            return {
                success: false,
                error: "必须提供 code 或 codePath 参数。"
            }
        }

        if (params.code && params.codePath) {
            return {
                success: false,
                error: "code 和 codePath 不能同时提供，请选择其中一个。"
            }
        }
        

        if(params.code?.includes("<content_released>")){
            return {
                success: false,
                error: "检测到 <content_released> 占位符，禁止执行。",
                suggestion:"请根据当前对话中的 componentCodePath 或 historyCodePath，调用 file_read 读取上一版完整源码。读取成功后，基于原代码完成用户要求的修改，再重新调用当前工具。不要再次提交占位符。"
            }
        }

        // 用户指定的输出目录
        const projectPath = path.resolve(params.projectPath)
        // Remotion 项目目录
        const remotionPath = path.join(projectPath, 'remotion')
        const publicPath = path.join(remotionPath, 'public')
        // 历史代码统一保存到当前 Workspace
        const historyPath = path.join(
            this.workspacePath,
            '.agent',
            'generated',
            'codes',
            'render_video',
        )

        // 3. 复制引用素材到 public 根目录
        // 同名文件直接覆盖
        const copiedResources: string[] = []

        // 4. 保存本次代码的历史版本
        const versionId = uuidv4()
        let historyFilePath = undefined
        

        try {
            
            // 如果提供了code，则保存到历史版本文件中
            if(params.code){
                historyFilePath =  path.join(historyPath,`${versionId}.tsx`)
                await fs.mkdir(historyPath, { recursive: true })
                await fs.writeFile(historyFilePath, params.code, 'utf8')
            }else{
                historyFilePath =  params.codePath
            }

            // 1. 创建目录
            await Promise.all([
                fs.mkdir(publicPath, { recursive: true }),
                fs.mkdir(historyPath, { recursive: true }),
            ])

            // 2. 初始化模板
            // 仅创建不存在的文件，避免覆盖已有配置
            const templates: Record<string, string> = {
                'index.html': `<!doctype html>
    <html lang="zh-CN">
    <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Remotion Preview</title>
    </head>
    <body style="margin: 0;padding: 0;width: 100vw;height: 100vh;overflow: hidden;background: black">
        <div id="root" style="margin: 0;padding: 0;width: 100%;height: 100%;overflow: hidden"></div>
        <script type="module" src="./main.tsx"></script>
    </body>
    </html>
    `,
            'main.tsx': `import React from 'react'
    import { createRoot } from 'react-dom/client'
    import App from './App'

    createRoot(document.getElementById('root')!).render(
        <React.StrictMode>
            <App />
        </React.StrictMode>,
    )
    `,
            'App.tsx': `import { Player } from '@remotion/player'
    import Promo, { videoConfig } from './Promo'

    export default function App() {
       console.log('Fullscreen support:', {
            fullscreenEnabled: document.fullscreenEnabled,
            requestFullscreen: typeof document.documentElement.requestFullscreen,
        });
        return (
           
            <Player
                component={Promo}
                durationInFrames={videoConfig.durationInFrames}
                fps={videoConfig.fps}
                compositionWidth={videoConfig.width}
                compositionHeight={videoConfig.height}
                controls
                allowFullscreen
                loop
                style={{ width: '100%', 
                         height: '100%' ,
                         background: 'black'
                        }}
            />
        )
    }
        `,
            }

            for (const [filename, content] of Object.entries(templates)) {
                const filePath = path.join(remotionPath, filename)

                try {
                    // wx：文件已存在时不覆盖
                    await fs.writeFile(filePath, content,  {
                                                                encoding: 'utf8',
                                                                flag: 'wx',
                                                        }
                                    )
                } catch (error) {
                    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
                        throw error
                    }
                }
            }

            for (const resourcePath of params.refferResource ?? []) {
                const sourcePath = path.resolve(resourcePath)
                const stat = await fs.stat(sourcePath)

                if (!stat.isFile()) {
                    throw new Error(`引用资源不是文件：${sourcePath}`)
                }

                const filename = path.basename(sourcePath)
                const targetPath = path.join(publicPath, filename)

                await fs.copyFile(sourcePath, targetPath)

                copiedResources.push(filename)
            }
           
            const code = params.code ?? (await fs.readFile(params.codePath!, 'utf8'))
            // 5. 更新当前组件源码
            const componentPath = path.join(remotionPath, 'Promo.tsx')

            await fs.writeFile(componentPath, code, 'utf8')

            await this.remotionBuild(remotionPath)

            return {
                success: true,
                type: 'text',
                content: JSON.stringify({
                    result:"视频生成成功",
                    projectPath,
                    // remotionPath,
                    copiedResources,
                    previewHtml: path.join(remotionPath, 'dist/index.html'),
                    codePath:historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                }),
            }
        } catch (error: any) {
            return {
                success: false,
                error: error?.stack || error?.message || String(error),
                content: JSON.stringify({
                    result:"视频生成失败",
                    projectPath,
                    // remotionPath,
                    copiedResources,
                    codePath:historyFilePath,
                    message:"codePath 是本次代码的历史版本路径。后续修改时，可读取该文件了解原有实现，并在此基础上进行修改。"
                }),
            }
        }
    }

}
