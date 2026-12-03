# Architecture — equipment-rental

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Equipment rental web application (RentCam) providing physical unit tracking, multi-tier pricing, reputation/blacklist management, and inspection workflows.
Consists of a React 18 + Vite SPA served by Nginx (`frontend/`), a Node.js + Express REST API (`backend/`), a MySQL 8.0 relational database, MinIO S3 object storage (`rentcam-media`), and Mailpit SMTP, orchestrated via Docker Compose.

```text
+-------------------+      HTTP / REST (/api/*)     +--------------------+
|  React SPA / Nginx| ----------------------------> | Node.js + Express  |
|  (Port 5173 -> 80)| <---------------------------- | (REST API :5000)   |
+-------------------+                               +--------------------+
        |                                              |       |       |
        | /rentcam-media/*                             | SQL   | S3    | SMTP
        v                                              v       v       v
+-------------------+                           +--------+ +-------+ +--------+
|  MinIO S3 Storage |                           | MySQL8 | | MinIO | |Mailpit |
+-------------------+                           +--------+ +-------+ +--------+
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| Frontend | `frontend/` | React + Vite SPA (Client catalog/cart/bookings, Operator desk/returns/stocks, Admin catalog/users/reports) + Nginx reverse proxy | Backend REST API, MinIO S3 proxy |
| Backend | `backend/` | Express REST API, `pricingEngine.js`, `reputatieService.js`, `lateFeeJob.js`, `s3Storage.js`, `emailService.js`, JWT RBAC | MySQL 8, MinIO S3, Mailpit SMTP |
| Database | `backend/db/` | MySQL 8.0 relational storage (`utilizatori`, `echipamente`, `unitati_fizice`, `rezervari`, `articole_rezervare`, `rapoarte_dauna`, `categorii`) | Backend |
| Object Storage | `minio` | S3-compatible bucket `rentcam-media` for equipment photos & damage report evidence + WebP thumbnails | Backend, Nginx |
| Mailer | `mailpit` | Local SMTP capture (`:1025`) & web UI (`:8025`) for late-fee and handoff/return notifications | Backend |

## Data flow
1. **Catalog Browsing & Optimal Quote:** Client browses models -> Frontend calls `POST /api/v1/rentals/quote` -> Backend evaluates 4 tiers (hour, day, weekend, week) -> Returns optimal rate and deposit (see [DECISIONS.md](DECISIONS.md#D-003)).
2. **Reservation Booking:** Client books rental -> Backend reserves model availability over the calendar window, accounting for maintenance buffer windows.
3. **Counter Check-Out (Predare):** Operator opens dispatch dashboard -> Scans/selects physical unit serial numbers -> Validates bundled kit accessories checklist -> Handoff confirmed (see [DECISIONS.md](DECISIONS.md#D-002)).
4. **Counter Check-In & Damage Reporting:** Operator inspects returned items -> Processes full or partial returns per physical unit -> Checks accessories checklist -> If damaged, files incident report with uploaded photos -> Triggers maintenance turnover buffer (see [DECISIONS.md](DECISIONS.md#D-005)).

## State and storage
| What | Where | Owner | Notes |
|---|---|---|---|
| Equipment Models | MySQL | Backend | Abstract models, categories, specifications, base tiered pricing |
| Physical Units | MySQL | Backend | Individual serial numbers, operational states, bundled kit accessories |
| Rentals & Items | MySQL | Backend | Reservation agreements, allocated unit serials, timestamps, deposits |
| Damage Reports & Photos | MySQL / Storage | Backend | Incident notes, severity, deposit deductions, photo evidence |
| Users & Roles | MySQL | Backend | Client, Operator, and Admin credentials with hashed passwords |

## Configuration
| Name | Where set | Used by | Notes |
|---|---|---|---|
| `PORT` | `.env` / Docker Compose | Backend | API listening port |
| `DATABASE_URL` | `.env` / Docker Compose | Backend | MySQL connection string |
| `JWT_SECRET` | `.env` / Docker Compose | Backend | Authentication token secret |
| `REACT_APP_API_URL` | `.env` / Docker Compose | Frontend | Target URL for backend API |

## Build, deploy, runtime
Multi-container application managed via Docker Compose.
Frontend served as static assets or Node container, Backend running NestJS under Node runtime.
See AGENTS.md sections 2 and 5.

## Boundaries
- Frontend client communicates exclusively with Backend via HTTP REST API.
- Role-based authorization strictly enforced by NestJS guards (`client`, `operator`, `admin`) (see [DECISIONS.md](DECISIONS.md#D-004)).
- Database is not exposed publicly; only accessible by Backend within internal Docker network.
- See contracts in [CONTRACTS.md](CONTRACTS.md) and stack decision [DECISIONS.md](DECISIONS.md#D-001).
