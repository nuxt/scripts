import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import DevtoolsScriptLogo from '../../packages/devtools-app/components/DevtoolsScriptLogo.vue'

vi.mock('../../packages/devtools-app/composables/rpc', () => ({ colorMode: { value: 'dark' } }))

it.each([
  ['', '#fff'],
  ['color="red"', 'red'],
])('uses the panel colour only as a fallback for SVG logos with %s', async (attribute, expected) => {
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" ${attribute}><circle fill="currentColor"/></svg>`
  const wrapper = await mountSuspended(DevtoolsScriptLogo, { props: { logo } })
  const src = wrapper.get('img').attributes('src')!
  const svg = new DOMParser().parseFromString(decodeURIComponent(src.split(',')[1]!), 'image/svg+xml')
  expect(svg.documentElement.getAttribute('color')).toBe(expected)
  expect(svg.querySelector('circle')?.getAttribute('fill')).toBe('currentColor')
  wrapper.unmount()
})
