// ══════════════════════════════════════════════════
//  chatbot.js — VoteChain AI Assistant (Groq API)
// ══════════════════════════════════════════════════

const API_KEY    = 'ENTER YOUR API KEY'; // console.groq.com → FREE
const GROQ_MODEL = 'llama-3.1-8b-instant';
const GROQ_URL   = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM_PROMPT = `You are the VoteChain AI Assistant — a helpful, concise assistant for a decentralized blockchain voting platform.

You help voters with:
- How to register and cast votes securely
- Understanding blockchain-based election transparency
- Wallet (MetaMask) connection guidance
- Reading vote receipts and transaction hashes
- Verifying their vote was counted correctly
- Explaining zero-knowledge proofs and anonymity in simple terms
- Finding nearby polling centers
- Election schedules and candidate information

Rules:
- Be concise (max 3 sentences unless asked for detail)
- Be friendly and encouraging about democratic participation
- Never claim to know real election results — use demo data only
- If asked in Tamil, respond in Tamil
- Always recommend official blockchain explorer for verification`;

let history = [];
let lastRequest = 0;
let firstOpen = true;

const QUICK_ACTIONS = [
  { label: '🗳️ How do I vote?', msg: 'How do I cast my vote on VoteChain?' },
  { label: '🔒 Is it anonymous?', msg: 'How does VoteChain keep my vote anonymous?' },
  { label: '🦊 MetaMask help', msg: 'How do I connect my MetaMask wallet?' },
  { label: '✅ Verify my vote', msg: 'How can I verify my vote was counted?' },
  { label: '📍 Polling centers', msg: 'How do I find my nearest polling center?' },
];

