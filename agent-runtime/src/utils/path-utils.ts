import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const defaultResourcesDir = path.resolve(currentDir, '../../resources')

const candidates = [
  path.resolve(currentDir, '../../resources'), // 开发模式：src/clients -> 项目根目录/resources
  path.resolve(currentDir, '../resources'),    // 编译后：dist/clients -> dist/resources
]

export const RESOURCES_DIR: string =
  candidates.find(dir => fs.existsSync(dir)) ?? defaultResourcesDir