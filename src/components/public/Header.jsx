import { Button, Flex, HStack, Link } from '@chakra-ui/react'
import { ui } from '../../styles/ui'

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
      <Link href="/" color={ui.colors.primaryText} fontSize="lg" fontWeight="700">
        {copy.guesthouseName}
      </Link>
      <HStack gap={{ base: 5, md: 8 }} wrap="wrap">
        <Link href="#rooms" color={ui.colors.navText} fontSize="md" fontWeight="500">
          {copy.nav.rooms}
        </Link>
        <Link href="#summary" color={ui.colors.navText} fontSize="md" fontWeight="500">
          {copy.nav.booking}
        </Link>
        <Link href="#contact" color={ui.colors.navText} fontSize="md" fontWeight="500">
          {copy.nav.contact}
        </Link>
        <Link
          aria-label="Admin"
          color={ui.colors.navText}
          display="inline-flex"
          fontSize="3xl"
          h="32px"
          href="/admin"
          justifyContent="center"
          title="Admin"
          w="32px"
        >
          ⚙
        </Link>
        <HStack
          aria-label={copy.languageLabel}
          bg="#f1fafa"
          border={`1px solid ${ui.colors.border}`}
          borderRadius={ui.radii.pill}
          gap={1}
          p={1}
        >
          {languageOptions.map((option) => (
            <Button
              aria-pressed={language === option}
              bg={language === option ? ui.colors.primary : 'transparent'}
              borderRadius={ui.radii.pill}
              color={language === option ? 'white' : ui.colors.navText}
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
