// ══════════════════════════════════════════════════
//  auth-guard.js — Route Protection for VoteChain
// ══════════════════════════════════════════════════

const PUBLIC_PAGES = ['login.html'];

export function checkAuth() {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';

  // Logout on reload constraint
  try {
    const navEntries = performance.getEntriesByType('navigation');
    if (navEntries.length > 0 && navEntries[0].type === 'reload') {
      sessionStorage.removeItem('vc_authenticated');
    }
  } catch (e) {}

  // Don't guard login page
  if (PUBLIC_PAGES.includes(currentPage)) return true;

  const isAuthenticated = sessionStorage.getItem('vc_authenticated') === '1';

  if (!isAuthenticated) {
    // Store the intended destination so we can redirect after login
    sessionStorage.setItem('vc_redirect_after_login', currentPage);
    window.location.href = 'login.html';
    return false;
  }

  // Admin page restriction
  if (currentPage === 'admin.html' && sessionStorage.getItem('vc_role') !== 'admin') {
    window.location.href = 'dashboard.html';
    return false;
  }

  return true;
}

export function logout() {
  sessionStorage.removeItem('vc_authenticated');
  sessionStorage.removeItem('vc_role');
  localStorage.removeItem('vc_wallet_connected');
  localStorage.removeItem('vc_wallet_addr');
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('vc_voted_')) keysToRemove.push(key);
  }
  keysToRemove.forEach(k => localStorage.removeItem(k));
  window.location.href = 'login.html';
}

export function getRedirectAfterLogin() {
  const dest = sessionStorage.getItem('vc_redirect_after_login') || 'index.html';
  sessionStorage.removeItem('vc_redirect_after_login');
  return dest;
}
