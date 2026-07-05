import { Flex, Text } from '@chakra-ui/react'

export function Footer() {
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
      <Text>Keri Magama Guesthouse</Text>
      <Text>hotel@keri.ee</Text>
    </Flex>
  )
}
