// models/attendance.model.js
import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
  attendanceDate: { type: Date, required: true },
  checkInTime: Date,
  checkOutTime: Date,
  workingHours: Number,
  remarks: String,
  createdDate: { type: Date, default: Date.now },
});

export default mongoose.model("Attendance", attendanceSchema);
