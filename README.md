# RentCam — Platformă de Închiriere Echipamente Foto, Video & Audio

> **Live URL (HTTPS):** [https://route-computing-boxed-dale.trycloudflare.com](https://route-computing-boxed-dale.trycloudflare.com)  
> Aplicație web completă dedicată companiilor de producție, cineaștilor independenți, fotografilor și creatorilor de conținut pentru rezervarea, gestionarea și urmărirea inventarului de echipamente profesionale.

---

## 1. Scope & Obiective

**RentCam** rezolvă provocările operaționale din industria închirierilor foto/video:
- **Catalog dinamic cu calcul tarifar optimizat**: Clienții pot verifica disponibilitatea în timp real în funcție de intervalul orar dorit, beneficiind de aplicarea automată a celui mai avantajos palier tarifar (1 oră, 1 zi, pachet weekend sau 1 săptămână).
- **Gestiune pe două niveluri (Model vs. Unitate Fizică)**: Separarea catalogului de modele de urmărirea fiecărei unități hardware fizice unice prin număr de serie (`serial_number`), stare operațională și cod de bare.
- **Workflow securizat de check-out / check-in la ghișeu**: Verificarea checklist-ului de accesorii incluse (baterii, încărcătoare, cabluri, capace, cutie de transport), recepție cu retur parțial și documentarea daunelor prin rapoarte cu atașamente foto înainte de eliberarea garanției.
- **Trei roluri de acces (RBAC)**:
  - **Client**: Căutare, verificare calendar disponibilitate, coș de rezervare, istoric comenzi.
  - **Operator (Ghișeu)**: Dashboard preluări/returnări, scanare serie, inspecție kit accesorii, creare raport daune, blocare unități în mentenanță/curățare.
  - **Admin**: Nomenclator modele, gestiune unități fizice și numere de serie, definire paliere de preț, audit utilizatori și rapoarte de utilizare/venituri.

---

## 2. Stack Tehnologic

- **Frontend**: [React 18+](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vitejs.dev/) + [Tailwind CSS](https://tailwindcss.com/) / Vanilla CSS Tokens
- **Backend**: [Node.js + Express](https://Node.js + Express.com/) (Node.js framework modular) + [TypeScript](https://www.typescriptlang.org/)
- **Bază de date**: [MySQL 8.0+](https://www.mysql.com/) (ACID compliant, relațională)
- **Containerizare & Orchetrare**: [Docker](https://www.docker.com/) & [Docker Compose](https://docs.docker.com/compose/)

---

## 3. Identificare Client & Dataset

- **Profil client**: Casă de închiriere echipamente profesionale cinematografice, broadcast și foto (*RentCam Studio Gear S.R.L.*).
- **Natura dataset-ului**: Echipamente reale din gamele Sony Cinema Line, Canon Cinema EOS, RED Digital Cinema, Blackmagic Design, obiective anamorfice și zoom Sony G Master / Sigma Art, kituri de lumini LED Nanlite/Aputure, microfoane Sennheiser/Rode, sisteme wireless DJI Mic și suport grip/trepiede Manfrotto.
- **Specificații inventar detaliat**: Vezi [DATA.md](file:///home/balici/Work/Proiect1-Web/DATA.md) pentru inventarul complet cu 10 modele reale, numere de serie exemplificative, kituri de accesorii și matrice de tarife.

---

## 4. Variabile de Mediu Necesare (`.env`)

Creați un fișier `.env` în rădăcina proiectului (sau consultați `.env.example` odată ce codul de aplicație este inițializat):

```bash
# ==========================================
# Configurare Bază de Date MySQL
# ==========================================
MYSQL_ROOT_PASSWORD=rentcam_root_secure_pass
MYSQL_DATABASE=rentcam_db
MYSQL_USER=rentcam_app
MYSQL_PASSWORD=rentcam_app_secure_pass
MYSQL_HOST=mysql
MYSQL_PORT=3306

# ==========================================
# Configurare Backend API (Node.js + Express)
# ==========================================
PORT=4000
NODE_ENV=development
JWT_SECRET=super_secret_jwt_key_rentcam_change_in_production
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:3000

# ==========================================
# Configurare Frontend (React / Vite)
# ==========================================
VITE_API_URL=http://localhost:4000/api
VITE_APP_TITLE=RentCam - Închiriere Echipamente Foto Video
```

---

## 5. Structură Repo & Ghiduri

- `docs/agents/` — Registru formal de decizii arhitecturale ([DECISIONS.md](file:///home/balici/Work/Proiect1-Web/docs/agents/DECISIONS.md)), contracte API ([CONTRACTS.md](file:///home/balici/Work/Proiect1-Web/docs/agents/CONTRACTS.md)), întrebări deschise ([OPEN-QUESTIONS.md](file:///home/balici/Work/Proiect1-Web/docs/agents/OPEN-QUESTIONS.md)) și reguli de lucru.
- `docs/design/` — Sistemul de design, token-uri CSS și mock-uri UI interactive ([DESIGN.md](file:///home/balici/Work/Proiect1-Web/docs/design/DESIGN.md), [registry.yaml](file:///home/balici/Work/Proiect1-Web/docs/design/registry.yaml)).
- `docs/IMPLEMENTATION_PLAN.md` — Schema relațională completă MySQL, structura de foldere și pașii tehnici de execuție.
- `CONTEXT.md` — Glosarul termenilor autorizați și întrebările de clarificare.
- `DATA.md` — Setul de date demonstrativ cu echipamente reale, numere de serie și tarife.
- `INVENTORY.md` — Grila oficială de tarife, politici financiare și inventarul complet de 34 unități fizice.
- `INTERVIEW.md` — Interviul structurat operațional de predare/primire realizat cu operatorul de ghișeu.
- `AI_LOG.md` — Jurnalul cronologic de asistență AI și trasabilitate decizională.

---

## 6. Deploy Live (VPS / Cloud / Cloudflare Tunnel)

RentCam este pregătit pentru producție complet containerizată și servire securizată prin Nginx și HTTPS:

### Pasul 1: Pornire în mediu de producție
```bash
# Folosește fișierul compus de producție
docker compose -f docker-compose.prod.yml up -d --build
```
Această configurație lansează:
- **`rentcam-frontend-prod`**: Server Nginx Alpine (port 80) care servește bundle-ul React compilat optim și acționează ca reverse-proxy securizat pe `/api/` către backend și `/rentcam-media/` către S3 MinIO.
- **`rentcam-backend-prod`**: API Node.js Express securizat cu `helmet`, `express-rate-limit` și conexiune la MySQL.
- **`rentcam-mysql-prod`**: MySQL 8.0 cu volume persistente și charset `utf8mb4`.
- **`rentcam-minio-prod`**: S3 Object Storage pentru fotografii de echipamente și rapoarte de daună.
- **`rentcam-mailpit-prod`**: Serviciu SMTP și consolă Web (port 8025) pentru inspectarea tuturor notificărilor e-mail emise.

### Pasul 2: Expunere publică prin Cloudflare Tunnel (fără port-forwarding)
```bash
# Autentificare cloudflared
cloudflared tunnel login

# Creare tunnel dedicat RentCam
cloudflared tunnel create rentcam-live

# Rutare trafic către portul 80 al containerului frontend Nginx
cloudflared tunnel route dns rentcam-live rentcam.domeniu-tau.ro

# Pornire tunnel
cloudflared tunnel run --url http://localhost:80 rentcam-live
```
Toate conexiunile vor beneficia automat de certificat SSL/TLS gratuit, protecție DDoS Cloudflare și caching edge CDN.
