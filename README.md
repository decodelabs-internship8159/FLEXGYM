# FLEXGYM — Gym Membership & Fitness Management System

This ZIP continues the same Phase 1 + Phase 2 project. It does not create a separate project or remove the existing modules.

## Included modules

### Phase 1
- Login and member registration with Admin, Trainer and Member roles
- Role-based dashboards
- Membership plans, member assignment and renewal
- Attendance recording
- Database-backed in-app notifications and scheduled checks

### Phase 2
- Workout plan creation, exercises and member assignment
- Fitness progress measurements
- Admin reports and analytics
- Payment entry and downloadable PDF receipts
- Member search and membership filters
- Profile editing and password change
- Gym settings used on PDF receipts

## Requirements
- Node.js 18 or newer
- MySQL 8 or newer (MySQL Server must be running)
- VS Code

## Setup — follow in this order

1. Extract the ZIP. In VS Code open the extracted **Gym_Fitness_Management** folder. Open a terminal and run `dir`. You must see `package.json`, `backend`, `frontend` and `database` in that same folder. If you do not, open the inner folder that contains `package.json`.
2. Start **MySQL Server** (not only MySQL Workbench).
3. Open `database/database.sql` in MySQL Workbench, connect to your local server, and execute the complete script. It creates the `gym_fitness` database and tables.
4. In VS Code, copy `backend/.env.example` and name the copy `.env` inside the **backend** folder. Edit `backend/.env` and enter your own MySQL username and password. Example for a local MySQL setup:

   ```env
   PORT=5000
   CLIENT_URL=http://localhost:5173
   JWT_SECRET=change-this-local-secret-before-deployment
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=YOUR_MYSQL_PASSWORD
   DB_NAME=gym_fitness
   ```

   Replace `YOUR_MYSQL_PASSWORD` with your actual MySQL password. If your local MySQL root account has no password, leave `DB_PASSWORD=` blank.

5. Run these commands from the folder where the root `package.json` is visible, one at a time:

   ```powershell
   npm.cmd install
   npm.cmd run install:all
   npm.cmd run seed
   npm.cmd run dev
   ```

6. Keep the terminal running and open `http://localhost:5173`.
7. Check database status at `http://localhost:5000/api/health`. It should show `"database":"connected"`.

## Demo login accounts
Run `npm.cmd run seed` after MySQL and the database are ready.

- Admin: `admin@gym.local` / `Admin@123`
- Trainer: `trainer@gym.local` / `Trainer@123`
- Member: `member@gym.local` / `Member@123`

Use these demo accounts on the **Sign in** screen. Do not enter the `.local` demo email on the **Create account** screen. New registrations require an email ending in `.com` or `.edu` and a password of at least 8 characters.

## Troubleshooting
- If the page says it cannot connect to the database, check that the MySQL **Server** is running, the SQL script was executed, and `backend/.env` contains the correct DB username/password.
- If `/api/health` says `database: disconnected`, the backend API is running but MySQL is not connected. The API health response and backend terminal provide the next error clue.
- If login says invalid email or password, run `npm.cmd run seed` from the project root and use the Admin demo account above.
- If PowerShell says `npm.ps1 cannot be loaded`, use `npm.cmd` exactly as shown.
- If npm reports `ENOENT` for `package.json`, the terminal is in the wrong folder. Use `cd` to enter the extracted folder containing the root `package.json`.
- `npm audit` warnings are dependency security notices. They do not mean the server failed to start. Do not use `npm audit fix --force` for this classroom project because it can install breaking dependency versions.

## URLs
- Frontend: http://localhost:5173
- Backend: http://localhost:5000
- Database health: http://localhost:5000/api/health
