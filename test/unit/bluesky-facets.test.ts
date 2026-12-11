import { describe, expect, it } from 'vitest'
import { facetsToHtml } from '../../packages/script/src/runtime/registry/bluesky-embed'

function linkFacet(uri: string, byteStart: number, byteEnd: number) {
  return {
    index: { byteStart, byteEnd },
    features: [
      { $type: 'app.bsky.richtext.facet#link', uri },
    ],
  }
}

describe('facetsToHtml', () => {
  it('links https facets', () => {
    expect(facetsToHtml('see site', [
      linkFacet('https://example.com', 4, 8),
    ]))
      .toBe('see <a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a>')
  })

  it('links http facets', () => {
    expect(facetsToHtml('site', [
      linkFacet('http://example.com', 0, 4),
    ]))
      .toBe('<a href="http://example.com" target="_blank" rel="noopener noreferrer">site</a>')
  })

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'not a url',
  ])('renders a %s link facet as plain text', (uri) => {
    const html = facetsToHtml('click me', [
      linkFacet(uri, 0, 5),
    ])
    expect(html).toBe('click me')
    expect(html).not.toContain('<a')
  })

  it('renders the facet text once when a facet has two features', () => {
    const html = facetsToHtml('hello', [
      {
        index: { byteStart: 0, byteEnd: 5 },
        features: [
          { $type: 'app.bsky.richtext.facet#link', uri: 'https://example.com' },
          { $type: 'app.bsky.richtext.facet#tag', tag: 'hello' },
        ],
      },
    ])
    expect(html).toBe('<a href="https://example.com" target="_blank" rel="noopener noreferrer">hello</a>')
  })
})
