# MDMS - Phase 2

React, TypeScript and Vite frontend with an ASP.NET Core API and PostgreSQL database. Application data is read and written directly through the .NET API.

## Start the project

Prerequisites: Node.js, .NET 10 SDK and PostgreSQL. The API uses the existing `ConnectionStrings:Default` value from local configuration or User Secrets. Do not commit a real database password.

Start the .NET API from the repository root:

```powershell
dotnet run --project backend/Mdms/Mdms.csproj --launch-profile http
```

In Development, startup applies EF Core migrations and initializes credentials for existing Phase 1 accounts. The API listens on `http://localhost:3000`; Swagger UI is at `/swagger`, and database health is at `/health`.

In another terminal, start the React app:

```bash
npm install
npm run dev
```

Vite serves the app at `http://localhost:5173`. Set `VITE_API_BASE_URL` in `.env` if the API uses a different address. The API allows the local Vite origin through CORS.

## Demo sign-in

Existing seeded accounts use the one-time Phase 2 initialization password `Meterwise@123`:

- Enterprise: `meera.kulkarni@meterwise.in`
- Zone admins: `admin.mangalore@meterwise.in`, `admin.udupi@meterwise.in`, `admin.surathkal@meterwise.in`, `admin.mulki@meterwise.in`
- End user: `customer001@example.in` (other seeded customers use the same password)

The API stores PBKDF2 password hashes, issues revocable bearer sessions, and enforces role and record scopes. New account credentials and reset links are stored in a development-only mail preview at `/dev/mailbox`; no SMTP service is configured.

The Enterprise dashboard uses Google Maps markers. Copy `.env.example` to `.env` and set `VITE_GOOGLE_MAPS_API_KEY` to enable the map. The Phase 2 extra challenges (automatic logout, localization, remembered themes, and heatmap) are not implemented.

## Database

The database is persistent: account, meter, zone, settings, alert, notification, and audit changes are saved by the API. Apply schema changes with EF Core migrations.

## Team workflow

Use one shared repository. Work on a task branch, open a pull request for review, and merge after a teammate reviews it. Keep commits small and clear so each team member's work is visible.
