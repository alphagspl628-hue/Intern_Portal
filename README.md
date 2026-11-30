# GSPL Internal Portal

An internal **Attendance, Workforce & Operations Portal** for **GSPL (Genius Softtech Pvt. Ltd.)** featuring five role-based workspaces, dual-approval recruitment workflows, project/task tracking, role-targeted meetings, attendance clock-in/out, Gmail integration, offer letters & certificates, IT onboarding/offboarding, and audit logging.

---

## Portals & Features

### 1. Unified Login (`/`, `/login`)
- Single login page using **Employee Code / Work Email ID** and **Password**.
- Authenticates against `POST /api/portal/login` on the Express backend (with legacy `/api/admin/login` and `/api/intern/login` support and local fallback when offline) and routes directly to the user's role workspace.

### 2. Super Admin Dashboard (`/super-admin`, `/admin`)
- **All Programs:** Executive overview of pending dual approvals, active projects, team leaders, active staff, and daily attendance.
- **Application Approval (Dual Approval):** Stage-2 final approval after HR Stage-1 verification, assigning Employee IDs (`EMP-2026-XXXX`), teams, offer letter drafts, and IT onboarding records.
- **Projects:** Create new project requirements (program, requirements spec, priority, target team, required roles, deadline), update lifecycle status (`active`, `on-hold`, `completed`), or delete projects.
- **Team Leaders:** Manage teams, assign Team Leaders & Vice Leaders, and promote/demote staff as Team Leaders or Super Admins.
- **Meetings:** Schedule program and leadership syncs with Google Meet & Google Calendar links.
- **Offer Letter:** Preview and co-sign offer letters prior to IT issuance.
- **Future Stuff:** Roadmap preview & backlog proposal module.

### 3. HR Dashboard (`/hr`)
- **Teams:** Directory of all teams, leaders, members, assigned projects, and live daily attendance counts.
- **Applicants:** Screen candidates, log HR notes & interview ratings, and submit Stage-1 HR verification for Dual Approval.
- **Meetings:** Schedule and track candidate interviews.
- **Progress:** Track employee task completion, attendance counts, approve/decline leave & regularization requests, and export CSV progress reports.
- **Mail (Gmail Integration):** Connected Gmail workspace (`alphagspl628@gmail.com`) with templates, compose, inbox, and sent logs.
- **Future Work:** Upcoming HR & recruitment automation modules.

### 4. Team Leader Dashboard (`/team-leader`)
- **Teams:** View team roster, assign Vice Team Leader, and monitor live member attendance & standups.
- **Meetings:** Schedule meetings targeted by **member role** and **requirement category** (`Sprint Planning`, `Code Review`, `Architecture Sync`, `UI/UX Critique`, `Blocker Resolution`).
- **Tasks:** Assign projects/tasks with priority & deadlines and monitor overdue work.
- **Submissions:** Review member deliverables and approve (auto-completes linked task) or request changes with feedback.
- **Future Work:** Upcoming Team Leader productivity modules.

### 5. Employee Dashboard (`/employee`, `/intern`)
- **Teams:** View Team Leader, Vice Leader, teammates, and upcoming team meetings.
- **Tasks:** View assigned projects, interactive Kanban task board (`To Do` → `In Progress` → `Completed`), and upcoming/overdue deadlines.
- **Submissions:** Submit deliverable links (GitHub PRs, Figma, docs) and view Team Leader review feedback.
- **Attendance:** Daily Clock-In / Clock-Out with work mode (`On-Site`, `Hybrid`, `Remote`), daily standup notes, attendance history table, and leave/regularization requests.
- **Future Work:** Upcoming employee learning & productivity modules.

### 6. IT Dashboard (`/it`)
- **Offer Letter and Certificate:** Generate, preview/print, and issue Offer Letters and Completion Certificates with verification codes.
- **Employee Onboarding:** Manage IT provisioning checklists (GSPL Email, Git Repo, VPN & Device, NDA, ID Card), **Termination & Offboarding** (access revocation), and **System Maintenance** (service health toggles & maintenance windows).
- **Audit Logs:** Filterable security & operations audit trail with CSV export.
- **Future Work:** Upcoming IT automation & MDM modules.

