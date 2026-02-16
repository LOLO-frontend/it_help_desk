import { SESSION_KEY, USERS_KEY } from "./constants.js";

const LOGIN_GUARD_KEY = "itHelpDeskLoginGuard";
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const SESSION_IDLE_MS = 30 * 60 * 1000;
const PBKDF2_ITERATIONS = 120000;
const PBKDF2_HASH = "SHA-256";
const PBKDF2_KEYLEN = 256;

export function validateUsername(username) {
  return /^[a-zA-Z0-9_.-]{3,32}$/.test(username);
}

export function validatePasswordStrength(password) {
  if (typeof password !== "string" || password.length < 10) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  return hasUpper && hasLower && hasDigit && hasSymbol;
}

export async function createPasswordRecord(password) {
  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  return {
    salt,
    passwordHash,
    passwordVersion: 1,
  };
}

export async function verifyPassword(user, password) {
  if (user.passwordHash && user.salt) {
    const computed = await hashPassword(password, user.salt);
    return {
      ok: computed === user.passwordHash,
      needsUpgrade: false,
    };
  }

  if (user.password && password === user.password) {
    return {
      ok: true,
      needsUpgrade: true,
    };
  }

  return {
    ok: false,
    needsUpgrade: false,
  };
}

export async function migrateUsersToHashed(users) {
  let changed = false;
  const next = [];

  for (const user of users) {
    if (user.passwordHash && user.salt) {
      next.push(user);
      continue;
    }

    if (user.password) {
      const rec = await createPasswordRecord(user.password);
      next.push({
        ...user,
        ...rec,
        password: undefined,
      });
      changed = true;
      continue;
    }

    next.push(user);
  }

  if (changed) {
    localStorage.setItem(USERS_KEY, JSON.stringify(next));
  }

  return next;
}

export function createSession(user) {
  const now = Date.now();
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: now,
    lastActivityAt: now,
  };
}

export function isSessionValid(session) {
  if (!session || !session.id || !session.createdAt || !session.lastActivityAt) return false;
  const now = Date.now();
  if (now - Number(session.createdAt) > SESSION_MAX_AGE_MS) return false;
  if (now - Number(session.lastActivityAt) > SESSION_IDLE_MS) return false;
  return true;
}

export function touchSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (!session) return;
    session.lastActivityAt = Date.now();
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // no-op
  }
}

export function loginGuardState(username) {
  const key = normalizeKey(username);
  const state = loadGuard();
  return state[key] || { fails: 0, lockUntil: 0 };
}

export function isLoginLocked(username) {
  const entry = loginGuardState(username);
  return Date.now() < Number(entry.lockUntil || 0);
}

export function registerLoginFailure(username) {
  const key = normalizeKey(username);
  const state = loadGuard();
  const prev = state[key] || { fails: 0, lockUntil: 0 };
  const fails = Number(prev.fails || 0) + 1;
  let lockMs = 0;
  if (fails >= 5) lockMs = 15 * 60 * 1000;
  else if (fails >= 3) lockMs = 2 * 60 * 1000;

  state[key] = {
    fails,
    lockUntil: lockMs ? Date.now() + lockMs : 0,
  };
  saveGuard(state);
}

export function resetLoginGuard(username) {
  const key = normalizeKey(username);
  const state = loadGuard();
  delete state[key];
  saveGuard(state);
}

function normalizeKey(username) {
  return String(username || "").trim().toLowerCase() || "_";
}

function loadGuard() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOGIN_GUARD_KEY));
    if (raw && typeof raw === "object") return raw;
    return {};
  } catch {
    return {};
  }
}

function saveGuard(state) {
  localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(state));
}

function generateSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function hashPassword(password, salt) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: PBKDF2_HASH,
      salt: new TextEncoder().encode(salt),
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    PBKDF2_KEYLEN,
  );
  return bytesToHex(new Uint8Array(derived));
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
