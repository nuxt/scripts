/// <reference types="google.maps" />
import type { ScriptGoogleMapsExpose } from '../../packages/script/src/runtime/components/GoogleMaps/ScriptGoogleMaps.vue'
import { describe, expectTypeOf, it } from 'vitest'

const importLibrary = (() => Promise.resolve()) as unknown as ScriptGoogleMapsExpose['importLibrary']

/**
 * Google removed the Drawing Library and the Heatmap Layer (the only member of
 * the visualization library) from the Maps JavaScript API in May 2026.
 * https://developers.google.com/maps/deprecations
 */
describe('scriptGoogleMaps importLibrary', () => {
  it('types the supported libraries', () => {
    expectTypeOf(importLibrary('marker')).resolves.toEqualTypeOf<google.maps.MarkerLibrary>()
    expectTypeOf(importLibrary('places')).resolves.toEqualTypeOf<google.maps.PlacesLibrary>()
    expectTypeOf(importLibrary('geometry')).resolves.toEqualTypeOf<google.maps.GeometryLibrary>()
  })

  it('does not advertise the removed drawing and visualization libraries', () => {
    expectTypeOf(importLibrary('drawing')).resolves.toBeAny()
    expectTypeOf(importLibrary('visualization')).resolves.toBeAny()
  })
})
