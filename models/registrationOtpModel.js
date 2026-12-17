const mongoose = require('mongoose');

const registrationOtpSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  no_whatsapp: { type: String, required: true, trim: true },
  password_hash: { type: String, required: true },
  otp_hash: { type: String, required: true },
  expires_at: { type: Date, required: true, index: { expires: 0 } },
  resend_at: { type: Date, required: true },
  attempts: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

module.exports = mongoose.model('RegistrationOtp', registrationOtpSchema);
