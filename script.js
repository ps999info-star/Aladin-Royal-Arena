const state = {
  loggedInUser: null,
  balance: 0,
  houseEdge: 5,
  soundEnabled: true,
  generatedOtp: null,
  withdrawals: []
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
  el.balanceDisplay.textContent = `₹${state.balance.toFixed(2)}`;
  el.userStatus.textContent = state.loggedInUser ? `+91 ${state.loggedInUser}` : "Guest Mode";
  el.openAuthBtn.textContent = state.loggedInUser ? "अकाउंट बदलें" : "लॉगिन / रजिस्टर";
  el.houseEdgeDisplay.textContent = `${state.houseEdge}%`;
  el.pendingWithdrawalsCount.textContent = state.withdrawals.length;

  if (!state.withdrawals.length) {
    el.withdrawalList.innerHTML = `<p class="muted">अभी कोई विथड्रॉल रिक्वेस्ट नहीं है।</p>`;
  } else {
    el.withdrawalList.innerHTML = state.withdrawals
      .map(
        (w, i) => `
        <div class="withdrawal-item">
          <span>#${i + 1} | ${w.user} — <strong>₹${w.amount}</strong></span>
          <button class="btn btn-secondary" type="button" onclick="approveWithdrawal(${i})">Approve</button>
        </div>`
      )
      .join("");
  }
}

el.soundToggleBtn.addEventListener("click", () => {
  state.soundEnabled = !state.soundEnabled;
  if (state.soundEnabled) playSound("coin");
  renderUI();
});

el.openAuthBtn.addEventListener("click", () => openModal(el.authModal));
el.openAdminBtn.addEventListener("click", () => {
  renderUI();
  openModal(el.adminModal);
});

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    closeModal(document.getElementById(btn.dataset.close));
  });
});

el.sendOtpBtn.addEventListener("click", () => {
  const phone = el.phoneInput.value.trim();
  if (!/^\d{10}$/.test(phone)) {
    playSound("alert");
    el.authMsg.textContent = "कृपया सही 10 अंकों का मोबाइल नंबर डालें।";
    return;
  }
  playSound("coin");
  state.generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
  el.authMsg.textContent = `OTP जनरेट हुआ: ${state.generatedOtp} (लाइव में यह Backend SMS API से भेजा जाएगा)`;
});

el.otpAuthForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const phone = el.phoneInput.value.trim();
  const otp = el.otpInput.value.trim();
  const pass = el.passwordInput.value;

  if (!/^\d{10}$/.test(phone) || pass.length < 6) {
    playSound("alert");
    el.authMsg.textContent = "10 अंकों का नंबर और कम से कम 6 अक्षर का पासवर्ड डालें।";
    return;
  }
  if (!state.generatedOtp || otp !== state.generatedOtp) {
    playSound("alert");
    el.authMsg.textContent = "OTP सही नहीं है।";
    return;
  }

  playSound("coin");
  state.loggedInUser = phone;
  closeModal(el.authModal);
  renderUI();
});

function handleDeposit() {
  if (!state.loggedInUser) {
    openModal(el.authModal);
    return;
  }
  const amount = Number(prompt("रिचार्ज राशि (₹) डालें:", "100"));
  if (!amount || amount <= 0) {
    playSound("alert");
    return;
  }
  playSound("coin");
  state.balance += amount;
  renderUI();
  alert(`₹${amount} वॉलेट में जोड़ा गया (UI Preview)। लाइव पेमेंट गेटवे वेरिफिकेशन Backend पर होगा।`);
}

el.depositBtn.addEventListener("click", handleDeposit);
el.quickDepositBtn.addEventListener("click", handleDeposit);

el.withdrawBtn.addEventListener("click", () => {
  if (!state.loggedInUser) {
    openModal(el.authModal);
    return;
  }
  const amount = Number(prompt("विथड्रॉल राशि (₹) डालें:", "50"));
  if (!amount || amount <= 0 || amount > state.balance) {
    playSound("alert");
    alert("अमान्य राशि या अपर्याप्त बैलेंस।");
    return;
  }
  playSound("coin");
  state.balance -= amount;
  state.withdrawals.push({ user: state.loggedInUser, amount });
  renderUI();
  alert("विथड्रॉल रिक्वेस्ट मास्टर पैनल में भेज दी गई है।");
});

el.edgeRange.addEventListener("input", (e) => {
  state.houseEdge = Number(e.target.value);
  renderUI();
});

window.approveWithdrawal = function (index) {
  playSound("coin");
  const item = state.withdrawals[index];
  state.withdrawals.splice(index, 1);
  renderUI();
  alert(`₹${item.amount} (${item.user}) की रिक्वेस्ट स्वीकृत (Approve) की गई।`);
};

document.querySelectorAll(".play-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!state.loggedInUser) {
      openModal(el.authModal);
      return;
    }
    playSound("coin");
    alert(`${btn.dataset.game} खुल रहा है।`);
  });
});

renderUI();

