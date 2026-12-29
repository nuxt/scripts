const { proxy } = useScriptSnapchatPixel({
  id: 'YOUR_PIXEL_ID',
  trackPageView: true,
})

// Send later page views when your tracking policy requires them.
proxy.snaptr('track', 'PAGE_VIEW')
