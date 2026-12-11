export async function fetchScript(url: string, signal?: AbortSignal) {
  const compressedResponse = await fetch(url, {
    headers: { 'Accept-Encoding': 'gzip' },
    signal,
  }).catch((err) => {
    return {
      size: null,
      error: err,
    }
  })
  if (compressedResponse?.error) {
    return compressedResponse as { size: null, error: Error }
  }
  if (!compressedResponse.ok) {
    await cancelResponseBody(compressedResponse)
    return {
      size: null,
      error: new Error(`Failed to fetch ${compressedResponse.status} ${compressedResponse.statusText}`),
    }
  }
  // Guard against measuring HTML error pages as script sizes
  const contentType = compressedResponse.headers.get('Content-Type') || ''
  if (contentType.includes('text/html')) {
    await cancelResponseBody(compressedResponse)
    return { size: null }
  }
  let size: number | null
  try {
    size = await getResponseSize(compressedResponse)
  }
  catch (error) {
    return {
      size: null,
      error: error instanceof Error
        ? error
        : new Error(String(error)),
    }
  }
  if (!size) {
    return {
      size: null,
    }
  }
  return {
    size: bytesToSize(size),
  }
}

async function getResponseSize(response: Response) {
  const contentLength = response.headers.get('Content-Length')

  if (contentLength) {
    await cancelResponseBody(response)
    return Number(contentLength)
  }
  const reader = response.body?.getReader()
  if (!reader) {
    return null
  }
  try {
    let total = 0
    let done = false
    while (!done) {
      const data = await reader.read()
      done = data.done
      total += data.value?.length || 0
    }
    return total > 0
      ? total
      : null
  }
  finally {
    reader.releaseLock()
  }
}

async function cancelResponseBody(response: Response) {
  try {
    await response.body?.cancel()
  }
  catch {
    // The response is being discarded, so cancellation failure is non-fatal.
  }
}

function bytesToSize(bytes: number) {
  // be precise to 2 decimal places
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
  if (bytes === 0)
    return '0 Byte'
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${Number.parseFloat((bytes / 1024 ** i).toFixed(2))} ${sizes[i]}`
}
