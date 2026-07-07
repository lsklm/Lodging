import roomBigHotel from '../assets/room-big-hotel.jpg'
import roomCaptainsCabin from '../assets/room-captains-cabin.jpg'

export const defaultRooms = [
  {
    id: 'big-hotel-room',
    image: roomBigHotel,
    sleeps: 5,
  },
  {
    id: 'captains-cabin',
    image: roomCaptainsCabin,
    sleeps: 2,
  },
]

export const translations = {
  en: {
    guesthouseName: 'Keri Magama Guesthouse',
    footerOrganization: 'NGO Keri Selts',
    footerEmail: 'hotel@keri.ee',
    languageLabel: 'Language',
    nav: {
      rooms: 'Rooms',
      booking: 'Booking',
      contact: 'Contact',
    },
    calendar: {
      button: 'Calendar',
      free: 'Free',
      next: 'Next',
      previous: 'Previous',
      close: 'Close',
      title: 'Availability calendar',
    },
    hero: {
      imageAlt: 'Small guesthouse with sauna',
      eyebrow: 'Two rooms and sauna',
      title: 'Book a quiet stay by the coast.',
      description:
        'Choose your dates, room, and extras. Your booking is confirmed after secure payment.',
    },
    form: {
      searchLabel: 'Search availability',
      checkIn: 'Check-in',
      checkOut: 'Check-out',
      guests: 'Guests',
      checkAvailability: 'Check availability',
      configError:
        'Could not load current prices and availability settings. Please refresh or try again later.',
    },
    rooms: {
      eyebrow: 'Available rooms',
      title: 'Select a room',
      guestsInRoom: 'Number of guests in this room',
      maxGuests: 'Max {guests} guests',
      perNight: 'EUR / night',
      priceForGuests: {
        one: 'for 1 person',
        other: 'for {guests} people',
      },
      priceForRoom: 'for room',
      selected: 'Selected',
      available: 'Available',
      unavailable: 'Unavailable',
      items: {
        'big-hotel-room': {
          name: 'Big hotel room',
          description: 'Large room with enough space for a group or family stay.',
        },
        'captains-cabin': {
          name: "Captain's Cabin",
          description: 'Small private room for two with a quiet coastal feel.',
        },
      },
    },
    sauna: {
      eyebrow: 'Add-on',
      title: 'Sauna session',
      evenings: 'Evenings',
      hours: 'Hours',
      eveningSummary: {
        one: 'evening',
        other: 'evenings',
      },
      hourSummary: {
        one: 'hour',
        other: 'hours',
      },
      included: 'Included',
      perHour: 'EUR / hour',
      options: {
        none: 'No sauna',
        evening: 'Evening sauna',
      },
    },
    transport: {
      eyebrow: 'Extra service',
      title: 'Boat transfer',
      noTransferPrice: 'Included',
      perPerson: 'EUR / person',
      options: {
        none: {
          name: 'No boat transfer',
          description: 'I will arrange transport myself',
        },
        'boat-trip-leppneeme': {
          name: 'Boat trip to the island and back',
          description: 'From Leppneeme',
        },
      },
    },
    summary: {
      eyebrow: 'Your stay',
      title: 'Booking summary',
      customerTitle: 'Contact details',
      customerName: 'Name',
      customerEmail: 'Email',
      customerPhone: 'Phone',
      customerMessage: 'Message',
      dates: 'Dates',
      nights: 'Nights',
      room: 'Room',
      rooms: 'Rooms',
      sauna: 'Sauna',
      transport: 'Transport',
      total: 'Total',
      invalidDates: 'Select valid dates',
      unavailableMessage:
        'One or more selected rooms are not available for the selected dates. Choose another room or adjust your dates.',
      capacityMessage: 'Select additional rooms for this number of guests.',
      book: 'Book',
      checkout: 'Continue to checkout',
      checkoutNote:
        'You will be redirected to secure payment. Your booking is confirmed after the payment succeeds.',
      checkoutSubmitting: 'Sending...',
      checkoutSuccess: 'Booking request received. We will contact you soon.',
      checkoutError: 'Could not send the booking request. Please try again.',
      dateRangeConnector: '-',
    },
  },
  et: {
    guesthouseName: 'Keri Magama külalistemaja',
    footerOrganization: 'MTÜ Keri Selts',
    footerEmail: 'hotel@keri.ee',
    languageLabel: 'Keel',
    nav: {
      rooms: 'Toad',
      booking: 'Broneering',
      contact: 'Kontakt',
    },
    calendar: {
      button: 'Saadavuse kalender',
      free: 'Vaba',
      next: 'Järgmine',
      previous: 'Eelmine',
      close: 'Sulge',
      title: 'Saadavuse kalender',
    },
    hero: {
      imageAlt: 'Väike külalistemaja saunaga',
      eyebrow: 'Kaks tuba ja saun',
      title: 'Broneeri rahulik puhkus mere ääres.',
      description:
        'Vali kuupäevad, tuba ja lisateenused ning kinnita broneering turvalise maksega.',
    },
    form: {
      searchLabel: 'Kontrolli saadavust',
      checkIn: 'Saabumine',
      checkOut: 'Lahkumine',
      guests: 'Külalised',
      checkAvailability: 'Kontrolli saadavust',
      configError:
        'Kehtivaid hindu ja saadavuse seadeid ei õnnestunud laadida. Palun värskenda lehte või proovi hiljem uuesti.',
    },
    rooms: {
      eyebrow: 'Saadaval toad',
      title: 'Vali tuba',
      guestsInRoom: 'Külaliste arv selles toas',
      maxGuests: 'Kuni {guests} külalist',
      perNight: 'EUR / öö',
      priceForGuests: {
        one: '1 külalisele',
        other: '{guests} külalisele',
      },
      priceForRoom: 'toa kohta',
      selected: 'Valitud',
      available: 'Saadaval',
      unavailable: 'Pole saadaval',
      items: {
        'big-hotel-room': {
          name: 'Suur hotellituba',
          description: 'Avar tuba perele või seltskonnale.',
        },
        'captains-cabin': {
          name: 'Kapteni kajut',
          description: 'Väike privaatne tuba kahele mereäärse rahuga.',
        },
      },
    },
    sauna: {
      eyebrow: 'Lisateenus',
      title: 'Saunaaeg',
      evenings: 'Õhtuid',
      hours: 'Tunde',
      eveningSummary: {
        one: 'õhtu',
        other: 'õhtut',
      },
      hourSummary: {
        one: 'tund',
        other: 'tundi',
      },
      included: 'Hinnas',
      perHour: 'EUR / tund',
      options: {
        none: 'Ilma saunata',
        evening: 'Õhtune saun',
      },
    },
    transport: {
      eyebrow: 'Lisateenus',
      title: 'Paaditransport',
      noTransferPrice: 'Hinnas',
      perPerson: 'EUR / inimene',
      options: {
        none: {
          name: 'Ilma paaditranspordita',
          description: 'Korraldan transpordi ise',
        },
        'boat-trip-leppneeme': {
          name: 'Paadisõit saarele ja tagasi',
          description: 'Leppneemest',
        },
      },
    },
    summary: {
      eyebrow: 'Sinu puhkus',
      title: 'Broneeringu kokkuvõte',
      customerTitle: 'Kontaktandmed',
      customerName: 'Nimi',
      customerEmail: 'E-post',
      customerPhone: 'Telefon',
      customerMessage: 'Sõnum',
      dates: 'Kuupäevad',
      nights: 'Ööd',
      room: 'Tuba',
      rooms: 'Toad',
      sauna: 'Saun',
      transport: 'Transport',
      total: 'Kokku',
      invalidDates: 'Vali sobivad kuupäevad',
      unavailableMessage:
        'Üks või mitu valitud tuba pole valitud kuupäevadel saadaval. Vali teine tuba või muuda kuupäevi.',
      capacityMessage: 'Vali selle külaliste arvu jaoks lisatube.',
      book: 'Alusta broneerimist',
      checkout: 'Jätka maksmisega',
      checkoutNote:
        'Jätkamisel suunatakse sind turvalisele maksele. Broneering kinnitatakse pärast makse õnnestumist.',
      checkoutSubmitting: 'Saadan...',
      checkoutSuccess: 'Broneeringusoov on saadetud. Võtame sinuga peagi ühendust.',
      checkoutError: 'Broneeringusoovi saatmine ebaõnnestus. Palun proovi uuesti.',
      dateRangeConnector: '-',
    },
  },
}
