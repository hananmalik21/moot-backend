// models/leaveType.model.js
import mongoose from "mongoose";

const leaveTypeSchema = new mongoose.Schema({
  leaveTypeName: { type: String, required: true, unique: true },
  description: String,
  maxDaysAllowed: Number,
  createdDate: { type: Date, default: Date.now },
});

export default mongoose.model("LeaveType", leaveTypeSchema);
