export function getInitialAdminCredentials() {
  return {
    user: sessionStorage.getItem('adminUser') ?? '',
    password: sessionStorage.getItem('adminPassword') ?? '',
  }
}

export function getAdminAuthHeader(credentials) {
  return `Basic ${btoa(`${credentials.user}:${credentials.password}`)}`
}

export function saveAdminCredentials(credentials) {
  sessionStorage.setItem('adminUser', credentials.user)
  sessionStorage.setItem('adminPassword', credentials.password)
}

export function clearAdminCredentials() {
  sessionStorage.removeItem('adminUser')
  sessionStorage.removeItem('adminPassword')
}
