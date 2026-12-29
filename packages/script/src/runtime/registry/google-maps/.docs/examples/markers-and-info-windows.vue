<script setup lang="ts">
const showPopup = ref(false)

const greenPin = {
  background: '#34a853',
  borderColor: '#1e8e3e',
  glyphColor: '#fff',
}
</script>

<template>
  <ScriptGoogleMaps
    :map-options="{
      center: { lat: -33.8600, lng: 151.2100 },
      zoom: 14,
    }"
  >
    <!-- Simple marker with info window -->
    <ScriptGoogleMapsMarker :position="{ lat: -33.8568, lng: 151.2153 }">
      <ScriptGoogleMapsInfoWindow>
        <strong>Sydney Opera House</strong>
        <p>Iconic performing arts venue</p>
      </ScriptGoogleMapsInfoWindow>
    </ScriptGoogleMapsMarker>

    <!-- Colored pin -->
    <ScriptGoogleMapsMarker :position="{ lat: -33.8523, lng: 151.2108 }">
      <template #content>
        <div class="w-6 h-6 rounded-full border-2" :style="{ background: greenPin.background, borderColor: greenPin.borderColor }" />
      </template>
      <ScriptGoogleMapsInfoWindow>
        <strong>Circular Quay</strong>
        <p>Ferry terminal and transport hub</p>
      </ScriptGoogleMapsInfoWindow>
    </ScriptGoogleMapsMarker>

    <!-- Custom HTML marker with popup -->
    <ScriptGoogleMapsMarker
      :position="{ lat: -33.8688, lng: 151.2093 }"
      @click="showPopup = !showPopup"
    >
      <template #content>
        <div class="bg-blue-600 text-white px-2.5 py-1 rounded-full font-bold">
          $1.2M
        </div>
      </template>
      <ScriptGoogleMapsOverlayView
        v-model:open="showPopup"
        anchor="bottom-center"
        :offset="{ x: 0, y: -40 }"
      >
        <div class="bg-white p-3 px-4 rounded-lg shadow-lg max-w-[200px]">
          <strong>Town Hall</strong>
          <p>3 bed, 2 bath apartment</p>
          <button @click.stop="showPopup = false">
            Close
          </button>
        </div>
      </ScriptGoogleMapsOverlayView>
    </ScriptGoogleMapsMarker>
  </ScriptGoogleMaps>
</template>
