import { useCallback, useEffect, useState } from 'react'
import {
  clearAdminCredentials,
  getAdminAuthHeader,
  getInitialAdminCredentials,
  saveAdminCredentials,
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

  const loadData = useCallback(async (nextCredentials) => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}${path}`, {
        headers: {
          Authorization: getAdminAuthHeader(nextCredentials),
        },
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        const error = new Error(result.error || loadErrorMessage)
        error.isAuthError = response.status === 401 || result.error === 'Admin access is not configured.'

        if (!error.isAuthError) {
          saveAdminCredentials(nextCredentials)
          setCredentials(nextCredentials)
          setIsAuthenticated(true)
        }

        throw error
      }

      saveAdminCredentials(nextCredentials)
      setCredentials(nextCredentials)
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
  }, [apiBaseUrl, loadErrorMessage, onLoad, onLogout, path])

  useEffect(() => {
    const savedCredentials = getInitialAdminCredentials()

    if (savedCredentials.user && savedCredentials.password) {
      loadData(savedCredentials)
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
    loadData(credentials)
  }, [credentials, loadData])

  const logout = useCallback(() => {
    clearAdminCredentials()
    setCredentials({ user: '', password: '' })
    setIsAuthenticated(false)
    setError('')
    onLogout?.()
  }, [onLogout])

  return {
    authHeader: getAdminAuthHeader(credentials),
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
