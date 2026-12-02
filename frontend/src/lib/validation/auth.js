const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function utf8Length(value) {
  return new TextEncoder().encode(value).length
}

export function validateLogin({ email, password }) {
  const normalizedEmail = email.trim()
  if (!emailPattern.test(normalizedEmail) || utf8Length(normalizedEmail) > 254) {
    return 'Enter a valid email address.'
  }
  if (!password || utf8Length(password) > 72) {
    return 'Enter a password of 72 bytes or fewer.'
  }
  return null
}

export function validateRegistration({ email, password, displayName, role }) {
  const normalizedEmail = email.trim()
  const normalizedName = displayName.trim()
  if (!emailPattern.test(normalizedEmail) || utf8Length(normalizedEmail) > 254) {
    return 'Enter a valid email address.'
  }
  if (!normalizedName || [...normalizedName].length > 80) {
    return 'Enter a display name between 1 and 80 characters.'
  }
  if (utf8Length(password) < 8 || utf8Length(password) > 72) {
    return 'Your password must be between 8 and 72 bytes.'
  }
  if (!['Viewer', 'Creator'].includes(role)) {
    return 'Choose a valid account type.'
  }
  return null
}
