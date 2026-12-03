# SUBMISSION · P04 · Balici Ana

- **Live URL:** [https://route-computing-boxed-dale.trycloudflare.com](https://route-computing-boxed-dale.trycloudflare.com) (tunel HTTPS Cloudflare către `http://localhost:5173`)
- **Repo:** [https://github.com/BaliciAnaMa/equipment-rental](https://github.com/BaliciAnaMa/equipment-rental)
- **Conturi de test** (din `backend/db/02_seed.sql` și `backend/db/06_seed_real_accounts_and_units.sql`):
  - **Admin:** `admin@rentcam.ro` / `parola123`
  - **Operator:** `operator@rentcam.ro` / `parola123` (conturi suplimentare seed: `andrei.popescu@rentcam.ro` / `parola123`, `elena.ionescu@rentcam.ro` / `parola123`)
  - **Client:** `client@studionord.ro` / `parola123`
- **Rulare locală:** `docker compose up -d --build` (vezi `README.md` și `docker-compose.yml`)
- **Comanda de teste:** `docker compose exec backend npm test` (sau `cd backend && npm test` → `node --test tests/*.test.js`)
- **Client real:** Studio / Producție Foto-Video Sibiu (`INTERVIEW.md`)
- **Variabile P04:**
  - **Praguri Blacklist automat** (`backend/src/services/reputatieService.js` L33-L37): `1` daună majoră (`nrDauneMajoreActive >= 1` sau `suma_retinuta >= 1000`), `2` daune totale (`nrDauneActive >= 2`) sau `3` anulări (`nrAnulActive >= 3`); resetare prag prin `blacklist_ridicat_la` (`backend/db/07_add_blacklist_ridicat_la.sql`)
  - **Algoritm Preț Optim & bani întregi** (`backend/src/services/pricingEngine.js` L8-L184): `ronToBani` / `baniToRon` (1 RON = 100 bani, fără erori IEEE 754) + `calculeazaPretOptim` (compară 5 combinații: zile individuale, weekend Vineri–Luni, săptămâni + rest zile, săptămâni + weekend, plafonare la săptămâna următoare)
  - **Penalități întârziere (Late Fee) & Job automat** (`backend/src/services/pricingEngine.js` L192-L232, `backend/src/services/lateFeeJob.js` L15-L116): `10%` din tariful pe 1 zi / oră + `1.5x` tariful pe zi / zi (termen 18:00), plafonat la `garantieBani`; rulare automată la `15` minute + declanșare manuală Admin (`POST /api/admin/ruleaza-job-intarzieri`)
  - **Validare strictă stoc disponibil real** (`frontend/src/data/cosDemo.js`, `CatalogPage.jsx`, `EquipmentDetailPage.jsx`, `CartPage.jsx`, `GET /api/echipamente/disponibilitate` în `backend/src/routes/echipamente.js` L59-L129)

---

## Self-check Definition of Done

| Item DoD | Status | Dovadă |
|---|---|---|
| **1. Catalog & Unități Fizice (2 niveluri)** | ✅ Complet | `backend/db/01_schema.sql`, `06_seed_real_accounts_and_units.sql`, `GET /api/echipamente`, `GET /api/operator/unitati` (`backend/src/routes/operator.js` L143) |
| **2. Algoritm Preț Optim & Bani Întregi** | ✅ Complet | `backend/src/services/pricingEngine.js` L8-L184 (`ronToBani`, `calculeazaPretOptim`); verificat prin **8 cazuri** (inclusiv test explicit de 9 zile) + **3 teste** bani întregi în `backend/tests/p04.test.js` |
| **3. Disponibilitate pe interval & Stoc strict în coș** | ✅ Complet | `GET /api/echipamente/disponibilitate` (`echipamente.js` L59-L129), `POST /api/rezervari` (`rezervari.js` L373-L402), `cosDemo.js` (`cantitateInCosPentruEchipament`), `CatalogPage.jsx`, `EquipmentDetailPage.jsx`, `CartPage.jsx` + modal `arataMesaj` (`dialogHelper.jsx`) |
| **4. Predare tranzacțională (`SELECT FOR UPDATE`)** | ✅ Complet | `POST /api/operator/rezervari/:id/predare` (`backend/src/routes/operator.js` L176-L312); test concurență pe ultima unitate (`200 OK` vs `409 Conflict`) în `backend/tests/p04.test.js` |
| **5. Retur parțial & Reținere garanție** | ✅ Complet | `POST /api/operator/rezervari/:id/retur-partial` (`operator.js` L316-L490), `OperatorPredareReturPage.jsx`; test retur parțial (2 din 3 unități) în `backend/tests/p04.test.js` |
| **6. Reputație client & Blacklist automat/manual** | ✅ Complet | `backend/src/services/reputatieService.js` L11-L73, `PATCH /api/admin/utilizatori/:id/blacklist` (`admin.js` L504), `ReputatieBadge.jsx`; **2 teste** `blacklist_ridicat_la` în `backend/tests/p04.test.js` |
| **7. Object Storage MinIO S3 + Magic Bytes** | ✅ Complet | `backend/src/services/s3Storage.js`, `POST /api/operator/upload-dauna` (`operator.js` L112), `POST /api/admin/upload-imagine` (`admin.js` L38), proxy `/rentcam-media/` în `frontend/nginx.conf` |
| **8. Late Fee Job & Notificări SMTP** | ✅ Complet | `backend/src/services/lateFeeJob.js` (interval 15 min), `emailService.js` (Mailpit `:1025`), `POST /api/admin/ruleaza-job-intarzieri` (`admin.js` L913) |
| **9. RBAC & Tranziție Admin → Operator** | ✅ Complet | `App.jsx`, `Navbar.jsx`, `AdminNavigation.jsx`, `OperatorDashboardPage.jsx`, `OperatorPredareReturPage.jsx`, `OperatorStocuriPage.jsx`, `AdminCatalogPage.jsx` (badge „Epuizat”), `backend/src/middleware/auth.js` |
| **10. Documentație, Ledger & CI** | ✅ Complet | `README.md`, `API.md`, `INTERVIEW.md`, `DATA.md`, `AI_LOG.md` (12 intrări), `docs/agents/DECISIONS.md` (8 decizii `approved`), `CONTRACTS.md` (`C-001` `approved`), `ledger-lint.py` (`✓ ledger ok`), `.github/workflows/ci.yml` |
| **11. Teste automate & Git history** | ✅ Complet | `cd backend && npm test` → **17/17 teste trecute, 6 suite, 0 eșecuri**; **37+ commit-uri** pe **10 zile distincte** (`2026-11-11` → `2026-12-03`) |

---

## Ce nu am terminat și de ce
- **Integrare gateway de plată real (Stripe/Netopia)**: Plățile și preautorizarea garanției sunt simulate contabil în RON/bani întregi la predare și retur, deoarece proiectul rulează în mediu local/demo fără procesator de plăți cu cardul în producție.
- **Autentificare OAuth2 / 2FA**: Autentificarea folosește JWT + `bcryptjs` + rate-limiter și resetare parolă prin SMTP/Mailpit, suficient pentru cerințele RBAC (`client`, `operator`, `admin`) ale cursului.

---

## Cum verifici twist-ul în 2 minute
1. **Deschide aplicația** la Live URL ([https://route-computing-boxed-dale.trycloudflare.com](https://route-computing-boxed-dale.trycloudflare.com)) sau `http://localhost:5173`.
2. **Test Stoc & Coș (Client)**: Autentifică-te cu `client@studionord.ro` / `parola123` (buton Demo Client), adaugă un echipament în coș până la limita `stoc_disponibil`, apoi mai apasă „Adaugă în coș” sau `+` în `/cos` → acțiunea este blocată pe loc cu modalul `arataMesaj`.
3. **Test Operator & Admin (Ghișeu + Retur Parțial + Blacklist + Epuizat)**:
   - Autentifică-te cu `admin@rentcam.ro` / `parola123` (buton Demo Admin) → verifică în `/admin` badge-ul **„Epuizat”** la echipamentele cu stoc `0`.
   - Apasă **„📋 Panou Ghișeu”** din Navbar (sau **„📋 Ghișeu Operator”** din Admin) → accesezi `/operator`, `/operator/predare-retur` și `/operator/stocuri` fără redirecționări.
   - În `/operator/predare-retur`, execută predarea cu unități fizice alocate (`SELECT ... FOR UPDATE`) și apoi un retur parțial sau cu daună foto S3.
4. **Verificare teste automate**: Rulează `docker compose exec backend npm test` (sau `cd backend && npm test`) → **17/17 teste trecute**.
