import fs from "node:fs/promises"
import path from "node:path"
import ShellClient from "./shell-client.js"

export type SkillInfo = {
    // 文件夹名字
    id:string,
    // SKILL.md 里面的name
    name?: string
    // SKILL.md 里面的description
    description?: string,
    content?: string,
    disabled?:boolean,
    resources?: SkillFile[]
    scripts?: SkillFile[],
    env?: Record<string,string> | null | undefined,
}

export interface SkillFile {
    path: string
    relativePath: string
}

class SkillClient {


    tools(){
        return [
            {
                "name": "loadSkill",
                "description": `加载指定的 Skill，返回 SKILL.md 的完整正文，以及该 Skill 下资源文件和脚本文件的绝对路径。需要读取资源内容时，可使用 file_read 工具；需要执行脚本时，可使用 shell 工具。无需一次性读取所有资源文件。`,
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "id": {
                            "type": "string",
                            "description": "要加载的 Skill 的唯一标识，必须使用系统提示词中可用 Skills 列表里的 id。"
                        }
                    },
                    "required": ["id"]
                }
            }
        ]
    }

    public runWithName(name: string,aguments:any): Promise<SkillInfo> {
        return this.loadSkill(aguments)
    }

    public async updateSkillEnv(id:string,env:Record<string,string>|null|undefined):Promise<void>{
        const skillsConfigPath = path.join(
            ShellClient.getRuntimeSkillsDirectory(),
            "config.json"
        )

        let config:{
                disabledIds?:string[],
                envs?:Record<string,Record<string,string>>
            } = {}

        try{
            const configContent = await fs.readFile(
                skillsConfigPath,
                "utf-8"
            )
            config = JSON.parse(configContent)
        }catch(error: any){

        }

        const envs  = config.envs || {}
        if(env && Object.keys(env).length > 0){
            envs[id] = env;
        }else{
            delete envs[id];
        }

        config.envs = envs;

        await fs.writeFile(skillsConfigPath,JSON.stringify(config,null,2),'utf-8')
    }

    public async disableSkill(id: string, disabled: boolean): Promise<void> {

        const skillsConfigPath = path.join(
            ShellClient.getRuntimeSkillsDirectory(),
            "config.json"
        )

        let config:any = {}

        try{
            const configContent = await fs.readFile(
                skillsConfigPath,
                "utf-8"
            )
            config = JSON.parse(configContent)
        }catch(error: any){

        }

        const disabledSkillIds = config.disabledIds || [];

       
        if (disabled) {
            if (disabledSkillIds.includes(id)) {
                return
            }
            disabledSkillIds.push(id)
        } else {
            if (!disabledSkillIds.includes(id)) {
                return
            }
            disabledSkillIds.splice(disabledSkillIds.indexOf(id), 1)
        }

        config.disabledIds = disabledSkillIds

        await fs.writeFile(skillsConfigPath,JSON.stringify(config,null,2),'utf-8')
    }

    public async getAllSkillEnvs(){
        const skillsConfigPath = path.join(
            ShellClient.getRuntimeSkillsDirectory(),
            "config.json"
        )

        let config:{
                disabledIds?:string[],
                envs?:Record<string,Record<string,string>>
            } = {}

        try{
            const configContent = await fs.readFile(
                skillsConfigPath,
                "utf-8"
            )
            config = JSON.parse(configContent)
        }catch(error: any){

        }
        let envs = {};
        if(config.envs){
            const enabledIds = Object.keys(config.envs).filter(key=>!config.disabledIds?.includes(key))
            for(const id of enabledIds){
                envs = {...config.envs[id]}
            }
        }
        return envs;
    }


    /**
     * 获取所有 Skill
     */
    public async listSkills(includeDisabled = true): Promise<SkillInfo[]> {

        const skills: SkillInfo[] = []

        try{
            const skillsPath =  ShellClient.getRuntimeSkillsDirectory()

            const entries = await fs.readdir(skillsPath,
                {
                    withFileTypes: true
                }
            )
            const sortedEntries = await Promise.all(
                entries.map(async entry => ({
                    entry,
                    stat: await fs.stat(path.join(skillsPath, entry.name))
                }))
            )
            sortedEntries.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
            const sorted = sortedEntries.map(item => item.entry)

            const skillsConfigPath = path.join(
                skillsPath,
                "config.json"
            )

            let config:{
                disabledIds?:string[],
                envs?:Record<string,Record<string,string>>
            } = {}

            try{
                const configContent = await fs.readFile(
                    skillsConfigPath,
                    "utf-8"
                )
                config = JSON.parse(configContent)
            }catch(error: any){

            }

            const disabledSkillIds = config.disabledIds || [];

            for (const entry of sorted) {

                // 只处理目录
                if (!entry.isDirectory()) {
                    continue
                }

                const skillFile = path.join(
                    skillsPath,
                    entry.name,
                    "SKILL.md"
                )

                try {

                    const content = await fs.readFile(
                        skillFile,
                        "utf-8"
                    )

                    const skill = this.parseSkillInfo(
                        content,
                        entry.name,
                    )
                    skill.id = entry.name
                    skill.disabled = disabledSkillIds.includes(skill.id)
                    skill.env = config.envs ? config.envs[skill.id] : null
                    skills.push(skill)

                } catch (error: any) {
                    // 没有 SKILL.md
                    if (error.code === "ENOENT") {
                        continue
                    }
                }
            }

            if(!includeDisabled){
                return skills.filter(skill => !skill.disabled)
            }
        }catch(error){
            console.log("list skills error：",error);
        }

        return skills
    }

    /**
     * 加载指定 Skill
     *
     * id 使用 Skill 目录名。
     * 只读取 SKILL.md 正文，不读取资源和脚本内容。
     */
    public async loadSkill(params:{id: string}): Promise<SkillInfo> {
        const { id } = params
        try {
           
            if (!id || id === '.' || id === '..' || path.basename(id) !== id) {
                throw new Error(`无效的 Skill ID: ${id}`)
            }

            const skillsPath = path.resolve(
                ShellClient.getRuntimeSkillsDirectory()
            )

            const skillPath = path.join(skillsPath, id)
            const skillFile = path.join(skillPath, 'SKILL.md')

            const content = await fs.readFile(skillFile, 'utf-8')

            const resources: SkillFile[] = []
            const scripts: SkillFile[] = []

            const ignoredDirs = new Set([
                                            // 版本控制
                                            '.git',
                                            '.svn',
                                            '.hg',

                                            // Node.js
                                            'node_modules',

                                            // Python 虚拟环境
                                            '.venv',
                                            'venv',
                                            'env',
                                            '.env',

                                            // Python 缓存与类型检查
                                            '__pycache__',
                                            '.pytest_cache',
                                            '.mypy_cache',
                                            '.ruff_cache',
                                            '.tox',
                                            '.nox',
                                            '.hypothesis',

                                            // 常见测试与工具缓存
                                            '.cache',
                                            '.coverage_cache',

                                            // IDE 与编辑器
                                            '.idea',
                                            '.vscode'
                                        ])

            const scan = async (dir: string): Promise<void> => {
                const entries = await fs.readdir(dir, {
                    withFileTypes: true
                })

                for (const entry of entries) {
                    const fullPath = path.join(dir, entry.name)

                    if (entry.isDirectory()) {
                        if (ignoredDirs.has(entry.name)) {
                            continue
                        }

                        await scan(fullPath)
                        continue
                    }

                    // 只收集普通文件，跳过符号链接
                    if (!entry.isFile()) {
                        continue
                    }

                    // SKILL.md 正文已单独返回
                    if (path.resolve(fullPath) === path.resolve(skillFile)) {
                        continue
                    }

                    const relativePath = path.relative(skillPath, fullPath)
                    const normalizedPath = relativePath.split(path.sep).join('/')

                    const fileInfo: SkillFile = {
                        path: fullPath,
                        relativePath: normalizedPath
                    }

                    if (normalizedPath.startsWith('scripts/')) {
                        scripts.push(fileInfo)
                    } else {
                        resources.push(fileInfo)
                    }
                }
            }

            await scan(skillPath)

            return {
                id,
                content,
                resources,
                scripts
            }
        } catch (error) {
            console.error(`[loadSkill] 加载 Skill 失败: ${id}`, error)

            throw new Error(
                `加载 Skill "${id}" 失败: ${
                    error instanceof Error ? error.message : String(error)
                }`
            )
        }
    }

    /**
     * 解析 Skill metadata
     *
     * 支持：
     *
     * ---
     * name: douyin
     * description: 下载和处理抖音视频
     * ---
     */
    private parseSkillInfo(content: string,defaultName: string): SkillInfo {

        const match = content.match(/^---\s*\n([\s\S]*?)\n---/)

        // 没有 frontmatter
        if (!match) {
            return {
                name: defaultName,
                description: "",
                id: defaultName,
                disabled:false
            }
        }

        const frontmatter = match[1]

        const nameMatch = frontmatter?.match(/^name:\s*(.+)$/m)

        const descriptionMatch = frontmatter?.match(/^description:\s*(.+)$/m)

        return {
            name:nameMatch?.[1]?.trim() ?? defaultName,
            description: descriptionMatch?.[1]?.trim()?? "",
            id: defaultName,
            disabled:false
        }
    }
}

const skillClient = new SkillClient()
export type {SkillClient}
export default skillClient;