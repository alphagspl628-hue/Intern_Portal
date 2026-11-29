# System Analysis, Recommended Tech Stack & Architecture Blueprint

**Project:** GSPL Intern Portal  
**Document Version:** 1.0.0  
**Target Audience:** Engineering Leads, Full-Stack Developers, Architects  
**Location:** `Docs/SYSTEM_ANALYSIS_TECH_STACK_AND_STRUCTURE.md`

---

## Table of Contents
1. [Executive Summary & Current Architecture Audit](#1-executive-summary--current-architecture-audit)
2. [Critical Limitations, Vulnerabilities & Anti-Patterns](#2-critical-limitations-vulnerabilities--anti-patterns)
3. [Target Modern Tech Stack Recommendation](#3-target-modern-tech-stack-recommendation)
4. [Folder Structure, Dependencies & Schema Specification](#4-folder-structure-dependencies--schema-specification)

---

## 1. Executive Summary & Current Architecture Audit

The **GSPL Intern Portal** is a web-based talent acquisition and internship lifecycle management system. It provides four distinct operational workflows:
1. **Public Applicant Portal:** Prospective interns browse open job roles and submit applications with their resumes.
2. **Admin Management Dashboard:** Administrative staff screen applications, schedule interviews, approve interns, assign projects, manage job openings, and promote/demote team leaders.
3. **Team Leader (TL) Dashboard:** Assigned interns who lead teams delegate project tasks to members, set vice-leaders, and schedule team meetings.
4. **Intern Dashboard:** Approved interns view their assigned projects, track personal tasks, mark progress (`todo` $\rightarrow$ `in-progress` $\rightarrow$ `done`), and review scheduled meetings.

### Current Architectural Snapshot

```mermaid
graph TD
    subgraph Client ["Frontend (Vite + React 19 SPA)"]
        UI["Landing Page / Dashboards (Flat src/)"]
        Axios["Axios Client (Hardcoded API URL)"]
        CSS["Custom CSS (style.css) + Tailwind v4"]
    end

    subgraph Backend ["Backend (Express 5 CommonJS)"]
        Server["server.js (1,165-line Monolith)"]
        Multer["Multer (Memory Storage)"]
        Disk["Local Disk (uploads/resumes)"]
    end

    subgraph Data ["Data Layer"]
        PB["PocketBase (Embedded Go Binary)"]
        SQLite[("pb_data/data.db (SQLite)")]
    end

    subgraph External ["External Services"]
        Vercel["Vercel Serverless Function (sendMail.js)"]
        Gmail["Gmail SMTP (Nodemailer)"]
    end

    UI --> Axios
    Axios --> Server
    Server --> Multer
    Multer --> Disk
    Server --> PB
    PB --> SQLite
    Server --> Vercel
    Vercel --> Gmail
```

### Current Stack Inventory
| Layer | Technologies Currently In Use |
| :--- | :--- |
| **Frontend Framework** | React 19.2.7, Vite 8.0.12, React Router DOM 7.17.0 |
| **Frontend Styling** | Tailwind CSS 4.3.0 + 24.5 KB Monolithic `style.css` |
| **Frontend State/Data** | Component-level `useState`, Polling via `setInterval(load, 10000)` |
| **Backend Runtime** | Node.js (CommonJS), Express 5.2.1 |
| **Database** | PocketBase 0.26.0 (running local compiled binary) backed by SQLite |
| **File Storage** | Local filesystem (`backend/uploads/`) |
| **Email Delivery** | Nodemailer 8.0.11 proxied via a remote Vercel serverless function (`frontend/api/sendMail.js`) |
| **Authentication** | Plaintext admin password check, Intern email + ID lookup (Zero cryptographic tokens or sessions) |

---

## 2. Critical Limitations, Vulnerabilities & Anti-Patterns

A comprehensive audit of the source files revealed several severe architectural bottlenecks, security vulnerabilities, and code hygiene issues that must be addressed:

### 2.1 Critical Security Vulnerabilities
1. **Unprotected API Endpoints (Broken Object Level Authorization):**
   - The Express backend has **zero authentication middleware** protecting mutation routes.
   - Any external user or malicious actor can issue HTTP requests directly to:
     - `DELETE /api/applications/:id` (Deletes any applicant or intern)
     - `POST /api/applications/:id/approve` (Approves any applicant and generates IDs)
     - `POST /api/projects` and `DELETE /api/projects/:id` (Creates or wipes company projects)
     - `POST /api/tasks` and `DELETE /api/tasks/:id` (Creates or deletes internal tasks)
   - The security relies entirely on frontend UI route guards (`localStorage.getItem('adminToken')`), which offers **zero protection** at the API boundary.
2. **Insecure Authentication Architecture:**
   - **Admin:** Verified by matching `req.body.password === process.env.ADMIN_PASSWORD`. Upon success, it returns a static string: `{ ok: true, token: 'admin' }`. No JWT, session cookie, expiration, or revocation mechanism exists.
   - **Intern:** Authenticates using only `email` and `internId`. Any user who knows another intern's public ID (which is shared in team lists and meetings) can hijack their dashboard session.
3. **Hardcoded Secrets & Environment Leakage:**
   - In `frontend/src/config.js`, the production backend URL is hardcoded as: `https://intern-portal-p3io.onrender.com`.
   - In `frontend/src/LandingPage.jsx`, public Google-hosted image URLs are directly embedded.
   - In `backend/server.js`, default admin credentials fall back to insecure defaults (`admin123`).

### 2.2 Architectural & Design Flaws
1. **Monolithic Codebases with Zero Separation of Concerns:**
   - `backend/server.js` is a single file with **1,165 lines** handling routing, database queries, string manipulation, file upload handling, email construction, cascade deletes, and error handling.
   - `frontend/src/AdminDashboard.jsx` is a single file with **1,270 lines** containing 7 distinct sub-dashboards, 15+ modals/forms, table renderings, and local state.
   - `frontend/src/` has a flat directory with zero component reuse, no custom hooks, and no API abstraction layer.
2. **Primary Key Mutation Anti-Pattern (`renameInternIdEverywhere`):**
   - When an intern is promoted to Team Leader, their `internId` is renamed by prepending `TL-` (e.g., `GSPL-INT-2026-0001` becomes `TL-GSPL-INT-2026-0001`).
   - The backend then triggers a full sequential scan across multiple collections (`tasks`, `projects`, `teams`, `meetings`, filesystem paths) to rewrite the string everywhere.
   - **Risk:** If any query fails halfway through, the database enters an inconsistent state, orphan records are created, and file paths are broken. Role assignment must always be an attribute or relational link, **never** an in-place mutation of an identifier.
3. **Ephemeral Local File Storage in Cloud Deployments:**
   - Resumes are stored on the local disk under `backend/uploads/`.
   - On containerized or serverless hosting platforms (Render, Heroku, AWS ECS, Fly.io, Railway), the filesystem is **ephemeral**. Any dyno restart, deployment, or horizontal scale event permanently deletes all uploaded applicant resumes.
4. **Git Repository Bloat (75+ MB of Compiled Binaries):**
   - The repository tracks `pocketbase.exe` (32.7 MB), `pocketbase` ELF binary (31.9 MB), and `pb.zip` (12.4 MB).
   - Compiled executable binaries should never be committed into source control.
5. **Inefficient Network Polling (10-Second Interval):**
   - Both `InternDashboard.jsx` and `TeamLeaderDashboard.jsx` execute `setInterval(() => load(true), 10000)`.
   - This causes constant database reads, wasteful network traffic, and potential rate-limiting, instead of leveraging WebSockets or Server-Sent Events (SSE).
6. **Package Duplication & Frontend Misconfigurations:**
   - `nodemailer` is listed in `frontend/package.json`. Nodemailer depends on Node.js core modules (`net`, `tls`, `dns`) and cannot execute inside a browser client.
   - Tailwind CSS v4 is initialized alongside a 24.5 KB legacy `style.css` stylesheet, leading to conflicting CSS specificity and duplicate class rules.

---

## 3. Target Modern Tech Stack Recommendation

To build an enterprise-grade, scalable, secure, and maintainable platform, we recommend migrating to one of two industry-proven architectural blueprints.

### Option A: Modern Modular Decoupled Architecture (Recommended)
*Maintains clear boundaries between a high-performance Next.js/React frontend and a robust Node.js/TypeScript REST API backend.*

```mermaid
graph LR
    subgraph Frontend ["Frontend Client (Vite + React 19 / Next.js 15)"]
        F1[TypeScript]
        F2[Tailwind CSS v4 + shadcn/ui]
        F3[TanStack Query v5 + Zustand]
        F4[React Hook Form + Zod]
    end

    subgraph Backend ["Backend API (Node.js + Express / NestJS + TypeScript)"]
        B1[JWT & RBAC Middleware]
        B2[Layered Architecture: Route-Controller-Service-Repo]
        B3[Prisma ORM / Drizzle ORM]
        B4[Zod Request Validation]
    end

    subgraph Infra ["Cloud Infrastructure"]
        DB[(PostgreSQL on Neon / Supabase)]
        S3[AWS S3 / Cloudflare R2 Storage]
        Mail[Resend / SendGrid]
        WS[Socket.io Realtime Server]
    end

    Frontend <-->|REST + JWT / WebSocket| Backend
    Backend --> DB
    Backend --> S3
    Backend --> Mail
    Backend <--> WS
```

### Detailed Layer-by-Layer Tech Stack Specification

| Architecture Layer | Recommended Technology | Justification & Advantages |
| :--- | :--- | :--- |
| **Language** | **TypeScript 5.x (Strict Mode)** | Full end-to-end type safety across data contracts, preventing runtime `undefined` errors and enabling superior DX. |
| **Frontend Framework** | **React 19 + Vite 6+** *(or Next.js 15 App Router)* | Lightning-fast HMR builds, lightweight client bundle, and clean SPA navigation. |
| **UI Components & Design** | **Tailwind CSS v4 + shadcn/ui (Radix UI)** | Accessible, headless UI primitives with copy-paste ownership. Eliminates bloated CSS and provides a clean design token system. |
| **Icons & Typography** | **Lucide React + Inter / Plus Jakarta Sans** | Consistent, modern vector iconography replacing deprecated Material Symbols font links. |
| **Frontend State & Server Sync** | **TanStack Query (React Query) v5 + Zustand** | Automatic caching, stale-while-revalidate, optimistic updates, and background refetching, eliminating manual polling intervals. |
| **Form Handling & Validation** | **React Hook Form + Zod** | High-performance uncontrolled forms with declarative, schema-based validation shared between frontend and backend. |
| **Data Tables & Analytics** | **TanStack Table v8 + Recharts** | High-performance sorting, filtering, column pagination for applications table; modern SVG charts for dashboard KPIs. |
| **Backend Framework** | **Express 5 + TypeScript** *(or NestJS)* | Minimalist, robust, scalable layered architecture (Controller $\rightarrow$ Service $\rightarrow$ Repository) with strict typing. |
| **Database & ORM** | **PostgreSQL + Prisma ORM (or Drizzle ORM)** | ACID-compliant relational database with foreign key cascades, migration tracking, indexes, and type-safe query generation. Replaces fragile embedded SQLite. |
| **Authentication & Authorization** | **JWT (Access + Refresh Tokens in HttpOnly Cookies) + Argon2** | Industry-standard stateless authentication, secure password hashing, and strict Role-Based Access Control (RBAC) middleware (`admin`, `team_leader`, `intern`, `applicant`). |
| **Object File Storage** | **Cloudflare R2 or AWS S3 (via `@aws-sdk/client-s3`)** | Secure, durable object storage with pre-signed upload/download URLs. Zero egress fees (Cloudflare R2) and non-ephemeral storage. |
| **Email Service** | **Resend (or SendGrid / AWS SES) + React Email** | Developer-friendly transactional email delivery with high inbox deliverability and reusable JSX email templates. |
| **Realtime Engine** | **Socket.io or Server-Sent Events (SSE)** | Instant push updates when tasks are assigned, meeting dates are changed, or applications are approved. |
| **Security & Middleware** | **Helmet, CORS, Express-Rate-Limit, Zod** | Defends against XSS, clickjacking, brute-force attacks, and invalid payloads. |

---

## 4. Folder Structure, Dependencies & Schema Specification

The comprehensive modular folder structure, component/service hierarchy, complete package dependencies, relational Prisma database schema, and migration roadmap have been extracted and organized in:

📄 **[Docs/Folder_Structure.txt](file:///d:/GSPL/Intern_Portal-main/Docs/Folder_Structure.txt)**

### Summary of Blueprint Contents in `Folder_Structure.txt`:
* **Section 1: Proposed Target Folder Structure**
  * `1.1 Target Workspace Structure` — Clean root repo layout
  * `1.2 Frontend Architecture (frontend/src/)` — Atomic UI components, domain pages, hooks, services, stores, and types
  * `1.3 Backend Architecture (backend/src/)` — Layered Clean Architecture (modules, controllers, services, middlewares, schemas)
* **Section 2: Complete Dependencies & Libraries Specification**
  * `2.1 Frontend Packages (frontend/package.json)` — React 19, Vite, TanStack Query, Radix UI primitives, Zod, Zustand, Lucide Icons
  * `2.2 Backend Packages (backend/package.json)` — Express 5, Prisma ORM, Argon2, JWT, AWS SDK S3 / Cloudflare R2, Resend
* **Section 3: Database Schema & Data Modeling Upgrade**
  * Full `backend/prisma/schema.prisma` specification with relational foreign keys, enums, cascade triggers, and indexed lookups (replaces embedded PocketBase SQLite and string-ID mutations)
* **Section 4: Migration & Implementation Strategy**
  * Step-by-step phased execution plan: Data migration from PocketBase, backward-compatible API shims, and production cloud deployment architecture.

