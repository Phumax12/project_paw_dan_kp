const { errorHttp } = require('../middlewares/errorHandler');

async function sendWhatsAppMessage(target, message) {
  const token = process.env.FONNTE_API_TOKEN;
  if (!token) throw errorHttp(500, 'Pengirim WhatsApp belum dikonfigurasi');

  const response = await fetch(process.env.FONNTE_API_URL || 'https://api.fonnte.com/send', {
    method: 'POST',
    headers: {
      Authorization: token,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ target, message }),
  });

  const result = await response.json().catch(() => null);
  if (!response.ok || result?.status === false) {
    throw errorHttp(502, result?.reason || 'OTP gagal dikirim melalui WhatsApp');
  }
  return result;
}

module.exports = { sendWhatsAppMessage };
