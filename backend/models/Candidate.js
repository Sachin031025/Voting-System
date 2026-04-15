import mongoose from "mongoose";

const candidateSchema = new mongoose.Schema({
  electionId: { type: Number, required: true },
  name:       { type: String, required: true },
  party:      { type: String, required: true },
  manifesto:  { type: String },
  txHash:     { type: String },
  addedBy:    { type: String }
}, { timestamps: true });

export default mongoose.model("Candidate", candidateSchema);