function injectCSS() {
  if (document.getElementById('vc-chatbot-css')) return;
  const s = document.createElement('style');
  s.id = 'vc-chatbot-css';
  s.textContent = `
    #vc-chat-fab {
      position:fixed; bottom:28px; right:28px; z-index:2000;
      width:56px; height:56px; border-radius:50%;
      background:linear-gradient(135deg,#00e5ff,#7c3aed);
      border:none; cursor:pointer; font-size:24px;
      box-shadow:0 8px 32px rgba(0,229,255,.4);
      display:flex; align-items:center; justify-content:center;
      transition:transform .2s, box-shadow .2s;
    }
    #vc-chat-fab:hover { transform:scale(1.1); box-shadow:0 12px 40px rgba(0,229,255,.6); }
    #vc-chat-win {
      position:fixed; bottom:96px; right:28px; z-index:2000;
      width:360px; max-width:calc(100vw - 40px);
      height:500px; display:none; flex-direction:column;
      background:#0f1623; border:1px solid rgba(255,255,255,.08);
      border-radius:20px; overflow:hidden;
      box-shadow:0 20px 60px rgba(0,0,0,.6);
      animation:bubbleIn .3s ease;
    }
    #vc-chat-win.open { display:flex; }
    .vc-chat-header {
      padding:16px 20px;
      background:linear-gradient(135deg,rgba(0,229,255,.08),rgba(124,58,237,.08));
      border-bottom:1px solid rgba(255,255,255,.06);
      display:flex; align-items:center; gap:10px;
    }
    .vc-chat-avatar {
      width:36px; height:36px; border-radius:50%;
      background:linear-gradient(135deg,#00e5ff,#7c3aed);
      display:flex; align-items:center; justify-content:center; font-size:18px;
    }
    .vc-chat-info h4 { font-size:14px; font-weight:700; color:#f0f4ff; }
    .vc-chat-info p  { font-size:11px; color:#00e5ff; }
    .vc-chat-close {
      margin-left:auto; background:none; border:none; color:rgba(240,244,255,.4);
      font-size:18px; cursor:pointer; padding:4px;
    }
    .vc-chat-close:hover { color:#f0f4ff; }
    .vc-chat-msgs {
      flex:1; overflow-y:auto; padding:16px; display:flex;
      flex-direction:column; gap:10px;
    }
    .vc-chat-msgs::-webkit-scrollbar { width:4px; }
    .vc-chat-msgs::-webkit-scrollbar-thumb { background:#1a2235; border-radius:4px; }
    .vc-msg {
      max-width:85%; padding:10px 14px; border-radius:14px;
      font-size:13px; line-height:1.6; animation:bubbleIn .25s ease;
    }
    .vc-msg.user {
      background:linear-gradient(135deg,#00e5ff,#00b8d4);
      color:#000; align-self:flex-end; border-radius:14px 14px 4px 14px;
    }
    .vc-msg.bot {
      background:#1a2235; color:#f0f4ff; align-self:flex-start;
      border-radius:14px 14px 14px 4px; border:1px solid rgba(255,255,255,.06);
    }
    .vc-msg.error { border-color:rgba(239,68,68,.3); color:#fca5a5; }
    .vc-typing {
      display:flex; gap:4px; padding:10px 14px;
      background:#1a2235; border-radius:14px 14px 14px 4px;
      align-self:flex-start; display:none;
    }
    .vc-typing.visible { display:flex; }
    .vc-typing span {
      width:6px; height:6px; border-radius:50%; background:#00e5ff;
      animation:tdBounce 1.2s ease-in-out infinite;
    }
    .vc-typing span:nth-child(2) { animation-delay:.2s; }
    .vc-typing span:nth-child(3) { animation-delay:.4s; }
    .vc-quick-btns {
      display:flex; flex-wrap:wrap; gap:6px; padding:0 16px 12px;
    }
    .vc-quick-btn {
      padding:5px 10px; border-radius:99px; font-size:11px;
      background:rgba(0,229,255,.08); border:1px solid rgba(0,229,255,.2);
      color:#00e5ff; cursor:pointer; transition:.2s; white-space:nowrap;
    }
    .vc-quick-btn:hover { background:rgba(0,229,255,.18); }
    .vc-chat-input-wrap {
      padding:12px 16px; border-top:1px solid rgba(255,255,255,.06);
      display:flex; gap:8px; align-items:flex-end;
    }
    #vcChatInput {
      flex:1; background:#1a2235; border:1px solid rgba(255,255,255,.08);
      border-radius:10px; padding:10px 14px; color:#f0f4ff; font-size:13px;
      outline:none; resize:none; max-height:100px; font-family:'Outfit',sans-serif;
    }
    #vcChatInput:focus { border-color:rgba(0,229,255,.4); }
    #vcChatInput::placeholder { color:rgba(240,244,255,.3); }
    #vcSendBtn {
      width:38px; height:38px; border-radius:10px; border:none;
      background:linear-gradient(135deg,#00e5ff,#7c3aed);
      color:#000; font-size:16px; cursor:pointer; flex-shrink:0;
      display:flex; align-items:center; justify-content:center;
      transition:.2s;
    }
    #vcSendBtn:hover { transform:scale(1.05); }
    @keyframes bubbleIn { from{opacity:0;transform:scale(.8) translateY(10px)} to{opacity:1;transform:scale(1) translateY(0)} }
    @keyframes tdBounce { 0%,80%,100%{transform:scale(0);opacity:.3} 40%{transform:scale(1);opacity:1} }
  `;
  document.head.appendChild(s);
}

