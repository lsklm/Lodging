import { Flex, Text } from '@chakra-ui/react'

export function SummaryLine({ label, nowrap = false, value }) {
  return (
    <Flex justify="space-between" gap={4}>
      <Text color="#5d737b" fontWeight="700">
        {label}
      </Text>
      <Text color="#102a33" fontWeight="800" textAlign="right" whiteSpace={nowrap ? 'nowrap' : 'normal'}>
        {value}
      </Text>
    </Flex>
  )
}
