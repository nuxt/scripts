<script setup lang="ts">
const markers = ref([
  { lat: -33.8568, lng: 151.2153 },
  { lat: -33.8688, lng: 151.2093 },
])

function addMarker() {
  markers.value.push({
    lat: -33.86 + Math.random() * 0.02,
    lng: 151.20 + Math.random() * 0.02,
  })
}
</script>

<template>
  <ScriptGoogleMaps
    :map-options="{
      center: { lat: -33.8688, lng: 151.2093 },
      zoom: 13,
    }"
  >
    <ScriptGoogleMapsMarker
      v-for="pos in markers"
      :key="`${pos.lat},${pos.lng}`"
      :position="pos"
    />
  </ScriptGoogleMaps>
  <button @click="addMarker">
    Add Marker
  </button>
</template>
