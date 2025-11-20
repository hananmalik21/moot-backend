// models/contact.model.js
import mongoose from "mongoose";

const contactSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
  contactName: { type: String, required: true },
  relationship: { type: String, required: true },
  phoneNumber: String,
  email: String,
  address: String,
  isPrimary: { type: Boolean, default: false },
  createdDate: { type: Date, default: Date.now },
});

export default mongoose.model("Contact", contactSchema);
