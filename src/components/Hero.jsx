import { Grid, Heading, Image, Stack, Text } from '@chakra-ui/react'
import guesthouseHero from '../assets/guesthouse-hero-shopify.jpg'
import { Eyebrow } from './Eyebrow'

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
        borderTopLeftRadius="2xl"
        borderTopRightRadius={{ base: '2xl', lg: 0 }}
        borderBottomLeftRadius={{ base: 0, lg: '2xl' }}
        h={{ base: 'auto', lg: '430px' }}
        objectFit={{ base: 'contain', lg: 'cover' }}
        src={guesthouseHero}
        w="100%"
      />
      <Stack
        bg="#e8f6f6"
        borderTopRightRadius={{ base: 0, lg: '2xl' }}
        borderBottomLeftRadius={{ base: '2xl', lg: 0 }}
        borderBottomRightRadius="2xl"
        justify="center"
        p={{ base: 6, md: 12 }}
      >
        <Eyebrow>{copy.hero.eyebrow}</Eyebrow>
        <Heading
          as="h1"
          color="#0b3d4a"
          fontSize={{ base: '4xl', md: '5xl', lg: '6xl' }}
          lineHeight="1.02"
          maxW="560px"
        >
          {copy.hero.title}
        </Heading>
        <Text color="#4a6570" fontSize={{ base: 'md', md: 'lg' }} maxW="520px">
          {copy.hero.description}
        </Text>
      </Stack>
    </Grid>
  )
}
