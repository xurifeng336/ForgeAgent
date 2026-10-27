declare module 'markdown-it-katex' {
  import type MarkdownIt from 'markdown-it'

  const markdownItKatex: (md: MarkdownIt) => void

  export default markdownItKatex
}