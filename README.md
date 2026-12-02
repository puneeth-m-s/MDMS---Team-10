# MDMS · Phase 1

React, TypeScript and Vite frontend with a read-only ASP.NET Core Web API and PostgreSQL backend for the Meter Data Management System.

## Start the project

```bash
npm install
npm run generate:data
```

Open two terminals in the project folder:

```bash
npm run server
```

```bash
npm run dev
```

Vite serves the app at `http://localhost:5173`. JSON Server serves the read-only demo data at `http://localhost:3000`.

## Run the .NET backend

The React frontend remains unchanged and requests its API from `http://localhost:3000`. Run either JSON Server or the .NET API on that port, not both. The .NET API reads from PostgreSQL and seeds an empty development database from the repository's `db.json`.

Prerequisites: .NET 10 SDK and PostgreSQL. Create a local `mdms_db` database, then set the backend connection string with User Secrets (do not commit a real password):

```powershell
dotnet user-secrets init --project backend/Mdms/Mdms.csproj
dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Port=5432;Database=mdms_db;Username=postgres;Password=YOUR_LOCAL_PASSWORD" --project backend/Mdms/Mdms.csproj
```

Start the API from the repository root:

```powershell
dotnet run --project backend/Mdms/Mdms.csproj --launch-profile http
```

In Development, startup applies EF Core migrations and seeds PostgreSQL if it is empty. The API listens on `http://localhost:3000`; Swagger UI is at `http://localhost:3000/swagger`, and the database health check is at `/health`. The API exposes read-only GET endpoints at the same resource paths the React app already requests, such as `/meters`, `/readings` and `/bills`.

If the .NET SDK does not have the EF Core CLI installed, install it once and run migrations manually with:

```powershell
dotnet tool install --global dotnet-ef
dotnet ef database update --project backend/Mdms/Mdms.csproj --startup-project backend/Mdms/Mdms.csproj
```

Regenerate sample records with `npm run generate:data` before seeding a fresh development database. The seed runs only when the database has no zones; to refresh an already seeded database, use a separate development database or clear it intentionally before starting the API.

Open `/login` and choose one of the temporary End-user, Zone admin or Enterprise links to enter that workspace. The login, reset, management and settings forms validate their inputs, but Phase 1 does not save changes or perform real authentication, payments or email delivery.

## Regenerate demo data

`npm run generate:data` runs `scripts/generateData.mjs` to write the sample zones, users, meters, bills, readings, chart series, alerts, notifications, audit logs and settings to `db.json`.

All app data requests use GET through the shared Axios instance in `src/services/http.ts`. Filtering, sorting and pagination for tables are sent to the active data server (JSON Server or the .NET API).

## Team workflow

Use one shared repository. Work on a task branch, open a pull request for review, and merge after a teammate reviews it. Keep commits small and clear so each team member's work is visible.
