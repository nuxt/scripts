<script lang="ts" setup>
import { onMounted, ref, useHead, watch } from '#imports'

useHead({
  title: 'Notra Analytics',
})

const { status } = useScriptNotraAnalytics({
  webKey: 'nwk.playground',
  hash: true,
  scriptOptions: {
    trigger: 'onNuxtReady',
  },
})

const tag = ref<Record<string, string>>({})

function readTag() {
  const el = document.querySelector<HTMLScriptElement>('script[data-key][src*=notra]')
  tag.value = el ? Object.fromEntries([...el.attributes].map(a => [a.name, a.value])) : {}
}

onMounted(readTag)
watch(status, readTag)
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-3xl font-bold">
        Notra Analytics
      </h1>
      <p class="text-gray-600 mt-2">
        Cookieless analytics. Loads one pinned build with Subresource Integrity; beacons go to Notra directly.
      </p>
      <UAlert
        icon="i-heroicons-information-circle"
        color="info"
        variant="soft"
        class="mt-4"
        title="Demo web key"
        description="nwk.playground is a placeholder, and the tracker skips localhost, so no page views are sent. A loaded status means the browser verified the integrity hash."
      />
    </div>

    <UCard>
      <template #header>
        <h2 class="text-xl font-semibold">
          Script tag
        </h2>
      </template>

      <div class="space-y-4">
        <div>
          <span class="font-medium">Current Status:</span>
          <UBadge
            :color="status === 'loaded' ? 'success' : status === 'loading' ? 'warning' : status === 'error' ? 'error' : 'neutral'"
            class="ml-2"
          >
            {{ status }}
          </UBadge>
        </div>

        <table class="text-sm w-full">
          <tbody>
            <tr v-for="(value, name) in tag" :key="name" class="border-t border-gray-200 dark:border-gray-800">
              <td class="py-1.5 pr-4 font-mono text-gray-500 align-top whitespace-nowrap">
                {{ name }}
              </td>
              <td class="py-1.5 font-mono break-all">
                {{ value === '' ? '(present)' : value }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="text-xl font-semibold">
          Implementation
        </h2>
      </template>

      <pre class="bg-gray-100 dark:bg-gray-800 p-3 rounded text-xs overflow-x-auto"><code>useScriptNotraAnalytics({
  webKey: 'nwk.YOUR_WEB_KEY',
  hash: true,
})</code></pre>
    </UCard>
  </div>
</template>
