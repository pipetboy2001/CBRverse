const nodemailer = require('nodemailer');

async function sendResetCode(to, code) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
  const port = Number(SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  await transport.sendMail({
    from: { name: 'CBRverse', address: EMAIL_FROM },
    to,
    subject: 'Tu código para cambiar la contraseña',
    text: `Tu código de CBRverse es ${code}. Vence en 15 minutos.\n\nSi no lo pediste, ignora este correo.`,
  });
}

module.exports = { sendResetCode };
