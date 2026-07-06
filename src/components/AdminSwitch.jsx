import { Box, Button } from '@chakra-ui/react'

export function AdminSwitch({
  active,
  activeLabel = 'Aktiivne',
  ariaLabel = 'Muuda olekut',
  disabled = false,
  inactiveLabel = 'Peidetud',
  onChange,
}) {
  return (
    <Button
      aria-checked={active}
      aria-label={ariaLabel}
      bg={active ? '#d9f0ee' : '#fff1f2'}
      borderColor={active ? '#8fcfca' : '#fecdd3'}
      borderRadius="full"
      color={active ? '#0b3d4a' : '#be123c'}
      disabled={disabled}
      gap={2}
      minW="132px"
      role="switch"
      size="sm"
      variant="outline"
      onClick={() => onChange(!active)}
    >
      <Box
        bg={active ? '#0f766e' : '#be123c'}
        borderRadius="full"
        h="16px"
        position="relative"
        w="32px"
      >
        <Box
          bg="white"
          borderRadius="full"
          h="12px"
          left={active ? '17px' : '3px'}
          position="absolute"
          top="2px"
          transition="left 0.15s ease"
          w="12px"
        />
      </Box>
      {active ? activeLabel : inactiveLabel}
    </Button>
  )
}
