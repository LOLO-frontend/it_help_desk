import { createAdminModule } from "./admin.js";
import { createTicketsModule } from "./tickets.js";
import { can } from "../shared/rbac.js";
import { clearSession, loadSession, loadTickets, loadUsers, saveSession, saveTickets, saveUsers } from "../shared/storage.js";
import { isSessionValid, migrateUsersToHashed, touchSession } from "../shared/security.js";
import { initThemeToggle } from "../shared/theme.js";

const state = {
  tickets: loadTickets(),
  users: loadUsers(),
  session: loadSession(),
};

const appShell = document.getElementById("appShell");
const logoutBtn = document.getElementById("logoutBtn");
const sessionInfo = document.getElementById("sessionInfo");
const viewTicketsBtn = document.getElementById("viewTicketsBtn");
const viewAdminBtn = document.getElementById("viewAdminBtn");
const ticketPage = document.getElementById("ticketPage");
const adminPage = document.getElementById("adminPage");

function hasPermission(permission) {
  return can(state.session?.role || "requester", permission);
}

const ticketsModule = createTicketsModule({
  state,
  can: hasPermission,
  onPersist: () => saveTickets(state.tickets),
});

const adminModule = createAdminModule({
  state,
  can: hasPermission,
  onPersistUsers: () => saveUsers(state.users),
  onSelfRoleChanged: () => {
    saveSession(state.session);
    initAuthenticatedView();
  },
});

function switchPage(page) {
  const allowAdmin = hasPermission("viewAdmin");
  const showAdmin = page === "admin" && allowAdmin;
  ticketPage.classList.toggle("hidden", showAdmin);
  adminPage.classList.toggle("hidden", !showAdmin);
  if (showAdmin) adminModule.renderUserTable();
}

function onLogout() {
  state.session = null;
  clearSession();
  window.location.href = "login.html";
}

function initAuthenticatedView() {
  appShell.classList.remove("hidden");
  sessionInfo.textContent = `${state.session.username} (${state.session.role})`;
  viewAdminBtn.classList.toggle("hidden", !hasPermission("viewAdmin"));
  ticketsModule.applyRoleVisibility();
  ticketsModule.render();
  switchPage("tickets");
}

function setupEvents() {
  logoutBtn.addEventListener("click", onLogout);
  viewTicketsBtn.addEventListener("click", () => switchPage("tickets"));
  viewAdminBtn.addEventListener("click", () => switchPage("admin"));

  const activityEvents = ["click", "keydown", "pointerdown", "input"];
  let lastTouched = 0;
  const onActivity = () => {
    const now = Date.now();
    if (now - lastTouched < 15000) return;
    lastTouched = now;
    if (!state.session) return;
    state.session.lastActivityAt = now;
    saveSession(state.session);
    touchSession();
  };
  activityEvents.forEach((evt) => document.addEventListener(evt, onActivity, { passive: true }));

  window.setInterval(() => {
    if (!state.session || !isSessionValid(state.session)) {
      onLogout();
    }
  }, 30000);
}

function exposeActions() {
  window.TicketActions = ticketsModule.actions;
  window.AdminActions = adminModule.actions;
}

async function init() {
  initThemeToggle();
  state.users = await migrateUsersToHashed(state.users);
  saveUsers(state.users);

  const sessionUserExists = state.session && state.users.some((u) => u.id === state.session.id);
  if (!sessionUserExists || !isSessionValid(state.session)) {
    clearSession();
    window.location.href = "login.html";
    return;
  }
  ticketsModule.init();
  adminModule.init();
  setupEvents();
  exposeActions();
  initAuthenticatedView();
}

init();
