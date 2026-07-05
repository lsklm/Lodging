import { Flex, Link, Text } from '@chakra-ui/react'

export function Footer({ copy }) {
  return (
    <Flex
      as="footer"
      borderTop="1px solid #dbeeee"
      color="#5d737b"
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
        <Link color="#0f766e" href="https://www.keri.ee">
          {copy.footerOrganization}
        </Link>
      </Text>
      <Link color="#0f766e" href={`mailto:${copy.footerEmail}`}>
        {copy.footerEmail}
      </Link>
    </Flex>
  )
}
