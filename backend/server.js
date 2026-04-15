// ══════════════════════════════════════════════════
//  VoteChain Backend — Express + MongoDB
//  node server.js  (run from /backend folder)
// ══════════════════════════════════════════════════
import express        from 'express';
import cors           from 'cors';
import mongoose       from 'mongoose';
import bcrypt         from 'bcryptjs';
import jwt            from 'jsonwebtoken';
import dotenv         from 'dotenv';
import path           from 'path';
import { fileURLToPath } from 'url';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const app  = express();
const PORT = process.env.PORT || 3001;
const JWT  = process.env.JWT_SECRET || 'votechchain_dev_secret_2026';

// ── Middleware ───────────────────────────────────────────────────────
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((req, _, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ── MongoDB ──────────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/votechchain';
mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => console.log('✅ MongoDB connected:', MONGO_URI))
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err.message);
    console.log('   → Make sure MongoDB is running: mongod');
  });

// ═════════════════════════════════════════════════
//  MODELS
// ═════════════════════════════════════════════════

// ── Voter ────────────────────────────────────────
const voterSchema = new mongoose.Schema({
  voterId:       { type: String, required: true, unique: true, uppercase: true, trim: true },
  name:          { type: String, required: true, trim: true },
  email:         { type: String, lowercase: true, trim: true, default: '' },
  phone:         { type: String, trim: true, default: '' },
  dateOfBirth:   { type: Date },
  gender:        { type: String, enum: ['male','female','other',''], default: '' },
  address:       { type: String, default: '' },
  state:         { type: String, default: '' },
  constituency:  { type: String, default: '' },
  passwordHash:  { type: String, required: true },
  walletAddress: { type: String, lowercase: true, default: '' },
  role:          { type: String, enum: ['voter','admin','observer'], default: 'voter' },
  isVerified:    { type: Boolean, default: false },
  verifiedAt:    { type: Date },
  hasVoted:          { type: Boolean, default: false },
  votedElectionId:   { type: String, default: '' },
  votedCandidateId:  { type: String, default: '' },
  votedAt:           { type: Date },
  txHash:            { type: String, default: '' },
  voteTokenBalance:  { type: Number, default: 0 },
  badgeTier:         { type: Number, default: 0 },
  participationCount:{ type: Number, default: 0 },
  registeredAt:  { type: Date, default: Date.now },
  lastLogin:     { type: Date },
  loginAttempts: { type: Number, default: 0 },
  lockedUntil:   { type: Date },
}, { timestamps: true });

voterSchema.index({ voterId: 1 });
voterSchema.index({ walletAddress: 1 });
voterSchema.index({ email: 1 });

// ── Candidate ────────────────────────────────────
const candidateSchema = new mongoose.Schema({
  // Admin gives these fields
  name:         { type: String, required: true, trim: true },
  party:        { type: String, required: true, trim: true },
  manifesto:    { type: String, default: '', trim: true },
  symbol:       { type: String, default: '', trim: true },       // party symbol emoji or text
  photoUrl:     { type: String, default: '', trim: true },       // optional photo URL
  age:          { type: Number },
  constituency: { type: String, default: '', trim: true },
  qualification:{ type: String, default: '', trim: true },
  // Election linkage
  electionId:   { type: String, required: true, default: '1' },
  // Vote count (mirrored from chain or manual)
  voteCount:    { type: Number, default: 0 },
  active:       { type: Boolean, default: true },
  // Who added
  addedBy:      { type: mongoose.Schema.Types.ObjectId, ref: 'Voter' },
  addedAt:      { type: Date, default: Date.now },
}, { timestamps: true });

candidateSchema.index({ electionId: 1, active: 1 });

// ── Election ─────────────────────────────────────
const electionSchema = new mongoose.Schema({
  electionId:  { type: String, required: true, unique: true },
  name:        { type: String, required: true },
  description: { type: String, default: '' },
  startTime:   { type: Date },
  endTime:     { type: Date },
  active:      { type: Boolean, default: true },
  tallied:     { type: Boolean, default: false },
  totalVotes:  { type: Number, default: 0 },
  winnerId:    { type: String, default: '' },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'Voter' },
}, { timestamps: true });

