# MDMS — Meter Data Management System

A full-stack smart electricity Meter Data Management System built with **React + TypeScript + Vite**, **.NET 10 Web API**, and **PostgreSQL**.

> **Live Frontend:** `<your-deployed-frontend-url>`  
> *(Note: For live demos, run the .NET API, PostgreSQL, and reading simulator locally as described below.)*

---

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, React Router, Recharts, Leaflet, i18next (`en` / `kn`), jsPDF
- **Backend:** .NET 10, ASP.NET Core, Entity Framework Core, PostgreSQL, JWT Bearer Auth, BCrypt
- **Testing:** Vitest + React Testing Library

---

## Install & Run

### 1. Backend (.NET API + PostgreSQL)
```powershell
cd backend/Mdms
dotnet restore
dotnet ef database update
dotnet run
```
The API listens on `http://localhost:3000`. In `Development` mode, EF Core migrations, `db.json` seeding, zone coordinate backfills, and hourly top-up run automatically on startup.

### 2. Frontend (React + Vite)
```powershell
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3. Reading Simulator (Live Data)
```powershell
npm run simulate:readings -- --interval 10 --demo
```
Posts realistic diurnal consumption readings every 10s with periodic spikes and gaps to `POST /readings/ingest`.

### 4. Retention Cleanup Script
```powershell
npm run retention:cleanup
```
Calls `POST /maintenance/retention-cleanup` to remove readings and audit logs older than the saved Enterprise `dataRetentionYears` and `auditRetentionYears` settings.

### 5. Automated Tests & Build
```powershell
npm test
npm run build
```

---

## Environment Variables

| Variable | Location | Description | Example |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Frontend `.env` | Base URL of the .NET API | `http://localhost:3000` |
| `ASPNETCORE_ENVIRONMENT` | Backend | `Development` or `Production` | `Development` |
| `ConnectionStrings__Default` | Backend | PostgreSQL connection string | `Host=localhost;Port=5432;Database=mdms;...` |
| `Jwt__Key` | Backend | JWT signing key (32+ chars) | *(see `backend/Mdms/.env.example`)* |
| `Jwt__Issuer` | Backend | JWT issuer | `MdmsApi` |
| `Jwt__Audience` | Backend | JWT audience | `MdmsClient` |
| `App__FrontendUrl` | Backend | Frontend URL for emails | `http://localhost:5173` |

---

## Folder Structure
```text
MDMS/
├── backend/Mdms/           # .NET 10 API (Controllers, Services, Models, Data, Migrations)
├── scripts/                # simulateReadings.mjs, retentionCleanup.mjs, generateData.mjs
├── src/
│   ├── app/                # Router & layout
│   ├── features/           # auth, end-user, zone, enterprise
│   ├── services/           # HTTP client & API wrappers
│   └── shared/             # UI components, i18n (en/kn), useFormat, utils
├── .env.example
└── README.md
```

---

## Official Tariff & Worked Example
- **Slab 1 (0–100 units):** Rs 3.50 / unit
- **Slab 2 (101–200 units):** Rs 4.80 / unit
- **Slab 3 (> 200 units):** Rs 6.00 / unit
- **Fixed charge:** Rs 50.00 / month
- **Electricity tax:** 5% of `(energy + fixed)`
- **Due date:** 12th of the month following the billing month
- **Late fee:** Flat Rs 25.00 if unpaid after due date

**Worked example (256 units):**
- Energy: `(100 × 3.50) + (100 × 4.80) + (56 × 6.00) = 350 + 480 + 336 = Rs 1,166.00`
- Fixed: `Rs 50.00` → Subtotal: `Rs 1,216.00`
- Tax (5%): `Rs 60.80`
- **Total:** `Rs 1,276.80` (`Rs 1,301.80` if overdue)

---

## Test Accounts (Dev Password: `Mdms@123`)
| Role | Email |
| :--- | :--- |
| **Enterprise Admin** | `meera.kulkarni@meterwise.in` |
| **Zone Admin (Mangalore)** | `sahana.nayak@meterwise.in` |
| **End-User** | `ananya.rao@meterwise.in` |

---

## Known Issues
- PDF exports use English because jsPDF's built-in font does not support Kannada glyphs.
- Vitest on Windows runs with `--no-isolate --maxWorkers=1` in `package.json` to avoid worker startup timeouts.

---

## Screenshots
*(Drop presentation screenshots here)*
