import nodemailer from 'nodemailer'

let transporter

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 465),
      secure: process.env.SMTP_SECURE !== 'false',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
    })
  }

  return transporter
}

function formatDisplayDate(value) {
  const [year, month, day] = value.split('-')

  if (!year || !month || !day) {
    return value
  }

  return `${day}.${month}.${year}`
}

function getPlural(value, one, other) {
  return Number(value) === 1 ? one : other
}

function getSaunaLine({ estimate }) {
  if (estimate.saunaOptionId === 'none' || estimate.sauna.evenings < 1) {
    return 'Saun: ilma saunata'
  }

  return [
    `Saun: ${estimate.saunaOptionNameEt}`,
    `  ${estimate.sauna.evenings} ${getPlural(estimate.sauna.evenings, 'õhtu', 'õhtut')}`,
    `  ${estimate.sauna.hours} ${getPlural(estimate.sauna.hours, 'tund', 'tundi')}`,
  ].join('\n')
}

function getTransportLine({ estimate }) {
  if (estimate.transportOptionId === 'none') {
    return 'Transport: ilma paaditranspordita'
  }

  return `Transport: ${estimate.transportOptionNameEt}`
}

export async function sendBookingNotification({ bookingId, estimate, payload }) {
  if (!process.env.ADMIN_EMAIL || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    return false
  }

  const customer = payload.customer ?? {}
  const subject = `Uus broneeringusoov #${bookingId}`
  const roomLines = estimate.bookingRooms.map((room) => (
    `  ${room.nameEt}: ${room.guests} ${getPlural(room.guests, 'inimene', 'inimest')} (${room.nightlyPrice} EUR / öö)`
  ))
  const text = [
    `Broneeringusoov #${bookingId}`,
    '',
    `Kuupäevad: ${formatDisplayDate(payload.checkIn)} - ${formatDisplayDate(payload.checkOut)}`,
    `Külalisi: ${payload.guests}`,
    '',
    'Toad:',
    ...roomLines,
    '',
    getSaunaLine({ estimate }),
    getTransportLine({ estimate }),
    '',
    `Tubade hind: ${estimate.roomTotal} EUR`,
    `Sauna: ${estimate.saunaTotal} EUR`,
    `Transport: ${estimate.transportTotal} EUR`,
    `Kokku: ${estimate.total} EUR`,
    '',
    `Nimi: ${customer.name ?? ''}`,
    `E-post: ${customer.email ?? ''}`,
    `Telefon: ${customer.phone ?? ''}`,
    '',
    `Sõnum: ${customer.message ?? ''}`,
  ].join('\n')

  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: process.env.ADMIN_EMAIL,
    replyTo: customer.email || undefined,
    subject,
    text,
  })

  return true
}

export async function sendBookingConfirmation({ booking }) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    return false
  }

  const recipients = [
    booking.customerEmail,
    process.env.ADMIN_EMAIL,
  ].filter(Boolean)

  if (recipients.length === 0) {
    return false
  }

  const roomLines = booking.rooms.map((room) => (
    `  ${room.nameEt}: ${room.guests} ${getPlural(room.guests, 'inimene', 'inimest')} (${room.nightlyPrice} EUR / öö)`
  ))
  const saunaLines = booking.saunaId === 'none' || booking.saunaEvenings < 1
    ? ['Saun: ilma saunata']
    : [
        `Saun: ${booking.saunaNameEt}`,
        `  ${booking.saunaEvenings} ${getPlural(booking.saunaEvenings, 'õhtu', 'õhtut')}`,
        `  ${booking.saunaHours} ${getPlural(booking.saunaHours, 'tund', 'tundi')}`,
      ]
  const transportLine = booking.transportId === 'none'
    ? 'Transport: ilma paaditranspordita'
    : `Transport: ${booking.transportNameEt}`
  const subject = `Broneering kinnitatud #${booking.id}`
  const text = [
    `Broneering #${booking.id} on kinnitatud ja makstud.`,
    '',
    `Kuupäevad: ${formatDisplayDate(booking.checkIn)} - ${formatDisplayDate(booking.checkOut)}`,
    `Külalisi: ${booking.guests}`,
    '',
    'Toad:',
    ...roomLines,
    '',
    ...saunaLines,
    transportLine,
    '',
    `Tubade hind: ${booking.roomTotal} EUR`,
    `Sauna: ${booking.saunaTotal} EUR`,
    `Transport: ${booking.transportTotal} EUR`,
    `Kokku makstud: ${booking.totalPrice} ${booking.currency}`,
    '',
    `Nimi: ${booking.customerName ?? ''}`,
    `E-post: ${booking.customerEmail ?? ''}`,
    `Telefon: ${booking.customerPhone ?? ''}`,
    '',
    `Sõnum: ${booking.customerMessage ?? ''}`,
  ].join('\n')

  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to: recipients,
    replyTo: process.env.ADMIN_EMAIL || process.env.SMTP_USER,
    subject,
    text,
  })

  return true
}
