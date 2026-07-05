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

export async function sendBookingNotification({ bookingId, estimate, payload }) {
  if (!process.env.ADMIN_EMAIL || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
    return false
  }

  const customer = payload.customer ?? {}
  const subject = `New booking request #${bookingId}`
  const text = [
    `Booking request #${bookingId}`,
    '',
    `Dates: ${payload.checkIn} - ${payload.checkOut}`,
    `Guests: ${payload.guests}`,
    `Rooms: ${payload.roomIds.join(', ')}`,
    `Room guest counts: ${JSON.stringify(payload.roomGuestCounts)}`,
    `Sauna: ${payload.saunaId} (${estimate.sauna.evenings} evenings, ${estimate.sauna.hours} hours)`,
    `Transport: ${payload.transportId}`,
    '',
    `Room total: ${estimate.roomTotal} EUR`,
    `Sauna total: ${estimate.saunaTotal} EUR`,
    `Transport total: ${estimate.transportTotal} EUR`,
    `Total: ${estimate.total} EUR`,
    '',
    `Name: ${customer.name ?? ''}`,
    `Email: ${customer.email ?? ''}`,
    `Phone: ${customer.phone ?? ''}`,
    '',
    `Message: ${customer.message ?? ''}`,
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
