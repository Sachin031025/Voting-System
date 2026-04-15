// ══════════════════════════════════════════════════
//  contract.js — VoteChain Smart Contract Interface
// ══════════════════════════════════════════════════

import { setTxStatus, showToast } from './app.js';

// ── Safe address validation ─────────────────────────
export function isValidAddress(address) {
  if (!address || typeof address !== 'string') return false;
  if (!address.startsWith('0x') || address.length !== 42) return false;
  try {
    if (typeof ethers?.isAddress === 'function') return ethers.isAddress(address);
    if (typeof ethers?.utils?.isAddress === 'function') return ethers.utils.isAddress(address);
    return /^0x[0-9a-fA-F]{40}$/.test(address);
  } catch { return /^0x[0-9a-fA-F]{40}$/.test(address); }
}

// ── ABIs ────────────────────────────────────────────
export const MAIN_ABI = [
  "function registerVoter(bytes32 credential) external",
  "function createElection(string name, uint256 durationHours) external",
  "function addCandidate(uint256 electionId, string name, string party, string manifesto) external",
  "function removeCandidate(uint256 electionId, uint256 candidateId) external",
  "function castVote(uint256 electionId, uint256 candidateId) external",
  "function tallyElection(uint256 electionId) external",
  "function getElection(uint256 electionId) external view returns (tuple(uint256 id, string name, uint256 startTime, uint256 endTime, bool active, bool tallied, uint256 totalVotes, uint256 winnerId))",
  "function getCandidate(uint256 electionId, uint256 candidateId) external view returns (tuple(uint256 id, string name, string party, string manifesto, uint256 voteCount, bool active))",
  "function getVoter(address addr) external view returns (tuple(bool registered, bool hasVoted, uint256 votedFor, uint256 registeredAt, uint256 participationCount, bytes32 anonymousCredential))",
  "function getAllCandidates(uint256 electionId) external view returns (tuple(uint256 id, string name, string party, string manifesto, uint256 voteCount, bool active)[])",
  "function hasVotedInElection(address voter, uint256 electionId) external view returns (bool)",
  "function getTotalVoters() external view returns (uint256)",
  "function getTotalElections() external view returns (uint256)",
  "function currentElectionId() external view returns (uint256)",
  "function candidateCount(uint256 electionId) external view returns (uint256)",
  "event VoterRegistered(address indexed voter, bytes32 credential, uint256 timestamp)",
  "event VoteCast(uint256 indexed electionId, uint256 indexed candidateId, bytes32 credential, uint256 timestamp)",
  "event ElectionCreated(uint256 indexed electionId, string name, uint256 startTime, uint256 endTime)",
  "event ElectionTallied(uint256 indexed electionId, uint256 winnerId, uint256 totalVotes)",
  "event BadgeAwarded(address indexed voter, uint8 tier)"
];

export const TOKEN_ABI = [
  "function balanceOf(address account) external view returns (uint256)",
  "function symbol() external view returns (string)",
  "function decimals() external view returns (uint8)"
];

// ── Contract state ──────────────────────────────────
let _provider = null;
let _signer   = null;
let _main     = null;
let _token    = null;
let _deployment = null;

// ── Load deployment ─────────────────────────────────
export async function loadDeployment() {
  try {
    const res = await fetch('assets/abi/deployment.json');
    if (!res.ok) throw new Error('deployment.json not found');
    _deployment = await res.json();
    return _deployment;
  } catch (e) {
    showDataWarning('deployment.json not found. Make sure Hardhat is running and contracts are deployed.');
    return null;
  }
}

// ── Initialize contracts ────────────────────────────
export async function initContracts(signer) {
  if (!_deployment) await loadDeployment();
  if (!_deployment) return false;
  try {
    _signer = signer;
    _provider = signer.provider;
    _main  = new ethers.Contract(_deployment.MAIN, MAIN_ABI, signer);
    _token = new ethers.Contract(_deployment.TOKEN, TOKEN_ABI, signer);
    return true;
  } catch (e) {
    console.error('Contract init failed:', e);
    showDataWarning('Failed to connect to smart contracts. Check your network.');
    return false;
  }
}

