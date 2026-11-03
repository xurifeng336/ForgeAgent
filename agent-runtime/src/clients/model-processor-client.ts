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


    private getImageReadUserPrompt(): string {
    return `
请读取并理解图片内容。

要求：
1. 优先完整提取图片中的文字，保持原有顺序。
2. 对代码、日志、公式、表格等内容，尽量保持原始格式和结构。
3. 对图表、界面、流程图等非纯文字内容，简要描述其结构、状态和关键信息。
4. 适当描述图片的整体视觉效果，包括氛围、风格、构图、色彩、场景及其表达的含义。
5. 不清晰或无法辨认的内容明确标注，不要猜测。
6. 不要添加图片中不存在的信息，不要进行无关推测。

直接输出读取结果，不要描述你的分析过程。
`
    }
}