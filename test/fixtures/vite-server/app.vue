<script setup lang="ts">
const { status } = useScript('/probe.js', { trigger: 'manual' })
</script>

<template>
  <div id="status">{{ status }}</div>
</template>