### Shared Shell Components
- **Sidebar** (`frontend/src/components/Sidebar.jsx`) — Role navigation, notification counts, user card with employee code and role badge, and logout.
- **Navbar** (`frontend/src/components/Navbar.jsx`) — Flush top header connected to the sidebar with breadcrumbs, global record search, and unread notification popover.
- **Footer** (`frontend/src/components/Footer.jsx`) — System operational status, account switcher, and IT/HR support link.

---

## Default Test Credentials

| Role | Employee ID | Legal Name | Work Email | Password | Route |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | `EMP-2026-0001` | Vikramaditya Rao | `superadmin@gspl.in` | `admin123` | `/super-admin` |
| **HR** | `EMP-2026-0002` | Neha Kapoor | `hr@gspl.in` | `hr123` | `/hr` |
| **Team Leader** | `EMP-2026-0003` | Aarav Sharma | `aarav@gspl.in` | `tl123` | `/team-leader` |
| **Employee** | `EMP-2026-0004` | Priya Nair | `priya@gspl.in` | `emp123` | `/employee` |
| **IT** | `EMP-2026-0005` | Siddharth Menon | `it@gspl.in` | `it123` | `/it` |

Additional seeded staff in `frontend/src/data/portalStore.js`:
- **Employee:** `EMP-2026-0006` · `rohan@gspl.in` · `emp123`
- **Team Leader:** `EMP-2026-0007` · `meera@gspl.in` · `tl123`

---

## Tech Stack

- **Frontend:** React 19, Vite 8, React Router DOM 7, Axios, Tailwind CSS, Material Symbols Outlined
- **Backend:** Node.js, Express 5, Multer, Nodemailer
- **Database:** PocketBase (`0.26.0`, SQLite-backed)

---

## Project Structure

```text
Intern_Portal-main/
├── backend/
│   ├── pb_migrations/          # PocketBase collection schemas
│   ├── scripts/                # PocketBase setup scripts
│   ├── .env.example            # Backend environment template
│   ├── pb.js                   # PocketBase client helper
│   ├── server.js               # Express API server & /api/portal/login
│   └── storage.js              # Local resume storage helper
├── frontend/
│   ├── api/sendMail.js         # Vercel serverless mail proxy
│   ├── src/
│   │   ├── components/         # Navbar, Sidebar, Footer, PortalLayout, FutureWorkPanel
│   │   ├── data/               # portalStore.js (shared state & localStorage sync)
│   │   ├── pages/              # SuperAdminDashboard, HRDashboard, EmployeeDashboard, ITDashboard
│   │   ├── App.jsx             # Portal routing
│   │   ├── Login.jsx           # Unified portal login
│   │   ├── TeamLeaderDashboard.jsx
│   │   ├── Toast.jsx
│   │   ├── validation.js
│   │   └── style.css
│   ├── index.html
│   └── vite.config.js          # Dev server (port 5174)
└── Docs/                       # Architecture & feature analysis docs
```

---

## Getting Started

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```

Configure `backend/.env` as needed. Optional portal login password overrides:
```env
PORT=5001
ADMIN_PASSWORD=admin123
HR_PASSWORD=hr123
TL_PASSWORD=tl123
EMP_PASSWORD=emp123
IT_PASSWORD=it123
```

Start the backend server:
```bash
npm run dev
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
The frontend dev server runs on `http://localhost:5174` (configured in `frontend/vite.config.js`). To point the frontend to your local backend, update `API` in `frontend/src/config.js` to `http://localhost:5001`.

---

## Verification

- **Frontend TypeScript check & production build:**
  ```bash
  npm --prefix frontend run build
  ```
- **Backend syntax check:**
  ```bash
  node --check backend/server.js
  ```
