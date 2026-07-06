import { useState } from 'react'

export function useAdminSave({ admin, apiBaseUrl, fallbackError, path }) {
  const [isSaving, setIsSaving] = useState(false)

  async function saveAdminData({
    body,
    method = 'PUT',
    onSuccess,
    pathOverride,
    reload = true,
  }) {
    setIsSaving(true)
    admin.setError('')

    try {
      const response = await fetch(`${apiBaseUrl}${pathOverride ?? path}`, {
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: {
          Authorization: admin.authHeader,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        method,
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || result.errors?.join(' ') || fallbackError)
      }

      onSuccess?.(result)

      if (reload) {
        await admin.loadData(admin.credentials)
      }

      return result
    } catch (saveError) {
      admin.setError(saveError.message)
      return null
    } finally {
      setIsSaving(false)
    }
  }

  return {
    isSaving,
    saveAdminData,
  }
}
