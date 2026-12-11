# StepPrep Deployment Guide

## 1. MongoDB Atlas Setup

1. Create a free M0 Atlas cluster.
2. In **Network Access**, add the outbound IP addresses of your Render web service (or `0.0.0.0/0` only if dynamic outbound IPs require it, paired with strong credentials).
3. In **Database Access**, create a least-privilege database user with `readWrite` role scoped only to the `stepprep` database.
4. Copy the `mongodb+srv://...` connection string as `MONGODB_URI`.

## 2. Backend Deployment on Render

1. Create a new **Web Service** pointing to `server/` (or use `render.yaml` at repo root).
2. Build command: `npm install`
3. Start command: `npm start`
4. Health check path: `/api/v1/health`
5. Set environment variables:
   - `NODE_ENV=production`
   - `PORT=10000`
   - `USE_MEMORY_DB=false`
   - `MONGODB_URI=<your-atlas-uri>`
   - `JWT_ACCESS_SECRET=<random-64-char-secret>`
   - `JWT_REFRESH_SECRET=<random-64-char-secret>`
   - `CLIENT_ORIGIN=https://<your-frontend-domain>`
   - Optional SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`)
6. Seed the demo user on production once:
   ```bash
   node src/scripts/seed.js
   ```

## 3. Frontend Deployment on Vercel or Netlify

1. Set root directory to `client/`.
2. Build command: `npm run build`
3. Output directory: `dist`
4. Environment variable:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api/v1`
5. SPA routing rewrites are preconfigured in `client/vercel.json` (Vercel) and `client/public/_redirects` (Netlify) so deep links like `/overview` and `/app/plan` resolve to `index.html`.
6. Cross-domain cookies: in production (`NODE_ENV=production`), `server/src/utils/tokens.js` sets `httpOnly: true`, `secure: true`, and `sameSite: 'none'`, and `server/src/app.js` enforces `cors({ origin: CLIENT_ORIGIN, credentials: true })`.
