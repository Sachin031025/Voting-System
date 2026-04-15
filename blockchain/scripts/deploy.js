import { ethers } from "ethers";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";

const provider   = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
const privateKey = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const signer     = new ethers.Wallet(privateKey, provider);

async function deploy() {
  console.log("🚀 Deploying VoteChain contracts...");
  console.log("Deployer:", signer.address);

  let nonce = await signer.getNonce();
  console.log("Starting Nonce:", nonce);

  // 1. Deploy VoteToken
  const tokenArtifact = JSON.parse(readFileSync("artifacts/contracts/MainContract.sol/VoteToken.json"));
  const tokenFactory  = new ethers.ContractFactory(tokenArtifact.abi, tokenArtifact.bytecode, signer);
  const tokenContract = await tokenFactory.deploy({ nonce: nonce++ });
  await tokenContract.waitForDeployment();
  const tokenAddress  = await tokenContract.getAddress();
  console.log("✅ VoteToken deployed:", tokenAddress);

  // 2. Deploy VoteBadge
  const badgeArtifact = JSON.parse(readFileSync("artifacts/contracts/MainContract.sol/VoteBadge.json"));
  const badgeFactory  = new ethers.ContractFactory(badgeArtifact.abi, badgeArtifact.bytecode, signer);
  const badgeContract = await badgeFactory.deploy({ nonce: nonce++ });
  await badgeContract.waitForDeployment();
  const badgeAddress  = await badgeContract.getAddress();
  console.log("✅ VoteBadge deployed:", badgeAddress);

  // 3. Deploy VoteChain (main)
  const mainArtifact = JSON.parse(readFileSync("artifacts/contracts/MainContract.sol/VoteChain.json"));
  const mainFactory  = new ethers.ContractFactory(mainArtifact.abi, mainArtifact.bytecode, signer);
  const mainContract = await mainFactory.deploy(tokenAddress, badgeAddress, { nonce: nonce++ });
  await mainContract.waitForDeployment();
  const mainAddress  = await mainContract.getAddress();
  console.log("✅ VoteChain deployed:", mainAddress);

  // 4. Transfer ownership of token and badge to VoteChain
  const tokenInst = new ethers.Contract(tokenAddress, tokenArtifact.abi, signer);
  const badgeInst = new ethers.Contract(badgeAddress, badgeArtifact.abi, signer);
  await (await tokenInst.transferOwnership(mainAddress, { nonce: nonce++ })).wait();
  await (await badgeInst.transferOwnership(mainAddress, { nonce: nonce++ })).wait();
  console.log("✅ Ownership transferred to VoteChain");

  // 5. Seed demo election + candidates
  const main = new ethers.Contract(mainAddress, mainArtifact.abi, signer);
  await (await main.createElection("General Election 2026", 72, { nonce: nonce++ })).wait();
  await (await main.addCandidate(1, "Arjun Kumar", "Progressive Alliance", "Digital India, clean governance, tech-first economy", { nonce: nonce++ })).wait();
  await (await main.addCandidate(1, "Priya Nair", "United Reform Party", "Education, healthcare, women empowerment", { nonce: nonce++ })).wait();
  await (await main.addCandidate(1, "Ravi Shankar", "National Development Front", "Infrastructure, defense, economic growth", { nonce: nonce++ })).wait();
  await (await main.addCandidate(1, "Meena Devi", "Green Future Coalition", "Environment, sustainability, rural welfare", { nonce: nonce++ })).wait();
  console.log("✅ Demo election seeded with 4 candidates");

  // 6. Save deployment addresses
  const blockchainAbiPath = "assets/abi";
  const frontendAbiPath = "../frontend/assets/abi";
  
  if (!existsSync(blockchainAbiPath)) mkdirSync(blockchainAbiPath, { recursive: true });
  if (!existsSync(frontendAbiPath)) mkdirSync(frontendAbiPath, { recursive: true });

  const deployment = {
    MAIN: mainAddress,
    TOKEN: tokenAddress,
    BADGE: badgeAddress,
    CHAIN_ID: 31337,
    DEPLOYED_AT: new Date().toISOString(),
    DEPLOYER: signer.address
  };

  writeFileSync(`${blockchainAbiPath}/deployment.json`, JSON.stringify(deployment, null, 2));
  writeFileSync(`${frontendAbiPath}/deployment.json`, JSON.stringify(deployment, null, 2));

  console.log("✅ Deployment saved to blockchain and frontend assets/abi/deployment.json");
  console.log("\n📋 Summary:");
  console.log(JSON.stringify(deployment, null, 2));
}

deploy().catch(err => {
  console.error("❌ Deploy failed:", err);
  process.exit(1);
});