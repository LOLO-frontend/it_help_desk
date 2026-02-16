import { formatDate, escapeHtml } from "../shared/utils.js";
import { createPasswordRecord, validatePasswordStrength, validateUsername } from "../shared/security.js";

export function createAdminModule({ state, can, onPersistUsers, onSelfRoleChanged }) {
  const createUserForm = document.getElementById("createUserForm");
  const userTableContainer = document.getElementById("userTableContainer");
  const userError = document.getElementById("userError");

  function init() {
    createUserForm.addEventListener("submit", createUser);
  }

  async function createUser(event) {
    event.preventDefault();
    userError.classList.add("hidden");
    if (!can("manageUsers")) return;

    const username = document.getElementById("newUsername").value.trim();
    const password = document.getElementById("newPassword").value;
    const role = document.getElementById("newRole").value;

    if (!validateUsername(username)) {
      userError.textContent = "Username must be 3-32 chars: letters, numbers, _, ., -";
      userError.classList.remove("hidden");
      return;
    }

    if (!validatePasswordStrength(password)) {
      userError.textContent = "Password must be 10+ chars with upper, lower, number, and symbol.";
      userError.classList.remove("hidden");
      return;
    }

    if (!["requester", "technician", "admin"].includes(role)) {
      userError.textContent = "Invalid role.";
      userError.classList.remove("hidden");
      return;
    }
    if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      userError.textContent = "Username already exists.";
      userError.classList.remove("hidden");
      return;
    }

    const rec = await createPasswordRecord(password);
    state.users.push({
      id: crypto.randomUUID(),
      username,
      passwordHash: rec.passwordHash,
      salt: rec.salt,
      passwordVersion: rec.passwordVersion,
      role,
      createdAt: new Date().toISOString(),
    });
    onPersistUsers();
    createUserForm.reset();
    renderUserTable();
  }

  function deleteUser(userId) {
    if (!can("manageUsers")) return;
    const target = state.users.find((u) => u.id === userId);
    if (!target || target.id === state.session.id) return;
    state.users = state.users.filter((u) => u.id !== userId);
    onPersistUsers();
    renderUserTable();
  }

  function updateUserRole(userId, role) {
    if (!can("manageUsers")) return;
    if (!["requester", "technician", "admin"].includes(role)) return;
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    target.role = role;
    onPersistUsers();
    if (target.id === state.session.id) {
      state.session.role = role;
      onSelfRoleChanged();
      return;
    }
    renderUserTable();
  }

  function renderUserTable() {
    if (!can("manageUsers")) {
      userTableContainer.innerHTML = `<p class="empty">Not authorized.</p>`;
      return;
    }
    const rows = state.users
      .map((u) => {
        const isSelf = u.id === state.session.id;
        return `
          <tr>
            <td>${escapeHtml(u.username)} ${isSelf ? "<small>(you)</small>" : ""}</td>
            <td>
              <select onchange="window.AdminActions.updateUserRole('${u.id}', this.value)" ${isSelf ? "disabled" : ""}>
                <option value="requester" ${u.role === "requester" ? "selected" : ""}>requester</option>
                <option value="technician" ${u.role === "technician" ? "selected" : ""}>technician</option>
                <option value="admin" ${u.role === "admin" ? "selected" : ""}>admin</option>
              </select>
            </td>
            <td>${formatDate(u.createdAt)}</td>
            <td><button class="btn-light" onclick="window.AdminActions.deleteUser('${u.id}')" ${isSelf ? "disabled" : ""}>Delete</button></td>
          </tr>
        `;
      })
      .join("");

    userTableContainer.innerHTML = `
      <table>
        <thead>
          <tr><th>Username</th><th>Role</th><th>Created</th><th>Actions</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  return { init, renderUserTable, actions: { deleteUser, updateUserRole } };
}
