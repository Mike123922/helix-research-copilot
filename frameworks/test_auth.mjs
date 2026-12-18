import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(root, "frameworks", "evidence", "auth-test.json");

class MemoryStorage {
  constructor() {
    this.data = new Map();
  }
  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  }
  setItem(key, value) {
    this.data.set(key, String(value));
  }
  removeItem(key) {
    this.data.delete(key);
  }
}

const localStorage = new MemoryStorage();
const sessionStorage = new MemoryStorage();
const context = {
  console,
  crypto: webcrypto,
  TextEncoder,
  Uint8Array,
  atob,
  btoa,
  localStorage,
  sessionStorage,
  location: {
    href: "https://mike123922.github.io/helix-research-copilot/index.html",
    replace() {},
  },
};
context.globalThis = context;
context.window = context;

vm.runInNewContext(
  fs.readFileSync(path.join(root, "auth.js"), "utf8"),
  context,
  { filename: "auth.js" },
);
const auth = context.HelixAuth;

const checks = [];
function check(name, passed, detail) {
  checks.push({ name, passed: Boolean(passed), detail });
}

const registered = await auth.registerAccount({
  username: "teacher",
  email: "teacher@example.com",
  password: "Helix2026",
});
check("register", registered.username === "teacher", registered.email);

const rawAccounts = localStorage.getItem(auth.accountsKey);
check(
  "password_is_not_stored_plaintext",
  !rawAccounts.includes("Helix2026") && !/"password"\s*:/.test(rawAccounts),
  "storage contains salted PBKDF2 hash only",
);

let duplicateBlocked = false;
try {
  await auth.registerAccount({
    username: "TEACHER",
    email: "other@example.com",
    password: "Another123",
  });
} catch {
  duplicateBlocked = true;
}
check("duplicate_account_blocked", duplicateBlocked, "case-insensitive username");

let wrongPasswordBlocked = false;
try {
  await auth.authenticate("teacher", "Wrong1234");
} catch {
  wrongPasswordBlocked = true;
}
check("wrong_password_blocked", wrongPasswordBlocked, "generic error");

const loggedIn = await auth.authenticate("teacher@example.com", "Helix2026");
check("login_with_email", loggedIn.username === "teacher", loggedIn.email);

auth.setSession(loggedIn);
check(
  "session_restores_user",
  auth.getCurrentUser()?.username === "teacher",
  auth.getCurrentUser()?.id,
);

auth.logout();
check("logout_clears_session", auth.getCurrentUser() === null, "session removed");

const report = {
  generated_at: new Date().toISOString(),
  algorithm: "PBKDF2-SHA256",
  storage: "browser localStorage/sessionStorage demo",
  checks,
  summary: {
    total: checks.length,
    passed: checks.filter((item) => item.passed).length,
    failed: checks.filter((item) => !item.passed).length,
  },
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify(report.summary));
if (report.summary.failed) process.exit(1);
