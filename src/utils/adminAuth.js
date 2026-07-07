export function getInitialAdminCredentials() {
  return {
    user: sessionStorage.getItem('adminUser') ?? '',
    password: '',
  }
}

export function getInitialAdminToken() {
  return sessionStorage.getItem('adminToken') ?? ''
}

export function getAdminAuthHeader(token) {
  return token ? `Bearer ${token}` : ''
}

export function saveAdminSession({ token, user }) {
  sessionStorage.setItem('adminToken', token)
  sessionStorage.setItem('adminUser', user)
  sessionStorage.removeItem('adminPassword')
}

export function saveAdminCredentials(credentials) {
  sessionStorage.setItem('adminUser', credentials.user)
  sessionStorage.removeItem('adminPassword')
}

export function clearAdminCredentials() {
  sessionStorage.removeItem('adminToken')
  sessionStorage.removeItem('adminUser')
  sessionStorage.removeItem('adminPassword')
}
