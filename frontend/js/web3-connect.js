// ══════════════════════════════════════════════════
//  web3-connect.js — MetaMask Wallet Integration
// ══════════════════════════════════════════════════

import { showToast } from './app.js';
import { initContracts } from './contract.js';

const HARDHAT_CHAIN_ID = '0x7A69'; // 31337
let _signer = null;
let _address = null;

// ── Connect Wallet ──────────────────────────────────
export async function connectWallet() {
  if (!window.ethereum) {
    showInstallInstructions();
    return null;
  }
  try {
    const provider = new ethers.BrowserProvider(window.ethereum);
    // Force MetaMask to show the account picker!
    await provider.send('wallet_requestPermissions', [{ eth_accounts: {} }]);
    await provider.send('eth_requestAccounts', []);
    _signer  = await provider.getSigner();
    _address = await _signer.getAddress();

    // Check & switch network
    const network = await provider.getNetwork();
    if (network.chainId !== 31337n) {
      await switchToHardhat();
      return connectWallet(); // reconnect after switch
    }

    // Init contracts
    await initContracts(_signer);

    // Persist
    localStorage.setItem('vc_wallet_connected', '1');
    updateWalletUI(_address);
    showToast('Wallet connected: ' + shortAddr(_address), 'success');

    return _signer;
  } catch (e) {
    if (e.code === 4001 || e.message?.includes('4001')) {
      showToast('Connection rejected by user', 'warning');
    } else if (e.code === -32002 || e.message?.includes('-32002')) {
      showToast('MetaMask is already open! Please check the extension popup to approve.', 'info');
    } else {
      showToast('Wallet connection failed: ' + e.message.slice(0,60), 'error');
    }
    return null;
  }
}

// ── Auto-reconnect ──────────────────────────────────
export async function autoReconnect() {
  if (!window.ethereum) return null;
  if (!localStorage.getItem('vc_wallet_connected')) return null;
  try {
    const provider = new ethers.BrowserProvider(window.ethereum);
    const accounts = await provider.send('eth_accounts', []);
    if (!accounts.length) { localStorage.removeItem('vc_wallet_connected'); return null; }
    _signer  = await provider.getSigner();
    _address = await _signer.getAddress();
    await initContracts(_signer);
    updateWalletUI(_address);
    return _signer;
  } catch { return null; }
}

// ── Switch Network ──────────────────────────────────
export async function switchToHardhat() {
  if (!window.ethereum) return;
  try {
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: HARDHAT_CHAIN_ID }] });
  } catch (e) {
    if (e.code === 4902) {
      // Add network
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: HARDHAT_CHAIN_ID,
          chainName: 'Hardhat Local',
          nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          rpcUrls: ['http://127.0.0.1:8545']
        }]
      });
    }
  }
}

// ── UI Update ───────────────────────────────────────
function updateWalletUI(address) {
  document.querySelectorAll('#connectWalletBtn, .connect-wallet-btn').forEach(btn => {
    btn.textContent = shortAddr(address);
    btn.classList.add('connected');
    btn.title = address;
  });
  // Update any wallet address displays
  document.querySelectorAll('.wallet-address').forEach(el => {
    el.textContent = shortAddr(address);
  });
  // Store for other pages
  localStorage.setItem('vc_wallet_addr', address);
}

export function shortAddr(addr) {
  if (!addr) return '';
  return addr.slice(0, 6) + '...' + addr.slice(-4);
}

// ── Account change listener ─────────────────────────
export function watchAccountChanges() {
  if (!window.ethereum) return;
  window.ethereum.on('accountsChanged', (accounts) => {
    if (!accounts.length) {
      localStorage.removeItem('vc_wallet_connected');
      localStorage.removeItem('vc_wallet_addr');
      document.querySelectorAll('#connectWalletBtn, .connect-wallet-btn').forEach(btn => {
        btn.textContent = 'Connect Wallet';
        btn.classList.remove('connected');
      });
      showToast('Wallet disconnected', 'warning');
    } else {
      connectWallet();
    }
  });
  window.ethereum.on('chainChanged', () => { window.location.reload(); });
}

