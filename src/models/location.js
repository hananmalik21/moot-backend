const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema({
  streetAddress: { type: String },
  city: { type: String, required: true },
  stateProvince: { type: String },
  country: { type: String },
  postalCode: { type: String },
  createdDate: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Location', locationSchema);
