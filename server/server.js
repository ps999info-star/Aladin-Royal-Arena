require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 5000;
const ADMIN_KEY = process.env.ADMIN_KEY || "change-this-admin-key";

app.use(cors());
app.use(express.json());

// In-memory store for initial testing (replace with PostgreSQL/MongoDB for live production)
const otpStore = new Map();
const usersStore = new Map();
const sessionsStore = new Map();
const withdrawalsStore = [];
const transactionsStore = [];

const platformConfig = {
  houseEdgePercent: 5,
  support: {
    email: process.env.SUPPORT_EMAIL || "ps999info@gmail.com",
    phone: process.env.SUPPORT_PHONE || "9685701658"
  }
};

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(expectedHash, "hex"));
}

function requireUser(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token || !sessionsStore.has(token)) {
    return res.status(401).json({ ok: false, message: "Unauthorized session" });
  }
  const session = sessionsStore.get(token);
  if (Date.now() > session.expiresAt) {
    sessionsStore.delete(token);
    return res.status(401).json({ ok: false, message: "Session expired" });
  }
  const user = usersStore.get(session.phone);
  if (!user) {
    return res.status(404).json({ ok: false, message: "User not found" });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  const providedKey = req.headers["x-admin-key"];
  if (!providedKey || providedKey !== ADMIN_KEY) {
    return res.status(403).json({ ok: false, message: "Forbidden: invalid admin key" });
  }
  next();
}

function recordTransaction(phone, type, amount, meta = "") {
  transactionsStore.unshift({
    id: crypto.randomUUID(),
    phone,
    type,
    amount,
    meta,
    createdAt: new Date().toISOString()
  });
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "RoyalPlay Arena Backend",
    houseEdgePercent: platformConfig.houseEdgePercent,
    support: platformConfig.support
  });
});

app.post("/api/auth/send-otp", (req, res) => {
  const phone = String(req.body.phone || "").trim();
  if (!/^\d{10}$/.test(phone)) {
    return res.status(400).json({ ok: false, message: "Valid 10-digit mobile number required" });
  }

  const code = String(crypto.randomInt(100000, 999999));
  otpStore.set(phone, {
    code,
    expiresAt: Date.now() + 5 * 60 * 1000
  });

  // In production, send via SMS API and do NOT return OTP in response
  return res.json({
    ok: true,
    message: "OTP generated",
    devOtpPreview: code
  });
});

app.post("/api/auth/verify", (req, res) => {
  const phone = String(req.body.phone || "").trim();
  const otp = String(req.body.otp || "").trim();
  const password = String(req.body.password || "");

  if (!/^\d{10}$/.test(phone) || password.length < 6) {
    return res.status(400).json({ ok: false, message: "Invalid phone or password (min 6 chars)" });
  }

  const otpRecord = otpStore.get(phone);
  if (!otpRecord || Date.now() > otpRecord.expiresAt || otpRecord.code !== otp) {
    return res.status(400).json({ ok: false, message: "Invalid or expired OTP" });
  }
  otpStore.delete(phone);

  let user = usersStore.get(phone);
  if (!user) {
    const { salt, hash } = hashPassword(password);
    user = {
      phone,
      salt,
      passwordHash: hash,
      balance: 0,
      createdAt: new Date().toISOString()
    };
    usersStore.set(phone, user);
  } else {
    const validPass = verifyPassword(password, user.salt, user.passwordHash);
    if (!validPass) {
      return res.status(401).json({ ok: false, message: "Incorrect password for this account" });
    }
  }

  const token = crypto.randomBytes(32).toString("hex");
  sessionsStore.set(token, {
    phone: user.phone,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000
  });

  return res.json({
    ok: true,
    token,
    user: {
      phone: user.phone,
      balance: user.balance
    }
  });
});

app.get("/api/wallet", requireUser, (req, res) => {
  const userTx = transactionsStore.filter((tx) => tx.phone === req.user.phone).slice(0, 20);
  res.json({
    ok: true,
    phone: req.user.phone,
    balance: req.user.balance,
    transactions: userTx
  });
});

app.post("/api/wallet/deposit", requireUser, (req, res) => {
  const amount = Number(req.body.amount);
  const paymentRef = String(req.body.paymentRef || "").trim();

  if (!Number.isFinite(amount) || amount < 10 || amount > 100000) {
    return res.status(400).json({ ok: false, message: "Amount must be between ₹10 and ₹1,00,000" });
  }

  req.user.balance = Number((req.user.balance + amount).toFixed(2));
  recordTransaction(req.user.phone, "DEPOSIT", amount, paymentRef || "Gateway Deposit");

  res.json({
    ok: true,
    balance: req.user.balance,
    message: "Deposit credited"
  });
});

app.post("/api/wallet/withdraw", requireUser, (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount < 50 || amount > req.user.balance) {
    return res.status(400).json({ ok: false, message: "Invalid withdrawal amount or insufficient balance" });
  }

  req.user.balance = Number((req.user.balance - amount).toFixed(2));
  const requestObj = {
    id: crypto.randomUUID(),
    phone: req.user.phone,
    amount,
    status: "PENDING",
    createdAt: new Date().toISOString()
  };
  withdrawalsStore.unshift(requestObj);
  recordTransaction(req.user.phone, "WITHDRAW_REQUEST", amount, `Request #${requestObj.id.slice(0, 8)}`);

  res.json({
    ok: true,
    balance: req.user.balance,
    withdrawal: requestObj
  });
});

app.get("/api/admin/overview", requireAdmin, (_req, res) => {
  const totalUserBalance = Array.from(usersStore.values()).reduce((sum, u) => sum + u.balance, 0);
  res.json({
    ok: true,
    stats: {
      totalUsers: usersStore.size,
      totalUserBalance: Number(totalUserBalance.toFixed(2)),
      houseEdgePercent: platformConfig.houseEdgePercent,
      pendingWithdrawalsCount: withdrawalsStore.filter((w) => w.status === "PENDING").length
    },
    withdrawals: withdrawalsStore,
    recentTransactions: transactionsStore.slice(0, 50)
  });
});

app.post("/api/admin/house-edge", requireAdmin, (req, res) => {
  const edge = Number(req.body.houseEdgePercent);
  if (!Number.isFinite(edge) || edge < 0 || edge > 30) {
    return res.status(400).json({ ok: false, message: "House edge must be between 0% and 30%" });
  }
  platformConfig.houseEdgePercent = edge;
  res.json({ ok: true, houseEdgePercent: platformConfig.houseEdgePercent });
});

app.post("/api/admin/withdrawals/:id/decision", requireAdmin, (req, res) => {
  const action = String(req.body.action || "").toUpperCase();
  const item = withdrawalsStore.find((w) => w.id === req.params.id);

  if (!item) {
    return res.status(404).json({ ok: false, message: "Withdrawal request not found" });
  }
  if (item.status !== "PENDING") {
    return res.status(400).json({ ok: false, message: "Request already processed" });
  }

  if (action === "APPROVE") {
    item.status = "APPROVED";
    recordTransaction(item.phone, "WITHDRAW_APPROVED", item.amount, "Payout sent by admin");
  } else if (action === "REJECT") {
    item.status = "REJECTED";
    const user = usersStore.get(item.phone);
    if (user) {
      user.balance = Number((user.balance + item.amount).toFixed(2));
    }
    recordTransaction(item.phone, "WITHDRAW_REFUNDED", item.amount, "Rejected by admin");
  } else {
    return res.status(400).json({ ok: false, message: "Action must be APPROVE or REJECT" });
  }

  res.json({ ok: true, withdrawal: item });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

