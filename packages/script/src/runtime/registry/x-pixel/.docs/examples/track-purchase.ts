const { proxy } = useScriptXPixel({ id: 'YOUR_PIXEL_ID' })

const order = { id: 'ORDER-123', total: 20, items: [{ id: 'SKU-1', quantity: 2 }] }

proxy.twq('event', 'YOUR_EVENT_ID', {
  conversion_id: order.id,
  value: order.total,
  currency: 'USD',
  contents: order.items.map(item => ({
    content_id: item.id,
    num_items: item.quantity,
  })),
})
