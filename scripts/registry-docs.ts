import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const generated = 'Generated from packages/script/src/runtime/registry/'
const embed = /^<<<[ \t]+(\S+)([ \t].*)?$/gm
const examplePath = /^examples\/[\w.-]+\.(\w+)$/

function embedExamples(page: string, docs: string, source: string) {
  return source.replace(embed, (_, path: string, title = '') => {
    const language = examplePath.exec(path)?.[1]
    const file = join(docs, path)
    if (!language || !existsSync(file))
      throw new Error(`Check the example in ${page}: ${path}`)
    const code = readFileSync(file, 'utf8').trimEnd()
    return `\`\`\`${language}${title}\n${code}\n\`\`\``
  })
}

// The site reads Markdown directly from GitHub. Keep its flat pages and ordered
// guide and API paths even though every script now has the same source layout.
export function generateRegistryDocs(registryDir: string, slugs: string[], outputDir: string) {
  const pages = new Map<string, string>()
  for (const slug of slugs) {
    const docs = join(registryDir, slug, '.docs')
    if (!existsSync(docs))
      continue
    const nested = existsSync(join(docs, 'guides')) || existsSync(join(docs, 'api'))
    function addPage(source: string, destination: string) {
      const page = `${slug}/.docs/${source}`
      const content = readFileSync(join(docs, source), 'utf8')
      const rendered = source.endsWith('.md')
        ? `${embedExamples(page, docs, content).trimEnd()}\n\n<!-- ${generated}${page} -->\n`
        : `# ${generated}${page}\n${content}`
      pages.set(join(outputDir, destination), rendered)
    }

    addPage('index.md', nested ? `${slug}/index.md` : `${slug}.md`)
    if (existsSync(join(docs, '.navigation.yml')))
      addPage('.navigation.yml', `${slug}/.navigation.yml`)
    for (const [section, folder] of [['guides', '1.guides'], ['api', '2.api']] as const) {
      if (!existsSync(join(docs, section)))
        continue
      for (const name of readdirSync(join(docs, section))) {
        if (name.endsWith('.md') || name === '.navigation.yml')
          addPage(`${section}/${name}`, `${slug}/${folder}/${name}`)
      }
    }
  }

  // Finish resolving every embed before changing the published pages.
  for (const [file, content] of pages) {
    if (existsSync(file) && readFileSync(file, 'utf8') === content)
      continue
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  if (!existsSync(outputDir))
    return
  for (const name of readdirSync(outputDir, { recursive: true })) {
    const file = join(outputDir, name)
    if (pages.has(file) || !(name.endsWith('.md') || name.endsWith('.navigation.yml')))
      continue
    const content = readFileSync(file, 'utf8')
    if (content.startsWith(`# ${generated}`) || content.includes(`\n<!-- ${generated}`))
      unlinkSync(file)
  }
}
