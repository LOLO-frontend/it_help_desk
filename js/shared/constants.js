export const STORAGE_KEY = "itHelpDeskTickets";
export const USERS_KEY = "itHelpDeskUsers";
export const SESSION_KEY = "itHelpDeskSession";

export const DEFAULT_USERS = [
  {
    username: "admin",
    role: "admin",
    salt: "8902ebd390341948229cc87f5e78a4e0",
    passwordHash: "983fb5ba7a7abc0550bf9f7b6489db21aaf1cd2fee2d4d2a5b8ba2fcc38136bc",
    passwordVersion: 1,
  },
  {
    username: "tech",
    role: "technician",
    salt: "a0eab110079070c70d825c9ffa451471",
    passwordHash: "4f7314c4c1dc11d4414c6c36aee9626904f0966bf02a8febd6dccdfcbb24a879",
    passwordVersion: 1,
  },
  {
    username: "user",
    role: "requester",
    salt: "7c1e49c4446a862073d4544ac1a60660",
    passwordHash: "88464fc51e6123cb72a2158a96452d6b128df4b4f19ab03a6f97e85ee5170b95",
    passwordVersion: 1,
  },
];
