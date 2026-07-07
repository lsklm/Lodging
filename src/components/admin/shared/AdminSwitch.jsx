import { Box, Button } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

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
      bg={active ? ui.colors.primaryLight : ui.colors.dangerBg}
      borderColor={active ? '#8fcfca' : '#fecdd3'}
      borderRadius={ui.radii.pill}
      color={active ? ui.colors.primaryText : ui.colors.danger}
      disabled={disabled}
      gap={2}
      minW="132px"
      role="switch"
      size="sm"
      variant="outline"
      onClick={() => onChange(!active)}
    >
      <Box
        bg={active ? ui.colors.primary : ui.colors.danger}
        borderRadius={ui.radii.pill}
        h="16px"
        position="relative"
        w="32px"
      >
        <Box
          bg="white"
          borderRadius={ui.radii.pill}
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