// ── Audit ────────────────────────────────────────
const auditSchema = new mongoose.Schema({
  action:    { type: String, required: true },
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Voter' },
  voterId:   { type: String, default: '' },
  ipAddress: { type: String, default: '' },
  userAgent: { type: String, default: '' },
  details:   { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now },
});

const Voter     = mongoose.model('Voter',     voterSchema);
const Candidate = mongoose.model('Candidate', candidateSchema);
const Election  = mongoose.model('Election',  electionSchema);
const Audit     = mongoose.model('Audit',     auditSchema);

// ═════════════════════════════════════════════════
//  HELPERS
// ═════════════════════════════════════════════════
const signToken = p => jwt.sign(p, JWT, { expiresIn: '24h' });

function logAudit(action, userId, voterId, req, details = {}) {
  Audit.create({
    action, userId, voterId,
    ipAddress: req.ip || '',
    userAgent: req.get('user-agent') || '',
    details
  }).catch(() => {});
}

function sanitizeVoter(v) {
  const obj = v.toObject ? v.toObject() : { ...v };
  delete obj.passwordHash;
  delete obj.__v;
  return obj;
}

// ── Auth Middleware ───────────────────────────────
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return res.status(401).json({ error: 'No token provided' });
  try { req.user = jwt.verify(auth.slice(7), JWT); next(); }
  catch { res.status(401).json({ error: 'Invalid or expired token' }); }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    next();
  });
}

// ═════════════════════════════════════════════════
//  ROUTES
// ═════════════════════════════════════════════════

// Health
app.get('/api/health', (_, res) => res.json({
  status: 'ok',
  time: new Date(),
  db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
}));

// ────────────────────────────────────────────────
//  AUTH
// ────────────────────────────────────────────────

