
import { readdir, readFile, writeFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { transform } from 'esbuild'

const root = path.resolve('dist')

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const file = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      files.push(...await walk(file))
    } else {
      files.push(file)
    }
  }

  return files
}

const files = await walk(root)
let minified = 0
let removed = 0

for (const file of files) {
  const relative = path.relative(root, file).replaceAll('\\', '/')
  const name = path.basename(file)

  // 删除 source map
  if (file.endsWith('.map')) {
    await unlink(file)
    removed++
    continue
  }

  // 删除测试代码及其声明文件
  if (/^test(?:[-.]|$)/i.test(name)) {
    await unlink(file)
    removed++
    continue
  }

  // 只压缩 JS，不处理 .d.ts 和其他资源
  if (!file.endsWith('.js')) continue

  const source = await readFile(file, 'utf8')
  const result = await transform(source, {
    loader: 'js',
    format: 'esm',
    target: 'node24',
    minify: true,
    legalComments: 'none',
    sourcemap: false,
  })

  await writeFile(file, result.code, 'utf8')
  minified++
}

console.log(`Runtime 生产处理完成：压缩 ${minified} 个 JS，删除 ${removed} 个文件`)
