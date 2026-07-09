export const siteContentFields = [
  'guesthouse_name',
  'footer_organization',
  'footer_email',
  'hero_eyebrow',
  'hero_title',
  'hero_description',
]

export function getSiteContent(rows) {
  const values = Object.fromEntries(rows.map((row) => [row.keyName, row]))

  return {
    en: {
      footerEmail: values.footer_email?.valueEn,
      footerOrganization: values.footer_organization?.valueEn,
      guesthouseName: values.guesthouse_name?.valueEn,
      hero: {
        description: values.hero_description?.valueEn,
        eyebrow: values.hero_eyebrow?.valueEn,
        title: values.hero_title?.valueEn,
      },
    },
    et: {
      footerEmail: values.footer_email?.valueEt,
      footerOrganization: values.footer_organization?.valueEt,
      guesthouseName: values.guesthouse_name?.valueEt,
      hero: {
        description: values.hero_description?.valueEt,
        eyebrow: values.hero_eyebrow?.valueEt,
        title: values.hero_title?.valueEt,
      },
    },
  }
}

export function getSiteContentValue(payload, language, field) {
  const languageContent = payload?.[language] ?? {}

  if (field.startsWith('hero_')) {
    return languageContent.hero?.[field.replace('hero_', '')] ?? ''
  }

  if (field === 'guesthouse_name') {
    return languageContent.guesthouseName ?? ''
  }

  if (field === 'footer_organization') {
    return languageContent.footerOrganization ?? ''
  }

  if (field === 'footer_email') {
    return languageContent.footerEmail ?? ''
  }

  return ''
}

export function validateSiteContentPayload(payload) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Site content is required.']
  }

  ;['en', 'et'].forEach((language) => {
    siteContentFields.forEach((field) => {
      const value = getSiteContentValue(payload, language, field)

      if (!value.trim()) {
        errors.push(`${language}: ${field} is required.`)
      }

      if (value.length > 600) {
        errors.push(`${language}: ${field} must be 600 characters or less.`)
      }
    })

    const email = getSiteContentValue(payload, language, 'footer_email')

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.push(`${language}: footer email must be valid.`)
    }
  })

  return errors
}