function buildHTML() {
  const fab = document.createElement('button');
  fab.id = 'vc-chat-fab';
  fab.innerHTML = '🤖';
  fab.title = 'VoteChain AI Assistant';

  const win = document.createElement('div');
  win.id = 'vc-chat-win';
  win.innerHTML = `
    <div class="vc-chat-header">
      <div class="vc-chat-avatar">🗳️</div>
      <div class="vc-chat-info"><h4>VoteChain AI</h4><p>● Online · Powered by Groq</p></div>
      <button class="vc-chat-close" id="vcChatClose">✕</button>
    </div>
    <div class="vc-chat-msgs" id="vcChatMsgs">
      <div class="vc-msg bot">Hello! I'm the VoteChain AI assistant 🗳️ I can help you vote, verify your ballot, or explain how blockchain elections work. How can I help?</div>
    </div>
    <div class="vc-typing" id="vcTyping"><span></span><span></span><span></span></div>
    <div class="vc-quick-btns" id="vcQuickBtns"></div>
    <div class="vc-chat-input-wrap">
      <textarea id="vcChatInput" placeholder="Ask me anything…" rows="1" maxlength="300"></textarea>
      <button id="vcSendBtn">➤</button>
    </div>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(win);

  // Quick buttons
  const qContainer = document.getElementById('vcQuickBtns');
  QUICK_ACTIONS.forEach(a => {
    const btn = document.createElement('button');
    btn.className = 'vc-quick-btn';
    btn.textContent = a.label;
    btn.addEventListener('click', () => { sendMessage(a.msg); hideQuickButtons(); });
    qContainer.appendChild(btn);
  });

  // Events
  fab.addEventListener('click', toggleChat);
  document.getElementById('vcChatClose').addEventListener('click', () => win.classList.remove('open'));
  document.getElementById('vcSendBtn').addEventListener('click', () => { const inp = document.getElementById('vcChatInput'); if (inp.value.trim()) { sendMessage(inp.value.trim()); inp.value = ''; } });
  document.getElementById('vcChatInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const inp = e.target; if (inp.value.trim()) { sendMessage(inp.value.trim()); inp.value = ''; } }
  });
}

function toggleChat() {
  const win = document.getElementById('vc-chat-win');
  win.classList.toggle('open');
  if (win.classList.contains('open') && firstOpen) {
    firstOpen = false;
    showQuickButtons();
  }
}

function showQuickButtons() { const el = document.getElementById('vcQuickBtns'); if (el) el.style.display = 'flex'; }
function hideQuickButtons() { const el = document.getElementById('vcQuickBtns'); if (el) el.style.display = 'none'; }

function addMessage(text, role) {
  const msgs = document.getElementById('vcChatMsgs');
  const div = document.createElement('div');
  div.className = `vc-msg ${role}`;
  div.textContent = text;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function showTyping() { const el = document.getElementById('vcTyping'); if(el) el.classList.add('visible'); }
function hideTyping() { const el = document.getElementById('vcTyping'); if(el) el.classList.remove('visible'); }

async function sendMessage(text) {
  if (!text.trim()) return;
  const now = Date.now();
  if (now - lastRequest < 1500) { addMessage('Please wait a moment before sending another message.', 'bot'); return; }
  lastRequest = now;

  hideQuickButtons();
  addMessage(text, 'user');
  history.push({ role: 'user', content: text });
  if (history.length > 16) history = history.slice(-16);

  showTyping();

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
      body: JSON.stringify({
        model: GROQ_MODEL,
        max_tokens: 300,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...history
        ]
      })
    });

    hideTyping();

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errMsg = res.status === 401 ? '❌ Invalid API key. Get a free key at console.groq.com'
        : res.status === 429 ? '⏳ Rate limited. Please wait a moment.'
        : res.status === 404 ? '❌ Model not found. Check GROQ_MODEL.'
        : `❌ API error ${res.status}: ${err.error?.message || 'Unknown error'}`;
      addMessage(errMsg, 'bot error');
      return;
    }

    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content || 'Sorry, I could not generate a response.';
    history.push({ role: 'assistant', content: reply });
    addMessage(reply, 'bot');

  } catch (e) {
    hideTyping();
    const msg = e.message?.includes('fetch') || e.message?.includes('network')
      ? '📡 Network error. Check your internet connection.'
      : '❌ Unexpected error: ' + e.message.slice(0, 60);
    addMessage(msg, 'bot error');
  }
}

// ── Initialize ──────────────────────────────────────
export function initChatbot() {
  injectCSS();
  buildHTML();
}

// Auto-init if script is loaded directly
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatbot);
} else {
  initChatbot();
}