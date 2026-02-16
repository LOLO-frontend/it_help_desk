import { clearSession, loadSession, loadUsers, saveSession, saveUsers } from "../shared/storage.js";
import {
  createPasswordRecord,
  createSession,
  isLoginLocked,
  isSessionValid,
  loginGuardState,
  migrateUsersToHashed,
  registerLoginFailure,
  resetLoginGuard,
  validatePasswordStrength,
  validateUsername,
  verifyPassword,
} from "../shared/security.js";
import { initThemeToggle } from "../shared/theme.js";

initThemeToggle();

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const authError = document.getElementById("authError");

let users = await migrateUsersToHashed(loadUsers());

const existingSession = loadSession();
if (existingSession && isSessionValid(existingSession)) {
  window.location.href = "index.html";
}
if (existingSession && !isSessionValid(existingSession)) {
  clearSession();
}

if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authError.classList.add("hidden");

    const username = document.getElementById("loginUsername").value.trim();
    const password = document.getElementById("loginPassword").value;
    const key = username.toLowerCase();
    users = await migrateUsersToHashed(loadUsers());
    const user = users.find((u) => u.username.toLowerCase() === key);

    if (isLoginLocked(username)) {
      const remaining = Math.max(1, Math.ceil((loginGuardState(username).lockUntil - Date.now()) / 1000));
      authError.textContent = `Too many attempts. Try again in ${remaining}s.`;
      authError.classList.remove("hidden");
      return;
    }

    const result = user ? await verifyPassword(user, password) : { ok: false, needsUpgrade: false };

    if (!result.ok) {
      registerLoginFailure(username);
      authError.textContent = "Invalid username or password.";
      authError.classList.remove("hidden");
      return;
    }

    resetLoginGuard(username);

    if (result.needsUpgrade) {
      const rec = await createPasswordRecord(password);
      user.passwordHash = rec.passwordHash;
      user.salt = rec.salt;
      user.passwordVersion = rec.passwordVersion;
      delete user.password;
      saveUsers(users);
    }

    saveSession(createSession(user));
    window.location.href = "index.html";
  });
}

if (signupForm) {
  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authError.classList.add("hidden");

    const username = document.getElementById("signupUsername").value.trim();
    const password = document.getElementById("signupPassword").value;
    if (!validateUsername(username)) {
      authError.textContent = "Username must be 3-32 chars: letters, numbers, _, ., -";
      authError.classList.remove("hidden");
      return;
    }

    if (!validatePasswordStrength(password)) {
      authError.textContent = "Password must be 10+ chars with upper, lower, number, and symbol.";
      authError.classList.remove("hidden");
      return;
    }

    users = await migrateUsersToHashed(loadUsers());
    if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      authError.textContent = "Username already exists.";
      authError.classList.remove("hidden");
      return;
    }

    const rec = await createPasswordRecord(password);
    users.push({
      id: crypto.randomUUID(),
      username,
      passwordHash: rec.passwordHash,
      salt: rec.salt,
      passwordVersion: rec.passwordVersion,
      role: "requester",
      createdAt: new Date().toISOString(),
    });
    saveUsers(users);
    window.location.href = "login.html";
  });
}
