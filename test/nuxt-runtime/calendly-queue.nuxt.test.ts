import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useScriptCalendly } from '../../packages/script/src/runtime/registry/calendly'

const WIDGET_SRC = 'https://assets.calendly.com/assets/external/widget.js'

// widget.js ends with `var o=Calendly=typeof Calendly=="undefined"?{}:Calendly;for(var n in t)o[n]=t[n]`:
// it copies its methods onto the existing `window.Calendly` object and never reads `q`.
function runWidgetJs() {
  const api = {
    initInlineWidget: vi.fn(),
    initPopupWidget: vi.fn(),
    initBadgeWidget: vi.fn(),
    showPopupWidget: vi.fn(),
    closePopupWidget: vi.fn(),
  }
  const target = (window as any).Calendly === undefined ? {} : (window as any).Calendly
  ;(window as any).Calendly = target
  for (const name in api)
    target[name] = api[name as keyof typeof api]
  return api
}

async function waitForScriptElement() {
  await vi.waitFor(() => {
    expect(document.querySelector(`script[src="${WIDGET_SRC}"]`)).toBeTruthy()
  })
  return document.querySelector<HTMLScriptElement>(`script[src="${WIDGET_SRC}"]`)!
}

// happy-dom does not fetch external scripts and fires `error` instead; the test
// stands in for widget.js, so block that event before unhead sees it.
function blockScriptError(event: Event) {
  if ((event.target as HTMLScriptElement | null)?.src === WIDGET_SRC)
    event.stopImmediatePropagation()
}

describe('calendly queue', () => {
  beforeEach(() => {
    document.addEventListener('error', blockScriptError, true)
  })

  afterEach(() => {
    document.removeEventListener('error', blockScriptError, true)
    delete (window as any).Calendly
  })

  it('replays proxy calls made before widget.js loads', async () => {
    const script = useScriptCalendly({ scriptOptions: { trigger: 'manual' } })
    const options = { url: 'https://calendly.com/example/30min' }

    script.proxy.Calendly.initPopupWidget(options)

    const loaded = script.load()
    const el = await waitForScriptElement()
    const api = runWidgetJs()
    el.dispatchEvent(new Event('load'))
    await loaded

    await vi.waitFor(() => {
      expect(api.initPopupWidget).toHaveBeenCalledWith(options)
    })
    expect(api.initPopupWidget).toHaveBeenCalledOnce()
    script.remove()
  })
})
