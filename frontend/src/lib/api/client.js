const apiUrl = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8080').replace(/\/$/, '')

export function apiUrlFor(path) {
  return `${apiUrl}${path}`
}

async function parseResponse(response) {
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'The request failed. Please try again.')
  }
  return payload?.data
}

export async function requestJson(path, body, token) {
  let response
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error(`Could not reach the API at ${apiUrl}. Start the backend and try again.`)
  }
  return parseResponse(response)
}

export async function requestAuthorized(path, token) {
  let response
  try {
    response = await fetch(`${apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    throw new Error(`Could not reach the API at ${apiUrl}. Start the backend and try again.`)
  }
  return parseResponse(response)
}

export async function requestPublic(path) {
  let response
  try {
    response = await fetch(apiUrlFor(path))
  } catch {
    throw new Error(`Could not reach the API at ${apiUrl}. Start the backend and try again.`)
  }
  return parseResponse(response)
}

export function uploadMultipart(path, token, formData, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', `${apiUrl}${path}`)
    request.setRequestHeader('Authorization', `Bearer ${token}`)
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    request.onerror = () => reject(new Error(`Could not reach the API at ${apiUrl}. Start the backend and try again.`))
    request.onabort = () => reject(new Error('The upload was canceled.'))
    request.onload = () => {
      let payload
      try { payload = JSON.parse(request.responseText) } catch { payload = null }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(payload?.error?.message || 'The upload failed. Please try again.'))
        return
      }
      if (!payload?.data) {
        reject(new Error('The API returned an unexpected upload response.'))
        return
      }
      resolve(payload.data)
    }
    request.send(formData)
  })
}
