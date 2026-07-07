import { Box } from '@chakra-ui/react'

export function EyeIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="16px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="16px"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </Box>
  )
}

export function HomeIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="20px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="20px"
    >
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 10v10h14V10" />
      <path d="M9 20v-6h6v6" />
    </Box>
  )
}

export function EditIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="16px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="16px"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </Box>
  )
}

export function TrashIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="16px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="16px"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v5" />
      <path d="M14 11v5" />
    </Box>
  )
}
