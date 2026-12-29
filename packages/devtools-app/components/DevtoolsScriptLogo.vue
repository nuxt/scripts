<script setup lang="ts">
import { colorMode } from '../composables/rpc'

const { logo } = defineProps<{ logo?: string | { light: string, dark: string } }>()

const src = computed(() => {
  const image = typeof logo === 'object' ? logo[colorMode.value] : logo
  if (!image?.startsWith('<svg'))
    return image
  // An <img> cannot inherit the panel's colour. Supply a default on the
  // SVG root so a custom logo can still override it on individual shapes.
  let svg = image
  if (image.includes('currentColor')) {
    const root = new DOMParser().parseFromString(image, 'image/svg+xml').documentElement
    if (root.localName === 'svg' && !root.hasAttribute('color')) {
      root.setAttribute('color', colorMode.value === 'dark' ? '#fff' : '#000')
      svg = root.outerHTML
    }
  }
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
})
</script>

<template>
  <img v-if="src" :src="src" alt="" class="object-contain">
  <UIcon v-else name="i-carbon-script" class="text-(--color-text-subtle)" />
</template>
