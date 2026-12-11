# StepPrep

StepPrep is a prerequisite-based exam planner built with React 18, Node.js/Express, and MongoDB/Mongoose. Students enter their exam timetable, syllabus units and topics, topic prerequisites, notes, and weekly study availability to generate a deterministic day-by-day study and revision schedule.

## Tech Stack

- **Frontend:** React 18, Vite 6, React Router v6, plain CSS with CSS variables (`tokens.css`, `base.css`, `utilities.css`), Recharts, date-fns, React Hook Form + Zod, Axios, Phosphor Icons.
- **Backend:** Node.js 20+, Express 4, Mongoose 8, JWT (`httpOnly` access + refresh cookies), bcryptjs, Zod, Helmet, CORS, express-rate-limit, express-mongo-sanitize, Multer, pdf-parse, Mammoth, PDFKit, Nodemailer, node-cron.
- **Testing:** Jest + Supertest + mongodb-memory-server (backend), Vitest + React Testing Library (frontend).

## Project Structure

- `client/`: React SPA (`src/api`, `src/components`, `src/features`, `src/hooks`, `src/layouts`, `src/pages`, `src/styles`, `tests/`)
- `server/`: Express REST API (`src/config`, `src/models`, `src/routes`, `src/controllers`, `src/services`, `src/middleware`, `src/validators`, `src/jobs`, `src/scripts`, `tests/`)
- `docs/`: `API.md`, `TEST_PLAN.md`, `DEPLOYMENT.md`

## Setup and Scripts

1. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
2. Configure environment files from `.env.example` in both `server/` and `client/`:
   - `server/.env`: `PORT`, `MONGODB_URI`, `USE_MEMORY_DB` (`true` for local dev without local `mongod`, `false` in production), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_ORIGIN`
   - `client/.env`: `VITE_API_URL`
3. Seed demo data (if using a persistent MongoDB instance):
   ```bash
   npm run seed
   ```
   Demo credentials:
   - Email: `demo@stepprep.local`
   - Password: `StepPrepDemo2026!`
4. Run development servers:
   ```bash
   npm run dev:server
   npm run dev:client
   ```
5. Run automated tests and production build:
   ```bash
   npm test
   npm run build
   ```

## Planner Algorithm (`server/src/services/plannerService.js`)

1. **Windows:** For each exam, `revisionDays = clamp(round(0.2 * daysAvailable), 1, 10)` (or user override). Learning sessions run from start date up to `examDate - revisionDays - 1`; revision runs during the final `revisionDays` before the exam.
2. **Cycle Rejection:** Validates the prerequisite DAG and rejects cycles with exact topic names. Topics already marked `studied` or `revised` skip the learning queue and enter revision directly.
3. **Priority Score:** `0.40 * weightageNorm + 0.25 * importanceNorm + 0.20 * (1 - confidenceNorm) + 0.15 * difficultyNorm`, propagated upward so prerequisites inherit at least the highest priority of their dependents.
4. **Topological & Load-Weighted Allocation:** Schedules unlocked topics in priority order, selecting subjects by nearest exam and highest remaining-hours-to-days ratio while interleaving subjects across the day and respecting weekday availability and blackout dates.
5. **Spaced & Final Revision:** Adds `+1, +3, +7, +14` day spaced revisions and fills each exam's revision window ranked by `(1 - confidenceNorm) * weightage`. The day before the exam contains light revision and checklist review only.
6. **Overflow & Rescheduling:** Any unscheduled topic hours appear in `atRiskReport` with exact `hoursShort`. `rescheduleMissed` moves missed sessions forward from today respecting prerequisites and locked sessions.

## Architecture & Live Links

- **Local Development URLs:** Frontend `http://localhost:5173`, Backend `http://localhost:5000/api/v1/health`, Rubric Overview `/overview`.
- **Production Deployment:** See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for MongoDB Atlas, Render, and Vercel/Netlify instructions. External cloud URLs are configured after provisioning your Atlas, Render, and Vercel/Netlify accounts.
