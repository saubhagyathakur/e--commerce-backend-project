# College Event & Registration Management System (MERN Stack)

A full-stack backend & frontend platform where college administrators and organizers create and manage campus events, and students discover, register, and track participation.

Built according to **Assignment 3: College Event & Registration Management System** requirements.

---

## 🛠 Tech Stack

- **Frontend**: React 19, Vite, Lucide Icons, Modern responsive CSS (matching the design mockup from the specification)
- **Backend**: Node.js & Express.js
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (JSON Web Tokens) with secure `bcryptjs` password hashing
- **Testing**: Jest & Supertest (Comprehensive integration test suite covering all 27 requirements)

---

## 📋 Functional Requirements Coverage

| # | Requirement | Implementation Status | Verified By |
|---|-------------|-----------------------|-------------|
| **1** | Authentication and roles | Implemented | `server/middleware/authMiddleware.js` |
| **2** | Student registration and login | Implemented | `POST /api/auth/register`, `POST /api/auth/login` |
| **3** | Secure password storage with bcrypt | Implemented | `server/models/User.js` (Salt factor 10) |
| **4** | JWT-based authentication | Implemented | Bearer token authentication & authorization |
| **5** | Roles: `student`, `organizer`, `admin` | Implemented | Role-based Access Control (RBAC) |
| **6** | Event management | Implemented | Complete CRUD lifecycle & status states |
| **7** | Create events (title, desc, venue, date, deadline, capacity) | Implemented | `POST /api/events` with strict payload validation |
| **8** | Update or cancel events | Implemented | `PUT /api/events/:id`, `PATCH /api/events/:id/cancel` |
| **9** | Display upcoming and past events | Implemented | `GET /api/events?timeframe=upcoming\|past\|all` |
| **10** | Search events by title, category, or date | Implemented | `GET /api/events?search=...&category=...&date=...` |
| **11** | Restrict event creation & management to authorized users | Implemented | Organizer/Admin only. Students receive `403 Forbidden` |
| **12** | Event registration | Implemented | `POST /api/events/:id/register` |
| **13** | Students can register for upcoming events | Implemented | Verified in tests and frontend UI |
| **14** | Prevent duplicate registrations for same event | Implemented | Returns `409 Conflict` if already registered |
| **15** | Reject registrations after deadline | Implemented | Returns `400 Bad Request` if past deadline |
| **16** | Prevent registrations when event is full | Implemented | Atomic `$expr: { $lt: ['$registeredCount', '$maxCapacity'] }` |
| **17** | Allow students to cancel their registrations | Implemented | `DELETE /api/registrations/:id` (releases seat atomically) |
| **18** | Organizer dashboard APIs | Implemented | `GET /api/dashboard/organizer` |
| **19** | Retrieve list of registered students | Implemented | `GET /api/events/:id/registrations` |
| **20** | View total registrations for each event | Implemented | Aggregates active, total, and cancelled counts |
| **21** | Track available seats and registration status | Implemented | Real-time virtuals `availableSeats`, `registrationStatus` |
| **22** | Search registered students by name or email | Implemented | `GET /api/events/:id/registrations?search=term` |
| **23** | Security and data validation | Implemented | Centralized validation & error middleware |
| **24** | Students can view only their own registrations | Implemented | `GET /api/registrations/my` scoped to `req.user._id` |
| **25** | Organizers can manage only events they are authorized to manage | Implemented | Organizers manage own events; Admin can manage all |
| **26** | Validate event dates and capacity | Implemented | Deadline ≤ Event Date, Capacity > 0 & ≥ active attendees |
| **27** | Meaningful errors for invalid IDs, duplicates & full events | Implemented | Standardized HTTP status codes (400, 401, 403, 404, 409) |

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js** (v18+)
- **MongoDB** running on `mongodb://127.0.0.1:27017`

### 2. Environment Configuration
The `.env` file is pre-configured in the project root:
```env
PORT=5050
MONGODB_URI=mongodb://127.0.0.1:27017/college_events_db
JWT_SECRET=super_secret_jwt_key_college_events_system_2026
JWT_EXPIRES_IN=7d
NODE_ENV=development
```

### 3. Seed Database with Realistic Data
Populate students, organizers, administrator, and events matching the assignment specification:
```bash
npm run seed
```

**Pre-seeded Demo Accounts (Password for all: `password123`):**
- **Student**: `gandharvkritika44@college.edu` *(Matches student screenshot)*
- **Student 2**: `alex.rivera@college.edu`
- **Organizer**: `sarah.johnson@college.edu` *(Dr. Sarah Johnson)*
- **Organizer 2**: `cultural@college.edu` *(Cultural Committee)*
- **Admin**: `admin@college.edu` *(Dean / Administrator)*

### 4. Run Automated Test Suite
Run 26 comprehensive automated integration tests:
```bash
npm test
```

### 5. Start the Application
Start the unified production server (serves both API & React UI):
```bash
npm start
```
Open **[http://localhost:5050](http://localhost:5050)** in your browser.

*(For independent frontend development with hot-reloading: `npm run client` on port 3000)*

---

## 📡 REST API Reference

### Authentication Endpoints
- `POST /api/auth/register` — Register new user (student, organizer, or admin)
- `POST /api/auth/login` — Sign in and receive JWT token
- `GET /api/auth/me` — Get current logged-in user profile

### Event Endpoints
- `GET /api/events` — List events with search (`?search=`), category (`?category=`), timeframe (`?timeframe=upcoming|past|all`), date (`?date=`)
- `GET /api/events/:id` — Get single event details with available seats and user registration status
- `POST /api/events` — Create new event *(Organizer, Admin)*
- `PUT /api/events/:id` — Update event details *(Authorized Organizer, Admin)*
- `PATCH /api/events/:id/cancel` — Cancel event *(Authorized Organizer, Admin)*
- `POST /api/events/:id/register` — Register for an event *(Student)*
- `GET /api/events/:id/registrations` — View registered attendees with search by name/email *(Authorized Organizer, Admin)*

### Registration Endpoints
- `GET /api/registrations/my` — View student's own registered events & dashboard stats *(Student)*
- `DELETE /api/registrations/:id` — Cancel registration and release seat *(Student owner, Admin)*

### Dashboard Endpoints
- `GET /api/dashboard/student` — Student statistics (Registered events, completed events, learning hours, certificates)
- `GET /api/dashboard/organizer` — Organizer metrics (Total events, attendees, occupancy rate)
