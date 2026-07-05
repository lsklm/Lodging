import { Button, Flex, HStack, Image, Link } from '@chakra-ui/react'
import keriLogo from '../assets/keri-logo.png'

const languageOptions = ['et', 'en']

export function Header({ copy, language, onLanguageChange }) {
  return (
    <Flex
      as="nav"
      align={{ base: 'flex-start', md: 'center' }}
      direction={{ base: 'column', md: 'row' }}
      justify="space-between"
      gap={4}
      py={4}
    >
      <Link href="/" color="#0b3d4a" fontSize="lg" fontWeight="700">
        <HStack gap={3}>
          <Image alt="Keri logo" h="32px" src={keriLogo} w="auto" />
          Keri Magama Guesthouse
        </HStack>
      </Link>
      <HStack gap={{ base: 4, md: 5 }} wrap="wrap">
        <Link href="#rooms" color="#4a6570" fontSize="sm">
          {copy.nav.rooms}
        </Link>
        <Link href="#summary" color="#4a6570" fontSize="sm">
          {copy.nav.booking}
        </Link>
        <Link href="#contact" color="#4a6570" fontSize="sm">
          {copy.nav.contact}
        </Link>
        <HStack
          aria-label={copy.languageLabel}
          bg="#f1fafa"
          border="1px solid #dbeeee"
          borderRadius="full"
          gap={1}
          p={1}
        >
          {languageOptions.map((option) => (
            <Button
              aria-pressed={language === option}
              bg={language === option ? '#0f766e' : 'transparent'}
              borderRadius="full"
              color={language === option ? 'white' : '#4a6570'}
              h="28px"
              key={option}
              minW="38px"
              px={3}
              size="xs"
              type="button"
              onClick={() => onLanguageChange(option)}
            >
              {option.toUpperCase()}
            </Button>
          ))}
        </HStack>
      </HStack>
    </Flex>
  )
}
