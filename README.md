# MDMS - Meter Data Management System

MDMS is a role-based electricity meter data platform for customers, zone administrators and enterprise operators. The React web application provides dashboards, consumption analysis, billing views, meter and user management, alerts, configuration and audit reporting.

The current implementation uses a React/TypeScript frontend and an ASP.NET Core API with PostgreSQL. Authentication uses JWT bearer tokens, and API operations are restricted by role.

## Main Features

### Shared account features

- Sign in with email and password.
- Remember a session on the browser or use a session-only login.
- Forgotten-password and reset-password workflows.
- Role-based protected routes and automatic redirect for unauthorized pages.
- JWT session validation and configurable inactivity logout.
- Profile management for name and phone number.
- Password change with server-side validation.
- Email and SMS notification preferences.
- Notification bell with unread count and mark-as-read actions.
- Per-user light/dark theme and English/Kannada language preferences.
- Responsive navigation and utility pages for maintenance, access denied, session expired, 404 and server errors.

### End-user workspace

- Energy overview with current usage, latest bill, outstanding balance and last payment.
- Consumption charts with Day, Week, Month and Year views.
- Hourly data for short ranges and daily data for longer ranges.
- Bill history with Pending, Paid and Overdue statuses.
- Bill details, daily usage, daily charges and billing totals.
- Downloadable bill PDF and printable bill view.
- Date-range meter-reading history.
- Personal alert and notification history with read/unread filtering.

### Zone administrator workspace

- Zone dashboard with active-meter count, average usage and open-alert count.
- Meter search, filtering, sorting, pagination and CSV export.
- Add and edit meters, activate/deactivate meters and perform bulk meter deactivation.
- Meter details and recent reading history.
- Customer search and management.
- Add/edit customers and customer details with assigned meters.
- Customer and meter CSV imports with pre-import validation.
- Activate/deactivate customers, with related meter status handling.
- Zone consumption reports and PDF report generation.
- Meter and date-range report filtering.
- Open/resolved and severity-based alert views.
- Zone thresholds for high/low consumption, abnormal reading frequency and inactive-meter duration.
- Zone email and SMS notification settings.

### Enterprise workspace

- Organisation overview with zone, meter and critical-alert totals.
- Zone and meter consumption charts.
- Interactive zone map and consumption heatmap.
- Zone directory with location, administrator, status and coordinates.
- Create/update zones and create zone administrator accounts.
- Activate/deactivate zones and deactivate all of a zone's active meters when required.
- Enterprise-wide meter management and activation/deactivation.
- Enterprise-wide user and role management for consumers and administrators.
- Account status analytics by join year.
- Cross-zone report summaries with current/previous-period comparison.
- Critical/warning alert review across all zones.
- Audit-log search, date filtering, CSV export and PDF export.
- Organisation policies for data retention, audit retention, auto-logout, time zone, language and currency.
- Organisation notification defaults.

## Technology Stack

- Frontend: React 19, TypeScript, Vite
- Routing: React Router
- HTTP client: Axios
- Charts: Recharts
- Map: Leaflet and React Leaflet
- PDF: jsPDF and jsPDF-AutoTable
- Internationalization: i18next
- Backend: ASP.NET Core 10, ASP.NET Controllers
- Authentication: JWT bearer authentication and BCrypt password hashing
- Database: PostgreSQL with Entity Framework Core
- Email: MailKit SMTP integration

## Project Structure

```text
src/                         React application
  app/                       Application routes
  features/                  Authentication and role workspaces
  shared/                    Shared layout, UI, i18n, utilities and services
  services/                  API clients and HTTP configuration
backend/Mdms/                ASP.NET Core API
  Controllers/               Authentication and business API endpoints
  Data/                      DbContext, migrations and data seeding
  Models/                    Entity models
  Services/                  Audit and email services
scripts/generateData.mjs     Generates the db.json seed dataset
db.json                      Generated demo/reference data
```

## Prerequisites

- Node.js and npm
- .NET 10 SDK
- PostgreSQL
- An SMTP server or mailbox service for password-reset and account emails

## Configuration

The frontend API base URL is:

```text
http://localhost:3000
```

Override it with `VITE_API_URL` in a local frontend environment file:

```env
VITE_API_URL=http://localhost:3000
```

Configure the API in `backend/Mdms/appsettings.Development.json` or through environment variables. At minimum, provide:

- PostgreSQL connection string under `ConnectionStrings:Default`
- JWT signing key, issuer and audience under `Jwt`
- SMTP host and port under `Smtp`
- Frontend URL under `App:FrontendUrl`

The JWT key must contain at least 32 characters. Do not commit real database passwords, JWT keys or SMTP credentials.

## Database Setup

Create a PostgreSQL database and set its connection string to `backend/Mdms/appsettings.json` or `backend/Mdms/appsettings.Development.json`.

In Development mode, the API:

- Applies the Entity Framework migrations automatically.
- Seeds the database from `db.json`.
- Starts the hourly top-up process.
- Assigns the development password `Mdms@123` to users that do not yet have a password.

To regenerate the local JSON seed data:

```bash
npm run generate:data
```

## Running the Application

### 1. Install frontend dependencies

```bash
npm install
```

### 2. Start PostgreSQL

Create the configured database and make sure PostgreSQL is running.

### 3. Start the API

```bash
cd backend/Mdms
dotnet run --launch-profile http
```

The API and OpenAPI development endpoint use the HTTP launch profile at `http://localhost:3000`.

The health endpoint is:

```text
GET http://localhost:3000/health
```

### 4. Start the Vite frontend

From the repository root:

```bash
npm run dev
```

Open `http://localhost:5173`.

The API allows CORS requests from `http://localhost:5173` and `http://127.0.0.1:5173`.

## Demo Accounts

The seeded project includes the following demo accounts:

| Role | Email | Password |
|---|---|---|
| Enterprise | `meera.kulkarni@meterwise.in` | `Mdms@123` |
| Zone admin | `admin.mangalore@meterwise.in` | `Mdms@123` |

Seeded zone administrator and customer accounts also use the development password. Customer accounts use generated `customer###@example.in` email addresses.

## Optional SMTP Testing

Password-reset and account-email workflows are sent through SMTP. The default configuration targets `localhost:2525`. A local SMTP/MailHog-style web inbox can be used at `http://localhost:3001/#/` when a compatible SMTP test server is running.

To test reset or account emails:

1. Start an SMTP server on the configured host and port.
2. Start the API.
3. Use forgotten password or zone/enterprise account creation.
4. Open the reset link or temporary credentials in the received email.

## Build and Validation

Build the frontend:

```bash
npm run build
```

Run ESLint:

```bash
npm run lint
```

Preview the frontend build:

```bash
npm run preview
```

Build the backend:

```bash
cd backend/Mdms
dotnet build
```

## Legacy JSON Server Command

The repository retains a JSON Server script for data exploration:

```bash
npm run server
```

This is not the authenticated PostgreSQL application API. The API clients can switch to another implementation by setting `VITE_API_URL`, or can use JSON Server at `http://localhost:3000` only if the ASP.NET Core API is not started on the same port.
