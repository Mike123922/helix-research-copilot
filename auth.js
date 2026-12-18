(function (global) {
  "use strict";

  const ACCOUNTS_KEY = "helix_accounts_v1";
  const SESSION_KEY = "helix_session_v1";
  const PBKDF2_ITERATIONS = 120000;
  const encoder = new TextEncoder();

  function bytesToBase64(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function readAccounts() {
    try {
      const parsed = JSON.parse(global.localStorage.getItem(ACCOUNTS_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeAccounts(accounts) {
    global.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }

  function randomId() {
    if (global.crypto?.randomUUID) return global.crypto.randomUUID();
    return `user-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  async function derivePassword(password, saltBase64) {
    const key = await global.crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await global.crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: base64ToBytes(saltBase64),
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      key,
      256,
    );
    return bytesToBase64(new Uint8Array(bits));
  }

  function equalStrings(left, right) {
    if (left.length !== right.length) return false;
    let difference = 0;
    for (let index = 0; index < left.length; index += 1) {
      difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
    }
    return difference === 0;
  }

  function validateRegistration({ username, email, password }) {
    const cleanUsername = String(username || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!/^[\u4e00-\u9fa5A-Za-z0-9_-]{3,20}$/.test(cleanUsername)) {
      throw new Error("用户名需为 3–20 位中文、字母、数字、下划线或短横线。");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("请输入有效的邮箱地址。");
    }
    if (String(password || "").length < 8) {
      throw new Error("密码至少需要 8 位。");
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      throw new Error("密码必须同时包含字母和数字。");
    }
    return { cleanUsername, cleanEmail };
  }

  async function registerAccount({ username, email, password }) {
    const { cleanUsername, cleanEmail } = validateRegistration({
      username,
      email,
      password,
    });
    const accounts = readAccounts();
    if (
      accounts.some(
        (account) =>
          account.username.toLowerCase() === cleanUsername.toLowerCase(),
      )
    ) {
      throw new Error("该用户名已被注册。");
    }
    if (accounts.some((account) => account.email === cleanEmail)) {
      throw new Error("该邮箱已被注册。");
    }

    const saltBytes = new Uint8Array(16);
    global.crypto.getRandomValues(saltBytes);
    const salt = bytesToBase64(saltBytes);
    const passwordHash = await derivePassword(password, salt);
    const account = {
      id: randomId(),
      username: cleanUsername,
      email: cleanEmail,
      salt,
      passwordHash,
      iterations: PBKDF2_ITERATIONS,
      createdAt: new Date().toISOString(),
    };
    accounts.push(account);
    writeAccounts(accounts);
    return publicAccount(account);
  }

  function publicAccount(account) {
    return {
      id: account.id,
      username: account.username,
      email: account.email,
      createdAt: account.createdAt,
    };
  }

  async function authenticate(identifier, password) {
    const query = String(identifier || "").trim().toLowerCase();
    const account = readAccounts().find(
      (item) =>
        item.username.toLowerCase() === query || item.email === query,
    );
    if (!account) throw new Error("账号或密码错误。");
    const candidateHash = await derivePassword(String(password || ""), account.salt);
    if (!equalStrings(candidateHash, account.passwordHash)) {
      throw new Error("账号或密码错误。");
    }
    return publicAccount(account);
  }

  function setSession(user) {
    const session = {
      userId: user.id,
      username: user.username,
      email: user.email,
      loginAt: new Date().toISOString(),
    };
    global.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function getCurrentUser() {
    try {
      const session = JSON.parse(
        global.sessionStorage.getItem(SESSION_KEY) || "null",
      );
      if (!session?.userId) return null;
      const account = readAccounts().find((item) => item.id === session.userId);
      return account ? publicAccount(account) : null;
    } catch {
      return null;
    }
  }

  function logout() {
    global.sessionStorage.removeItem(SESSION_KEY);
  }

  function redirectToLogin() {
    if (!global.location) return;
    const target = new URL("login.html", global.location.href);
    global.location.replace(target.href);
  }

  function requireAuth() {
    const user = getCurrentUser();
    if (!user) redirectToLogin();
    return user;
  }

  global.HelixAuth = {
    accountsKey: ACCOUNTS_KEY,
    sessionKey: SESSION_KEY,
    registerAccount,
    authenticate,
    setSession,
    getCurrentUser,
    logout,
    requireAuth,
    redirectToLogin,
  };
})(typeof window !== "undefined" ? window : globalThis);
