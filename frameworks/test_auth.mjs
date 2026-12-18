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

check("local_auth_mode", auth.authMode() === "local", auth.authMode());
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

await auth.setSession(loggedIn);
check(
  "session_restores_user",
  (await auth.getCurrentUser())?.username === "teacher",
  (await auth.getCurrentUser())?.id,
);

await auth.logout();
check("logout_clears_session", (await auth.getCurrentUser()) === null, "session removed");

const cloudCalls = { signedOut: false };
const cloudUser = {
  id: "cloud-teacher-1",
  email: "cloudteacher@example.com",
  created_at: "2026-12-18T00:00:00.000Z",
  user_metadata: { name: "cloudteacher" },
};
const cloudAuth = {
  currentUser: cloudUser,
  async signUp(params) {
    cloudCalls.signUp = params;
    return { data: { user: cloudUser, session: { user: cloudUser } }, error: null };
  },
  async signInWithPassword(params) {
    cloudCalls.signIn = params;
    return { data: { user: cloudUser, session: { user: cloudUser } }, error: null };
  },
  async getSession() {
    return { data: { session: { user: cloudUser } }, error: null };
  },
  async getCurrentUser() {
    return { data: { user: cloudUser }, error: null };
  },
  async signOut() {
    cloudCalls.signedOut = true;
    return { data: {}, error: null };
  },
};
const cloudContext = {
  console,
  crypto: webcrypto,
  TextEncoder,
  Uint8Array,
  atob,
  btoa,
  localStorage: new MemoryStorage(),
  sessionStorage: new MemoryStorage(),
  location: { href: "https://example.test/login.html", replace() {} },
  HELIX_CLOUDBASE_CONFIG: { envId: "test-env-id", region: "ap-shanghai" },
  cloudbase: {
    init(config) {
      cloudCalls.init = config;
      return {
        auth(options) {
          cloudCalls.authOptions = options;
          return cloudAuth;
        },
      };
    },
  },
};
cloudContext.globalThis = cloudContext;
cloudContext.window = cloudContext;
vm.runInNewContext(
  fs.readFileSync(path.join(root, "auth.js"), "utf8"),
  cloudContext,
  { filename: "auth.js" },
);
const cloudAuthApi = cloudContext.HelixAuth;
check(
  "cloudbase_mode_enabled",
  cloudAuthApi.authMode() === "cloudbase",
  cloudAuthApi.authMode(),
);
const cloudRegistered = await cloudAuthApi.registerAccount({
  username: "cloudteacher",
  email: "cloudteacher@example.com",
  password: "Helix2026",
});
check(
  "cloudbase_register",
  cloudRegistered.cloud === true &&
    cloudCalls.init?.env === "test-env-id" &&
    cloudCalls.signUp?.email === "cloudteacher@example.com" &&
    cloudCalls.signUp?.name === "cloudteacher",
  JSON.stringify({
    env: cloudCalls.init?.env,
    email: cloudCalls.signUp?.email,
    name: cloudCalls.signUp?.name,
  }),
);
const cloudLoggedIn = await cloudAuthApi.authenticate(
  "cloudteacher@example.com",
  "Helix2026",
);
check(
  "cloudbase_login",
  cloudLoggedIn.cloud === true &&
    cloudCalls.signIn?.email === "cloudteacher@example.com" &&
    cloudCalls.signIn?.password === "Helix2026",
  cloudCalls.signIn?.email,
);
await cloudAuthApi.setSession(cloudLoggedIn);
check(
  "cloudbase_session_restore",
  (await cloudAuthApi.getCurrentUser())?.username === "cloudteacher",
  "persisted CloudBase session restored",
);
await cloudAuthApi.logout();
check("cloudbase_logout", cloudCalls.signedOut === true, "signOut called");

const report = {
  generated_at: new Date().toISOString(),
  algorithm: "PBKDF2-SHA256",
  storage: "localStorage demo fallback + CloudBase cross-device adapter",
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
