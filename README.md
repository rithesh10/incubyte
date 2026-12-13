# Event Ticket Booking System

A full-stack event ticket booking application built for the Incubyte TDD kata. Users can discover upcoming events, search and filter listings, book tickets, and cancel eligible bookings. Administrators can create and manage events and add seat capacity.

The repository has two independent npm projects: an Express + TypeScript API in `incubyte/` and a React + TypeScript + Tailwind CSS single-page app in `frontend/`. MongoDB Atlas is used for persistence. Booking and cancellation logic uses MongoDB transactions to keep booking records and available seat counts in sync.

## Features

- User registration and login with bcrypt password hashing and JWT authentication.
- Public event discovery and search by event name, venue, category, date range, and ticket-price range.
- Booking with positive whole-number ticket quantities, sufficient-seat checks, and total-price snapshots.
- Booking history and cancellation by the booking owner before the event starts; cancelled tickets return to the event inventory.
- Admin-only event creation, editing, deletion, and seat additions.
- A responsive event-zine interface with category filters, booking dialogs, and an account view for tickets.
- Unit and Atlas-backed integration tests.

## Screenshots

Captured from the running frontend connected to the configured MongoDB Atlas database on 13 December 2026. The event listings reflect database contents at capture time.

### Event discovery

![Event discovery page](screenshots/event-discovery.png)

### Booking tickets

![Booking dialog](screenshots/booking-dialog.png)

### Sign in

![Sign-in dialog](screenshots/booking-dialog-signin.png)

## Prerequisites

- Node.js 20.19 or newer and npm.
- MongoDB Atlas, or a MongoDB replica set. Booking and cancellation operations require transaction support.
- A MongoDB connection URI and a JWT signing secret.

## Run locally

Run the backend and frontend in separate terminals.

### 1. Configure and start the backend

```powershell
cd incubyte
npm install
Copy-Item .env.example .env
```

Edit `incubyte/.env` and set:

```env
DATABASE_URL=mongodb+srv://<username>:<password>@<cluster>/<database>
JWT_SECRET=<a-long-random-secret>
PORT=4000
CORS_ORIGIN=http://localhost:5173
```

Generate a random JWT secret with Node.js if needed:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Build and start the API:

```powershell
npm run build
npm run dev
```

The API listens on `http://localhost:4000` by default. `CORS_ORIGIN` is a comma-separated allowlist of frontend origins; for example, use `http://localhost:5173` locally or set your deployed frontend origin in production.

### 2. Seed an administrator (optional)

Public registration always creates a regular user. To create an administrator, add these values to the backend `.env` file:

```env
ADMIN_NAME=Your Name
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<a-strong-password-of-at-least-8-characters>
```

Then, from `incubyte/`, run:

```powershell
npm run seed:admin
```

The command is safe to repeat for an existing admin email. It will not promote an existing regular account. Remove the `ADMIN_*` variables from `.env` after seeding if they are no longer needed.

### 3. Configure and start the frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

`frontend/.env` should point to the backend:

```env
VITE_API_URL=http://localhost:4000
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The backend must be running for API-backed data and actions.

Do not commit either `.env` file. The frontend only needs the public API URL; never put database credentials or JWT secrets in frontend environment variables.

## API routes

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a regular user |
| `POST` | `/api/auth/login` | Public | Log in and receive an access token |
| `POST` | `/api/auth/logout` | Authenticated | Confirm logout; the client discards its token |
| `PATCH` | `/api/auth/profile` | Authenticated | Update the current user's name or email |
| `GET` | `/api/events` | Public | List upcoming events |
| `GET` | `/api/events/search` | Public | Search and filter events |
| `POST` | `/api/events` | Admin | Create an event |
| `PUT` | `/api/events/:id` | Admin | Update an event |
| `DELETE` | `/api/events/:id` | Admin | Delete an event |
| `POST` | `/api/bookings/events/:id/bookings` | Authenticated | Book tickets for an event |
| `POST` | `/api/bookings/events/:id/seats` | Admin | Add available seats |
| `GET` | `/api/bookings/my` | Authenticated | List the current user's bookings |
| `PATCH` | `/api/bookings/:id/cancel` | Authenticated owner | Cancel an eligible booking |

Search accepts `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, and `maxPrice` query parameters.

## Tests and builds

Run these commands from `incubyte/`:

```powershell
# All unit and integration tests
npm test

# Unit tests only
npm test -- tests/unit

# Atlas-backed integration tests only
npm run test:integration

# Coverage report
npm run test:coverage

# Backend TypeScript build
npm run build
```

Integration tests require `DATABASE_URL`. They connect to dedicated databases named `incubyte_auth_test`, `incubyte_event_test`, and `incubyte_booking_test`; they do not use the application database name. The suites clear their test collections during setup and teardown. The latest full run passed **191 tests across 6 test files**; see the [summary report](incubyte/test-results-full.txt) or [detailed report listing every test case](incubyte/test-report-all-cases.txt).

The frontend has a separate production build. From `frontend/`, run:

```powershell
npm run build
```

## Project layout

```text
.
├── frontend/
│   ├── src/
│   │   ├── components/     # auth, bookings, events, layout, shared UI
│   │   ├── api.ts
│   │   └── App.tsx
│   └── package.json
├── incubyte/
│   ├── src/                # Express API, controllers, models, routes
│   ├── tests/              # unit and integration suites
│   ├── reports/
│   └── package.json
├── screenshots/
└── README.md
```

## My AI Usage

I used **OpenAI ChatGPT** during development. I asked it to explain TypeScript, Express, MongoDB, and testing concepts; help draft and refactor backend controllers and tests; diagnose TypeScript and API issues; and build the React component structure and event-booking interface. I also used the `frontend-design` skill to establish the UI's Lo-Fi event-zine visual direction.

AI assistance sped up scaffolding, surfaced implementation options, and helped me work through test failures. Its first suggestions were not always complete: I checked them against the actual routes and data, caught issues such as filtered event searches including past dates, and verified fixes with unit tests, Atlas-backed integration tests, and production builds. I remain responsible for understanding and reviewing the submitted code.
