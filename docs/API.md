# StepPrep REST API Reference

Base URL: `/api/v1`

All responses return JSON with the envelope:
```json
{
  "success": true,
  "data": {},
  "error": null
}
```
Errors use `success: false` and `error: { code, message, details }` with status codes `400`, `401`, `403`, `404`, `409`, `422`, or `500`.

## Public Routes

- `GET /health`: Service and database connectivity status.
- `POST /auth/register`: Create account (`name`, `email`, `password`). Sets `sp_access` and `sp_refresh` httpOnly cookies.
- `POST /auth/login`: Authenticate (`email`, `password`). Sets httpOnly cookies.
- `POST /auth/logout`: Clear refresh token hash and cookies.
- `POST /auth/refresh`: Rotate refresh token and issue new access cookie.

## Authenticated Routes (requires `sp_access` cookie or Bearer token)

- `GET /auth/me`, `PATCH /auth/password`, `DELETE /auth/account`
- `GET /users/me`, `PATCH /users/me`, `GET /users/me/export`
- `GET/POST /subjects`, `GET/PATCH/DELETE /subjects/:id`, `GET /subjects/:id/graph`
- `GET/POST /exams`, `GET/PATCH/DELETE /exams/:id`
- `GET/POST /units`, `PATCH/DELETE /units/:id`
- `GET/POST /topics`, `PATCH /topics/bulk-status`, `PATCH/DELETE /topics/:id`, `PUT /topics/:id/prerequisites`
- `POST /syllabus/parse` (text or PDF/TXT/DOCX file), `POST /syllabus/confirm`
- `POST /plans/generate`, `GET /plans/active`, `POST /plans/reschedule`, `GET /plans/at-risk`, `POST /plans/extra-revision`, `GET /plans/export.pdf`
- `GET /sessions?from&to`, `PATCH /sessions/:id`, `POST /sessions/:id/complete`
- `GET/POST /notes`, `GET/PATCH/DELETE /notes/:id`, `POST /notes/:id/attachments`
- `GET/POST /tests`, `PATCH/DELETE /tests/:id`
- `GET/POST /flashcards`, `PATCH/DELETE /flashcards/:id`, `POST /flashcards/:id/review`
- `GET/POST /questions`, `PATCH/DELETE /questions/:id`
- `GET /analytics/overview`, `GET /analytics/scores`, `GET /analytics/topics`, `GET /analytics/time`, `GET /analytics/readiness`
- `GET /calendar.ics`
- `GET /notifications`, `PATCH /notifications/:id/read`
