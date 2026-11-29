const API_BASE = "https://aladin-royal-arena.onrender.com";


const state = {
  token: null,
  loggedInUser: null,
  balance: 0,
  houseEdge: 5,
  soundEnabled: true,
  withdrawals: [],
  adminKey: ""
};

function playSound(type = "click") {
  if (!state.soundEnabled) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  if (type === "coin") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.14);
  } else if (type === "alert") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(280, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(190, ctx.currentTime + 0.18);
  } else {
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(620, ctx.currentTime + 0.07);
  }

  gain.gain.setValueAtTime(0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.19);
}

const el = {
  soundToggleBtn: document.getElementById("soundToggleBtn"),
  authModal: document.getElementById("authModal"),
  adminModal: document.getElementById("adminModal"),
  openAuthBtn: document.getElementById("openAuthBtn"),
  openAdminBtn: document.getElementById("openAdminBtn"),
  sendOtpBtn: document.getElementById("sendOtpBtn"),
  otpAuthForm: document.getElementById("otpAuthForm"),
  phoneInput: document.getElementById("phoneInput"),
  otpInput: document.getElementById("otpInput"),
  passwordInput: document.getElementById("passwordInput"),
  authMsg: document.getElementById("authMsg"),
  userStatus: document.getElementById("userStatus"),
  balanceDisplay: document.getElementById("balanceDisplay"),
  depositBtn: document.getElementById("depositBtn"),
  quickDepositBtn: document.getElementById("quickDepositBtn"),
  withdrawBtn: document.getElementById("withdrawBtn"),
  edgeRange: document.getElementById("edgeRange"),
  houseEdgeDisplay: document.getElementById("houseEdgeDisplay"),
  pendingWithdrawalsCount: document.getElementById("pendingWithdrawalsCount"),
  withdrawalList: document.getElementById("withdrawalList")
};

function openModal(modal) {
  playSound("click");
  modal.classList.add("open");
}

function closeModal(modal) {
  playSound("click");
  modal.classList.remove("open");
}

function renderUI() {
  el.soundToggleBtn.textContent = state.soundEnabled ? "🔊 साउंड: ON" : "🔇 साउंड: OFF";
  el.balanceDisplay.textContent = `₹${Number(state.balance || 0).toFixed(2)}`;
  el.userStatus.textContent = state.loggedInUser ? `+91 ${state.loggedInUser}` : "Guest Mode";
  el.openAuthBtn.textContent = state.loggedInUser ? "अकाउंट बदलें" : "लॉगिन / रजिस्टर";
  el.houseEdgeDisplay.textContent = `${state.houseEdge}%`;
  el.edgeRange.value = state.houseEdge;

  const pendingOnly = state.withdrawals.filter((w) => w.status === "PENDING");
  el.pendingWithdrawalsCount.textContent = pendingOnly.length;

  if (!pendingOnly.length) {
    el.withdrawalList.innerHTML = `<p class="muted">अभी कोई पेंडिंग विथड्रॉल रिक्वेस्ट नहीं है (मास्टर डेटा देखने के लिए Admin Key डालें)।</p>`;
  } else {
    el.withdrawalList.innerHTML = pendingOnly
      .map(
        (w) => `
        <div class="withdrawal-item">
          <span>${w.phone} — <strong>₹${w.amount}</strong> (${w.status})</span>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-secondary" type="button" onclick="decideWithdrawal('${w.id}', 'APPROVE')">Approve</button>
            <button class="btn btn-outline" type="button" onclick="decideWithdrawal('${w.id}', 'REJECT')">Reject</button>
          </div>
        </div>`
      )
      .join("");
  }
}

async function fetchHealth() {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    const data = await res.json();
    if (data.ok && typeof data.houseEdgePercent === "number") {
      state.houseEdge = data.houseEdgePercent;
      renderUI();
    }
  } catch (_err) {
    // Server offline or unreachable
  }
}

