# API.md — Documentație REST API RentCam

> Base URL local: `http://localhost:5000/api` (sau prin proxy Nginx: `/api`)  
> Autentificare: Header `Authorization: Bearer <JWT_TOKEN>`  
> Format payload: `application/json` (cu excepția upload-urilor S3 `multipart/form-data`)

---

## 1. Autentificare (`/api/auth`)
Sursă: `backend/src/routes/auth.js`

| Metodă | Endpoint | Rol necesar | Descriere |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Înregistrare cont nou (`@rentcam.ro` → `operator` cu `aprobat=0`; alt domeniu → `client` cu `aprobat=1`) |
| `POST` | `/api/auth/login` | Public | Autentificare cu `email` + `parola` (rate-limited), returnează `{ token, utilizator }` |
| `GET` | `/api/auth/me` | Autentificat (`verificaToken`) | Returnează profilul utilizatorului logat |
| `POST` | `/api/auth/forgot-password` | Public | Generează token resetare parolă și trimite e-mail prin SMTP/Mailpit |
| `POST` | `/api/auth/reset-password` | Public | Setează parolă nouă pe baza tokenului de resetare |

**Exemplu `POST /api/auth/login`:**
```json
// Request
{ "email": "admin@rentcam.ro", "parola": "parola123" }

// Response 200 OK
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "utilizator": {
    "id": 3,
    "nume_complet": "Admin RentCam General",
    "email": "admin@rentcam.ro",
    "rol": "admin",
    "aprobat": 1
  }
}
```

---

## 2. Echipamente & Disponibilitate (`/api/echipamente`)
Sursă: `backend/src/routes/echipamente.js`

| Metodă | Endpoint | Rol necesar | Descriere |
|---|---|---|---|
| `GET` | `/api/echipamente/categorii` | Public | Listă categorii distincte |
| `GET` | `/api/echipamente` | Public | Listare echipamente (query: `categorie`, `q`) |
| `GET` | `/api/echipamente/disponibilitate` | Public | Calcul stoc disponibil real pe interval (query: `data_ridicare`, `data_predare`, `ids`) |
| `GET` | `/api/echipamente/:id` | Public | Detalii echipament după `id` sau `cod_echipament` |
| `PATCH` | `/api/echipamente/:id/stoc` | `operator`, `admin` | Actualizează `stoc_total`, `stoc_disponibil`, `status` |

**Exemplu `GET /api/echipamente/disponibilitate?data_ridicare=2026-12-05&data_predare=2026-12-07`:**
```json
// Response 200 OK
{
  "disponibilitate": { "1": 0, "2": 3, "3": 4, "4": 3 }
}
```

---

## 3. Rezervări (`/api/rezervari`)
Sursă: `backend/src/routes/rezervari.js`

| Metodă | Endpoint | Rol necesar | Descriere |
|---|---|---|---|
| `GET` | `/api/rezervari/mele` | Autentificat | Rezervările clientului logat, cu articole și reputație |
| `POST` | `/api/rezervari` | Autentificat | Creare rezervare tranzacțională cu verificare suprapuneri pe interval |
| `PATCH` | `/api/rezervari/:id/anulare` | Autentificat | Anulare rezervare și refacere stoc |
| `GET` | `/api/rezervari/toate` | `operator`, `admin` | Toate rezervările (query: `status`, `q`) cu reputația clienților |
| `PATCH` | `/api/rezervari/:id/status` | `operator`, `admin` | Actualizare status (`in_asteptare`, `confirmata`, `predata`, `returnata`, `anulata`) |

**Exemplu `POST /api/rezervari`:**
```json
// Request
{
  "articole": [{ "echipament_id": 2, "tip_tarif": "1 Zi", "cantitate": 1 }],
  "data_ridicare": "2026-12-05",
  "data_predare": "2026-12-07",
  "observatii": "Baterii încărcate 100%"
}
```

---

## 4. Ghișeu Operator (`/api/operator`)
Sursă: `backend/src/routes/operator.js` (toate rutele acceptă `rol === 'operator'` sau `rol === 'admin'`)

| Metodă | Endpoint | Rol necesar | Descriere |
|---|---|---|---|
| `GET` | `/api/operator/rezervari` | `operator`, `admin` | Listare rezervări cu articole și reputație client |
| `POST` | `/api/operator/upload-dauna` | `operator`, `admin` | Upload poză daună (`multipart/form-data`, câmp `imagine`) în MinIO S3 cu validare Magic Bytes & thumbnail WebP |
| `GET` | `/api/operator/unitati` | `operator`, `admin` | Listare unități fizice cu seriale și statusuri (query: `echipamentId`, `status`) |
| `POST` | `/api/operator/rezervari/:id/predare` | `operator`, `admin` | Predare tranzacțională (`SELECT ... FOR UPDATE`) și alocare unități fizice |
| `POST` | `/api/operator/rezervari/:id/retur-partial` | `operator`, `admin` | Retur parțial sau complet per unități fizice, calcul reținere garanție în bani întregi și raport daună |
| `GET` | `/api/operator/rapoarte-dauna` | `operator`, `admin` | Listare rapoarte de daună din MySQL |

---

## 5. Administrare (`/api/admin`)
Sursă: `backend/src/routes/admin.js` (toate rutele necesită `rol === 'admin'`)

| Metodă | Endpoint | Rol necesar | Descriere |
|---|---|---|---|
| `POST` | `/api/admin/upload-imagine` | `admin` | Upload imagine echipament în MinIO S3 (`multipart/form-data`) |
| `POST` | `/api/admin/echipamente` | `admin` | Adăugare echipament nou în catalog |
| `PUT` | `/api/admin/echipamente/:id` | `admin` | Actualizare completă echipament |
| `PATCH` | `/api/admin/echipamente/:id/status` | `admin` | Schimbare status operațional (`disponibil`, `mentenanta`, `indisponibil`) |
| `DELETE` | `/api/admin/echipamente/:id` | `admin` | Ștergere sau soft-delete echipament |
| `POST` | `/api/admin/categorii` | `admin` | Creare categorie nouă |
| `GET` | `/api/admin/utilizatori` | `admin` | Listare utilizatori cu reputație calculată |
| `PATCH` | `/api/admin/utilizatori/:id/blacklist` | `admin` | Aplicare / ridicare manuală Blacklist (`blacklist_ridicat_la`) |
| `PATCH` | `/api/admin/utilizatori/:id/aproba` | `admin` | Aprobare cont intern `@rentcam.ro` |
| `PATCH` | `/api/admin/utilizatori/:id/revoca-operator` | `admin` | Revocare acces operator |
| `DELETE` | `/api/admin/utilizatori/:id` | `admin` | Ștergere cont utilizator |
| `PATCH` | `/api/admin/utilizatori/:id/rol` | `admin` | Schimbare rol (`client`, `operator`, `admin`) |
| `GET` | `/api/admin/rapoarte` | `admin` | KPI financiari și operaționali agregați |
| `POST` | `/api/admin/ruleaza-job-intarzieri` | `admin` | Declanșare manuală job verificare întârzieri |

---

## 6. Health Check
- `GET /api/health` (Public) → `{ "status": "ok", "timestamp": "..." }`
