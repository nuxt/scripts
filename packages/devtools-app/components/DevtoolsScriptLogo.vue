<script setup lang="ts">
import { colorMode } from '../composables/rpc'

const { logo } = defineProps<{ logo?: string | { light: string, dark: string } }>()

const src = computed(() => {
  const image = typeof logo === 'object' ? logo[colorMode.value] : logo
  if (!image?.startsWith('<svg'))
    return image
  // SVG images cannot inherit the panel's text colour through an <img>.
  const svg = image.replaceAll('currentColor', colorMode.value === 'dark' ? '#fff' : '#000')
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
})
</script>

<template>
  <img v-if="src" :src="src" alt="" class="object-contain">
  <UIcon v-else name="i-carbon-script" class="text-(--color-text-subtle)" />
</template>
