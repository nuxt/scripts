<script setup lang="ts">
const locations = [
  {
    id: 1,
    position: { lat: -33.8568, lng: 151.2153 },
    name: 'Opera House',
    description: 'World-famous performing arts center',
  },
  {
    id: 2,
    position: { lat: -33.8688, lng: 151.2093 },
    name: 'Town Hall',
    description: 'Historic civic building',
  },
  {
    id: 3,
    position: { lat: -33.8708, lng: 151.2073 },
    name: 'QVB',
    description: 'Romanesque Revival shopping arcade',
  },
  {
    id: 4,
    position: { lat: -33.8615, lng: 151.2055 },
    name: 'Barangaroo',
    description: 'Waterfront precinct',
  },
  {
    id: 5,
    position: { lat: -33.8523, lng: 151.2108 },
    name: 'Circular Quay',
    description: 'Ferry terminal and transport hub',
  },
]
</script>

<template>
  <ScriptGoogleMaps
    :map-options="{
      center: { lat: -33.863, lng: 151.210 },
      zoom: 13,
    }"
  >
    <ScriptGoogleMapsMarkerClusterer>
      <ScriptGoogleMapsMarker
        v-for="loc in locations"
        :key="loc.id"
        :position="loc.position"
      >
        <ScriptGoogleMapsInfoWindow>
          <h3>{{ loc.name }}</h3>
          <p>{{ loc.description }}</p>
        </ScriptGoogleMapsInfoWindow>
      </ScriptGoogleMapsMarker>
    </ScriptGoogleMapsMarkerClusterer>
  </ScriptGoogleMaps>
</template>
