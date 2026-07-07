import { Flex, Link, Text } from '@chakra-ui/react'
import { ui } from '../../styles/ui'

export function Footer({ copy }) {
  return (
    <Flex
      as="footer"
      borderTop={`1px solid ${ui.colors.border}`}
      color={ui.colors.mutedText}
      direction={{ base: 'column', md: 'row' }}
      gap={4}
      id="contact"
      justify="space-between"
      pb={10}
      pt={6}
    >
      <Text>
        {copy.guesthouseName}
        {' | '}
        <Link color={ui.colors.primary} href="https://www.keri.ee">
          {copy.footerOrganization}
        </Link>
      </Text>
      <Link color={ui.colors.primary} href={`mailto:${copy.footerEmail}`}>
        {copy.footerEmail}
      </Link>
    </Flex>
  )
}
