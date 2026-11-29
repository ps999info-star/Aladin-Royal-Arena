const state = {
  loggedInUser: null,
  balance: 0,
  houseEdge: 5,
  generatedOtp: null,
  withdrawals: []
};

const el = {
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
  modal.classList.add("open");
}

function closeModal(modal) {
  modal.classList.remove("open");
}

function renderUI() {
  el.balanceDisplay.textContent = `₹${state.balance.toFixed(2)}`;
  el.userStatus.textContent = state.loggedInUser ? `+91 ${state.loggedInUser}` : "Guest Mode";
  el.openAuthBtn.textContent = state.loggedInUser ? "अकाउंट बदली करें" : "लॉगिन / रजिस्टर";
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
          <button class="btn btn-secondary" onclick="approveWithdrawal(${i})">Approve</button>
        </div>`
      )
      .join("");
  }
}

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

// UI-level OTP preview (Live OTP must be sent & verified via Backend SMS API)
el.sendOtpBtn.addEventListener("click", () => {
  const phone = el.phoneInput.value.trim();
  if (!/^\d{10}$/.test(phone)) {
    el.authMsg.textContent = "कृपया सही 10 अंकों का मोबाइल नंबर डालें।";
    return;
  }
  state.generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
  el.authMsg.textContent = `डेमो OTP भेजा गया: ${state.generatedOtp} (लाइव में यह SMS API से जाएगा)`;
});

el.otpAuthForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const phone = el.phoneInput.value.trim();
  const otp = el.otpInput.value.trim();
  const pass = el.passwordInput.value;

  if (!/^\d{10}$/.test(phone) || pass.length < 6) {
    el.authMsg.textContent = "मोबाइल नंबर (10 अंक) और पासवर्ड (कम से कम 6 अक्षर) जांचें।";
    return;
  }
  if (!state.generatedOtp || otp !== state.generatedOtp) {
    el.authMsg.textContent = "OTP सही नहीं है। पहले 'OTP भेजें' पर क्लिक करें।";
    return;
  }

  state.loggedInUser = phone;
  closeModal(el.authModal);
  renderUI();
});

function handleDeposit() {
  if (!state.loggedInUser) {
    openModal(el.authModal);
    return;
  }
  const amount = Number(prompt("रिचार्ज राशि (₹) दर्ज करें:", "100"));
  if (!amount || amount <= 0) return;

  // Real money flow: Create order on backend -> Pay via Payment Gateway -> Verify via Webhook
  state.balance += amount;
  renderUI();
  alert(`₹${amount} वॉलेट में जोड़ा गया (UI Preview)। लाइव में यह पेमेंट गेटवे वेरिफिकेशन के बाद जुड़ेगा।`);
}

el.depositBtn.addEventListener("click", handleDeposit);
el.quickDepositBtn.addEventListener("click", handleDeposit);

el.withdrawBtn.addEventListener("click", () => {
  if (!state.loggedInUser) {
    openModal(el.authModal);
    return;
  }
  const amount = Number(prompt("निकालने की राशि (₹) दर्ज करें:", "50"));
  if (!amount || amount <= 0 || amount > state.balance) {
    alert("अमान्य राशि या अपर्याप्त बैलेंस।");
    return;
  }
  state.balance -= amount;
  state.withdrawals.push({ user: state.loggedInUser, amount });
  renderUI();
  alert("आपकी विथड्रॉल रिक्वेस्ट मास्टर पैनल में भेज दी गई है।");
});

el.edgeRange.addEventListener("input", (e) => {
  state.houseEdge = Number(e.target.value);
  renderUI();
});

window.approveWithdrawal = function (index) {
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
    alert(`${btn.dataset.game} लोड हो रहा है। लाइव गेम राउंड्स और बेट सेटलमेंट सर्वर पर चलेंगे।`);
  });
});

renderUI();

