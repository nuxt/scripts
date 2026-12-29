// Vite skips hidden directories by default. Only load the selected source as text.
const examples = import.meta.glob<string>('../../script/src/runtime/registry/*/.docs/examples/*.{vue,ts}', {
  exhaustive: true,
  query: '?raw',
  import: 'default',
})

export function getScriptExamples(slug: string) {
  return Object.fromEntries(Object.entries(examples)
    .filter(([path]) => path.includes(`/${slug}/.docs/examples/`))
    .map(([path, load]) => [path.split('/').pop()!, load] as const))
}
