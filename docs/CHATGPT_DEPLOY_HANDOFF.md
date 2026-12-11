# StepPrep Deployment Handoff (for ChatGPT)

Use this file alongside `StepPrep-source.zip` (or the GitHub repository) to deploy **StepPrep** end-to-end on **MongoDB Atlas** (database), **Render** (Express backend), and **Vercel or Netlify** (React + Vite frontend).

## 1. Repository Structure

- `server/` - Node.js 20+ / Express 4 / Mongoose 8 REST API (`package.json`, `src/server.js`, `src/app.js`, `src/scripts/seed.js`)
- `client/` - React 18 / Vite 6 / Tailwind CSS / Radix UI SPA (`package.json`, `vite.config.js`, `vercel.json`, `public/_redirects`)
- `render.yaml` - Render Web Service blueprint pointing to `server/`
- `docs/DEPLOYMENT.md` - Detailed cloud setup instructions

## 2. MongoDB Atlas Setup

1. Create a free M0 cluster on MongoDB Atlas.
2. Create a database user with `readWrite` permissions on the `stepprep` database.
3. Under **Network Access**, allow Render outbound IPs (or `0.0.0.0/0` if dynamic IPs are used).
4. Copy the `mongodb+srv://...` connection string as `MONGODB_URI`.

## 3. Backend Deployment (Render Web Service)

- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `npm start` (`node src/server.js`)
- **Health Check Path:** `/api/v1/health` (returns `{ success: true, data: { status: "ok", database: "connected" } }`)
- **Required Environment Variables:**
  - `NODE_ENV=production`
  - `PORT=10000`
  - `USE_MEMORY_DB=false`
  - `MONGODB_URI=<your-atlas-connection-string>`
  - `JWT_ACCESS_SECRET=<random-64-char-secret>`
  - `JWT_REFRESH_SECRET=<random-64-char-secret>`
  - `CLIENT_ORIGIN=https://<your-vercel-or-netlify-domain>`
- **Optional Environment Variables (Email Reminders & Cloudinary):**
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **Seed Demo Data (run once in Render Shell after deploy):**
  ```bash
  node src/scripts/seed.js
  ```
  Demo user created: `demo@stepprep.local` / `StepPrepDemo2026!`.

## 4. Frontend Deployment (Vercel or Netlify)

- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_URL=https://<your-render-service>.onrender.com/api/v1`
- **SPA Routing Rewrites (already included):**
  - Vercel: `client/vercel.json` (`/(.*)` -> `/index.html`)
  - Netlify: `client/public/_redirects` (`/* /index.html 200`)

## 5. Cross-Domain Auth & CORS Notes

- `server/src/app.js` enables `cors({ origin: allowedOrigins, credentials: true })` using `CLIENT_ORIGIN` (comma-separated origins supported).
- `server/src/utils/tokens.js` sets `httpOnly: true`, `secure: true`, and `sameSite: 'none'` automatically when `NODE_ENV=production` so `sp_access` and `sp_refresh` cookies work across the Vercel/Netlify frontend and Render backend domains.
- Note on file uploads (`Note` attachments): local disk storage (`server/uploads`) is ephemeral on Render free tier; configure `CLOUDINARY_*` or persistent disk if permanent attachment storage is needed in production.
