import { Button, Grid, Heading, Stack } from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { translations } from '../../data/lodging'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAdminSave } from '../../hooks/useAdminSave'
import { ui } from '../../styles/ui'
import { AdminAlert } from './shared/AdminAlert'
import { AdminCard } from './shared/AdminCard'
import { AdminField, AdminInput, AdminTextarea } from './shared/AdminFields'
import { AdminLoginCard } from './shared/AdminLoginCard'
import { AdminPageShell } from './shared/AdminPageShell'

const languageLabels = {
  en: 'Inglise',
  et: 'Eesti',
}

function getDefaultContent() {
  return {
    en: {
      footerEmail: translations.en.footerEmail,
      footerOrganization: translations.en.footerOrganization,
      guesthouseName: translations.en.guesthouseName,
      hero: {
        description: translations.en.hero.description,
        eyebrow: translations.en.hero.eyebrow,
        title: translations.en.hero.title,
      },
    },
    et: {
      footerEmail: translations.et.footerEmail,
      footerOrganization: translations.et.footerOrganization,
      guesthouseName: translations.et.guesthouseName,
      hero: {
        description: translations.et.hero.description,
        eyebrow: translations.et.hero.eyebrow,
        title: translations.et.hero.title,
      },
    },
  }
}

function normalizeContent(content) {
  const defaults = getDefaultContent()

  return {
    en: {
      ...defaults.en,
      ...content?.en,
      hero: {
        ...defaults.en.hero,
        ...content?.en?.hero,
      },
    },
    et: {
      ...defaults.et,
      ...content?.et,
      hero: {
        ...defaults.et.hero,
        ...content?.et?.hero,
      },
    },
  }
}

export function AdminContent({ apiBaseUrl }) {
  const [content, setContent] = useState(getDefaultContent)
  const [savedMessage, setSavedMessage] = useState('')

  const handleContentLoaded = useCallback((result) => {
    setContent(normalizeContent(result.siteContent))
  }, [])

  const clearContent = useCallback(() => {
    setContent(getDefaultContent())
    setSavedMessage('')
  }, [])

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Sisu ei õnnestunud laadida.',
    onLoad: handleContentLoaded,
    onLogout: clearContent,
    path: '/api/admin/content',
  })
  const { isSaving, saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: 'Sisu ei õnnestunud salvestada.',
    path: '/api/admin/content',
  })

  function updateContent(language, key, value) {
    setSavedMessage('')
    setContent((current) => ({
      ...current,
      [language]: {
        ...current[language],
        [key]: value,
      },
    }))
  }

  function updateHeroContent(language, key, value) {
    setSavedMessage('')
    setContent((current) => ({
      ...current,
      [language]: {
        ...current[language],
        hero: {
          ...current[language].hero,
          [key]: value,
        },
      },
    }))
  }

  async function saveContent() {
    setSavedMessage('')
    await saveAdminData({
      body: content,
      onSuccess: () => {
        setSavedMessage('Sisu salvestatud.')
      },
    })
  }

  if (!admin.isAuthenticated) {
    return (
      <AdminLoginCard
        credentials={admin.credentials}
        error={admin.error}
        isLoading={admin.isLoading}
        onCredentialChange={admin.updateCredential}
        onSubmit={admin.submitLogin}
      />
    )
  }

  return (
    <AdminPageShell
      activePage="content"
      subtitle="Muuda avalehe bännerit ja kontaktandmeid"
      title="Sisu"
      onLogout={admin.logout}
    >
      <Stack gap={4}>
        <AdminAlert>{admin.error}</AdminAlert>
        <AdminAlert tone="success">{savedMessage}</AdminAlert>

        <Grid gap={4} gridTemplateColumns={{ base: '1fr', lg: '1fr 1fr' }}>
          {(['et', 'en']).map((language) => (
            <AdminCard key={language}>
              <AdminCard.Body>
                <Stack gap={6}>
                  <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
                    {languageLabels[language]}
                  </Heading>

                  <Stack gap={3}>
                    <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                      Bänner
                    </Heading>
                    <AdminField label="Ülatekst" required>
                      <AdminInput
                        value={content[language].hero.eyebrow}
                        onChange={(event) => updateHeroContent(language, 'eyebrow', event.target.value)}
                      />
                    </AdminField>
                    <AdminField label="Pealkiri" required>
                      <AdminInput
                        value={content[language].hero.title}
                        onChange={(event) => updateHeroContent(language, 'title', event.target.value)}
                      />
                    </AdminField>
                    <AdminField label="Kirjeldus" required>
                      <AdminTextarea
                        rows={4}
                        value={content[language].hero.description}
                        onChange={(event) => updateHeroContent(language, 'description', event.target.value)}
                      />
                    </AdminField>
                  </Stack>

                  <Stack gap={3}>
                    <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                      Kontakt
                    </Heading>
                    <AdminField label="Nimi" required>
                      <AdminInput
                        value={content[language].guesthouseName}
                        onChange={(event) => updateContent(language, 'guesthouseName', event.target.value)}
                      />
                    </AdminField>
                    <AdminField label="Organisatsioon" required>
                      <AdminInput
                        value={content[language].footerOrganization}
                        onChange={(event) => updateContent(language, 'footerOrganization', event.target.value)}
                      />
                    </AdminField>
                    <AdminField label="E-post" required>
                      <AdminInput
                        type="email"
                        value={content[language].footerEmail}
                        onChange={(event) => updateContent(language, 'footerEmail', event.target.value)}
                      />
                    </AdminField>
                  </Stack>
                </Stack>
              </AdminCard.Body>
            </AdminCard>
          ))}
        </Grid>

        <Button
          alignSelf="flex-start"
          bg={ui.colors.primary}
          borderRadius={ui.radii.control}
          color="white"
          loading={isSaving}
          onClick={saveContent}
        >
          Salvesta sisu
        </Button>
      </Stack>
    </AdminPageShell>
  )
}
