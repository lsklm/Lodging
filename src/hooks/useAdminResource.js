import { useCallback, useEffect, useState } from 'react'
import {
  clearAdminCredentials,
  getAdminAuthHeader,
  getInitialAdminCredentials,
  getInitialAdminToken,
  saveAdminCredentials,
  saveAdminSession,
} from '../utils/adminAuth'

export function useAdminResource({
  apiBaseUrl,
  loadErrorMessage,
  onLoad,
  onLogout,
  path,
}) {
  const [credentials, setCredentials] = useState(getInitialAdminCredentials)
  const [error, setError] = useState('')
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [token, setToken] = useState(getInitialAdminToken)

  const loadData = useCallback(async (nextToken = token) => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}${path}`, {
        headers: {
          Authorization: getAdminAuthHeader(typeof nextToken === 'string' ? nextToken : token),
        },
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        const error = new Error(result.error || loadErrorMessage)
        error.isAuthError = response.status === 401 || result.error === 'Admin access is not configured.'

        if (!error.isAuthError) {
          setIsAuthenticated(true)
        }

        throw error
      }

      setIsAuthenticated(true)
      onLoad(result)
    } catch (loadError) {
      setError(loadError.message)

      if (loadError.isAuthError) {
        clearAdminCredentials()
        setIsAuthenticated(false)
        onLogout?.()
      }
    } finally {
      setIsLoading(false)
    }
  }, [apiBaseUrl, loadErrorMessage, onLoad, onLogout, path, token])

  useEffect(() => {
    const savedToken = getInitialAdminToken()

    if (savedToken) {
      setToken(savedToken)
      loadData(savedToken)
    }
  }, [loadData])

  const updateCredential = useCallback((key, value) => {
    setCredentials((current) => ({
      ...current,
      [key]: value,
    }))
  }, [])

  const submitLogin = useCallback((event) => {
    event.preventDefault()

    async function login() {
      setIsLoading(true)
      setError('')

      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/login`, {
          body: JSON.stringify(credentials),
          headers: {
            'Content-Type': 'application/json',
          },
          method: 'POST',
        })
        const result = await response.json().catch(() => ({}))

        if (!response.ok || !result.token) {
          throw new Error(result.error || 'Sisselogimine ebaõnnestus.')
        }

        saveAdminCredentials(credentials)
        saveAdminSession({ token: result.token, user: credentials.user })
        setCredentials({ user: credentials.user, password: '' })
        setToken(result.token)
        await loadData(result.token)
      } catch (loginError) {
        clearAdminCredentials()
        setToken('')
        setIsAuthenticated(false)
        setError(loginError.message)
      } finally {
        setIsLoading(false)
      }
    }

    login()
  }, [apiBaseUrl, credentials, loadData])

  const logout = useCallback(() => {
    clearAdminCredentials()
    setCredentials({ user: '', password: '' })
    setToken('')
    setIsAuthenticated(false)
    setError('')
    onLogout?.()
  }, [onLogout])

  return {
    authHeader: getAdminAuthHeader(token),
    credentials,
    error,
    isAuthenticated,
    isLoading,
    loadData,
    logout,
    setError,
    submitLogin,
    updateCredential,
  }
}
