(function (global) {
  "use strict";

  const ACCOUNTS_KEY = "helix_accounts_v1";
  const SESSION_KEY = "helix_session_v1";
  const PBKDF2_ITERATIONS = 120000;
  const encoder = new TextEncoder();
  let cloudbaseAuth = null;
  let pendingVerifyOtp = null;

  function cloudConfig() {
    return global.HELIX_CLOUDBASE_CONFIG || {};
  }

  function cloudEnabled() {
    return Boolean(cloudConfig().envId && global.cloudbase);
  }

  function getCloudAuth() {
    if (!cloudEnabled()) return null;
    if (!cloudbaseAuth) {
      const config = cloudConfig();
      const app = global.cloudbase.init({
        env: config.envId,
        region: config.region || "ap-shanghai",
        persistence: "local",
      });
      cloudbaseAuth = app.auth({ persistence: "local" });
    }
    return cloudbaseAuth;
  }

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

  function publicAccount(account) {
    return {
      id: account.id,
      username: account.username,
      email: account.email,
      createdAt: account.createdAt,
      cloud: Boolean(account.cloud),
    };
  }

  async function registerLocal({ username, email, password }) {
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

  function cloudErrorMessage(error, fallback) {
    const text = String(error?.message || error?.msg || error || "").toLowerCase();
    if (/already|exist|registered|重复|已存在|已注册/.test(text)) {
      return "该邮箱或账号已注册，请直接登录。";
    }
    if (/password|密码/.test(text)) return "密码不符合要求或输入错误。";
    if (/code|otp|验证码/.test(text)) return "验证码无效或已过期，请重新获取。";
    if (/captcha|验证/.test(text)) return "需要完成安全验证，请刷新页面后重试。";
    return fallback;
  }

  function normalizeCloudUser(user, auth) {
    const source = user || auth?.currentUser;
    if (!source) return null;
    const metadata = source.user_metadata || {};
    const email = source.email || metadata.email || "";
    return publicAccount({
      id: source.id || source.uid || metadata.uid || email,
      username:
        metadata.name ||
        metadata.username ||
        metadata.nickName ||
        (email ? email.split("@")[0] : "云用户"),
      email,
      createdAt: source.created_at || source.createdAt || new Date().toISOString(),
      cloud: true,
    });
  }

  async function registerCloud({ username, email, password }) {
    const { cleanUsername, cleanEmail } = validateRegistration({
      username,
      email,
      password,
    });
    const auth = getCloudAuth();
    const result = await auth.signUp({
      email: cleanEmail,
      password,
      name: cleanUsername,
    });
    if (result.error) {
      throw new Error(
        cloudErrorMessage(result.error, "注册失败，请稍后重试或直接登录。"),
      );
    }
    if (result.data?.session && result.data?.user) {
      return normalizeCloudUser(result.data.user, auth);
    }
    if (typeof result.data?.verifyOtp === "function") {
      pendingVerifyOtp = result.data.verifyOtp;
      return {
        requiresVerification: true,
        email: cleanEmail,
        username: cleanUsername,
        cloud: true,
      };
    }
    return {
      requiresVerification: true,
      email: cleanEmail,
      username: cleanUsername,
      cloud: true,
    };
  }

  async function registerAccount(params) {
    if (!cloudEnabled()) return registerLocal(params);
    return registerCloud(params);
  }

  async function verifyRegistration(code) {
    if (!cloudEnabled()) throw new Error("当前为本地演示模式，无需邮箱验证码。");
    if (!pendingVerifyOtp) throw new Error("请先提交注册信息获取验证码。");
    const token = String(code || "").trim();
    if (!/^\d{4,8}$/.test(token)) throw new Error("请输入邮箱收到的数字验证码。");
    const result = await pendingVerifyOtp({ token });
    if (result.error) {
      throw new Error(
        cloudErrorMessage(result.error, "验证失败，请检查验证码后重试。"),
      );
    }
    pendingVerifyOtp = null;
    const auth = getCloudAuth();
    const user = normalizeCloudUser(result.data?.user, auth);
    if (!user) throw new Error("验证成功，但未能读取用户信息，请直接登录。");
    return user;
  }

  async function authenticateLocal(identifier, password) {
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

  async function authenticateCloud(identifier, password) {
    const query = String(identifier || "").trim().toLowerCase();
    const auth = getCloudAuth();
    const credentials = query.includes("@")
      ? { email: query, password }
      : { username: query, password };
    const result = await auth.signInWithPassword(credentials);
    if (result.error) {
      throw new Error(
        cloudErrorMessage(result.error, "登录失败，请检查账号和密码。"),
      );
    }
    const user = normalizeCloudUser(result.data?.user, auth);
    if (!user) throw new Error("登录成功，但未能读取用户信息，请重试。");
    return user;
  }

  async function authenticate(identifier, password) {
    if (!cloudEnabled()) return authenticateLocal(identifier, password);
    return authenticateCloud(identifier, password);
  }

  async function setSession(user) {
    const session = {
      userId: user.id,
      username: user.username,
      email: user.email,
      cloud: Boolean(user.cloud),
      loginAt: new Date().toISOString(),
    };
    global.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async function getCurrentUser() {
    if (cloudEnabled()) {
      const auth = getCloudAuth();
      try {
        const sessionResult = await auth.getSession();
        if (sessionResult?.error || !sessionResult?.data?.session) return null;
        let user = sessionResult.data.session.user;
        if (!user) {
          const userResult = await auth.getCurrentUser();
          if (userResult?.error) return null;
          user = userResult?.data?.user;
        }
        return normalizeCloudUser(user, auth);
      } catch {
        return null;
      }
    }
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

  async function logout() {
    if (cloudEnabled()) {
      try {
        await getCloudAuth().signOut();
      } catch {
        // 即使网络退出失败，也清除本地界面会话并回到登录页。
      }
    }
    global.sessionStorage.removeItem(SESSION_KEY);
  }

  function redirectToLogin() {
    if (!global.location) return;
    const target = new URL("login.html", global.location.href);
    global.location.replace(target.href);
  }

  async function requireAuth() {
    const user = await getCurrentUser();
    if (!user) redirectToLogin();
    return user;
  }

  global.HelixAuth = {
    accountsKey: ACCOUNTS_KEY,
    sessionKey: SESSION_KEY,
    authMode: () => (cloudEnabled() ? "cloudbase" : "local"),
    registerAccount,
    verifyRegistration,
    authenticate,
    setSession,
    getCurrentUser,
    logout,
    requireAuth,
    redirectToLogin,
  };
})(typeof window !== "undefined" ? window : globalThis);
