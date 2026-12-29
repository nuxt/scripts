const { proxy } = useScriptSegment({ writeKey: 'YOUR_WRITE_KEY' })

function trackSignup() {
  proxy.track('Signed Up', { plan: 'free' })
}
