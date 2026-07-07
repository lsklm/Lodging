import { Box, Container, Grid } from '@chakra-ui/react'
import { getAdminRoute } from './appRoutes'
import { BookingSummary } from './components/public/BookingSummary'
import { Footer } from './components/public/Footer'
import { Header } from './components/public/Header'
import { Hero } from './components/public/Hero'
import { RoomSelector } from './components/public/RoomSelector'
import { SaunaSelector } from './components/public/SaunaSelector'
import { SearchForm } from './components/public/SearchForm'
import { TransportSelector } from './components/public/TransportSelector'
import { useBookingFlow } from './hooks/useBookingFlow'
import { ui } from './styles/ui'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? ''

function App() {
  const adminRoute = getAdminRoute(window.location.pathname)

  if (adminRoute) {
    return adminRoute.render({ apiBaseUrl, match: adminRoute.match })
  }

  return <BookingApp />
}

function BookingApp() {
  const bookingFlow = useBookingFlow(apiBaseUrl)
  const {
    booking,
    canCheckout,
    canStartBooking,
    configError,
    contactFieldsVisible,
    copy,
    customer,
    enoughRoomCapacity,
    estimate,
    isSubmitting,
    language,
    localizedSaunaOptions,
    localizedTransportOptions,
    maxGuests,
    maxSaunaEvenings,
    maxSaunaHours,
    nights,
    roomAvailability,
    roomGuestAllocations,
    rooms,
    roomsAvailable,
    saunaEnabled,
    saunaEvenings,
    saunaHours,
    selectedRoomNames,
    selectedSaunaLabel,
    selectedTransportName,
    setLanguage,
    submitBooking,
    submitError,
    submitSuccess,
    transportEnabled,
    toggleRoom,
    updateBooking,
    updateCustomer,
    updateGuestCount,
    updateRoomGuestCount,
    updateSauna,
    updateTransport,
  } = bookingFlow

  return (
    <Box minH="100vh" bg={ui.colors.pageBg} color={ui.colors.text}>
      <Box
        as="header"
        bg="white"
        borderBottom={`1px solid ${ui.colors.border}`}
        color={ui.colors.text}
      >
        <Container maxW="1180px" px={{ base: 4, md: 6 }}>
          <Header copy={copy} language={language} onLanguageChange={setLanguage} />
          <Hero copy={copy} />
        </Container>
      </Box>

      <Container maxW="1120px" px={{ base: 4, md: 6 }}>
        <SearchForm
          apiBaseUrl={apiBaseUrl}
          booking={booking}
          copy={copy}
          language={language}
          maxGuests={maxGuests}
          onBookingChange={updateBooking}
          onGuestChange={updateGuestCount}
          rooms={rooms}
        />

        {configError && (
          <Box
            bg={ui.colors.dangerBg}
            borderRadius={ui.radii.card}
            color={ui.colors.dangerText}
            mt={6}
            p={4}
          >
            {configError}
          </Box>
        )}

        {!configError && (
          <Grid
            as="section"
            gap={8}
            gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 390px' }}
            my={12}
          >
            <Box>
              <RoomSelector
                booking={booking}
                copy={copy}
                language={language}
                maxSelectableRooms={booking.guests}
                roomAvailability={roomAvailability}
                roomGuestAllocations={roomGuestAllocations}
                rooms={rooms}
                onRoomGuestChange={updateRoomGuestCount}
                onRoomToggle={toggleRoom}
              />
              {saunaEnabled && (
                <SaunaSelector
                  booking={booking}
                  copy={copy}
                  maxSaunaEvenings={maxSaunaEvenings}
                  maxSaunaHours={maxSaunaHours}
                  saunaOptions={localizedSaunaOptions}
                  onBookingChange={updateBooking}
                  onSaunaChange={updateSauna}
                />
              )}
              {transportEnabled && (
                <TransportSelector
                  booking={booking}
                  copy={copy}
                  transportOptions={localizedTransportOptions}
                  onTransportChange={updateTransport}
                />
              )}
            </Box>

            <BookingSummary
              booking={booking}
              canCheckout={canCheckout}
              canStartBooking={canStartBooking}
              contactFieldsVisible={contactFieldsVisible}
              copy={copy}
              customer={customer}
              enoughRoomCapacity={enoughRoomCapacity}
              estimate={estimate}
              isSubmitting={isSubmitting}
              nights={nights}
              roomsAvailable={roomsAvailable}
              saunaEvenings={saunaEvenings}
              saunaHours={saunaHours}
              selectedRoomNames={selectedRoomNames}
              selectedSaunaLabel={selectedSaunaLabel}
              selectedTransportName={selectedTransportName}
              submitError={submitError}
              submitSuccess={submitSuccess}
              onCustomerChange={updateCustomer}
              onSubmit={submitBooking}
            />
          </Grid>
        )}

        <Footer copy={copy} />
      </Container>
    </Box>
  )
}

export default App
