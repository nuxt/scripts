<script setup lang="ts">
import { colorMode } from '../composables/rpc'

const { logo } = defineProps<{ logo?: string | { light: string, dark: string } }>()

const src = computed(() => {
  const image = typeof logo === 'object' ? logo[colorMode.value] : logo
  return image?.startsWith('<svg') ? `data:image/svg+xml,${encodeURIComponent(image)}` : image
})
</script>

<template>
  <img v-if="src" :src="src" alt="" class="object-contain">
  <UIcon v-else name="i-carbon-script" class="text-(--color-text-subtle)" />
</template>
