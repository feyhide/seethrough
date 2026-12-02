const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8080').replace(/\/$/, '')
const SESSION_KEY = 'seethrough.session.v1'

async function request(path, body) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error(`Could not reach the API at ${API_URL}. Start the backend and try again.`)
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'The request failed. Please try again.')
  }
  if (!payload?.data?.token || !payload?.data?.user) {
    throw new Error('The API returned an unexpected response.')
  }
  return payload.data
}

export async function login(email, password) {
  const session = await request('/api/auth/login', { email, password })
  saveSession(session)
  return session
}

export async function register({ email, password, displayName, role }) {
  const session = await request('/api/auth/register', {
    email,
    password,
    display_name: displayName,
    role: role.toLowerCase(),
  })
  saveSession(session)
  return session
}

function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function loadSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    const payload = session?.token?.split('.')[1]
    if (!payload || !session.user) return null
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    if (!claims.exp || claims.exp * 1000 <= Date.now()) {
      clearSession()
      return null
    }
    return session
  } catch {
    clearSession()
    return null
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}
