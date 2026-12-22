const mongoose = require('mongoose');

const inventarisSeederSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
}, { timestamps: true });

module.exports = mongoose.model('InventarisSeeder', inventarisSeederSchema);
