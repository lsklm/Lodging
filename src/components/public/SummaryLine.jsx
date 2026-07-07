import { Flex, Text } from '@chakra-ui/react'
import { ui } from '../../styles/ui'

export function SummaryLine({ label, nowrap = false, value }) {
  return (
    <Flex justify="space-between" gap={4}>
      <Text color={ui.colors.mutedText} fontWeight="700">
        {label}
      </Text>
      <Text color={ui.colors.text} fontWeight="800" textAlign="right" whiteSpace={nowrap ? 'nowrap' : 'normal'}>
        {value}
      </Text>
    </Flex>
  )
}
