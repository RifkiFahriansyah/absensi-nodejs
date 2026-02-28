# Absensi API

Node.js Express API for the Absensi (Attendance) system. Designed for deployment on Vercel.

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your database credentials:
```bash
cp .env.example .env
```

For Vercel deployment, set these as Environment Variables in your Vercel project settings.

### 3. Database Setup

Create a MySQL database and run the schema:
```bash
mysql -u your_user -p your_database < schema.sql
```

You can use any MySQL-compatible cloud database:
- **PlanetScale** (recommended for Vercel)
- **Aiven MySQL**
- **Railway MySQL**
- **TiDB Cloud**

### 4. Local Development
```bash
node api/index.js
```
Server runs on `http://localhost:3000`

### 5. Deploy to Vercel
```bash
npx vercel
```

### 6. Frontend Configuration

Set the `VITE_API_URL` environment variable in your frontend to point to the deployed API:
```
VITE_API_URL=https://your-absensi-api.vercel.app/api
```

## API Endpoints

### Auth
- `POST /api/login` — Login with email & password
- `POST /api/logout` — Logout (requires Bearer token)
- `GET /api/me` — Get current user (requires Bearer token)

### Employee (requires Bearer token)
- `GET /api/employee/dashboard` — Dashboard data
- `POST /api/employee/check-in` — Check in with GPS & photo
- `GET /api/employee/check-out-info` — Get check-out info
- `POST /api/employee/check-out` — Check out with GPS & photo
- `GET /api/employee/history?month=YYYY-MM` — Attendance history
- `GET /api/employee/leaves` — My leave requests
- `POST /api/employee/leaves` — Submit leave request

### Boss (requires Bearer token)
- `GET /api/boss/dashboard?chart_month=YYYY-MM` — Dashboard with chart
- `GET /api/boss/monitor` — Real-time employee monitoring
- `GET /api/boss/employees` — List employees
- `POST /api/boss/employees` — Create employee
- `GET /api/boss/employees/:id` — Get employee detail
- `PUT /api/boss/employees/:id` — Update employee
- `DELETE /api/boss/employees/:id` — Delete employee
- `POST /api/boss/employees/:id/reset-password` — Reset password
- `GET /api/boss/leaves` — Leave requests list
- `POST /api/boss/leaves/:id/approve` — Approve leave
- `POST /api/boss/leaves/:id/reject` — Reject leave
- `GET /api/boss/reports?month=YYYY-MM&employee_id=N` — Reports
- `GET /api/boss/settings` — Get settings
- `PUT /api/boss/settings` — Update settings
