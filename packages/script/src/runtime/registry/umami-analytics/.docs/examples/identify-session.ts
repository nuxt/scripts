const { proxy } = useScriptUmamiAnalytics({
  websiteId: 'YOUR_WEBSITE_ID'
})

// Set a distinct ID
proxy.identify('user-12345')

// Attach data to the session
proxy.identify({
  userId: 'user-12345',
  plan: 'premium'
})
