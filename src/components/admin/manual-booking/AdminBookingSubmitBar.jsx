import { Button } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'

export function AdminBookingSubmitBar({
  disabled,
  isEditing,
  isSaving,
}) {
  return (
    <Button
      alignSelf="flex-start"
      bg={ui.colors.primary}
      borderRadius={ui.radii.control}
      color="white"
      disabled={disabled}
      loading={isSaving}
      type="submit"
    >
      {isEditing ? 'Salvesta broneering' : 'Lisa broneering'}
    </Button>
  )
}
