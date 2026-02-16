# IT Help Desk Ticketing System

A frontend-only IT Help Desk Ticketing app built with vanilla HTML, CSS, and JavaScript modules.

It includes authentication pages, role-based access control (RBAC), ticket lifecycle management, analytics charts, CSV import/export, and a ticket details side panel.

## Features

- Login and signup pages
- Session-based access control
- RBAC roles:
  - `requester`
  - `technician`
  - `admin`
- Ticket creation, edit, status updates, assignment, notes
- Filtering, search, sorting, pagination
- Bulk actions (status/assign/delete based on role)
- CSV export and CSV import
- Dashboard metrics + interactive charts:
  - Status mix
  - Priority mix
  - 7-day ticket creation trend
- Ticket detail side panel
- Light/Dark mode toggle with persistence

## Security Hardening (Client-Side)

- Password hashing using Web Crypto PBKDF2 + per-user salt
- Legacy plaintext user migration to hashed format
- Password strength and username validation
- Login lockout/rate-limiting (local guard)
- Session max-age + idle timeout checks
- CSP and referrer policy meta tags

Note: this is still a client-side app using `localStorage`, so it is not equivalent to server-side security.

## Tech Stack

- HTML
- CSS
- Vanilla JavaScript (ES Modules)
- Browser `localStorage`
- Canvas API for charts

## Project Structure

```text
.
├── index.html
├── login.html
├── signup.html
├── styles.css
└── js
    ├── app
    │   ├── admin.js
    │   ├── main.js
    │   └── tickets.js
    ├── auth
    │   └── main.js
    └── shared
        ├── constants.js
        ├── rbac.js
        ├── security.js
        ├── storage.js
        ├── theme.js
        └── utils.js
```

## Run Locally

### Option 1: Open directly

Open `login.html` in your browser.

### Option 2: Use a local static server (recommended)

```powershell
# Python 3
python -m http.server 5500
```

Then open:

`http://localhost:5500/login.html`

## Demo Accounts

- `admin / Admin!23456`
- `tech / Tech!23456`
- `user / User!23456`

If you already used an older local version, your existing `localStorage` users/tickets may still be present.

## How Data Is Stored

Everything is stored in browser `localStorage`:

- Users
- Sessions
- Tickets
- UI theme preference

Clearing browser site data will reset app data for that browser profile.

## Roadmap

- Add backend API + database for real multi-user support
- Server-side auth/session enforcement
- Audit logs and immutable activity history
- Automated tests for auth/RBAC/ticket workflows
- Deployment hardening and production config
