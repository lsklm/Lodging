import { Grid, Heading, Image, Stack, Text } from '@chakra-ui/react'
import guesthouseHero from '../../assets/guesthouse-hero-shopify.jpg'
import { ui } from '../../styles/ui'
import { Eyebrow } from '../shared/Eyebrow'

export function Hero({ copy }) {
  return (
    <Grid
      aria-label={copy.nav.booking}
      as="section"
      gridTemplateColumns={{ base: '1fr', lg: '1.15fr 0.85fr' }}
      pb={{ base: 6, md: 10 }}
    >
      <Image
        alt={copy.hero.imageAlt}
        borderTopLeftRadius={ui.radii.card}
        borderTopRightRadius={{ base: ui.radii.card, lg: 0 }}
        borderBottomLeftRadius={{ base: 0, lg: ui.radii.card }}
        h={{ base: 'auto', lg: '430px' }}
        objectFit={{ base: 'contain', lg: 'cover' }}
        src={guesthouseHero}
        w="100%"
      />
      <Stack
        bg={ui.colors.selectedBg}
        borderTopRightRadius={{ base: 0, lg: ui.radii.card }}
        borderBottomLeftRadius={{ base: ui.radii.card, lg: 0 }}
        borderBottomRightRadius={ui.radii.card}
        justify="center"
        p={{ base: 6, md: 12 }}
      >
        <Eyebrow>{copy.hero.eyebrow}</Eyebrow>
        <Heading
          as="h1"
          color={ui.colors.primaryText}
          fontSize={{ base: '4xl', md: '5xl', lg: '6xl' }}
          lineHeight="1.02"
          maxW="560px"
        >
          {copy.hero.title}
        </Heading>
        <Text color={ui.colors.navText} fontSize={{ base: 'md', md: 'lg' }} maxW="520px">
          {copy.hero.description}
        </Text>
      </Stack>
    </Grid>
  )
}
