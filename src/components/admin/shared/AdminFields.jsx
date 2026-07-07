import { Box, Field, Input, Textarea } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

const inputStyles = {
  bg: ui.colors.inputBg,
  borderRadius: ui.radii.control,
}

export function AdminInput(props) {
  return <Input {...inputStyles} {...props} />
}

export function AdminTextarea(props) {
  return <Textarea {...inputStyles} {...props} />
}

export function AdminSelect(props) {
  return (
    <Box
      as="select"
      bg={ui.colors.inputBg}
      border={`1px solid ${ui.colors.border}`}
      borderRadius={ui.radii.control}
      h="40px"
      px={3}
      w="100%"
      {...props}
    />
  )
}

export function AdminField({ children, label, labelWhiteSpace, ...props }) {
  return (
    <Field.Root {...props}>
      <Field.Label whiteSpace={labelWhiteSpace ?? 'normal'}>{label}</Field.Label>
      {children}
    </Field.Root>
  )
}