// Register voter → saves to MongoDB
app.post('/api/auth/register', async (req, res) => {
  try {
    const { voterId, name, email, phone, password, dateOfBirth, gender, address, state, constituency, walletAddress } = req.body;
    if (!voterId || !name || !password)
      return res.status(400).json({ error: 'voterId, name and password are required' });
    if (password.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const exists = await Voter.findOne({ voterId: voterId.toUpperCase() });
    if (exists) return res.status(409).json({ error: 'Voter ID already registered' });

    const passwordHash = await bcrypt.hash(password, 12);
    const voter = await Voter.create({
      voterId: voterId.toUpperCase(),
      name, email: email || '', phone: phone || '',
      dateOfBirth: dateOfBirth || undefined,
      gender: gender || '',
      address: address || '', state: state || '', constituency: constituency || '',
      walletAddress: walletAddress ? walletAddress.toLowerCase() : '',
      passwordHash,
      voteTokenBalance: 10,   // welcome bonus
    });

    logAudit('REGISTER', voter._id, voter.voterId, req);
    const token = signToken({ id: voter._id, voterId: voter.voterId, role: voter.role });
    res.status(201).json({ message: 'Registration successful', token, voter: sanitizeVoter(voter) });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Voter ID already exists' });
    console.error('Register:', e.message);
    res.status(500).json({ error: 'Registration failed: ' + e.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { voterId, password } = req.body;
    if (!voterId || !password) return res.status(400).json({ error: 'voterId and password required' });

    const voter = await Voter.findOne({ voterId: voterId.toUpperCase() });
    if (!voter) return res.status(401).json({ error: 'Invalid Voter ID or password' });

    if (voter.lockedUntil && voter.lockedUntil > new Date()) {
      const mins = Math.ceil((voter.lockedUntil - Date.now()) / 60000);
      return res.status(429).json({ error: `Account locked. Try again in ${mins} min` });
    }

    const valid = await bcrypt.compare(password, voter.passwordHash);
    if (!valid) {
      voter.loginAttempts = (voter.loginAttempts || 0) + 1;
      if (voter.loginAttempts >= 5) voter.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      await voter.save();
      return res.status(401).json({ error: 'Invalid Voter ID or password' });
    }

    voter.loginAttempts = 0;
    voter.lockedUntil   = undefined;
    voter.lastLogin     = new Date();
    await voter.save();

    logAudit('LOGIN', voter._id, voter.voterId, req);
    const token = signToken({ id: voter._id, voterId: voter.voterId, role: voter.role });
    res.json({ message: 'Login successful', token, voter: sanitizeVoter(voter) });
  } catch (e) {
    console.error('Login:', e.message);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current user
app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const voter = await Voter.findById(req.user.id);
    if (!voter) return res.status(404).json({ error: 'User not found' });
    res.json({ voter: sanitizeVoter(voter) });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ────────────────────────────────────────────────
//  VOTER PROFILE
// ────────────────────────────────────────────────

app.get('/api/voter/profile', requireAuth, async (req, res) => {
  try {
    const v = await Voter.findById(req.user.id);
    if (!v) return res.status(404).json({ error: 'Not found' });
    res.json(sanitizeVoter(v));
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

app.patch('/api/voter/profile', requireAuth, async (req, res) => {
  try {
    const allow = ['name','email','phone','address','state','constituency','walletAddress'];
    const updates = {};
    allow.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
    const v = await Voter.findByIdAndUpdate(req.user.id, updates, { new: true });
    res.json({ message: 'Profile updated', voter: sanitizeVoter(v) });
  } catch (e) { res.status(500).json({ error: 'Update failed' }); }
});

// Record vote in DB after on-chain TX confirms
app.post('/api/voter/record-vote', requireAuth, async (req, res) => {
  try {
    const { electionId, candidateId, txHash } = req.body;
    const voter = await Voter.findById(req.user.id);
    if (!voter) return res.status(404).json({ error: 'Voter not found' });
    if (voter.hasVoted) return res.status(409).json({ error: 'Already voted' });

    voter.hasVoted         = true;
    voter.votedElectionId  = String(electionId);
    voter.votedCandidateId = String(candidateId);
    voter.votedAt          = new Date();
    voter.txHash           = txHash || '';
    voter.participationCount++;
    voter.voteTokenBalance += 5;

    const n = voter.participationCount;
    if (n >= 25) voter.badgeTier = 4;
    else if (n >= 15) voter.badgeTier = 3;
    else if (n >= 7)  voter.badgeTier = 2;
    else if (n >= 3)  voter.badgeTier = 1;

    await voter.save();

    // Also increment candidate vote count in DB
    await Candidate.findByIdAndUpdate(candidateId, { $inc: { voteCount: 1 } });

    logAudit('CAST_VOTE', voter._id, voter.voterId, req, { electionId, candidateId, txHash });
    res.json({ message: 'Vote recorded', voter: sanitizeVoter(voter) });
  } catch (e) {
    console.error('Record vote:', e.message);
    res.status(500).json({ error: 'Failed: ' + e.message });
  }
});

// ────────────────────────────────────────────────
//  CANDIDATES  — public read, admin write
// ────────────────────────────────────────────────

// GET all candidates for an election (PUBLIC — vote.html calls this)
app.get('/api/candidates', async (req, res) => {
  try {
    const electionId = req.query.electionId || '1';
    const candidates = await Candidate.find({ electionId, active: true })
      .sort({ createdAt: 1 })
      .lean();
    res.json({ candidates, total: candidates.length });
  } catch (e) {
    console.error('Get candidates:', e.message);
    res.status(500).json({ error: 'Failed to fetch candidates' });
  }
});

// GET single candidate
app.get('/api/candidates/:id', async (req, res) => {
  try {
    const c = await Candidate.findById(req.params.id).lean();
    if (!c) return res.status(404).json({ error: 'Candidate not found' });
    res.json(c);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// POST add new candidate (ADMIN ONLY)
app.post('/api/candidates', requireAdmin, async (req, res) => {
  try {
    const { name, party, manifesto, symbol, photoUrl, age, constituency, qualification, electionId } = req.body;
    if (!name || !party) return res.status(400).json({ error: 'name and party are required' });

    const candidate = await Candidate.create({
      name: name.trim(),
      party: party.trim(),
      manifesto: manifesto?.trim() || '',
      symbol: symbol?.trim() || '',
      photoUrl: photoUrl?.trim() || '',
      age: age || undefined,
      constituency: constituency?.trim() || '',
      qualification: qualification?.trim() || '',
      electionId: String(electionId || '1'),
      addedBy: req.user.id,
    });

    logAudit('ADD_CANDIDATE', req.user.id, req.user.voterId, req, { name, party });
    console.log(`✅ Candidate added: ${name} (${party})`);
    res.status(201).json({ message: 'Candidate added successfully', candidate });
  } catch (e) {
    console.error('Add candidate:', e.message);
    res.status(500).json({ error: 'Failed to add candidate: ' + e.message });
  }
});

// PUT update candidate (ADMIN ONLY)
app.put('/api/candidates/:id', requireAdmin, async (req, res) => {
  try {
    const allow = ['name','party','manifesto','symbol','photoUrl','age','constituency','qualification','active'];
    const updates = {};
    allow.forEach(k => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

    const candidate = await Candidate.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

    logAudit('UPDATE_CANDIDATE', req.user.id, req.user.voterId, req, { id: req.params.id, updates });
    res.json({ message: 'Candidate updated', candidate });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update: ' + e.message });
  }
});

// DELETE candidate (ADMIN ONLY — soft delete sets active=false)
app.delete('/api/candidates/:id', requireAdmin, async (req, res) => {
  try {
    const candidate = await Candidate.findByIdAndUpdate(
      req.params.id,
      { active: false },
      { new: true }
    );
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

    logAudit('REMOVE_CANDIDATE', req.user.id, req.user.voterId, req, { id: req.params.id, name: candidate.name });
    console.log(`🗑️  Candidate removed: ${candidate.name}`);
    res.json({ message: `Candidate "${candidate.name}" removed successfully` });
  } catch (e) {
    res.status(500).json({ error: 'Failed to remove: ' + e.message });
  }
});

// Hard delete (permanent) — ADMIN ONLY
app.delete('/api/candidates/:id/permanent', requireAdmin, async (req, res) => {
  try {
    const candidate = await Candidate.findByIdAndDelete(req.params.id);
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
    logAudit('HARD_DELETE_CANDIDATE', req.user.id, req.user.voterId, req, { id: req.params.id });
    res.json({ message: `Candidate "${candidate.name}" permanently deleted` });
  } catch (e) {
    res.status(500).json({ error: 'Failed: ' + e.message });
  }
});

// ────────────────────────────────────────────────
//  ADMIN — Voter management
// ────────────────────────────────────────────────

// List all voters
app.get('/api/admin/voters', requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', hasVoted, isVerified } = req.query;
    const q = {};
    if (search) q.$or = [
      { voterId:  { $regex: search, $options: 'i' } },
      { name:     { $regex: search, $options: 'i' } },
      { email:    { $regex: search, $options: 'i' } },
      { phone:    { $regex: search, $options: 'i' } },
    ];
    if (hasVoted   !== undefined) q.hasVoted   = hasVoted   === 'true';
    if (isVerified !== undefined) q.isVerified = isVerified === 'true';

    const total  = await Voter.countDocuments(q);
    const voters = await Voter.find(q)
      .select('-passwordHash -__v')
      .sort({ registeredAt: -1 })
      .skip((+page - 1) * +limit)
      .limit(+limit)
      .lean();

    res.json({ voters, total, page: +page, pages: Math.ceil(total / +limit) });
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch voters' });
  }
});

// Get single voter (admin)
app.get('/api/admin/voters/:id', requireAdmin, async (req, res) => {
  try {
    const v = await Voter.findById(req.params.id).select('-passwordHash -__v').lean();
    if (!v) return res.status(404).json({ error: 'Not found' });
    res.json(v);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// Verify voter (admin)
app.post('/api/admin/voters/:id/verify', requireAdmin, async (req, res) => {
  try {
    const v = await Voter.findByIdAndUpdate(
      req.params.id,
      { isVerified: true, verifiedAt: new Date() },
      { new: true }
    );
    if (!v) return res.status(404).json({ error: 'Not found' });
    logAudit('VERIFY_VOTER', req.user.id, v.voterId, req);
    res.json({ message: 'Voter verified', voter: sanitizeVoter(v) });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// Delete voter (admin)
app.delete('/api/admin/voters/:id', requireAdmin, async (req, res) => {
  try {
    const v = await Voter.findByIdAndDelete(req.params.id);
    if (!v) return res.status(404).json({ error: 'Not found' });
    logAudit('DELETE_VOTER', req.user.id, v.voterId, req);
    res.json({ message: `Voter ${v.voterId} deleted` });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// Dashboard stats (admin)
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  try {
    const [totalVoters, voted, verified, todayReg, totalCandidates] = await Promise.all([
      Voter.countDocuments({ role: 'voter' }),
      Voter.countDocuments({ hasVoted: true }),
      Voter.countDocuments({ isVerified: true }),
      Voter.countDocuments({ registeredAt: { $gte: new Date(Date.now() - 86400000) } }),
      Candidate.countDocuments({ active: true }),
    ]);
    res.json({
      totalVoters, voted, verified, todayReg, totalCandidates,
      turnout: totalVoters ? +(voted / totalVoters * 100).toFixed(1) : 0,
    });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// Audit log (admin)
app.get('/api/admin/audit', requireAdmin, async (req, res) => {
  try {
    const logs = await Audit.find().sort({ createdAt: -1 }).limit(200).lean();
    res.json(logs);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ────────────────────────────────────────────────
//  PUBLIC
// ────────────────────────────────────────────────

// Check voter ID availability
app.get('/api/voter/check/:voterId', async (req, res) => {
  try {
    const v = await Voter.findOne({ voterId: req.params.voterId.toUpperCase() }).lean();
    res.json({ registered: !!v, hasVoted: v?.hasVoted || false });
  } catch (e) { res.status(500).json({ error: 'Check failed' }); }
});

// Public election stats
app.get('/api/elections/stats', async (req, res) => {
  try {
    const electionId = req.query.electionId || '1';
    const [totalVoters, voted, candidates] = await Promise.all([
      Voter.countDocuments({ role: 'voter' }),
      Voter.countDocuments({ hasVoted: true }),
      Candidate.find({ electionId, active: true }).lean(),
    ]);
    res.json({
      totalVoters, totalVoted: voted,
      turnout: totalVoters ? +(voted / totalVoters * 100).toFixed(1) : 0,
      candidates: candidates.length,
    });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ────────────────────────────────────────────────
//  SEED  (run once to create admin account)
// ────────────────────────────────────────────────
app.post('/api/admin/seed', async (req, res) => {
  try {
    if (req.body.secret !== 'VOTECHCHAIN_SEED_2026')
      return res.status(403).json({ error: 'Wrong secret' });

    const existing = await Voter.findOne({ role: 'admin' });
    if (existing) return res.status(409).json({ error: 'Admin already exists', voterId: existing.voterId });

    const admin = await Voter.create({
      voterId:      'ADMIN001',
      name:         'System Admin',
      email:        'admin@votechchain.local',
      passwordHash: await bcrypt.hash('Admin@2026!', 12),
      role:         'admin',
      isVerified:   true,
    });
    res.json({ message: 'Admin created', voterId: admin.voterId, tempPassword: 'Admin@2026!' });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Admin ADMIN001 already exists' });
    res.status(500).json({ error: 'Seed failed: ' + e.message });
  }
});

// ── 404 & error handlers ─────────────────────────
app.use((req, res) => res.status(404).json({ error: `${req.method} ${req.path} not found` }));
app.use((err, req, res, _) => { console.error(err); res.status(500).json({ error: 'Server error' }); });

// ── Start ────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║      VoteChain Backend  🗳️               ║');
  console.log(`║      http://localhost:${PORT}                 ║`);
  console.log('╠══════════════════════════════════════════╣');
  console.log('║  CANDIDATE API (admin JWT required)      ║');
  console.log('║  GET    /api/candidates?electionId=1     ║');
  console.log('║  POST   /api/candidates   ← add leader  ║');
  console.log('║  PUT    /api/candidates/:id              ║');
  console.log('║  DELETE /api/candidates/:id              ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log('║  VOTER API                               ║');
  console.log('║  POST   /api/auth/register  → MongoDB    ║');
  console.log('║  POST   /api/auth/login                  ║');
  console.log('║  GET    /api/admin/voters  (admin)       ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log('║  SEED ADMIN (run once):                  ║');
  console.log('║  POST /api/admin/seed                    ║');
  console.log('║  Body: {"secret":"VOTECHCHAIN_SEED_2026"}║');
  console.log('╚══════════════════════════════════════════╝\n');
});