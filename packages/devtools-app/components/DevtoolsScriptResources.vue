<script setup lang="ts">
import type { scriptRegistry } from '../composables/state'
import { useAsyncState } from '@vueuse/core'
import { getScriptExamples } from '../utils/examples'

const { script } = defineProps<{ script: typeof scriptRegistry[number] }>()

const examples = getScriptExamples(script.slug)
const files = Object.keys(examples)
const label = files.length ? (script.guides.length ? 'Examples and guides' : 'Examples') : 'Guides'
const selected = ref(files[0])
const open = ref(false)
const { state: code, isLoading, error, execute } = useAsyncState(
  (file: string) => examples[file]!(),
  '',
  { immediate: false },
)

watch([open, selected], ([visible, file]) => {
  if (visible && file)
    execute(0, file)
})
</script>

<template>
  <details
    v-if="files.length || script.guides.length"
    class="px-3.5 pb-2.5 text-xs"
    @toggle="open = ($event.currentTarget as HTMLDetailsElement).open"
  >
    <summary
      class="cursor-pointer text-(--color-text-muted) hover:text-(--color-text)"
      :aria-label="`${label} for ${script.label}`"
    >
      {{ label }}
    </summary>
    <div v-if="open" class="mt-2">
      <div v-if="script.guides.length" class="mb-2 flex flex-wrap gap-x-3 gap-y-1">
        <a
          v-for="guide in script.guides"
          :key="guide.href"
          :href="guide.href"
          target="_blank"
          class="link-external"
        >
          {{ guide.title }}
          <UIcon name="i-carbon-launch" />
        </a>
      </div>
      <template v-if="selected">
        <select
          v-model="selected"
          class="max-w-full rounded border border-(--color-border) bg-(--color-surface-elevated) px-2 py-1 font-mono"
          :aria-label="`Code example for ${script.label}`"
        >
          <option v-for="file in files" :key="file" :value="file">
            {{ file }}
          </option>
        </select>
        <p v-if="error" role="alert" class="mt-2">
          Could not load this example.
        </p>
        <p v-else-if="isLoading" role="status" class="mt-2">
          Loading example…
        </p>
        <DevtoolsSnippet
          v-else-if="code"
          :key="selected"
          :label="selected"
          :code="code"
          :lang="selected.endsWith('.vue') ? 'xml' : 'js'"
        />
      </template>
    </div>
  </details>
</template>
