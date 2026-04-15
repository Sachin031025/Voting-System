// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

// ═══════════════════════════════════════════════════════
//  VoteToken — ERC-20 governance / reward token
// ═══════════════════════════════════════════════════════
contract VoteToken is ERC20, Ownable {
    constructor() ERC20("VoteToken", "VOTE") Ownable(msg.sender) {}

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}

// ═══════════════════════════════════════════════════════
//  VoteBadge — ERC-721 participation badge NFT
// ═══════════════════════════════════════════════════════
contract VoteBadge is ERC721, Ownable {
    uint256 private _nextTokenId;
    mapping(uint256 => uint8) public badgeTier; // tokenId => tier

    constructor() ERC721("VoteBadge", "VBADGE") Ownable(msg.sender) {}

    function mintBadge(address to, uint8 tier) external onlyOwner returns (uint256) {
        _nextTokenId++;
        _mint(to, _nextTokenId);
        badgeTier[_nextTokenId] = tier;
        return _nextTokenId;
    }
}

// ═══════════════════════════════════════════════════════
//  VoteChain — Main decentralized voting contract
// ═══════════════════════════════════════════════════════
contract VoteChain is Ownable {

    // ── Linked contracts ────────────────────────────────
    VoteToken  public voteToken;
    VoteBadge  public voteBadge;

    // ── Structs ─────────────────────────────────────────
    struct Candidate {
        uint256 id;
        string  name;
        string  party;
        string  manifesto;
        uint256 voteCount;
        bool    active;
    }

    struct Election {
        uint256 id;
        string  name;
        uint256 startTime;
        uint256 endTime;
        bool    active;
        bool    tallied;
        uint256 totalVotes;
        uint256 winnerId;
    }

    struct Voter {
        bool    registered;
        bool    hasVoted;
        uint256 votedFor;
        uint256 registeredAt;
        uint256 participationCount;
        bytes32 anonymousCredential;
    }

    // ── State ───────────────────────────────────────────
    uint256 public currentElectionId;

    mapping(uint256 => Election)                public elections;
    mapping(uint256 => mapping(uint256 => Candidate)) public candidates;
    mapping(uint256 => uint256)                 public candidateCount;

    mapping(address => Voter)                   public voters;
    mapping(address => mapping(uint256 => bool)) public hasVotedInElection;

    uint256 public totalVoters;

    // ── Events ──────────────────────────────────────────
    event VoterRegistered(address indexed voter, bytes32 credential, uint256 timestamp);
    event VoteCast(uint256 indexed electionId, uint256 indexed candidateId, bytes32 credential, uint256 timestamp);
    event ElectionCreated(uint256 indexed electionId, string name, uint256 startTime, uint256 endTime);
    event ElectionTallied(uint256 indexed electionId, uint256 winnerId, uint256 totalVotes);
    event BadgeAwarded(address indexed voter, uint8 tier);

    // ── Constructor ─────────────────────────────────────
    constructor(address _token, address _badge) Ownable(msg.sender) {
        voteToken = VoteToken(_token);
        voteBadge = VoteBadge(_badge);
    }

    // ── Voter Registration ──────────────────────────────
    function registerVoter(bytes32 credential) external {
        require(!voters[msg.sender].registered, "Already registered");

        voters[msg.sender] = Voter({
            registered: true,
            hasVoted: false,
            votedFor: 0,
            registeredAt: block.timestamp,
            participationCount: 0,
            anonymousCredential: credential
        });

        totalVoters++;
        emit VoterRegistered(msg.sender, credential, block.timestamp);
    }

    // ── Election Management (owner only) ────────────────
    function createElection(string calldata name, uint256 durationHours) external onlyOwner {
        currentElectionId++;
        uint256 start = block.timestamp;
        uint256 end   = start + (durationHours * 1 hours);

        elections[currentElectionId] = Election({
            id: currentElectionId,
            name: name,
            startTime: start,
            endTime: end,
            active: true,
            tallied: false,
            totalVotes: 0,
            winnerId: 0
        });

        emit ElectionCreated(currentElectionId, name, start, end);
    }

    function addCandidate(
        uint256 electionId,
        string calldata name,
        string calldata party,
        string calldata manifesto
    ) external onlyOwner {
        require(elections[electionId].id != 0, "Election not found");

        candidateCount[electionId]++;
        uint256 cId = candidateCount[electionId];

        candidates[electionId][cId] = Candidate({
            id: cId,
            name: name,
            party: party,
            manifesto: manifesto,
            voteCount: 0,
            active: true
        });
    }

    function removeCandidate(uint256 electionId, uint256 candidateId) external onlyOwner {
        require(elections[electionId].id != 0, "Election not found");
        require(candidates[electionId][candidateId].id != 0, "Candidate not found");
        
        candidates[electionId][candidateId].active = false;
    }

    // ── Voting ──────────────────────────────────────────
    function castVote(uint256 electionId, uint256 candidateId) external {
        Election storage election = elections[electionId];
        require(election.id != 0,                          "Election not found");
        require(election.active,                           "Election not active");
        require(block.timestamp <= election.endTime,       "Election ended");
        require(voters[msg.sender].registered,             "Not registered");
        require(!hasVotedInElection[msg.sender][electionId], "Already voted");
        require(candidates[electionId][candidateId].active, "Invalid candidate");

        // Record vote
        candidates[electionId][candidateId].voteCount++;
        election.totalVotes++;
        hasVotedInElection[msg.sender][electionId] = true;

        // Update voter record
        Voter storage voter = voters[msg.sender];
        voter.hasVoted = true;
        voter.votedFor = candidateId;
        voter.participationCount++;

        // Reward: 5 VOTE tokens
        voteToken.mint(msg.sender, 5 * 1e18);

        // Badge tiers: 3→bronze, 7→silver, 15→gold, 25→legend
        uint8 newTier = 0;
        if (voter.participationCount >= 25) newTier = 4;
        else if (voter.participationCount >= 15) newTier = 3;
        else if (voter.participationCount >= 7)  newTier = 2;
        else if (voter.participationCount >= 3)  newTier = 1;

        if (newTier > 0) {
            voteBadge.mintBadge(msg.sender, newTier);
            emit BadgeAwarded(msg.sender, newTier);
        }

        emit VoteCast(electionId, candidateId, voter.anonymousCredential, block.timestamp);
    }

    // ── Tally ───────────────────────────────────────────
    function tallyElection(uint256 electionId) external onlyOwner {
        Election storage election = elections[electionId];
        require(election.id != 0,   "Election not found");
        require(!election.tallied,  "Already tallied");

        election.active  = false;
        election.tallied = true;

        // Find winner
        uint256 maxVotes = 0;
        uint256 winnerId = 0;
        for (uint256 i = 1; i <= candidateCount[electionId]; i++) {
            if (candidates[electionId][i].voteCount > maxVotes) {
                maxVotes = candidates[electionId][i].voteCount;
                winnerId = i;
            }
        }
        election.winnerId = winnerId;

        emit ElectionTallied(electionId, winnerId, election.totalVotes);
    }

    // ── View Functions ──────────────────────────────────
    function getElection(uint256 electionId) external view returns (Election memory) {
        return elections[electionId];
    }

    function getCandidate(uint256 electionId, uint256 candidateId) external view returns (Candidate memory) {
        return candidates[electionId][candidateId];
    }

    function getVoter(address addr) external view returns (Voter memory) {
        return voters[addr];
    }

    function getAllCandidates(uint256 electionId) external view returns (Candidate[] memory) {
        uint256 count = candidateCount[electionId];
        Candidate[] memory result = new Candidate[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = candidates[electionId][i + 1];
        }
        return result;
    }

    function getTotalVoters() external view returns (uint256) {
        return totalVoters;
    }

    function getTotalElections() external view returns (uint256) {
        return currentElectionId;
    }
}
