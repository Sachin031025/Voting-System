import mongoose from "mongoose";

const electionSchema = new mongoose.Schema({
  chainId:         { type: Number, required: true },
  name:            { type: String, required: true },
  description:     { type: String },
  startTime:       { type: Date },
  endTime:         { type: Date },
  active:          { type: Boolean, default: true },
  tallied:         { type: Boolean, default: false },
  totalVotes:      { type: Number, default: 0 },
  winnerId:        { type: Number },
  contractAddress: { type: String },
}, { timestamps: true });

export default mongoose.model("Election", electionSchema);
