const { proxy } = useScriptRedditPixel({ id: 'YOUR_PIXEL_ID' })

function trackSignup() {
  proxy.rdt('track', 'SignUp')
}