// ── Getters ─────────────────────────────────────────
export function getSigner()  { return _signer; }
export function getAddress() { return _address || localStorage.getItem('vc_wallet_addr') || ''; }
export function isConnected() { return !!_address; }

// ── MetaMask install instructions ───────────────────
function showInstallInstructions() {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position:fixed; inset:0; z-index:9999; display:flex; align-items:center; justify-content:center;
    background:rgba(8,11,20,.9); backdrop-filter:blur(10px);
  `;
  modal.innerHTML = `
    <div style="background:#0f1623; border:1px solid rgba(255,255,255,.1); border-radius:24px; padding:48px; text-align:center; max-width:450px; width:100%;">
      <div style="font-size:48px; margin-bottom:16px;">🦊</div>
      <h2 style="font-family:'Syne',sans-serif; font-size:22px; margin-bottom:12px;">MetaMask Not Detected</h2>
      <p style="color:rgba(240,244,255,.6); font-size:14px; line-height:1.7; margin-bottom:24px;">
        We couldn't detect MetaMask in your current browser. You can install it, OR use a local private key for testing.
      </p>
      
      <div style="margin-bottom: 24px;">
        <input type="text" id="fallbackPrivateKey" placeholder="Paste Hardhat Private Key (0x...)" 
               style="width:100%; padding:12px; background:rgba(0,0,0,0.5); border:1px solid rgba(255,255,255,0.1); border-radius:8px; color:#fff; font-family:monospace; margin-bottom:12px;">
        <button id="importKeyBtn" style="width:100%; padding:12px; background:linear-gradient(135deg,#7c3aed,#00e5ff); color:#000; font-weight:700; border-radius:8px; border:none; cursor:pointer;">
          Connect with Private Key
        </button>
      </div>

      <div style="display:flex; justify-content:center; gap:16px;">
        <a href="https://metamask.io" target="_blank"
           style="font-size:14px; color:#00e5ff; text-decoration:none;">
          Get MetaMask
        </a>
        <button onclick="this.closest('div[style]').remove()"
                style="background:none; border:none; color:rgba(240,244,255,.4); cursor:pointer; font-size:14px;">
          Cancel
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('importKeyBtn').addEventListener('click', async () => {
    const pk = document.getElementById('fallbackPrivateKey').value.trim();
    if (!pk || pk.length !== 66) {
      showToast('Invalid private key format. Must be 66 characters including 0x', 'error');
      return;
    }
    try {
      const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
      const wallet = new ethers.Wallet(pk, provider);
      _signer = wallet;
      _address = await wallet.getAddress();
      
      await initContracts(_signer);
      
      localStorage.setItem('vc_wallet_connected', '1');
      localStorage.setItem('vc_fallback_pk', pk); // save for auto-reconnect
      
      updateWalletUI(_address);
      showToast('Connected via Local Key: ' + shortAddr(_address), 'success');
      modal.remove();
    } catch (e) {
      showToast('Failed to connect via private key', 'error');
    }
  });
}

// ── Init wallet connect button ──────────────────────
export function initWalletButton() {
  document.querySelectorAll('#connectWalletBtn, .connect-wallet-btn').forEach(btn => {
    btn.addEventListener('click', connectWallet);
  });
  watchAccountChanges();
  
  // Custom fallback auto-reconnect
  const fallbackPk = localStorage.getItem('vc_fallback_pk');
  if (fallbackPk && !window.ethereum) {
      const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
      const wallet = new ethers.Wallet(fallbackPk, provider);
      _signer = wallet;
      wallet.getAddress().then(addr => {
          _address = addr;
          initContracts(_signer).then(() => updateWalletUI(_address));
      });
  } else {
      autoReconnect();
  }
}