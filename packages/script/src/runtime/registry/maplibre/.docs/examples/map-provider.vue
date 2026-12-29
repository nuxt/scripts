<script setup lang="ts">
const config = useRuntimeConfig()
</script>

<template>
  <ScriptMapLibreMap
    :center="[144.9631, -37.8136]"
    :map-style="config.public.mapStyleUrl"
  />
</template>
