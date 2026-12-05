<script setup lang="ts">
const trigger = useRoute().query.trigger
const { load, status } = useScriptSpeedCurve({
  id: 'test-id',
  scriptInput: { src: '/probe.js?analytics=speedcurve' },
  scriptOptions: {
    bundle: false,
    trigger: trigger === 'client' || trigger === 'server' || trigger === 'manual' ? trigger : undefined,
  },
})
</script>

<template>
  <div id="status">{{ status }}</div>
  <button type="button" @click="load()">Load script</button>
</template>
