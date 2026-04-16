# ProSamyak — Local Setup Guide

Mini Jira with Node.js + Express + MySQL running on localhost.

---

## Prerequisites

Install these before starting:

| Tool | Version | Download |
|------|---------|----------|
| Node.js | 18+ | https://nodejs.org |
| MySQL | 8.0+ | https://dev.mysql.com/downloads/ |

> **Windows users:** Use MySQL Installer. Set a root password during setup — you'll need it.
> **Mac users:** `brew install mysql` then `brew services start mysql`
> **Linux:** `sudo apt install mysql-server -y && sudo systemctl start mysql`

---

## Step 1 — Clone / Download the project

```
ProSamyak-local/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js          ← MySQL connection pool
│   │   │   └── setupDb.js     ← Creates tables + seeds demo data
│   │   ├── middleware/
│   │   │   └── auth.js        ← JWT verification
│   │   ├── routes/
│   │   │   ├── auth.js        ← /api/auth/*
│   │   │   ├── projects.js    ← /api/projects/*
│   │   │   ├── issues.js      ← /api/issues/*
│   │   │   ├── sprints.js     ← /api/sprints/*
│   │   │   ├── users.js       ← /api/users/*
│   │   │   └── activity.js    ← /api/activity
│   │   └── server.js          ← Main Express server
│   ├── package.json
│   └── .env.example
└── frontend/
    └── public/
        └── index.html         ← Complete UI (served by Express)
```

---

## Step 2 — Configure Environment

```bash
cd backend
cp .env.example .env
```

Now open `.env` and fill in your MySQL password:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_ROOT_PASSWORD_HERE
DB_NAME=ProSamyak
JWT_SECRET=any_long_random_string_here_min_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5000
```

---

## Step 3 — Install Dependencies

```bash
cd backend
npm install
```

---

## Step 4 — Setup Database

Make sure MySQL is running, then:

```bash
# Still inside the backend folder
npm run setup
```

This will:
- Create the `ProSamyak` database
- Create all 8 tables (users, projects, issues, sprints, comments, labels, etc.)
- Seed 4 demo users, 3 projects, 10 sample issues, and activity data

Expected output:
```
🚀 ProSamyak Database Setup
────────────────────────────────────────
✅ Database "ProSamyak" ready
🗑  Old tables dropped
✅ All tables created
✅ Users seeded (4 demo accounts)
✅ Projects seeded (3 projects)
✅ Issues seeded (10 issues)
✅ Comments seeded
✅ Activity log seeded

════════════════════════════════════════
✅ Setup complete!

Demo accounts:
  admin@ProSamyak.io   / admin123   (Admin)
  priya@ProSamyak.io   / manager123 (Manager)
  dev@ProSamyak.io     / dev123     (Developer)
  anika@ProSamyak.io   / anika123   (Developer)

Now run: npm run dev
Then open: http://localhost:5000
```

---

## Step 5 — Start the Server

```bash
npm run dev
```

Output:
```
✅ MySQL connected successfully
═════════════════════════════════════════════
  🚀 ProSamyak running at http://localhost:5000
  📡 API base:          http://localhost:5000/api
  🏥 Health check:      http://localhost:5000/api/health
═════════════════════════════════════════════
```

---

## Step 6 — Open the App

Open your browser and go to: **http://localhost:5000**

Login with any demo account:
- `admin@ProSamyak.io` / `admin123`
- `priya@ProSamyak.io` / `manager123`  
- `dev@ProSamyak.io` / `dev123`

---

## Troubleshooting

### "ER_ACCESS_DENIED_ERROR"
Your MySQL password in `.env` is wrong. Try:
```bash
mysql -u root -p
# Enter your password — if that works, use that same password in .env
```

### "ECONNREFUSED" — MySQL not running
```bash
# Mac
brew services start mysql

# Linux
sudo systemctl start mysql

# Windows
# Open Services → MySQL80 → Start
```

### "ER_NOT_SUPPORTED_AUTH_MODE" (MySQL 8)
```bash
mysql -u root -p
ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'your_password';
FLUSH PRIVILEGES;
```

### Port 5000 already in use
Change `PORT=5000` to `PORT=3001` in your `.env`

### Re-run setup (reset all data)
```bash
npm run setup
```
This drops and recreates everything from scratch.

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/login | Login |
| POST | /api/auth/register | Register |
| GET | /api/auth/me | Current user |
| GET | /api/projects | List projects |
| POST | /api/projects | Create project |
| GET | /api/issues | List issues (with filters) |
| POST | /api/issues | Create issue |
| PATCH | /api/issues/:id/status | Move on Kanban |
| POST | /api/issues/:id/comments | Add comment |
| GET | /api/sprints | List sprints |
| POST | /api/sprints | Create sprint |
| PATCH | /api/sprints/:id/start | Start sprint |
| PATCH | /api/sprints/:id/complete | Complete sprint |
| GET | /api/users | List team members |
| POST | /api/users | Add member (Admin only) |
| GET | /api/activity | Activity feed |

---

## MySQL Schema Overview

```
users          — id, name, email, password(hashed), role, color
projects       — id, name, key_code, description, color, owner_id
project_members— project_id, user_id, role (many-to-many)
sprints        — id, name, goal, project_id, status, start_date, end_date
issues         — id, title, description, type, priority, status, project_id, sprint_id, assignee_id, reporter_id, position
labels         — id, name, color, project_id
issue_labels   — issue_id, label_id (many-to-many)
comments       — id, content, issue_id, author_id
activities     — id, action, entity_type, entity_id, entity_name, user_id
```

---

## Tech Stack

- **Backend:** Node.js + Express
- **Database:** MySQL 8 (via mysql2 driver — uses connection pooling)
- **Auth:** JWT (jsonwebtoken + bcryptjs for hashing)
- **Frontend:** Vanilla HTML/CSS/JS (no build step needed, served directly by Express)
