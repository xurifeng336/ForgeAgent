import { cpSync, mkdirSync, existsSync } from 'node:fs'

const source = 'resources'
const target = 'dist/resources'

if (existsSync(source)) {
  mkdirSync('dist', { recursive: true })
  cpSync(source, target, { recursive: true })
  console.log('Resources copied successfully.')
}