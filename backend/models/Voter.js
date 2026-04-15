import mongoose from "mongoose";

const voterSchema = new mongoose.Schema({
  // Identity
  voterId:       { type: String, required: true, unique: true, uppercase: true, trim: true },
  name:          { type: String, required: true, trim: true },
  email:         { type: String, lowercase: true, trim: true },
  phone:         { type: String, trim: true },
  dateOfBirth:   { type: Date },
  gender:        { type: String, enum: ['male','female','other',''] },
  address:       { type: String },
  state:         { type: String },
  constituency:  { type: String },

  // Auth
  passwordHash:  { type: String, required: true },
  walletAddress: { type: String, lowercase: true },
  role:          { type: String, enum: ['voter','admin','observer'], default: 'voter' },

  // Verification status
  isVerified:    { type: Boolean, default: false },
  verifiedAt:    { type: Date },
  biometricHash: { type: String },

  // Voting status (mirrored from chain)
  hasVoted:          { type: Boolean, default: false },
  votedElectionId:   { type: Number },
  votedCandidateId:  { type: Number },
  votedAt:           { type: Date },
  txHash:            { type: String },
  onChainCredential: { type: String },

  // Tokens & badges
  voteTokenBalance:   { type: Number, default: 0 },
  badgeTier:          { type: Number, default: 0 },
  participationCount: { type: Number, default: 0 },

  // Metadata
  registeredAt:  { type: Date, default: Date.now },
  lastLogin:     { type: Date },
  loginAttempts: { type: Number, default: 0 },
  lockedUntil:   { type: Date },
}, { timestamps: true });

voterSchema.index({ voterId: 1 });
voterSchema.index({ walletAddress: 1 });
voterSchema.index({ email: 1 });

export default mongoose.model("Voter", voterSchema);
