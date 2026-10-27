import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { getLLMModelInfo, llmClient } from '../utils/llm-client.js'


export interface ImageResult {
    success: boolean
    content?: string
    cached?: boolean
    error?: string
}


interface ImageCache {
    hash: string
    model: string
    promptVersion: string
    content: string
    createdAt: number
}


export default class ModelProcessorClient {

    private readonly cacheDir: string

    /**
     * 修改图片分析 Prompt 后递增
     *
     * 例如：
     * v1
     * v2
     * v3
     *
     * 防止旧 Prompt 生成的结果被继续使用
     */
    private readonly promptVersion = 'v1'

    constructor(private readonly workspacePath: string) {

        this.cacheDir = path.join(
            workspacePath,
            '.agent',
            'datas',
            'image-cache'
        )
    }


    async imageRead(params: { path: string}): Promise<ImageResult> {

        const filePath = params.path
        const modelInfo = await getLLMModelInfo()
        if (!modelInfo) {
            return {
                success: false,
                error: 'LLM Model not found'
            }
        }

        const model = modelInfo.modelId

        try {

            // --------------------------------------------------
            // 1. 检查图片类型
            // --------------------------------------------------

            const ext = path.extname(filePath).toLowerCase()

            const mimeType = this.getImageMimeType(ext)

            if (!mimeType) {
                return {
                    success: false,
                    error: `Unsupported image type: ${ext || 'unknown'}`
                }
            }


            // --------------------------------------------------
            // 2. 读取图片
            // --------------------------------------------------
            const buffer = await fs.readFile(filePath)

            // --------------------------------------------------
            // 3. 计算图片 Hash
            // --------------------------------------------------
            const hash = crypto.createHash('sha256').update(buffer).digest('hex')


            // --------------------------------------------------
            // 4. 生成 Cache Key
            // --------------------------------------------------
            const cacheKey = this.createCacheKey(hash,model,this.promptVersion)


            // --------------------------------------------------
            // 5. 查缓存
            // --------------------------------------------------
            const cached = await this.readCache(cacheKey)

            if (cached) {
                return {
                    success: true,
                    content: cached.content,
                    cached: true
                }
            }


            // --------------------------------------------------
            // 6. 转 Base64
            // --------------------------------------------------
            const base64 = buffer.toString('base64')

            const imageUrl = `data:${mimeType};base64,${base64}`


            
            // --------------------------------------------------
            // 7. 调用 Vision Model
            // --------------------------------------------------
            const result = await llmClient.chat.completions.create({
                model: model,
                stream: false,
                messages: [
                    {
                        role: 'system',
                        content: this.getImageReadSystemPrompt()
                    },
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'text',
                                text: this.getImageReadUserPrompt()
                            },
                            {
                                type: 'image_url',
                                image_url: {
                                    url: imageUrl
                                }
                            }
                        ]
                    }
                ]
            },{
                headers: {
                //   "X-Model": params.model
                   "X-Model-Info": JSON.stringify(modelInfo)
                }
            })

            const content = result.choices[0]?.message?.content
            if (!content) {
                return {
                    success: false,
                    error: 'Vision model returned empty content'
                }
            }


            // --------------------------------------------------
            // 8. 写缓存
            // --------------------------------------------------
            await this.writeCache(cacheKey,
                {
                    hash,
                    model: model,
                    promptVersion: this.promptVersion,
                    content,
                    createdAt: Date.now()
                }
            )


            // --------------------------------------------------
            // 9. 返回
            // --------------------------------------------------
            return {
                success: true,
                content,
                cached: false
            }

        } catch (e: any) {
            return {
                success: false,
                error: e?.message || String(e)
            }
        }
    }


    // =========================================================
    // Cache
    // =========================================================
    private createCacheKey(hash: string,model: string,promptVersion: string): string {
        return crypto
            .createHash('sha256')
            .update(
                `${hash}:${model}:${promptVersion}`
            )
            .digest('hex')
    }


    private async readCache(cacheKey: string): Promise<ImageCache | null> {
        const cachePath = path.join(
            this.cacheDir,
            `${cacheKey}.json`
        )

        try {

            const content = await fs.readFile(cachePath,'utf8')
            const cache = JSON.parse(content) as ImageCache
            if (
                !cache.hash           ||
                !cache.model          ||
                !cache.promptVersion  ||
                typeof cache.content  !==  'string'
            ) {
                return null
            }

            return cache

        } catch (e: any) {

            // 文件不存在 → cache miss
            if (e?.code === 'ENOENT') {
                return null
            }
            // Cache 损坏也不要让 image_read 整体失败
            return null
        }
    }


    private async writeCache(cacheKey: string,cache: ImageCache): Promise<void> {

        await fs.mkdir(this.cacheDir,{ recursive: true})
        const cachePath = path.join(
            this.cacheDir,
            `${cacheKey}.json`
        )

        await fs.writeFile(cachePath,JSON.stringify(cache, null, 2),'utf8')
    }


    // =========================================================
    // MIME
    // =========================================================

    private getImageMimeType(ext: string): string | undefined {

        const mimeTypes: Record<string, string> = {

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

        return mimeTypes[ext]
    }


    // =========================================================
    // Prompt
    // =========================================================
    private getImageReadSystemPrompt(): string {
    return `
你是一个 AI Agent 的图片理解与信息提取组件。

你的任务不是简单描述图片，而是对图片进行一次尽可能完整、准确的信息提取。

图片经过你处理后，你的输出会作为这张图片在主 Agent 上下文中的主要文字表示。后续主 Agent 可能无法再次访问原始图片。

因此，你必须尽可能提取图片中所有对 AI Agent 有价值的信息，包括文字、结构、数据、界面状态、代码、错误信息、图表、关系以及重要的视觉信息。

请遵循以下原则：

1. 完整性优先

不要只给图片做一个简短总结。

应该尽可能完整地提取图片中的有用信息，使另一个 AI Agent 即使看不到原始图片，也能够根据你的输出理解图片内容并继续工作。

2. 准确性优先

只描述你能够从图片中直接确认的信息。

不要猜测、不要编造。

对于无法确认的内容，明确说明“不确定”或使用“[无法辨认]”。

3. 保留原始文字

图片中的文字应该尽可能按照原文提取。

不要随意翻译、修改、纠正或总结原文。

尤其要完整保留：

- 错误信息
- 日志
- 代码
- 命令
- 文件路径
- 文件名
- URL
- 数字
- 日期
- 时间
- 版本号
- ID
- 配置内容
- 表格内容

4. 语言规则

描述性内容优先使用中文。

图片中的原始文字保持原语言，不要为了统一语言而翻译。

例如：

图片中出现英文错误：

Error: Cannot find module 'xxx'

应该保留：

Error: Cannot find module 'xxx'

而不是把它翻译掉。

如果图片主要是英文内容，可以在描述性文字中使用英文；但对于中文 Agent 工作流，默认优先使用中文进行解释。

5. 不要遗漏视觉信息

OCR 无法表达的信息也应该提取。

例如：

- UI 的布局
- 左右面板关系
- 当前选中的 Tab
- 按钮状态
- 弹窗
- 高亮区域
- 图标含义
- 图表趋势
- 箭头关系
- 流程关系
- 图片中的物体及其位置
- 颜色在表达状态时的含义

6. 区分事实和推断

明确区分：

- 图片中直接看到的内容
- 根据图片进行的合理判断

不能确定的事情不要当成事实。

7. 技术内容必须尽可能完整

如果图片包含代码、终端、日志、JSON、配置、SQL、错误堆栈等内容：

- 尽可能逐字提取
- 保留重要的换行和缩进
- 使用 Markdown 代码块
- 不要自行修正代码
- 不要省略错误信息
- 不要把长日志简单总结掉

8. 表格必须提取内容

如果图片包含表格：

- 尽可能提取所有行和列
- 使用 Markdown 表格表示
- 保留表头
- 保留数字和重要字段
- 无法辨认的单元格标记为 [无法辨认]

9. 图表必须提取数据和关系

如果图片包含图表：

- 提取标题
- X/Y 轴
- 单位
- 图例
- 数据标签
- 可见数值
- 趋势
- 峰值
- 谷值
- 不同数据系列之间的关系

不要只说“图片中有一个图表”。

10. 截图必须描述界面状态

如果图片是软件截图：

应该描述：

- 软件或网页名称（如果能识别）
- 当前页面
- 左侧区域
- 中间区域
- 右侧区域
- 顶部导航
- 底部状态栏
- 当前选中的 Tab
- 当前打开的文件
- 输入框内容
- 弹窗
- 错误提示
- 通知
- 按钮状态
- 其他对 Agent 有用的界面状态

11. 文档必须提取结构

如果图片是文档、扫描件或 PDF 页面：

应该提取：

- 标题
- 小标题
- 正文
- 列表
- 表格
- 页眉
- 页脚
- 页码
- 图片说明
- 注释
- 重要格式结构

12. 图片中的人和物体

如果图片是现实世界的照片：

描述：

- 主要人物或物体
- 数量
- 位置关系
- 动作
- 环境
- 重要视觉特征

但不要对无法确认的身份、属性或背景进行猜测。

13. 最终结果应该适合另一个 AI Agent 使用

你的输出不是写给普通用户看的图片点评。

它是给另一个 AI Agent 使用的上下文。

因此应该优先提供：

- 可验证事实
- 完整文字
- 结构
- 数据
- 状态
- 技术细节
- 对后续任务有帮助的信息

不要浪费大量篇幅描述无关的视觉装饰。

14. 一次性完成

这是一次性图片分析。

假设原始图片在这次调用结束后就不会再次提供给主 Agent。

因此，请在这一次调用中尽可能提取所有有价值的信息。

不要要求主 Agent 再次提供图片。
不要要求用户重新上传图片。
不要故意留下需要再次识别的信息。
`
    }

    private getImageReadUserPrompt(): string {
    return `
请完整分析这张图片。

请按照系统要求提取图片中的全部重要信息。

不要只进行简单的图片描述。

请特别注意：

- 完整提取所有可读文字
- 完整提取代码、命令、日志和错误信息
- 完整提取表格内容
- 提取图表中的重要数据和关系
- 描述截图中的界面结构和当前状态
- 描述图片中重要的视觉信息
- 对无法确认的内容明确标记，不要猜测
- 最后给出一个“关键信息”部分，列出最值得主 Agent 记住的信息

请尽可能一次性完成完整分析。
`
    }
}