export async function initReadonlyContracts() {
  if (!_deployment) await loadDeployment();
  if (!_deployment) return false;
  try {
    _provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
    _main  = new ethers.Contract(_deployment.MAIN, MAIN_ABI, _provider);
    _token = new ethers.Contract(_deployment.TOKEN, TOKEN_ABI, _provider);
    return true;
  } catch (e) {
    showDataWarning('Hardhat node not running. Start it with: npx hardhat node');
    return false;
  }
}

// ── Read functions ──────────────────────────────────
export async function getTotalVoters() {
  try { return Number(await _main.getTotalVoters()); }
  catch { return 0; }
}

export async function getTotalElections() {
  try { return Number(await _main.getTotalElections()); }
  catch { return 0; }
}

export async function getCurrentElectionId() {
  try { return Number(await _main.currentElectionId()); }
  catch { return 1; }
}

export async function getElection(id) {
  try {
    const e = await _main.getElection(id);
    return {
      id: Number(e.id), name: e.name,
      startTime: Number(e.startTime), endTime: Number(e.endTime),
      active: e.active, tallied: e.tallied,
      totalVotes: Number(e.totalVotes), winnerId: Number(e.winnerId)
    };
  } catch { return null; }
}

export async function getAllCandidates(electionId) {
  try {
    const raw = await _main.getAllCandidates(electionId);
    return raw.map(c => ({
      id: Number(c.id), name: c.name, party: c.party,
      manifesto: c.manifesto, voteCount: Number(c.voteCount), active: c.active
    })).filter(c => c.active);
  } catch (err) {
    console.error("getAllCandidates error:", err);
    return getMockCandidates(); 
  }
}

export async function getVoter(address) {
  if (!isValidAddress(address)) return null;
  try {
    const v = await _main.getVoter(address);
    return {
      registered: v.registered, hasVoted: v.hasVoted,
      votedFor: Number(v.votedFor),
      registeredAt: Number(v.registeredAt),
      participationCount: Number(v.participationCount)
    };
  } catch { return null; }
}

export async function hasVoted(address, electionId) {
  if (!isValidAddress(address)) return false;
  try { return await _main.hasVotedInElection(address, electionId); }
  catch { return false; }
}

export async function getTokenBalance(address) {
  if (!isValidAddress(address)) return '0';
  try {
    const bal = await _token.balanceOf(address);
    return (Number(bal) / 1e18).toFixed(2);
  } catch { return '0'; }
}

export async function getCandidateCount(electionId) {
  try { return Number(await _main.candidateCount(electionId)); }
  catch { return 4; }
}

// ── Write functions ─────────────────────────────────
export async function registerVoter(voterId) {
  if (!_main || !_signer) { showToast('Connect wallet first', 'warning'); return null; }
  try {
    setTxStatus('pending', 'Registering voter on-chain…');
    const credential = ethers.keccak256(ethers.toUtf8Bytes(voterId + Date.now()));
    const tx = await _main.registerVoter(credential);
    const receipt = await tx.wait();
    setTxStatus('success', 'Voter registered! Tx: ' + receipt.hash.slice(0,10) + '...');
    showToast('Voter registered successfully!', 'success');
    return receipt;
  } catch (e) {
    const msg = parseContractError(e);
    setTxStatus('error', msg);
    showToast(msg, 'error');
    return null;
  }
}

export async function castVote(electionId, candidateId) {
  if (!_main || !_signer) { showToast('Connect wallet first', 'warning'); return null; }
  try {
    setTxStatus('pending', 'Broadcasting vote to blockchain…');
    const tx = await _main.castVote(electionId, candidateId);
    const receipt = await tx.wait();
    setTxStatus('success', 'Vote recorded! Tx: ' + receipt.hash.slice(0,10) + '...');
    showToast('Vote cast successfully! 🗳️', 'success');
    return receipt;
  } catch (e) {
    const msg = parseContractError(e);
    setTxStatus('error', msg);
    showToast(msg, 'error');
    return null;
  }
}

