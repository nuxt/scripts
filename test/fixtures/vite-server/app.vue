<script setup lang="ts">
const { status } = useScript('/probe.js', { trigger: 'manual' })
useScript('https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js', { bundle: true, trigger: 'server' })
</script>

<template>
  <div id="status">{{ status }}</div>
</template>
