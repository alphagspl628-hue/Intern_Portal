# Feature Analysis, Gap Assessment & Enhancement Roadmap

**Project:** GSPL Intern Portal  
**Document Version:** 1.0.0  
**Target Audience:** Product Managers, Technical Leads, Developers, HR & Operations  
**Location:** `Docs/FEATURE_ANALYSIS_AND_ROADMAP.md`

---

## Table of Contents
1. [Executive Summary](#1-executive-summary)
2. [Current Features Inventory (As-Is State)](#2-current-features-inventory-as-is-state)
3. [Feature Gap & Usability Analysis](#3-feature-gap--usability-analysis)
4. [Proposed New Features by Domain (To-Be Vision)](#4-proposed-new-features-by-domain-to-be-vision)
   - [Domain 1: Applicant Tracking & Recruitment Automation](#domain-1-applicant-tracking--recruitment-automation)
   - [Domain 2: Onboarding & Compliance Portal](#domain-2-onboarding--compliance-portal)
   - [Domain 3: Task Management & Daily Productivity Suite](#domain-3-task-management--daily-productivity-suite)
   - [Domain 4: Performance Evaluation & Mentorship](#domain-4-performance-evaluation--mentorship)
   - [Domain 5: Certification, Letters & Offboarding](#domain-5-certification-letters--offboarding)
   - [Domain 6: Collaboration & Real-Time Notification Engine](#domain-6-collaboration--real-time-notification-engine)
   - [Domain 7: HR Analytics, Reporting & Audit Logs](#domain-7-hr-analytics-reporting--audit-logs)
5. [Feature Prioritization Matrix (MoSCoW Framework)](#5-feature-prioritization-matrix-moscow-framework)
6. [User Persona Journeys](#6-user-persona-journeys)
7. [UI/UX Wireframe Concepts for New Features](#7-uiux-wireframe-concepts-for-new-features)

---

## 1. Executive Summary

The **GSPL Intern Portal** currently functions as a prototype-stage application tracking and basic task assignment platform. While its initial implementation successfully covers core interactions (applying for roles, approving candidates, basic task tracking, and scheduling meetings), it lacks the depth, security, automation, and analytics required for an enterprise-ready internship lifecycle program.

This document provides a granular analysis of all existing features, highlights usability and functional gaps, and outlines an exhaustive roadmap of modern features designed to transform the portal into a comprehensive **Internship Lifecycle & Talent Management Ecosystem**.

---

## 2. Current Features Inventory (As-Is State)

Below is an exhaustive breakdown of all active features currently implemented across the portal's four user interfaces:

```mermaid
graph TD
    Root((GSPL Intern Portal))
    Root --> Public[Public Portal]
    Root --> Admin[Admin Portal]
    Root --> TL[Team Leader Portal]
    Root --> Intern[Intern Portal]

    Public --> P1[Hero & About GSPL]
    Public --> P2[Dynamic Roles Listing]
    Public --> P3[Application Submission + Resume PDF]
    Public --> P4[Auto Confirmation Email]

    Admin --> A1[KPI Dashboard Overview]
    Admin --> A2[Applicant Processing & Approvals]
    Admin --> A3[Project Creation & Tracking]
    Admin --> A4[Task Assignment]
    Admin --> A5[Team & Leadership Setup]
    Admin --> A6[Interview & Meeting Scheduling]
    Admin --> A7[Intern Promotion / Demotion]

    TL --> T1[Team Roster & Vice-Leader Assignment]
    TL --> T2[Project Progress Monitoring]
    TL --> T3[Member Task Delegation]
    TL --> T4[Team/Subset Meeting Scheduling]

    Intern --> I1[Overview & Deadline Alerts]
    Intern --> I2[Task Status Toggle: Todo/Progress/Done]
    Intern --> I3[Assigned Projects & Progress %]
    Intern --> I4[Meeting Links: Google Meet]
```

### 2.1 Public Applicant Portal (`LandingPage.jsx`)
- **Branded Landing Experience:** Hero banner, value proposition, "Internship Program 2026" badge, and About Us section.
- **Dynamic Role Selector:** Fetches active job openings in real-time from `/api/roles`, populating the role dropdown dynamically.
- **Application Submission Form:** Captures candidate information:
  - Full Name, Email Address, Contact Number, College/University, Graduation Year, Target Role.
- **Client-Side Validation:** Ensures valid email format, phone regex, graduation year limits (current year $\pm 10$ years), and mandatory file attachment.
- **Resume Upload:** Multipart file upload supporting PDF documents (enforced max size: 5 MB).
- **Automated Acknowledgment Email:** Sends an automated confirmation email to the candidate upon submission via Vercel email proxy.

### 2.2 Admin Management Dashboard (`AdminDashboard.jsx`)
- **Metric Cards:** High-level counts for Total Applicants, Active Interns, Projects in Flight, and Pending Deadlines.
- **Applicant Lifecycle Management:**
  - Tabular view with search/sort capabilities.
  - Status progression: `Pending` $\rightarrow$ `Reviewing` $\rightarrow$ `Interview` $\rightarrow$ `Approved` or `Rejected`.
  - Direct resume download and inspection.
  - One-click interview scheduling with pre-filled candidate details.
  - One-click approval generating a unique sequential ID (`GSPL-INT-YYYY-####`) with optional immediate project assignment.
  - Cascade applicant deletion (cleans up resume files, tasks, meetings, and project memberships).
- **Job Roles Management:**
  - Create, edit, and delete job openings with title, department, description, and available headcount.
- **Project Tracking:**
  - Create projects with deadlines and descriptions.
  - Automatically calculates project completion percentage based on linked task completion:
    $$\text{Progress \%} = \left(\frac{\text{Done Tasks}}{\text{Total Tasks}}\right) \times 100$$
- **Task Delegation:**
  - Create tasks, specify descriptions, assign due dates, and associate them with a project and an approved intern.
- **Team Structuring:**
  - Organize interns into named teams.
  - Designate a Team Leader and Vice Team Leader.
  - Auto-broadcast leadership change email notifications to all affected team members.
- **Meeting Scheduling:**
  - Schedule candidate interviews or team meetings with title, date/time, Google Meet URL, and agendas.
  - Automated transactional email delivery with calendar timing.
- **Intern Administration:**
  - Promote an approved intern to Team Leader (auto-updates `isTeamLeader: true`, prepends `TL-` to their ID, and notifies them via email).
  - Demote Team Leader back to regular intern (reverts prefix, unassigns led teams).

### 2.3 Team Leader Dashboard (`TeamLeaderDashboard.jsx`)
- **Leader KPI Stats:** Total team members, assigned projects, total tasks delegated, completed tasks, and pending dues.
- **Team Management:**
  - View member chips with roles.
  - Assign and modify the Vice Team Leader (VTL) from eligible members.
- **Task Delegation:**
  - Assign specific project tasks to individual team members with deadlines.
  - Monitor member task completion.
- **Team & Subset Meeting Scheduling:**
  - Schedule meetings for the entire team or multi-select specific members.
  - Automatic email dispatch with meeting links to selected participants.

### 2.4 Intern Dashboard (`InternDashboard.jsx`)
- **Personalized KPI Cards:** Total assigned projects, ongoing tasks, new tasks, and impending due dates.
- **Task Management Board:**
  - List views categorized by status (`todo`, `in-progress`, `done`).
  - Interactive status toggling (e.g., click "Start" to move to `in-progress`, click "Mark Done" to move to `done`).
- **Project Progress Overview:** Visual progress bars displaying percentage completion and task fractions.
- **Upcoming Due Dates & Overdue Tagging:** Chronological deadline list flagging overdue tasks in high-contrast red.
- **Meeting Directory:** View scheduled interviews and team catchups with one-click "Join Google Meet" buttons.
- **Background Auto-Sync:** 10-second background polling keeps task states synchronized without requiring page reloads.

---

## 3. Feature Gap & Usability Analysis

While the current system covers the fundamental happy-path, it lacks critical operational capabilities:

| Functional Area | Current State | Critical Gap / Missing Capability |
| :--- | :--- | :--- |
| **Authentication & Security** | Plaintext admin password; Intern logs in with Email + ID | No password protection for interns, no OTP verification, no session expiration, no password resets. |
| **Recruitment Funnel** | Single flat status dropdown | No drag-and-drop Kanban pipeline, no interview scorecards, no interviewer notes, no automated rejection emails. |
| **Onboarding** | Instant approval jumps straight into dashboard | No welcome packet, no digital NDA/contract signing, no identity document (NOC/ID) upload or verification. |
| **Task Management** | Basic status dropdown / button | No Kanban boards, no task priority tags, no subtasks/checklists, no file attachments (GitHub PRs, Figma links, docs). |
| **Attendance & Logging** | Completely absent | No clock-in/out, no work-hour logging, no daily standup summaries ("What I did today"), no timesheet approval by TL. |
| **Evaluation & Grading** | Completely absent | No mid-term or final performance reviews, no scoring rubrics (Code quality, Communication, Reliability), no feedback loops. |
| **Certification & Letters**| Completely absent | No Certificate of Completion, no Letter of Recommendation (LOR) generation, no verifiable QR code for universities. |
| **Communication** | Purely external (Google Meet + Gmail) | No in-app notifications (bell icon), no team announcements feed, no project discussion threads or 1-on-1 messaging. |
| **Reporting & Analytics** | Static count numbers | No export to CSV/Excel/PDF, no hiring conversion funnels, no university distribution charts, no audit trail logs. |

---

## 4. Proposed New Features by Domain (To-Be Vision)

To upgrade the GSPL Intern Portal into a world-class platform, the following features are specified across 7 key functional domains:

```mermaid
mindmap
  root((GSPL 2.0 Feature Roadmap))
    Recruitment & ATS
      Visual Kanban Pipeline
      AI Resume Parsing & Scoring
      Automated Interview Self-Booking
      Digital Offer Letter & E-Signature
    Onboarding & Compliance
      Document Upload & Verification
      Interactive Onboarding Checklist
      Mentor Assignment
    Productivity & Tasks
      Drag-and-Drop Kanban Board
      Task File & Link Attachments
      Subtasks & Checklists
      Daily Standup & Timesheet Logging
    Performance & Mentorship
      Rubric-Based Milestone Evaluations
      360-Degree Feedback
      Skill Badges & Recognition
    Certification & Offboarding
      Automated Certificate with QR Code
      Experience & LOR PDF Generator
      Exit Survey & Alumni Directory
    Communication & Realtime
      In-App Notification Center
      Company & Team Announcements
      Integrated Calendar View
    Analytics & Compliance
      HR Analytics & KPI Charts
      One-Click CSV / PDF Exports
      Immutable Audit Logs
```

---

### Domain 1: Applicant Tracking & Recruitment Automation

#### 1.1 Visual Applicant Pipeline (Kanban ATS)
- **Concept:** Replace the static applications table with a responsive drag-and-drop recruitment board.
- **Stages:** `Applied` $\rightarrow$ `Screening` $\rightarrow$ `Tech Assessment` $\rightarrow$ `Interview Scheduled` $\rightarrow$ `Offer Extended` $\rightarrow$ `Hired / Onboarded` (with a dedicated `Disqualified / Rejected` dropzone).
- **Features:**
  - Dragging a card automatically updates candidate status and can trigger automated stage-specific emails.
  - Candidate quick-preview side-drawer with embedded PDF resume viewer and internal notes.

#### 1.2 AI Resume Parsing & Match Scoring
- **Concept:** Automatically extract key data points from uploaded resumes to accelerate candidate screening.
- **Capabilities:**
  - Extracts Skills, Technical Stack, College, Degree, GPA, and GitHub/LinkedIn URLs.
  - Computes a **Role Compatibility Score (0–100%)** comparing candidate skills against the job role requirements.
  - Highlights missing required skills to assist interviewers during evaluation.

#### 1.3 Self-Service Interview Booking (Calendly-style)
- **Concept:** Eliminate back-and-forth email tag for scheduling interviews.
- **Workflow:**
  - Admin/Interviewer sets available calendar time slots.
  - Candidate receives an automated invitation link to select their preferred interview slot.
  - Automatically creates a Google Meet / Zoom link and dispatches Google Calendar invitations to both parties.

#### 1.4 Digital Offer Letter Generator & E-Signature
- **Concept:** Convert approved candidates into active interns through an automated, legally sound onboarding workflow.
- **Workflow:**
  - Dynamic PDF generation containing candidate name, role, stipend, start date, duration, and reporting manager.
  - Candidate receives a secure link to review the offer and apply a digital click-to-sign signature.
  - Upon signing, the account automatically transitions to active intern status.

---

### Domain 2: Onboarding & Compliance Portal

#### 2.1 Digital Document Collection & Verification
- **Concept:** Secure repository for all compliance documents required by university programs and corporate policies.
- **Uploaded Documents:**
  - College No Objection Certificate (NOC) / Bonafide Certificate.
  - Government Photo ID (Aadhaar, Passport, or Driver's License).
  - Signed Non-Disclosure Agreement (NDA).
  - Passport-size photo for company ID badge.
- **Verification Workflow:** Admins can review, approve, or reject documents with revision comments.

#### 2.2 Interactive Onboarding Checklist
- **Concept:** Step-by-step progress checklist for the intern's first week.
- **Checklist Items:**
  - [ ] Complete profile information.
  - [ ] Join team Slack/Discord workspace.
  - [ ] Set up local development environment (with linked setup guides).
  - [ ] Review coding standards and repository guidelines.
  - [ ] Complete first introductory catchup with assigned mentor.

---

### Domain 3: Task Management & Daily Productivity Suite

#### 3.1 Advanced Kanban Board with Drag-and-Drop
- **Columns:** `Backlog` $\rightarrow$ `To Do` $\rightarrow$ `In Progress` $\rightarrow$ `In Review (PR Open)` $\rightarrow$ `Done`.
- **Card Metadata:** Priority indicators (`Low`, `Medium`, `High`, `Urgent`), estimated hours, due date countdown, and assignee avatar.
- **Attachments:** Interns can attach GitHub PR links, Figma wireframes, Google Docs, or file uploads directly to tasks.
- **Task Comments:** Real-time discussion thread per task between the intern, Team Leader, and Admin.

#### 3.2 Daily Standups & Timesheet Logging
- **Concept:** Structured tracking of intern daily hours, effort, and blockers.
- **Daily Check-In Form:**
  1. *What did you complete today?* (Auto-suggests moved tasks)
  2. *What will you work on tomorrow?*
  3. *Are you facing any blockers?* (Flagged immediately to Team Leader)
  4. *Hours logged today:* (e.g., 4.5 hrs)
- **Approval Workflow:** Team Leaders review and approve weekly timesheet summaries with a single click.

---

### Domain 4: Performance Evaluation & Mentorship

#### 4.1 Rubric-Based Milestone Evaluations
- **Schedule:** Mid-term Review (e.g., Week 4) and Final Review (e.g., Week 8/12).
- **Evaluation Criteria (Scored 1 to 5 Stars):**
  - Technical Competency & Code Quality
  - Problem Solving & Initiative
  - Communication & Team Collaboration
  - Punctuality & Deadline Adherence
  - Documentation Quality
- **Output:** Detailed performance card with composite score, strengths, and areas for improvement.

#### 4.2 360-Degree Feedback System
- Interns anonymously evaluate their Team Leader and the overall internship program quality.
- Enables management to identify leadership bottlenecks and improve project mentorship.

#### 4.3 Gamification & Skill Badges
- Award verifiable digital badges: *"Bug Hunter"*, *"Fast Delivery"*, *"Clean Architecture"*, *"Team Player"*.
- Monthly recognition leaderboard celebrating top-performing interns.

---

### Domain 5: Certification, Letters & Offboarding

#### 5.1 Automated Certificate of Completion with QR Verification
- **Generation:** Triggered automatically upon successful completion of the internship duration and approved final review.
- **Design:** High-resolution PDF with corporate branding, official signatures, issue date, and an immutable **Verification Hash**.
- **Public Verification Page:** Scanning the embedded QR code redirects to `https://intern.gspl.com/verify/<CERT_ID>`, verifying student name, project, role, duration, and validity to university officials or prospective employers.

#### 5.2 Letter of Recommendation (LOR) & Experience Letter
- Automated generation of signed Experience Letters and performance-tailored LORs.
- Allows admins to pick customizable praise templates based on evaluation rubrics.

#### 5.3 Formal Offboarding & Alumni Directory
- **Offboarding Checklist:** Code handoff, revoking repository access, return of company assets, and exit interview survey.
- **Alumni Directory:** Opt-in directory where former interns can showcase their projects, connect for future full-time Pre-Placement Offers (PPO), and access their past certificates.

---

### Domain 6: Collaboration & Real-Time Notification Engine

#### 6.1 Multi-Channel In-App Notification Center
- **Bell Icon Notification Center:** Unread count badge, desktop push notifications, and email preferences.
- **Event Triggers:**
  - Task assigned or deadline updated.
  - Meeting scheduled, rescheduled, or starting in 15 minutes.
  - Review submitted or document approved/rejected.
  - Leadership assignment change.

#### 6.2 Company & Team Announcements Feed
- Admin broadcast board for company-wide updates, hackathons, holiday notices, and guest speaker sessions.
- Pinned announcements visible on all intern and team leader dashboard homepages.

#### 6.3 Consolidated Interactive Calendar
- Visual month/week/day calendar view aggregating:
  - Task due dates.
  - Project milestones.
  - Scheduled team and individual meetings.
  - Company holidays and sprint deadlines.

---

### Domain 7: HR Analytics, Reporting & Audit Logs

#### 7.1 HR & Executive KPI Analytics
- **Recruitment Funnel Metrics:** Visitor $\rightarrow$ Applicant $\rightarrow$ Interview $\rightarrow$ Offer $\rightarrow$ Accepted conversion rates.
- **Talent Diversity:** Distribution by university/college, graduation year, and technical roles.
- **Velocity & Throughput:** Average time taken to close tasks, project completion rates across teams.

#### 7.2 One-Click Data Export
- Export comprehensive datasets to **CSV**, **Excel (.xlsx)**, or **PDF**:
  - Full Applicant Registry (with status filters).
  - Intern Performance & Hours Log.
  - Team Workload & Task Burndown Reports.

#### 7.3 Immutable System Audit Trail
- Logs every critical administrative action with timestamp, user ID, IP address, and payload diff:
  - *e.g., "Admin [Param] approved Applicant [Jane Doe] at 2026-10-20 14:32:00"*
  - *e.g., "TL [Alex] demoted by Admin at 2026-10-20 16:05:12"*
- Critical for compliance, security reviews, and preventing accidental data deletion.

---

## 5. Feature Prioritization Matrix (MoSCoW Framework)

To guide agile development sprints, features are structured into four priority tiers:

```mermaid
quadrantChart
    title Feature Value vs. Implementation Complexity
    x-axis Low Complexity --> High Complexity
    y-axis Low Business Value --> High Business Value
    quadrant-1 Quick Wins
    quadrant-2 Strategic Investments
    quadrant-3 Low Priority
    quadrant-4 Complex Specialized
    "Secure JWT & RBAC": [0.3, 0.95]
    "Cloud S3 Storage": [0.25, 0.9]
    "Certificate Generator + QR": [0.35, 0.85]
    "Kanban Task Board": [0.4, 0.8]
    "Timesheet & Daily Standup": [0.45, 0.75]
    "In-App Notification Center": [0.5, 0.7]
    "Rubric Performance Reviews": [0.6, 0.8]
    "AI Resume Matcher": [0.8, 0.85]
    "Self-Service Interview Booking": [0.75, 0.7]
    "Real-Time Chat Engine": [0.85, 0.5]
    "Audit Trail Logging": [0.3, 0.6]
    "Alumni Network Directory": [0.4, 0.4]
```

### 5.1 Must Have (P0 — Sprint 1 to 2: Security & Core Foundation)
- [ ] **Secure Authentication & RBAC:** Passwords with Argon2 hashing, JWT access/refresh tokens in HttpOnly cookies, and endpoint-level role verification.
- [ ] **Non-Ephemeral Cloud File Storage:** Move from local disk `backend/uploads/` to Cloudflare R2 / AWS S3 with signed URLs.
- [ ] **Relational Data Integrity:** Eliminate `renameInternIdEverywhere` primary key mutations by modeling roles as relations.
- [ ] **Modern Component Architecture:** Modularize monolithic dashboard files into reusable, typed components.
- [ ] **In-App Toast & Error Boundary System:** Clean notifications replacing manual alerts.

### 5.2 Should Have (P1 — Sprint 3 to 4: Productivity & Recruitment)
- [ ] **Visual Recruitment Pipeline (Kanban ATS):** Drag-and-drop applicant status workflow.
- [ ] **Kanban Task Board:** Interactive boards with priorities, subtasks, and PR/link attachments.
- [ ] **Automated Certificate of Completion with QR Code:** Verifiable digital certificates.
- [ ] **Timesheet & Daily Work Logging:** Clock-in, clock-out, and daily standup submissions.
- [ ] **In-App Real-Time Notification Center:** Unread bell counter and toast alerts.
- [ ] **One-Click CSV / Excel Export:** Data exports for HR and team leads.

### 5.3 Could Have (P2 — Sprint 5 to 6: Evaluation & Advanced UX)
- [ ] **Rubric-Based Performance Reviews:** Mid-term and final intern evaluations.
- [ ] **Self-Service Interview Scheduling:** Calendly-like integration with Google Calendar.
- [ ] **Document Verification Portal:** Student NOC and ID card compliance checks.
- [ ] **HR Executive Analytics Dashboard:** Visual chart analytics on applications, colleges, and throughput.
- [ ] **Immutable Audit Log System:** Administrative tracking of deletions, role changes, and approvals.

### 5.4 Won't Have Right Now (P3 — Future Horizons)
- [ ] AI-Powered Resume Scoring & Skill Gap Matcher.
- [ ] Full Real-Time In-App Team Chat Rooms (Slack alternative).
- [ ] Payroll & Stipend Direct-Deposit Automation.
- [ ] Native Mobile App (iOS / Android via React Native).

---

## 6. User Persona Journeys

### Persona A: Prospective Applicant ("Priya", Final-Year CS Student)
1. Lands on GSPL Career portal, filters open roles by "Full-Stack Development".
2. Submits application with details and uploads a 2-page PDF resume.
3. Instantly receives a branded confirmation email containing application reference number.
4. Later receives an interview invitation link, picks an available slot on Tuesday at 3:00 PM.
5. Receives automated Google Meet invitation.
6. Upon selection, receives an email with an interactive Digital Offer Letter, signs it online, and unlocks her **GSPL Intern Portal** login credentials.

### Persona B: Active Intern ("Arjun", Frontend Intern)
1. Logs into the portal using email and secure password (or Google OAuth).
2. Completes his Day-1 Onboarding Checklist (submits college NOC, signs NDA).
3. Views his assigned team "Team Alpha" led by Team Leader Sneha, and project "GSPL Cloud Console".
4. Drags his assigned task *"Build Navigation Bar"* from `To Do` to `In Progress`.
5. Attaches his GitHub Pull Request link and moves task to `In Review`.
6. Submits his daily standup log (4.5 hours worked, 1 task completed, 0 blockers).
7. At the end of 3 months, completes exit survey and downloads his tamper-proof Certificate of Completion with a shareable QR code for his LinkedIn profile.

### Persona C: Team Leader ("Sneha", Senior Intern & Team Leader)
1. Logs into the dedicated Team Leader dashboard.
2. Selects Arjun as the Vice Team Leader to assist during her exams.
3. Creates new sprint tasks linked to the project and assigns them based on member specializations.
4. Reviews daily standup submissions from all 5 members to unblock team members.
5. Schedules a bi-weekly sprint review meeting, selecting all members; the portal automatically generates and dispatches Google Meet invites.
6. Completes the mid-term rubric evaluation for each member, providing constructive feedback.

### Persona D: Portal Administrator / HR Lead ("Vikram", HR Operations)
1. Reviews real-time recruitment metrics: 142 applications received this month across 6 roles.
2. Drags top candidates from `Screening` to `Interview` in the Kanban ATS.
3. Reviews interview notes and clicks "Approve & Generate ID" for selected candidates.
4. Assigns the approved candidates to projects and designates Team Leaders.
5. Exports the monthly intern timesheet report to Excel for university reporting.
6. Reviews system audit logs to verify all document approvals.

---

## 7. UI/UX Wireframe Concepts for New Features

### 7.1 Visual Recruitment Pipeline (Kanban ATS)
```
+---------------------------------------------------------------------------------------------------+
|  GSPL ADMIN PORTAL  |  Applicants Pipeline (142 Total)                       [ + Add Candidate ]  |
+---------------------------------------------------------------------------------------------------+
| [ Applied (48) ]     | [ Screening (24) ]   | [ Interview (12) ]   | [ Approved (8) ]             |
|----------------------+----------------------+----------------------+------------------------------|
| +------------------+ | +------------------+ | +------------------+ | +--------------------------+ |
| | Priya Sharma     | | | Rohan Verma      | | | Ananya Iyer      | | | Vikram Patel             | |
| | Role: Frontend   | | | Role: Backend    | | | Role: UI/UX      | | | GSPL-INT-2026-0012       | |
| | Score: 92% (AI)  | | | Score: 85%       | | | Time: Tomorrow   | | | Proj: Cloud Console      | |
| | [View CV] [Move] | | | [View CV] [Move] | | | [Meet Link]      | | | [Active Intern Badge]    | |
| +------------------+ | +------------------+ | +------------------+ | +--------------------------+ |
| +------------------+ |                      |                      |                              |
| | Amit Kumar       | |                      |                      |                              |
| | Role: QA Lead    | |                      |                      |                              |
| +------------------+ |                      |                      |                              |
+---------------------------------------------------------------------------------------------------+
```

### 7.2 Intern Task Kanban & Daily Standup Drawer
```
+---------------------------------------------------------------------------------------------------+
|  MY TASKS  |  Project: Cloud Console                       [ + Clock-in / Daily Standup (3.5h) ]  |
+---------------------------------------------------------------------------------------------------+
| [ TO DO (2) ]               | [ IN PROGRESS (1) ]            | [ DONE (5) ]                       |
|-----------------------------+--------------------------------+------------------------------------|
| +-------------------------+ | +----------------------------+ | +--------------------------------+ |
| | Setup Auth Interceptors | | | Build Responsive Navbar    | | | Initialize Vite + TS Boilerplate | |
| | Priority: HIGH          | | | Priority: MEDIUM           | | | Priority: HIGH                 | |
| | Due: In 2 days          | | | Attached: PR #14 (GitHub)  | | | Completed: Oct 18              | |
| | Assignee: You           | | | Due: Today (5:00 PM)       | | | Verified by TL Sneha           | |
| +-------------------------+ | +----------------------------+ | +--------------------------------+ |
+---------------------------------------------------------------------------------------------------+
```

### 7.3 Tamper-Proof Digital Certificate with QR Verification
```
+---------------------------------------------------------------------------------------------------+
|                                                                                                   |
|                                     G S P L   T E C H N O L O G I E S                             |
|                                  Certificate of Internship Completion                             |
|                                                                                                   |
|      This is to certify that                                                                      |
|                                        P R I Y A   S H A R M A                                    |
|                                                                                                   |
|      has successfully completed a 3-Month Internship in Full-Stack Web Development                |
|      from June 1, 2026 to August 31, 2026 on the project "Enterprise Cloud Console".              |
|                                                                                                   |
|      [ Authorized Signature ]                                      +--------------------+         |
|      Director of Engineering, GSPL                                 | [ QR CODE SCAN ]   |         |
|                                                                    | ID: GSPL-CERT-9821 |         |
|      Verification Link: https://intern.gspl.com/verify/9821        +--------------------+         |
|                                                                                                   |
+---------------------------------------------------------------------------------------------------+
```

---

## 8. Summary & Next Steps

This document provides the complete roadmap to evolve the GSPL Intern Portal into an enterprise-grade talent management platform. 

### Recommended Immediate Execution Plan:
1. **Week 1–2 (Hardening & Architecture):** Implement the secure tech stack defined in [SYSTEM_ANALYSIS_TECH_STACK_AND_STRUCTURE.md](file:///d:/GSPL/Intern_Portal-main/Docs/SYSTEM_ANALYSIS_TECH_STACK_AND_STRUCTURE.md) (PostgreSQL, Prisma, JWT + RBAC, Cloudflare R2 file storage).
2. **Week 3–4 (Core Workflow Enhancements):** Deploy the Visual Kanban ATS, Task Kanban board, and Timesheet/Daily Standup logging.
3. **Week 5–6 (Certification & Performance):** Launch the Rubric Performance Review module and Automated QR-verified Certificate Generator.