async function refreshWallet() {
  if (!state.token) return;
  try {
    const res = await fetch(`${API_BASE}/api/wallet`, {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    const data = await res.json();
    if (data.ok) {
      state.balance = data.balance;
      renderUI();
    }
  } catch (_err) {
    playSound("alert");
  }
}

async function loadAdminOverview() {
  if (!state.adminKey) {
    const enteredKey = prompt("मास्टर पैनल खोलने के लिए अपनी .env वाली ADMIN_KEY डालें:");
    if (!enteredKey) return;
    state.adminKey = enteredKey.trim();
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/overview`, {
      headers: { "x-admin-key": state.adminKey }
    });
    const data = await res.json();
    if (!data.ok) {
      playSound("alert");
      alert(data.message || "Admin Key सही नहीं है।");
      state.adminKey = "";
      return;
    }
    state.houseEdge = data.stats.houseEdgePercent;
    state.withdrawals = data.withdrawals || [];
    renderUI();
    openModal(el.adminModal);
  } catch (_err) {
    playSound("alert");
    alert("सर्वर से कनेक्ट नहीं हो पाया। जांचें कि node server.js चल रहा है।");
  }
}

el.soundToggleBtn.addEventListener("click", () => {
  state.soundEnabled = !state.soundEnabled;
  if (state.soundEnabled) playSound("coin");
  renderUI();
});

el.openAuthBtn.addEventListener("click", () => openModal(el.authModal));
el.openAdminBtn.addEventListener("click", loadAdminOverview);

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    closeModal(document.getElementById(btn.dataset.close));
  });
});

el.sendOtpBtn.addEventListener("click", async () => {
  const phone = el.phoneInput.value.trim();
  if (!/^\d{10}$/.test(phone)) {
    playSound("alert");
    el.authMsg.textContent = "कृपया सही 10 अंकों का मोबाइल नंबर डालें।";
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/send-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone })
    });
    const data = await res.json();
    if (!data.ok) {
      playSound("alert");
      el.authMsg.textContent = data.message || "OTP भेजने में समस्या आई।";
      return;
    }
    playSound("coin");
    el.authMsg.textContent = data.devOtpPreview
      ? `OTP जनरेट हुआ: ${data.devOtpPreview} (लाइव में SMS से आएगा)`
      : "OTP भेज दिया गया है।";
  } catch (_err) {
    playSound("alert");
    el.authMsg.textContent = "सर्वर से संपर्क नहीं हो सका।";
  }
});

el.otpAuthForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const phone = el.phoneInput.value.trim();
  const otp = el.otpInput.value.trim();
  const password = el.passwordInput.value;

  try {
    const res = await fetch(`${API_BASE}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, otp, password })
    });
    const data = await res.json();
    if (!data.ok) {
      playSound("alert");
      el.authMsg.textContent = data.message || "लॉगिन/रजिस्टर विफल रहा।";
      return;
    }

    playSound("coin");
    state.token = data.token;
    state.loggedInUser = data.user.phone;
    state.balance = data.user.balance;
    el.authMsg.textContent = "";
    closeModal(el.authModal);
    renderUI();
    await refreshWallet();
  } catch (_err) {
    playSound("alert");
    el.authMsg.textContent = "सर्वर एरर आया।";
  }
});

async function handleDeposit() {
  if (!state.token) {
    openModal(el.authModal);
    return;
  }
  const amount = Number(prompt("रिचार्ज राशि (₹) डालें (कम से कम ₹10):", "100"));
  if (!amount || amount < 10) {
    playSound("alert");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/wallet/deposit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify({ amount, paymentRef: "Local-Test-Deposit" })
    });
    const data = await res.json();
    if (!data.ok) {
      playSound("alert");
      alert(data.message || "डिपॉज़िट नहीं हो सका।");
      return;
    }
    playSound("coin");
    state.balance = data.balance;
    renderUI();
    alert(`₹${amount} वॉलेट में जोड़ा गया।`);
  } catch (_err) {
    playSound("alert");
    alert("सर्वर से संपर्क नहीं हो सका।");
  }
}

el.depositBtn.addEventListener("click", handleDeposit);
el.quickDepositBtn.addEventListener("click", handleDeposit);

el.withdrawBtn.addEventListener("click", async () => {
  if (!state.token) {
    openModal(el.authModal);
    return;
  }
  const amount = Number(prompt("विथड्रॉल राशि (₹) डालें (कम से कम ₹50):", "50"));
  if (!amount || amount < 50 || amount > state.balance) {
    playSound("alert");
    alert("अमान्य राशि या अपर्याप्त बैलेंस।");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/wallet/withdraw`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify({ amount })
    });
    const data = await res.json();
    if (!data.ok) {
      playSound("alert");
      alert(data.message || "विथड्रॉल रिक्वेस्ट नहीं भेजी जा सकी।");
      return;
    }
    playSound("coin");
    state.balance = data.balance;
    renderUI();
    alert("विथड्रॉल रिक्वेस्ट सर्वर और मास्टर पैनल में भेज दी गई है।");
  } catch (_err) {
    playSound("alert");
    alert("सर्वर से संपर्क नहीं हो सका।");
  }
});

el.edgeRange.addEventListener("change", async (e) => {
  const newEdge = Number(e.target.value);
  if (!state.adminKey) {
    state.houseEdge = newEdge;
    renderUI();
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/house-edge`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": state.adminKey
      },
      body: JSON.stringify({ houseEdgePercent: newEdge })
    });
    const data = await res.json();
    if (data.ok) {
      playSound("coin");
      state.houseEdge = data.houseEdgePercent;
      renderUI();
    }
  } catch (_err) {
    playSound("alert");
  }
});

window.decideWithdrawal = async function (id, action) {
  if (!state.adminKey) return;
  try {
    const res = await fetch(`${API_BASE}/api/admin/withdrawals/${id}/decision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": state.adminKey
      },
      body: JSON.stringify({ action })
    });
    const data = await res.json();
    if (!data.ok) {
      playSound("alert");
      alert(data.message || "कार्रवाई पूरी नहीं हो सकी।");
      return;
    }
    playSound("coin");
    state.withdrawals = state.withdrawals.map((w) => (w.id === id ? data.withdrawal : w));
    await refreshWallet();
    renderUI();
  } catch (_err) {
    playSound("alert");
  }
};

document.querySelectorAll(".play-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!state.token) {
      openModal(el.authModal);
      return;
    }
    playSound("coin");
    alert(`${btn.dataset.game} खुल रहा है। (House Edge: ${state.houseEdge}%)`);
  });
});

renderUI();
fetchHealth();

