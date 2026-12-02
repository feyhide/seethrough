import { requestJson } from './client.js'

const sessionKey = 'seethrough.session.v1'

export async function login(email, password) {
  const session = await requestJson('/api/auth/login', { email, password })
  saveSession(session)
  return session
}

export async function register({ email, password, displayName, role }) {
  const session = await requestJson('/api/auth/register', {
    email,
    password,
    display_name: displayName,
    role: role.toLowerCase(),
  })
  saveSession(session)
  return session
}

export function loadSession() {
  try {
    const session = JSON.parse(localStorage.getItem(sessionKey) || 'null')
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
  localStorage.removeItem(sessionKey)
}

function saveSession(session) {
  localStorage.setItem(sessionKey, JSON.stringify(session))
}
