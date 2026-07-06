import { Box, Field, Input, Textarea } from '@chakra-ui/react'

const inputStyles = {
  bg: '#f8fcfc',
  borderRadius: '2xl',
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
      bg="#f8fcfc"
      border="1px solid #dbeeee"
      borderRadius="2xl"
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
