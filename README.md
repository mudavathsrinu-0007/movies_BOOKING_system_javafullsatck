# Movie Ticket Booking System (Java Full Stack)

A full-stack Movie Ticket Booking System built with **Spring Boot 4.2.0 (Java 21)**, **Spring Security + JWT**, **Spring Data JPA / Hibernate**, **MySQL 8**, and a **React + TypeScript + Tailwind CSS (Vite)** frontend.

---

## Repository Structure

```
movies_BOOKING_system_javafullsatck/
├── backend/                  # Spring Boot REST API (Java 21, Maven)
│   ├── src/main/java/com/moviebooking/
│   │   ├── config/           # SecurityConfig, CorsConfig
│   │   ├── controller/       # 8 REST Controllers (34 endpoints)
│   │   ├── dto/              # Request & Response DTOs with Bean Validation
│   │   ├── entity/           # 9 JPA Entities
│   │   ├── enums/            # Role, BookingStatus, SeatStatus
│   │   ├── exception/        # Custom exceptions & GlobalExceptionHandler
│   │   ├── repository/       # Spring Data JPA repositories + Pessimistic locking
│   │   ├── security/         # JwtService, JwtAuthenticationFilter, CustomUserDetailsService
│   │   └── service/          # Business logic & @Transactional operations
│   ├── src/main/resources/
│   │   └── application.properties
│   └── src/test/             # JUnit 5 + MockMvc integration & concurrency tests (H2)
└── frontend/                 # React + TypeScript + Vite SPA
    ├── src/
    │   ├── api/              # Axios instance with JWT interceptor
    │   ├── components/       # UI, seat layout, booking summary, admin components
    │   ├── context/          # AuthContext
    │   ├── pages/            # Customer & Admin pages
    │   ├── routes/           # ProtectedRoute & AdminRoute
    │   ├── schemas/          # Zod validation schemas
    │   └── services/         # Backend API service adapters
    └── .env.example
```

---

## Key Features

- **Authentication & RBAC**: Public customer registration (`CUSTOMER` role enforced server-side), BCrypt password hashing, stateless HS256 JWT Bearer authentication, and `ADMIN` / `CUSTOMER` role-based access control.
- **Movie, Theatre, Screen & Seat Management (Admin)**: Create/update/soft-delete movies, manage theatres and screens, and configure physical seats.
- **Show Scheduling**: Overlap detection with `PESSIMISTIC_WRITE` screen locking and automatic `ShowSeat` initialization.
- **Concurrent Double-Booking Prevention**: Transactional seat booking using `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) and `@Version` optimistic locking.
- **Server-Side Pricing & Cancellation**: Ticket totals calculated strictly on the backend; cancelling a booking preserves booking history (`CANCELLED`) and restores seat availability (`AVAILABLE`).

---

## Prerequisites

- **Java 21** (JDK 21)
- **MySQL 8.x** running on `localhost:3306`
- **Node.js 20+** and **npm**

---

## Configuration & Environment Variables

Never commit secrets or database passwords. Configure these environment variables before starting the backend:

| Variable | Description | Example |
|---|---|---|
| `DB_PASSWORD` | MySQL `root` password | `your_mysql_password` |
| `JWT_SECRET` | Base64-encoded secret (minimum 32 bytes decoded for HS256) | Output of `[Convert]::ToBase64String((1..32 \| ForEach-Object { Get-Random -Max 256 }))` |

For the frontend, copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8080/api
VITE_DEMO_MODE=false
```

---

## Running Locally

### 1. Start the Backend (`http://localhost:8080`)

In PowerShell:

```powershell
cd backend
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="your_base64_encoded_256bit_secret"
.\mvnw.cmd spring-boot:run
```

> MySQL database `movie_booking_db` is created automatically if it does not exist (`createDatabaseIfNotExist=true`), and Hibernate generates/updates all 9 tables on startup.

### 2. Run Backend Integration & Concurrency Tests (H2)

```powershell
cd backend
.\mvnw.cmd test
```

### 3. Start the Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm ci
npm run dev -- --port 5173
```

---

## Provisioning an Admin User

Public registration (`/api/auth/register`) always creates a `CUSTOMER` account. To promote a user to `ADMIN` locally:

```sql
USE movie_booking_db;
UPDATE users SET role = 'ADMIN' WHERE email = 'your_admin_email@example.com';
```

---

## API Overview

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`
- **Users**: `GET /api/users/me`, `GET /api/admin/users`, `GET /api/admin/users/{id}`
- **Movies**: `GET /api/movies`, `/search`, `/genre`, `/language`, `/{id}`; Admin `POST/PUT/DELETE /api/movies`
- **Theatres**: `GET /api/theatres`, `/{id}`, `/city`; Admin `POST/PUT /api/theatres`
- **Screens & Seats (Admin)**: `POST/GET /api/screens`, `POST /api/seats`, `GET /api/seats/screen/{screenId}`
- **Shows**: `GET /api/shows`, `/{id}`, `/movie/{movieId}`, `/{showId}/seats`; Admin `POST /api/shows`
- **Bookings**: Customer `POST /api/bookings`, `GET /api/bookings/my`, `GET /api/bookings/{id}`, `PATCH /api/bookings/{id}/cancel`; Admin `GET /api/admin/bookings`
