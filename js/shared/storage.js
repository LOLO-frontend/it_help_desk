import { DEFAULT_USERS, SESSION_KEY, STORAGE_KEY, USERS_KEY } from "./constants.js";

export function loadTickets() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    return raw.map((ticket) => ({
      ...ticket,
      assignedTo: ticket.assignedTo || "",
      dueAt: ticket.dueAt || "",
      notes: Array.isArray(ticket.notes) ? ticket.notes : [],
      createdBy: ticket.createdBy || "legacy",
    }));
  } catch {
    return [];
  }
}

export function saveTickets(tickets) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
}

export function loadUsers() {
  try {
    const raw = JSON.parse(localStorage.getItem(USERS_KEY));
    if (Array.isArray(raw) && raw.length > 0) return raw;
  } catch {
    // no-op
  }
  const seeded = DEFAULT_USERS.map((u) => ({
    id: crypto.randomUUID(),
    username: u.username,
    salt: u.salt,
    passwordHash: u.passwordHash,
    passwordVersion: u.passwordVersion,
    role: u.role,
    createdAt: new Date().toISOString(),
  }));
  localStorage.setItem(USERS_KEY, JSON.stringify(seeded));
  return seeded;
}

export function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}
