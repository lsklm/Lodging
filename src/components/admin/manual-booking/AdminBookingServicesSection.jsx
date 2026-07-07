import { Flex, Grid, Heading, Stack } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { AdminCard } from '../shared/AdminCard'
import { AdminField, AdminInput, AdminSelect } from '../shared/AdminFields'
import { MobileNumberStepper } from '../../shared/MobileNumberStepper'

export function AdminBookingServicesSection({
  form,
  maxSaunaEvenings,
  saunaOptions,
  transportOptions,
  onFormChange,
}) {
  return (
    <AdminCard>
      <AdminCard.Body>
        <Stack gap={5}>
          <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
            Lisateenused
          </Heading>
          <Grid gap={4} gridTemplateColumns={{ base: '1fr', lg: '1fr 1fr' }}>
            <AdminCard>
              <AdminCard.Body>
                <Stack gap={4}>
                  <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                    Saun
                  </Heading>
                  <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }}>
                    <AdminField label="Valik">
                      <AdminSelect value={form.saunaId} onChange={(event) => onFormChange('saunaId', event.target.value)}>
                        {saunaOptions.map((option) => (
                          <option key={option.id} value={option.id}>{option.nameEt}</option>
                        ))}
                      </AdminSelect>
                    </AdminField>
                    <AdminField label="Õhtuid">
                      <Flex align="center" gap={2}>
                        <AdminInput
                          disabled={form.saunaId === 'none'}
                          max={maxSaunaEvenings}
                          min={form.saunaId === 'none' ? '0' : '1'}
                          type="number"
                          value={form.saunaId === 'none' ? 0 : form.saunaEvenings}
                          onChange={(event) => onFormChange('saunaEvenings', Number(event.target.value))}
                        />
                        <MobileNumberStepper
                          disabled={form.saunaId === 'none'}
                          max={maxSaunaEvenings}
                          min={form.saunaId === 'none' ? 0 : 1}
                          value={form.saunaId === 'none' ? 0 : form.saunaEvenings}
                          onChange={(value) => onFormChange('saunaEvenings', value)}
                        />
                      </Flex>
                    </AdminField>
                    <AdminField label="Tunde">
                      <Flex align="center" gap={2}>
                        <AdminInput
                          disabled={form.saunaId === 'none'}
                          max="4"
                          min={form.saunaId === 'none' ? '0' : '1'}
                          type="number"
                          value={form.saunaId === 'none' ? 0 : form.saunaHours}
                          onChange={(event) => onFormChange('saunaHours', Number(event.target.value))}
                        />
                        <MobileNumberStepper
                          disabled={form.saunaId === 'none'}
                          max={4}
                          min={form.saunaId === 'none' ? 0 : 1}
                          value={form.saunaId === 'none' ? 0 : form.saunaHours}
                          onChange={(value) => onFormChange('saunaHours', value)}
                        />
                      </Flex>
                    </AdminField>
                  </Grid>
                </Stack>
              </AdminCard.Body>
            </AdminCard>

            <AdminCard>
              <AdminCard.Body>
                <Stack gap={4}>
                  <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                    Transport
                  </Heading>
                  <AdminField label="Valik">
                    <AdminSelect value={form.transportId} onChange={(event) => onFormChange('transportId', event.target.value)}>
                      {transportOptions.map((option) => (
                        <option key={option.id} value={option.id}>{option.nameEt}</option>
                      ))}
                    </AdminSelect>
                  </AdminField>
                </Stack>
              </AdminCard.Body>
            </AdminCard>
          </Grid>
        </Stack>
      </AdminCard.Body>
    </AdminCard>
  )
}
