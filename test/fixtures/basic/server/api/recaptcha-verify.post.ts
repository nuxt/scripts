import { defineEventHandler, readBody } from 'nuxt/server'

export default defineEventHandler(async (event) => {
  const { token } = await readBody(event)

  // Google's test secret key (always passes)
  const secretKey = '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe'

  const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret: secretKey, response: token }).toString(),
  })
  const response = await res.json() as {
    'success': boolean
    'score'?: number
    'error-codes'?: string[]
  }

  return { success: response.success, score: response.score }
})