// ── Event Listeners ─────────────────────────────────
export function listenForVotes(callback) {
  if (!_main) return;
  try { _main.on('VoteCast', (electionId, candidateId, credential, timestamp, event) => {
    callback({ electionId: Number(electionId), candidateId: Number(candidateId), credential, timestamp: Number(timestamp), txHash: event.log.transactionHash });
  }); } catch(e) { console.warn('Event listener failed:', e); }
}

export function listenForRegistrations(callback) {
  if (!_main) return;
  try { _main.on('VoterRegistered', (voter, credential, timestamp, event) => {
    callback({ voter, credential, timestamp: Number(timestamp), txHash: event.log.transactionHash });
  }); } catch(e) { console.warn('Event listener failed:', e); }
}

export function listenForBadges(callback) {
  if (!_main) return;
  try { _main.on('BadgeAwarded', (voter, tier, event) => {
    callback({ voter, tier: Number(tier), txHash: event.log.transactionHash });
  }); } catch(e) { console.warn('Event listener failed:', e); }
}

// ── Helpers ─────────────────────────────────────────
function parseContractError(e) {
  if (e.reason) return e.reason;
  const msg = e.message || '';
  if (msg.includes('Already registered'))   return 'You are already registered to vote.';
  if (msg.includes('Already voted'))        return 'You have already voted in this election.';
  if (msg.includes('Not registered'))       return 'You are not registered. Please register first.';
  if (msg.includes('Election not active'))  return 'The election is not currently active.';
  if (msg.includes('Election ended'))       return 'The election has ended.';
  if (msg.includes('user rejected'))        return 'Transaction cancelled by user.';
  if (msg.includes('CALL_EXCEPTION'))       return 'Contract call failed. Is Hardhat running?';
  return 'Transaction failed: ' + msg.slice(0, 80);
}

function showDataWarning(message) {
  let banner = document.getElementById('dataBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'dataBanner';
    document.body.insertBefore(banner, document.body.firstChild);
  }
  banner.innerHTML = `⚠️ ${message}`;
  banner.style.display = 'flex';
  banner.style.position = 'fixed';
  banner.style.top = '96px';
  banner.style.left = '50%';
  banner.style.transform = 'translateX(-50%)';
  banner.style.zIndex = '999';
  banner.style.padding = '10px 20px';
  banner.style.background = 'rgba(251,191,36,.15)';
  banner.style.border = '1px solid rgba(251,191,36,.4)';
  banner.style.borderRadius = '8px';
  banner.style.color = '#fbbf24';
  banner.style.fontSize = '13px';
}

// ── Mock data (fallback) ────────────────────────────
export function getMockCandidates() {
  return [
    { id: 1, name: 'Arjun Kumar', party: 'Progressive Alliance', manifesto: 'Digital India, clean governance', voteCount: 1247, active: true },
    { id: 2, name: 'Priya Nair', party: 'United Reform Party', manifesto: 'Education, healthcare, women empowerment', voteCount: 1089, active: true },
    { id: 3, name: 'Ravi Shankar', party: 'National Development Front', manifesto: 'Infrastructure, defense, economic growth', voteCount: 856, active: true },
    { id: 4, name: 'Meena Devi', party: 'Green Future Coalition', manifesto: 'Environment, sustainability, rural welfare', voteCount: 634, active: true }
  ];
}

export function getMockElection() {
  return { id: 1, name: 'General Election 2026', startTime: Date.now()/1000 - 3600, endTime: Date.now()/1000 + 259200, active: true, tallied: false, totalVotes: 3826, winnerId: 0 };
}

export { _main, _token, _deployment };