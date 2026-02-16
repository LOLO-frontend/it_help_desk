import {
  csvCell,
  escapeAttr,
  escapeHtml,
  formatDate,
  indexMap,
  isoToDateTimeLocal,
  parseCsv,
  safeCell,
  safeDateIso,
} from "../shared/utils.js";

export function createTicketsModule({ state, can, onPersist }) {
  let currentPage = 1;
  let currentPageSize = 10;
  let panelTicketId = "";
  let chartDayFilter = "";
  const chartMeta = { status: [], priority: [], trend: [] };
  const chartTooltip = createChartTooltip();
  const selectedTicketIds = new Set();

  const refs = {
    form: document.getElementById("ticketForm"),
    metricsEl: document.getElementById("metrics"),
    statusChart: document.getElementById("statusChart"),
    priorityChart: document.getElementById("priorityChart"),
    trendChart: document.getElementById("trendChart"),
    chartFilterInfo: document.getElementById("chartFilterInfo"),
    chartFilterText: document.getElementById("chartFilterText"),
    clearChartFilterBtn: document.getElementById("clearChartFilterBtn"),
    ticketDetailPanel: document.getElementById("ticketDetailPanel"),
    ticketDetailContent: document.getElementById("ticketDetailContent"),
    closeTicketPanelBtn: document.getElementById("closeTicketPanelBtn"),
    container: document.getElementById("ticketContainer"),
    paginationEl: document.getElementById("pagination"),
    filterStatus: document.getElementById("filterStatus"),
    filterPriority: document.getElementById("filterPriority"),
    searchTickets: document.getElementById("searchTickets"),
    pageSizeEl: document.getElementById("pageSize"),
    sortByEl: document.getElementById("sortBy"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    importCsvInput: document.getElementById("importCsvInput"),
    bulkStatusEl: document.getElementById("bulkStatus"),
    bulkAssignEl: document.getElementById("bulkAssign"),
    applyBulkStatusBtn: document.getElementById("applyBulkStatusBtn"),
    applyBulkAssignBtn: document.getElementById("applyBulkAssignBtn"),
    bulkDeleteBtn: document.getElementById("bulkDeleteBtn"),
    editModal: document.getElementById("editModal"),
    editForm: document.getElementById("editForm"),
    cancelEditBtn: document.getElementById("cancelEditBtn"),
  };

  function init() {
    currentPageSize = Number(refs.pageSizeEl.value || 10);
    refs.form.addEventListener("submit", createTicket);
    refs.filterStatus.addEventListener("change", resetPageAndRender);
    refs.filterPriority.addEventListener("change", resetPageAndRender);
    refs.searchTickets.addEventListener("input", resetPageAndRender);
    refs.sortByEl.addEventListener("change", resetPageAndRender);
    refs.pageSizeEl.addEventListener("change", () => {
      currentPageSize = Number(refs.pageSizeEl.value);
      resetPageAndRender();
    });

    refs.exportCsvBtn.addEventListener("click", exportFilteredCsv);
    refs.importCsvInput.addEventListener("change", importCsv);
    refs.applyBulkStatusBtn.addEventListener("click", applyBulkStatus);
    refs.applyBulkAssignBtn.addEventListener("click", applyBulkAssign);
    refs.bulkDeleteBtn.addEventListener("click", applyBulkDelete);

    refs.editForm.addEventListener("submit", saveEditedTicket);
    refs.cancelEditBtn.addEventListener("click", closeEditModal);
    refs.closeTicketPanelBtn.addEventListener("click", closeTicketPanel);
    refs.clearChartFilterBtn.addEventListener("click", () => {
      chartDayFilter = "";
      resetPageAndRender();
    });
    refs.editModal.addEventListener("click", (event) => {
      if (event.target === refs.editModal) closeEditModal();
    });

    setupChartEvents();
  }

  function applyRoleVisibility() {
    refs.form.closest("section").classList.toggle("hidden", !can("createTicket"));
    refs.importCsvInput.disabled = !can("importCsv");
    refs.applyBulkStatusBtn.disabled = !can("bulkUpdate");
    refs.applyBulkAssignBtn.disabled = !can("bulkUpdate");
    refs.bulkDeleteBtn.disabled = !can("bulkDelete");
  }

  function resetPageAndRender() {
    currentPage = 1;
    render();
  }

  function createTicket(event) {
    event.preventDefault();
    if (!can("createTicket")) return;

    const now = new Date().toISOString();
    const dueInput = document.getElementById("dueAt").value;

    state.tickets.unshift({
      id: crypto.randomUUID(),
      requester: document.getElementById("requester").value.trim(),
      department: document.getElementById("department").value.trim(),
      category: document.getElementById("category").value,
      priority: document.getElementById("priority").value,
      title: document.getElementById("title").value.trim(),
      description: document.getElementById("description").value.trim(),
      assignedTo: document.getElementById("assignedTo").value.trim(),
      dueAt: dueInput ? new Date(dueInput).toISOString() : "",
      notes: [],
      status: "Open",
      createdBy: state.session.username,
      createdAt: now,
      updatedAt: now,
    });

    onPersist();
    refs.form.reset();
    resetPageAndRender();
  }

  function getTicketById(id) {
    return state.tickets.find((item) => item.id === id);
  }

  function isOverdue(ticket) {
    if (!ticket.dueAt || ticket.status === "Closed") return false;
    return Date.now() > new Date(ticket.dueAt).getTime();
  }

  function updateStatus(id, nextStatus) {
    if (!can("changeStatus")) return;
    const ticket = getTicketById(id);
    if (!ticket) return;
    ticket.status = nextStatus;
    ticket.updatedAt = new Date().toISOString();
    onPersist();
    render();
  }

  function assignTicket(id) {
    if (!can("assignTicket")) return;
    const input = document.getElementById(`assign-${id}`);
    const ticket = getTicketById(id);
    if (!input || !ticket) return;
    ticket.assignedTo = input.value.trim();
    ticket.updatedAt = new Date().toISOString();
    onPersist();
    render();
  }

  function addNote(id) {
    if (!can("addNote")) return;
    const input = document.getElementById(`note-${id}`);
    const ticket = getTicketById(id);
    if (!input || !ticket) return;
    const noteText = input.value.trim();
    if (!noteText) return;

    ticket.notes.unshift({
      text: noteText,
      by: state.session.username,
      at: new Date().toISOString(),
    });
    ticket.updatedAt = new Date().toISOString();
    onPersist();
    render();
  }

  function deleteTicket(id) {
    if (!can("deleteTicket")) return;
    state.tickets = state.tickets.filter((ticket) => ticket.id !== id);
    selectedTicketIds.delete(id);
    if (panelTicketId === id) {
      panelTicketId = "";
      closeTicketPanel();
    }
    onPersist();
    render();
  }

  function openTicketPanel(id) {
    panelTicketId = id;
    refs.ticketDetailPanel.classList.remove("hidden");
    renderTicketPanel();
  }

  function closeTicketPanel() {
    refs.ticketDetailPanel.classList.add("hidden");
  }

  function renderTicketPanel() {
    if (!panelTicketId) {
      refs.ticketDetailContent.innerHTML = `<p class="empty">Select a ticket to view details.</p>`;
      return;
    }
    const ticket = getTicketById(panelTicketId);
    if (!ticket) {
      refs.ticketDetailContent.innerHTML = `<p class="empty">Ticket no longer exists.</p>`;
      return;
    }

    const notes = ticket.notes.length
      ? `<ul class="ticket-notes-list">${ticket.notes
          .slice(0, 8)
          .map((n) => `<li>${escapeHtml(n.text)} <small>(${escapeHtml(n.by || "system")} - ${formatDate(n.at)})</small></li>`)
          .join("")}</ul>`
      : `<p class="ticket-notes-empty">No internal notes yet.</p>`;

    refs.ticketDetailContent.innerHTML = `
      <section class="ticket-detail-block">
        <h4>Issue</h4>
        <p><strong>${escapeHtml(ticket.title)}</strong></p>
        <p>${escapeHtml(ticket.description || "No description provided.")}</p>
      </section>
      <section class="ticket-detail-block">
        <h4>Core Info</h4>
        <div class="ticket-detail-grid">
          <div><strong>Status</strong><br /><span class="pill ${statusClass(ticket.status)}">${escapeHtml(ticket.status)}</span></div>
          <div><strong>Priority</strong><br /><span class="pill ${priorityClass(ticket.priority)}">${escapeHtml(ticket.priority)}</span></div>
          <div><strong>Requester</strong><br />${escapeHtml(ticket.requester)}</div>
          <div><strong>Department</strong><br />${escapeHtml(ticket.department)}</div>
          <div><strong>Category</strong><br />${escapeHtml(ticket.category)}</div>
          <div><strong>Assigned</strong><br />${escapeHtml(ticket.assignedTo || "Unassigned")}</div>
          <div><strong>Due</strong><br />${ticket.dueAt ? formatDate(ticket.dueAt) : "Not set"}</div>
          <div><strong>Created By</strong><br />${escapeHtml(ticket.createdBy || "system")}</div>
          <div><strong>Created</strong><br />${formatDate(ticket.createdAt)}</div>
          <div><strong>Updated</strong><br />${formatDate(ticket.updatedAt)}</div>
        </div>
      </section>
      <section class="ticket-detail-block">
        <h4>Internal Notes</h4>
        ${notes}
      </section>
    `;
  }

  function openEditModal(id) {
    if (!can("editTicket")) return;
    const ticket = getTicketById(id);
    if (!ticket) return;

    document.getElementById("editId").value = ticket.id;
    document.getElementById("editRequester").value = ticket.requester;
    document.getElementById("editDepartment").value = ticket.department;
    document.getElementById("editCategory").value = ticket.category;
    document.getElementById("editPriority").value = ticket.priority;
    document.getElementById("editStatus").value = ticket.status;
    document.getElementById("editAssignedTo").value = ticket.assignedTo;
    document.getElementById("editTitle").value = ticket.title;
    document.getElementById("editDescription").value = ticket.description;
    document.getElementById("editDueAt").value = isoToDateTimeLocal(ticket.dueAt);
    refs.editModal.classList.remove("hidden");
  }

  function closeEditModal() {
    refs.editModal.classList.add("hidden");
  }

  function saveEditedTicket(event) {
    event.preventDefault();
    if (!can("editTicket")) return;
    const ticket = getTicketById(document.getElementById("editId").value);
    if (!ticket) return;

    const dueInput = document.getElementById("editDueAt").value;
    ticket.requester = document.getElementById("editRequester").value.trim();
    ticket.department = document.getElementById("editDepartment").value.trim();
    ticket.category = document.getElementById("editCategory").value;
    ticket.priority = document.getElementById("editPriority").value;
    ticket.status = document.getElementById("editStatus").value;
    ticket.assignedTo = document.getElementById("editAssignedTo").value.trim();
    ticket.title = document.getElementById("editTitle").value.trim();
    ticket.description = document.getElementById("editDescription").value.trim();
    ticket.dueAt = dueInput ? new Date(dueInput).toISOString() : "";
    ticket.updatedAt = new Date().toISOString();

    onPersist();
    closeEditModal();
    render();
  }

  function filteredTickets() {
    const query = refs.searchTickets.value.trim().toLowerCase();
    return state.tickets.filter((ticket) => {
      const statusOk = refs.filterStatus.value === "All" || ticket.status === refs.filterStatus.value;
      const priorityOk = refs.filterPriority.value === "All" || ticket.priority === refs.filterPriority.value;
      const haystack = [
        ticket.title,
        ticket.requester,
        ticket.department,
        ticket.category,
        ticket.assignedTo,
        ticket.description,
        ticket.createdBy,
      ]
        .join(" ")
        .toLowerCase();
      const dayOk = !chartDayFilter || toDateKey(ticket.createdAt) === chartDayFilter;
      return statusOk && priorityOk && dayOk && (!query || haystack.includes(query));
    });
  }

  function sortTickets(items) {
    const arr = [...items];
    switch (refs.sortByEl.value) {
      case "created_asc":
        return arr.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      case "updated_desc":
        return arr.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      case "priority_desc":
        return arr.sort((a, b) => priorityRank(b.priority) - priorityRank(a.priority));
      case "due_asc":
        return arr.sort((a, b) => dueRank(a.dueAt) - dueRank(b.dueAt));
      case "created_desc":
      default:
        return arr.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
  }

  function priorityRank(priority) {
    if (priority === "High") return 3;
    if (priority === "Medium") return 2;
    return 1;
  }

  function dueRank(dueAt) {
    if (!dueAt) return Number.MAX_SAFE_INTEGER;
    return new Date(dueAt).getTime();
  }

  function sortedFilteredTickets() {
    return sortTickets(filteredTickets());
  }

  function pagedTickets(items) {
    const pages = Math.max(1, Math.ceil(items.length / currentPageSize));
    if (currentPage > pages) currentPage = pages;
    const start = (currentPage - 1) * currentPageSize;
    return { pages, data: items.slice(start, start + currentPageSize) };
  }

  function changePage(nextPage) {
    const visible = sortedFilteredTickets();
    const pages = Math.max(1, Math.ceil(visible.length / currentPageSize));
    currentPage = Math.max(1, Math.min(nextPage, pages));
    render();
  }

  function toggleSelectTicket(id, checked) {
    if (checked) selectedTicketIds.add(id);
    else selectedTicketIds.delete(id);
  }

  function toggleSelectAllVisible(checked) {
    const visible = pagedTickets(sortedFilteredTickets()).data;
    visible.forEach((ticket) => {
      if (checked) selectedTicketIds.add(ticket.id);
      else selectedTicketIds.delete(ticket.id);
    });
    render();
  }

  function applyBulkStatus() {
    if (!can("bulkUpdate")) return;
    const nextStatus = refs.bulkStatusEl.value;
    if (!nextStatus || selectedTicketIds.size === 0) return;
    const now = new Date().toISOString();
    state.tickets.forEach((ticket) => {
      if (selectedTicketIds.has(ticket.id)) {
        ticket.status = nextStatus;
        ticket.updatedAt = now;
      }
    });
    onPersist();
    render();
  }

  function applyBulkAssign() {
    if (!can("bulkUpdate")) return;
    const assignee = refs.bulkAssignEl.value.trim();
    if (!assignee || selectedTicketIds.size === 0) return;
    const now = new Date().toISOString();
    state.tickets.forEach((ticket) => {
      if (selectedTicketIds.has(ticket.id)) {
        ticket.assignedTo = assignee;
        ticket.updatedAt = now;
      }
    });
    onPersist();
    render();
  }

  function applyBulkDelete() {
    if (!can("bulkDelete") || selectedTicketIds.size === 0) return;
    state.tickets = state.tickets.filter((ticket) => !selectedTicketIds.has(ticket.id));
    selectedTicketIds.clear();
    onPersist();
    render();
  }

  function renderMetrics() {
    const c = {
      total: state.tickets.length,
      open: state.tickets.filter((t) => t.status === "Open").length,
      inProgress: state.tickets.filter((t) => t.status === "In Progress").length,
      closed: state.tickets.filter((t) => t.status === "Closed").length,
      high: state.tickets.filter((t) => t.priority === "High").length,
      overdue: state.tickets.filter(isOverdue).length,
    };
    refs.metricsEl.innerHTML = `
      <div class="metric"><div class="label">Total</div><div class="value">${c.total}</div></div>
      <div class="metric"><div class="label">Open</div><div class="value">${c.open}</div></div>
      <div class="metric"><div class="label">In Progress</div><div class="value">${c.inProgress}</div></div>
      <div class="metric"><div class="label">Closed</div><div class="value">${c.closed}</div></div>
      <div class="metric"><div class="label">High Priority</div><div class="value">${c.high}</div></div>
      <div class="metric"><div class="label">Overdue SLA</div><div class="value">${c.overdue}</div></div>
    `;
  }

  function renderCharts() {
    chartMeta.status = drawBarChart(
      refs.statusChart,
      ["Open", "In Progress", "Closed"],
      [
        state.tickets.filter((t) => t.status === "Open").length,
        state.tickets.filter((t) => t.status === "In Progress").length,
        state.tickets.filter((t) => t.status === "Closed").length,
      ],
      ["#be7c00", "#1464ff", "#168554"],
    );

    chartMeta.priority = drawBarChart(
      refs.priorityChart,
      ["Low", "Medium", "High"],
      [
        state.tickets.filter((t) => t.priority === "Low").length,
        state.tickets.filter((t) => t.priority === "Medium").length,
        state.tickets.filter((t) => t.priority === "High").length,
      ],
      ["#607d8b", "#31547c", "#c32525"],
    );

    const trend = last7DayCounts(state.tickets);
    chartMeta.trend = drawLineChart(
      refs.trendChart,
      trend.labels,
      trend.values,
      trend.keys,
      "#1464ff",
    );
    renderChartFilterInfo();
  }

  function last7DayCounts(tickets) {
    const labels = [];
    const keys = [];
    const values = [];
    const byDay = new Map();

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      byDay.set(key, 0);
      keys.push(key);
      labels.push(`${d.getMonth() + 1}/${d.getDate()}`);
    }

    tickets.forEach((ticket) => {
      const key = new Date(ticket.createdAt).toISOString().slice(0, 10);
      if (byDay.has(key)) {
        byDay.set(key, byDay.get(key) + 1);
      }
    });

    byDay.forEach((count) => values.push(count));
    return { labels, values, keys };
  }

  function setupCanvas(canvas) {
    if (!canvas) return null;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(320, canvas.clientWidth || 320);
    const height = Number(canvas.getAttribute("height") || 220);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function drawBarChart(canvas, labels, values, colors) {
    const c = setupCanvas(canvas);
    if (!c) return [];
    const { ctx, width, height } = c;
    const hitboxes = [];

    const maxVal = Math.max(1, ...values);
    const left = 36;
    const right = 10;
    const top = 12;
    const bottom = 28;
    const chartW = width - left - right;
    const chartH = height - top - bottom;
    const barW = chartW / labels.length;
    const axis = cssVar("--line", "rgba(60,70,90,0.3)");
    const text = cssVar("--muted", "#6b7280");

    ctx.strokeStyle = axis;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, height - bottom);
    ctx.lineTo(width - right, height - bottom);
    ctx.stroke();

    ctx.font = "12px Manrope, sans-serif";
    ctx.fillStyle = text;

    labels.forEach((label, i) => {
      const value = values[i];
      const h = (value / maxVal) * (chartH - 8);
      const x = left + i * barW + barW * 0.2;
      const y = height - bottom - h;
      const w = barW * 0.6;

      ctx.fillStyle = colors[i] || "#1464ff";
      ctx.fillRect(x, y, w, h);
      hitboxes.push({
        x,
        y,
        w,
        h: Math.max(6, h),
        label,
        value,
      });

      ctx.fillStyle = text;
      ctx.fillText(String(value), x + w * 0.2, y - 4);
      ctx.fillText(label, x, height - 8);
    });
    return hitboxes;
  }

  function drawLineChart(canvas, labels, values, keys, stroke) {
    const c = setupCanvas(canvas);
    if (!c) return [];
    const { ctx, width, height } = c;

    const left = 36;
    const right = 12;
    const top = 12;
    const bottom = 28;
    const chartW = width - left - right;
    const chartH = height - top - bottom;
    const maxVal = Math.max(1, ...values);
    const axis = cssVar("--line", "rgba(60,70,90,0.3)");
    const text = cssVar("--muted", "#6b7280");

    ctx.strokeStyle = axis;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, height - bottom);
    ctx.lineTo(width - right, height - bottom);
    ctx.stroke();

    const stepX = labels.length > 1 ? chartW / (labels.length - 1) : chartW;
    const points = values.map((v, i) => ({
      x: left + i * stepX,
      y: height - bottom - (v / maxVal) * (chartH - 8),
      value: v,
      label: labels[i],
    }));

    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    ctx.fillStyle = stroke;
    points.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = text;
    ctx.font = "12px Manrope, sans-serif";
    points.forEach((p) => {
      ctx.fillText(String(p.value), p.x - 4, p.y - 8);
      ctx.fillText(p.label, p.x - 12, height - 8);
    });
    return points.map((p, i) => ({
      x: p.x,
      y: p.y,
      r: 8,
      label: p.label,
      value: p.value,
      key: keys[i],
    }));
  }

  function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  function statusClass(status) {
    if (status === "Open") return "status-open";
    if (status === "In Progress") return "status-progress";
    return "status-closed";
  }

  function priorityClass(priority) {
    if (priority === "Low") return "priority-low";
    if (priority === "Medium") return "priority-medium";
    return "priority-high";
  }

  function renderNotes(ticket) {
    if (ticket.notes.length === 0) {
      return `<div class="ticket-notes-empty">No internal notes yet.</div>`;
    }
    return `
      <ul class="ticket-notes-list">
        ${ticket.notes
          .slice(0, 3)
          .map((note) => `<li>${escapeHtml(note.text)} <small>(${escapeHtml(note.by || "system")} - ${formatDate(note.at)})</small></li>`)
          .join("")}
      </ul>
    `;
  }

  function renderTickets() {
    const visible = sortedFilteredTickets();
    const { data, pages } = pagedTickets(visible);

    if (data.length === 0) {
      refs.container.innerHTML = `<p class="empty">No tickets match the current filters.</p>`;
      refs.paginationEl.innerHTML = "";
      return;
    }

    const allVisibleChecked = data.length > 0 && data.every((t) => selectedTicketIds.has(t.id));
    const rows = data
      .map((ticket) => {
        const overdue = isOverdue(ticket);
        const disabledActions = !can("changeStatus") ? "disabled" : "";
        const disabledEdit = !can("editTicket") ? "disabled" : "";
        const disabledDelete = !can("deleteTicket") ? "disabled" : "";
        const disabledAssign = !can("assignTicket") ? "disabled" : "";
        const disabledNote = !can("addNote") ? "disabled" : "";

        return `
          <tr class="${overdue ? "ticket-overdue" : ""}">
            <td><input type="checkbox" ${selectedTicketIds.has(ticket.id) ? "checked" : ""} onchange="window.TicketActions.toggleSelectTicket('${ticket.id}', this.checked)" /></td>
            <td><strong>${escapeHtml(ticket.title)}</strong><br /><small>${escapeHtml(ticket.description)}</small></td>
            <td>${escapeHtml(ticket.requester)}<br /><small>${escapeHtml(ticket.department)}</small></td>
            <td>${escapeHtml(ticket.category)}</td>
            <td><span class="pill ${priorityClass(ticket.priority)}">${escapeHtml(ticket.priority)}</span></td>
            <td><span class="pill ${statusClass(ticket.status)}">${escapeHtml(ticket.status)}</span> ${overdue ? `<span class="pill pill-overdue">Overdue</span>` : ""}</td>
            <td>${escapeHtml(ticket.assignedTo || "Unassigned")}</td>
            <td>${ticket.dueAt ? formatDate(ticket.dueAt) : "Not set"}</td>
            <td>${formatDate(ticket.createdAt)}</td>
            <td>${formatDate(ticket.updatedAt)}</td>
            <td>
              <div class="actions">
                <button class="btn-light" onclick="window.TicketActions.updateStatus('${ticket.id}', 'Open')" ${disabledActions}>Open</button>
                <button class="btn-light" onclick="window.TicketActions.updateStatus('${ticket.id}', 'In Progress')" ${disabledActions}>Progress</button>
                <button class="btn-light" onclick="window.TicketActions.updateStatus('${ticket.id}', 'Closed')" ${disabledActions}>Close</button>
                <button class="btn-light" onclick="window.TicketActions.openTicketPanel('${ticket.id}')">Details</button>
                <button class="btn-light" onclick="window.TicketActions.openEditModal('${ticket.id}')" ${disabledEdit}>Edit</button>
                <button class="btn-light" onclick="window.TicketActions.deleteTicket('${ticket.id}')" ${disabledDelete}>Delete</button>
              </div>
              <div class="inline-tools">
                <input id="assign-${ticket.id}" type="text" placeholder="Assign tech" value="${escapeAttr(ticket.assignedTo)}" ${disabledAssign} />
                <button class="btn-light" onclick="window.TicketActions.assignTicket('${ticket.id}')" ${disabledAssign}>Assign</button>
              </div>
              <div class="inline-tools">
                <input id="note-${ticket.id}" type="text" placeholder="Add internal note" ${disabledNote} />
                <button class="btn-light" onclick="window.TicketActions.addNote('${ticket.id}')" ${disabledNote}>Add Note</button>
              </div>
              ${renderNotes(ticket)}
            </td>
          </tr>
        `;
      })
      .join("");

    refs.container.innerHTML = `
      <table>
        <thead>
          <tr>
            <th><input type="checkbox" ${allVisibleChecked ? "checked" : ""} onchange="window.TicketActions.toggleSelectAllVisible(this.checked)" /></th>
            <th>Issue</th><th>Requester</th><th>Category</th><th>Priority</th><th>Status</th>
            <th>Assigned</th><th>Due</th><th>Created</th><th>Updated</th><th>Actions / Notes</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;

    refs.paginationEl.innerHTML = `
      <button type="button" class="btn-light" onclick="window.TicketActions.changePage(${currentPage - 1})" ${currentPage <= 1 ? "disabled" : ""}>Prev</button>
      <span class="page-meta">Page ${currentPage} of ${pages} (${visible.length} tickets, ${selectedTicketIds.size} selected)</span>
      <button type="button" class="btn-light" onclick="window.TicketActions.changePage(${currentPage + 1})" ${currentPage >= pages ? "disabled" : ""}>Next</button>
    `;
  }

  function render() {
    renderMetrics();
    renderCharts();
    renderTickets();
    renderTicketPanel();
  }

  function renderChartFilterInfo() {
    if (!chartDayFilter) {
      refs.chartFilterInfo.classList.add("hidden");
      refs.chartFilterText.textContent = "";
      return;
    }
    refs.chartFilterInfo.classList.remove("hidden");
    refs.chartFilterText.textContent = `Chart filter active: Created date ${chartDayFilter}`;
  }

  function setupChartEvents() {
    bindChartEvents(refs.statusChart, "status");
    bindChartEvents(refs.priorityChart, "priority");
    bindChartEvents(refs.trendChart, "trend");
  }

  function bindChartEvents(canvas, kind) {
    if (!canvas) return;

    canvas.addEventListener("mousemove", (event) => {
      const hit = hitTest(kind, event, canvas);
      canvas.style.cursor = hit ? "pointer" : "default";
      if (!hit) {
        hideTooltip();
        return;
      }
      showTooltip(event.clientX, event.clientY, `${hit.label}: ${hit.value}`);
    });

    canvas.addEventListener("mouseleave", () => {
      canvas.style.cursor = "default";
      hideTooltip();
    });

    canvas.addEventListener("click", (event) => {
      const hit = hitTest(kind, event, canvas);
      if (!hit) return;

      if (kind === "status") {
        refs.filterStatus.value = hit.label;
      } else if (kind === "priority") {
        refs.filterPriority.value = hit.label;
      } else if (kind === "trend") {
        chartDayFilter = hit.key || "";
      }
      resetPageAndRender();
    });
  }

  function hitTest(kind, event, canvas) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const items = chartMeta[kind] || [];

    if (kind === "trend") {
      return items.find((it) => {
        const dx = x - it.x;
        const dy = y - it.y;
        return dx * dx + dy * dy <= it.r * it.r;
      });
    }

    return items.find((it) => x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h);
  }

  function showTooltip(x, y, text) {
    chartTooltip.textContent = text;
    chartTooltip.classList.remove("hidden");
    chartTooltip.style.left = `${x + 12}px`;
    chartTooltip.style.top = `${y + 12}px`;
  }

  function hideTooltip() {
    chartTooltip.classList.add("hidden");
  }

  function createChartTooltip() {
    const el = document.createElement("div");
    el.className = "chart-tooltip hidden";
    document.body.appendChild(el);
    return el;
  }

  function toDateKey(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  }

  function exportFilteredCsv() {
    const headers = [
      "id",
      "title",
      "description",
      "requester",
      "department",
      "category",
      "priority",
      "status",
      "assignedTo",
      "dueAt",
      "createdBy",
      "createdAt",
      "updatedAt",
      "notesCount",
    ];
    const rows = sortedFilteredTickets().map((ticket) => [
      ticket.id,
      ticket.title,
      ticket.description,
      ticket.requester,
      ticket.department,
      ticket.category,
      ticket.priority,
      ticket.status,
      ticket.assignedTo,
      ticket.dueAt,
      ticket.createdBy,
      ticket.createdAt,
      ticket.updatedAt,
      String(ticket.notes.length),
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
    downloadCsv(csv, `tickets-export-${new Date().toISOString().slice(0, 10)}.csv`);
  }

  function importCsv(event) {
    if (!can("importCsv")) {
      refs.importCsvInput.value = "";
      return;
    }

    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCsv(String(reader.result || ""));
      if (rows.length < 2) return;
      const idx = indexMap(rows[0].map((h) => h.trim()));
      const now = new Date().toISOString();

      for (let i = 1; i < rows.length; i += 1) {
        const r = rows[i];
        const title = safeCell(r, idx.title);
        if (!title) continue;
        state.tickets.unshift({
          id: safeCell(r, idx.id) || crypto.randomUUID(),
          title,
          description: safeCell(r, idx.description),
          requester: safeCell(r, idx.requester) || "Unknown",
          department: safeCell(r, idx.department) || "Unknown",
          category: safeCell(r, idx.category) || "Other",
          priority: normalizePriority(safeCell(r, idx.priority)),
          status: normalizeStatus(safeCell(r, idx.status)),
          assignedTo: safeCell(r, idx.assignedTo),
          dueAt: safeDateIso(safeCell(r, idx.dueAt)),
          createdBy: safeCell(r, idx.createdBy) || state.session.username,
          notes: [],
          createdAt: safeDateIso(safeCell(r, idx.createdAt)) || now,
          updatedAt: safeDateIso(safeCell(r, idx.updatedAt)) || now,
        });
      }

      onPersist();
      refs.importCsvInput.value = "";
      resetPageAndRender();
    };
    reader.readAsText(file);
  }

  function normalizePriority(value) {
    if (value === "High" || value === "Medium" || value === "Low") return value;
    return "Low";
  }

  function normalizeStatus(value) {
    if (value === "Open" || value === "In Progress" || value === "Closed") return value;
    return "Open";
  }

  function downloadCsv(csv, filename) {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return {
    init,
    render,
    applyRoleVisibility,
    actions: {
      updateStatus,
      assignTicket,
      addNote,
      deleteTicket,
      openTicketPanel,
      closeTicketPanel,
      openEditModal,
      toggleSelectTicket,
      toggleSelectAllVisible,
      changePage,
    },
  };
}
