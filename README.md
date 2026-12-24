# Doctor Appointment — Backend API

Express 5 + TypeScript + Prisma + PostgreSQL API for the doctor appointment
platform. The API is modular: each domain lives in `src/modules/<name>` with its
own routes, controller, service and Zod validation.

## Stack

- Node.js, Express 5, TypeScript
- Prisma ORM + PostgreSQL
- Zod validation
- JWT auth (bearer access + rotating refresh tokens) and Google OAuth
- SSLCommerz sandbox payments
- bcrypt password hashing, with CORS locked to the frontend origin

## Requirements

- Node.js 20+
- PostgreSQL 14+
- An SSLCommerz sandbox store (only needed to test online payments)

## Setup

```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate dev      # create the schema
npm run db:seed             # seed admin, doctors, specializations, patients
npm run dev                 # http://localhost:5000
```

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start with `tsx watch` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server |
| `npx prisma migrate dev` | Apply migrations |
| `npm run db:seed` | Seed demo data |
| `npx prisma studio` | Browse the database |

## Environment variables

See `.env.example`. The important ones:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | API port (default `5000`) |
| `FRONTEND_URL` | Allowed CORS origin, e.g. `http://localhost:3000` |
| `JWT_ACCESS_SECRET` | Secret for access tokens |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime (default `5m`) |
| `REFRESH_TOKEN_EXPIRES_DAYS` | Refresh token lifetime |
| `ACCESS_TOKEN_COOKIE_NAME` | Legacy access cookie name, cleared on logout (default `access_token`) |
| `REFRESH_TOKEN_COOKIE_NAME` | Legacy refresh cookie name, cleared on logout (default `refresh_token`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` | Google OAuth |
| `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWORD` | Sandbox credentials |
| `SSLCOMMERZ_SANDBOX` | `true` for sandbox |
| `BACKEND_URL` | Public URL used in SSLCommerz callbacks |

## Seeded accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@gmail.com` | `Admin@123` |
| Doctor (demo) | `doctor@gmail.com` | `Doctor@123` |
| Patient (demo) | `patient@gmail.com` | `Patient@123` |
| Doctors (sample) | `sarah@doctor.local`, `tanvir@doctor.local`, … | Same `Doctor@123` |

The seed creates one demo account per role (`<role>@gmail.com`). The demo doctor
and patient come with a doctor/patient profile, so their dashboards and booking
flow work immediately. The 15 sample doctors are seeded with availability and
the next week of slots, and their password is shared with the demo doctor.

## Module map

| Module | Responsibility |
| --- | --- |
| `auth` | Register, login, logout, refresh, `/me`, Google OAuth |
| `users` | Update own profile |
| `patients` | Patient profile read/update |
| `doctors` | Public directory, doctor profile & availability, admin CRUD |
| `specializations` | Public list, admin CRUD |
| `appointments` | Book, list, cancel, delete, doctor status transitions |
| `payments` | SSLCommerz initiate + success/fail/cancel/IPN callbacks and server-side validation |
| `notifications` | In-app notifications |
| `admin` | Stats, doctor approval, appointments, payments, patients, users |
| `public` | Landing stats, public doctors and specializations |

## API overview

All routes are prefixed with `/api`.

```
POST   /auth/register
POST   /auth/login
POST   /auth/logout
POST   /auth/refresh
GET    /auth/me
GET    /auth/google
GET    /auth/google/callback

GET    /public/stats
GET    /public/doctors
GET    /public/doctors/:id

GET    /doctors
GET    /doctors/:id
GET    /doctors/:id/slots
GET    /doctors/me
PATCH  /doctors/me
POST   /doctors/me/availability
GET    /doctors/me/availability
DELETE /doctors/me/availability/:id
POST   /doctors                    (ADMIN)
DELETE /doctors/:id                (ADMIN)
POST   /doctors/:id/slots/generate (DOCTOR/ADMIN)

GET    /patients/me
PATCH  /patients/me

GET    /specializations
GET    /specializations/:id
POST   /specializations            (ADMIN)
PATCH  /specializations/:id        (ADMIN)
DELETE /specializations/:id        (ADMIN)

POST   /appointments               (PATIENT)
GET    /appointments/me            (PATIENT)
GET    /appointments/:id           (PATIENT)
PATCH  /appointments/:id/cancel    (owner)
DELETE /appointments/:id           (PATIENT, unpaid/closed only)
GET    /appointments/doctor        (DOCTOR)
PATCH  /appointments/:id/confirm   (DOCTOR)
PATCH  /appointments/:id/reject    (DOCTOR)
PATCH  /appointments/:id/complete  (DOCTOR)

POST   /payments/initiate          (PATIENT)
POST   /payments/success
POST   /payments/fail
POST   /payments/cancel
POST   /payments/ipn

GET    /notifications/me
GET    /notifications/me/unread-count
PATCH  /notifications/me/read-all
PATCH  /notifications/:id/read

GET    /admin/stats
GET    /admin/doctors
PATCH  /admin/doctors/:id/approval
PATCH  /admin/doctors/:id
GET    /admin/appointments
GET    /admin/appointments/:id
DELETE /admin/appointments/:id
GET    /admin/payments
GET    /admin/patients
GET    /admin/users
PATCH  /admin/users/:id
```

List endpoints accept `q`, filter, `sort`, `page` and `limit` query params and
return `{ data: [...], meta: { page, limit, total, totalPages } }`.

## Design decisions

### Token storage

Login, registration and refresh responses return a token pair in the JSON body:
a short-lived JWT access token and a rotating opaque refresh token. The client
stores them in `localStorage` and sends the access token as
`Authorization: Bearer <token>`. Refresh tokens are persisted only as SHA-256
hashes in the `refresh_tokens` table; each refresh rotates the token and revokes
the previous row. Logout revokes the submitted refresh token and clears legacy
auth cookies.

Because tokens are readable by JavaScript, the deployment relies on a strict CSP
and short access-token lifetimes. Google sign-in never puts tokens in a URL: the
OAuth callback redirects with a single-use, 60-second code that the frontend
exchanges at `POST /api/auth/google/exchange`.

The bearer transport also means `Authorization` triggers CORS preflight; CORS
remains restricted to `FRONTEND_URL`.

### Payment verification

The SSLCommerz success callback does not trust the browser. It looks up the
pending payment, calls the SSLCommerz validation endpoint with the returned
`val_id`, verifies the status and amount, then confirms the appointment and marks
the payment `PAID` in a transaction. `fail`, `cancel` and `ipn` callbacks update
the payment record accordingly.

### Atomic slot booking

`appointments.service.ts` claims the slot with
`updateMany({ where: { id, status: AVAILABLE } })` inside a transaction and
throws `409` when `count === 0`. Concurrent bookings can therefore never claim
the same slot.

### Doctor deletion

`removeDoctor` refuses when the doctor has any appointments. Otherwise it deletes
the doctor profile and remaining slots, creates (or reuses) a patient profile,
demotes the user to `PATIENT`, and revokes refresh tokens. This preserves history
instead of cascading deletes across financial records.

## Frontend

See [`../frontend`](../frontend) for the Next.js app. Set `FRONTEND_URL` to the
frontend origin so credentialed requests are allowed.
