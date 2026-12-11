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
  const target = (window as any).Calendly === undefined
    ? {}
    : (window as any).Calendly
  ;(window as any).Calendly = target
  for (const name in api)
    target[name] = api[name as keyof typeof api]
  return api
}

async function waitForScriptElement(src = WIDGET_SRC) {
  await vi.waitFor(() => {
    expect(document.querySelector(`script[src="${src}"]`)).toBeTruthy()
  })
  return document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)!
}

// happy-dom does not fetch external scripts and fires `error` instead; the test
// stands in for widget.js, so block that event before unhead sees it.
function blockScriptError(event: Event) {
  if ((event.target as HTMLScriptElement | null)?.src?.startsWith(WIDGET_SRC))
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
    const script = useScriptCalendly({
      scriptOptions: { trigger: 'manual' },
    })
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

  it('keeps replaying and loads when one queued call throws', async () => {
    // A distinct src gives this test its own script instance.
    const src = `${WIDGET_SRC}?case=throw`
    const script = useScriptCalendly({
      scriptInput: { src },
      scriptOptions: { trigger: 'manual' },
    })
    const options = { url: 'https://calendly.com/example/30min' }

    script.proxy.Calendly.initInlineWidget(options)
    script.proxy.Calendly.initPopupWidget(options)

    const loaded = script.load()
    const el = await waitForScriptElement(src)
    const api = runWidgetJs()
    api.initInlineWidget.mockImplementation(() => {
      throw new Error('missing parentElement')
    })
    el.dispatchEvent(new Event('load'))
    await loaded

    await vi.waitFor(() => {
      expect(api.initPopupWidget).toHaveBeenCalledWith(options)
    })
    expect(script.status.value).toBe('loaded')
    script.remove()
  })
})
