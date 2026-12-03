# Contracts — equipment-rental

<!-- graffino-agentic:begin v1 -->
> Promises across a boundary. **Provided:** this repo owns the contract; the text
> lives here only. **Consumed:** a link to the provider's entry plus the fields this
> repo relies on. **External:** what we rely on from a third-party service.
> Changing a provided contract is a PROPOSAL (AGENTS.md → The gate) and the plan
> lists the consumers' files too. Status: `approved` · `proposed` · `superseded-by`.
<!-- graffino-agentic:end -->

## Index
- C-001 · Equipment rental management REST API · provided

---

## Provided

### C-001 · Equipment rental management REST API
- **Status:** approved
- **Confirmed:** 2026-12-03
- **Interface:** HTTP REST API (Node.js / Express backend service, port `5000`, proxy Nginx `/api/*`)
- **Consumers:** React SPA frontend (`frontend/src/api/client.js`)
- **Shape:** JSON request and response payloads (plus `multipart/form-data` for S3 image uploads), documented completely in [API.md](../../API.md):
  - `/api/auth/*`: `POST /register`, `POST /login`, `GET /me`, `POST /forgot-password`, `POST /reset-password`
  - `/api/echipamente/*`: `GET /categorii`, `GET /`, `GET /disponibilitate`, `GET /:id`, `PATCH /:id/stoc`
  - `/api/rezervari/*`: `GET /mele`, `POST /`, `PATCH /:id/anulare`, `GET /toate`, `PATCH /:id/status`
  - `/api/operator/*`: `GET /rezervari`, `POST /upload-dauna`, `GET /unitati`, `POST /rezervari/:id/predare`, `POST /rezervari/:id/retur-partial`, `GET /rapoarte-dauna`
  - `/api/admin/*`: `POST /upload-imagine`, CRUD `/echipamente`, `POST /categorii`, `/utilizatori/*` (`aproba`, `revoca-operator`, `rol`, `blacklist`), `GET /rapoarte`, `POST /ruleaza-job-intarzieri`
  - `GET /api/health`
- **Rules:** Versioned under `/api/`, JWT Bearer token authentication (`verificaToken`) with role guards (`client`, `operator`, `admin`), standard HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`).
- **Evidence:** Implemented in `backend/src/index.js` and `backend/src/routes/*.js`; verified by `backend/tests/p04.test.js` and live Docker Compose stack.
- **Source:** code · confidence high

## Consumed

## External

### MySQL · Database storage engine
- **Interface:** MySQL 8.x TCP protocol / connection string
- **We rely on:** Relational schema, transactions (ACID), foreign keys, connection pooling
- **Known quirks:** Connection timeouts require reconnect / health check logic in NestJS database client
- **Evidence:** Planned Docker and NestJS configuration
