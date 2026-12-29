<script setup lang="ts">
const routePath = [
  { lat: -33.8568, lng: 151.2153 },
  { lat: -33.8600, lng: 151.2100 },
  { lat: -33.8650, lng: 151.2090 },
  { lat: -33.8688, lng: 151.2093 },
]

const circleOptions = {
  center: { lat: -33.8688, lng: 151.2093 },
  radius: 800,
  fillColor: '#4285F4',
  fillOpacity: 0.12,
  strokeColor: '#4285F4',
  strokeWeight: 2,
}

const polygonOptions = {
  paths: [
    { lat: -33.852, lng: 151.213 },
    { lat: -33.850, lng: 151.220 },
    { lat: -33.856, lng: 151.222 },
    { lat: -33.858, lng: 151.215 },
  ],
  fillColor: '#34a853',
  fillOpacity: 0.15,
  strokeColor: '#34a853',
  strokeWeight: 2,
}

const polylineOptions = {
  path: routePath,
  strokeColor: '#ea4335',
  strokeOpacity: 1.0,
  strokeWeight: 3,
}

const rectangleOptions = {
  bounds: {
    north: -33.870,
    south: -33.878,
    east: 151.218,
    west: 151.200,
  },
  fillColor: '#fbbc04',
  fillOpacity: 0.15,
  strokeColor: '#fbbc04',
  strokeWeight: 2,
}
</script>

<template>
  <ScriptGoogleMaps
    :map-options="{
      center: { lat: -33.863, lng: 151.210 },
      zoom: 14,
    }"
  >
    <ScriptGoogleMapsCircle :options="circleOptions" />
    <ScriptGoogleMapsPolygon :options="polygonOptions" />
    <ScriptGoogleMapsPolyline :options="polylineOptions" />
    <ScriptGoogleMapsRectangle :options="rectangleOptions" />
  </ScriptGoogleMaps>
</template>
