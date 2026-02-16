export const ROLE_PERMS = {
  requester: {
    createTicket: true,
    editTicket: false,
    changeStatus: false,
    assignTicket: false,
    addNote: false,
    deleteTicket: false,
    bulkUpdate: false,
    bulkDelete: false,
    importCsv: false,
    viewAdmin: false,
    manageUsers: false,
  },
  technician: {
    createTicket: true,
    editTicket: true,
    changeStatus: true,
    assignTicket: true,
    addNote: true,
    deleteTicket: false,
    bulkUpdate: true,
    bulkDelete: false,
    importCsv: true,
    viewAdmin: false,
    manageUsers: false,
  },
  admin: {
    createTicket: true,
    editTicket: true,
    changeStatus: true,
    assignTicket: true,
    addNote: true,
    deleteTicket: true,
    bulkUpdate: true,
    bulkDelete: true,
    importCsv: true,
    viewAdmin: true,
    manageUsers: true,
  },
};

export function can(role, permission) {
  return Boolean(ROLE_PERMS[role]?.[permission]);
}
