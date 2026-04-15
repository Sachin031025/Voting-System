import mongoose from "mongoose";

const auditSchema = new mongoose.Schema({
  action:    { type: String, required: true },
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Voter' },
  voterId:   { type: String },
  ipAddress: { type: String },
  userAgent: { type: String },
  details:   { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model("Audit", auditSchema);
