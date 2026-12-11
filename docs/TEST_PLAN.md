# StepPrep End-to-End Manual Test Checklist

Run this checklist against the running application (local or deployed URL).

| # | Step | Action | Expected Result |
|---|------|--------|-----------------|
| 1 | Register | Open `/register`, fill name, email, password, confirm password, submit. | Redirects to `/onboarding`, toast confirms account created, session cookie set. |
| 2 | Onboard | Complete Steps 1 to 4 (profile, weekday hours, session length, optional first exam). | Saves preferences, sets `onboardingCompleted: true`, redirects to `/app/exams` or `/app`. |
| 3 | Add exams | Open `/app/exams`, create 2 subjects and 2 exams (test clash/back-to-back warning). | Subjects and exams persist; clash or consecutive-day warning banner appears when applicable; list and calendar views toggle cleanly. |
| 4 | Import pasted syllabus | Open a subject (`/app/subjects/:id`), click Import syllabus, paste numbered outline, click Parse then Confirm. | Draft tree renders units and topics for review; confirming persists them to MongoDB. |
| 5 | Set prerequisites | Open Prerequisites on an advanced topic, select a base topic, save. Attempt to add a reverse dependency cycle. | Valid prerequisite saves and appears in dependency view; cycle is rejected with a 422 message naming the topics in the cycle. |
| 6 | Mark topics studied | Select one or more topics, click Mark studied with confidence rating. | Topic status updates to `studied` and weighted coverage bar increases. |
| 7 | Generate plan | Open `/app/plan` and click Generate plan. | Schedule renders across Week, Calendar, and Agenda views; prerequisites always precede dependents; revision window reserved; any overflow appears in At-Risk Report. |
| 8 | Complete & skip sessions | Open `/app/today`, run the focus timer, click Mark done on one session and Skip on another. | Completed session logs `StudyLog` minutes and updates topic status; skipped session updates status to `skipped`. |
| 9 | Force missed session & reschedule | Move/leave a planned session in the past (or via API/DB) and open `/app/plan`, then click Reschedule missed sessions. | Missed sessions are detected and moved forward into available slots respecting prerequisites and exam dates. |
| 10 | Add test score | Open `/app/tests`, log a mock test with marks and optional per-topic breakdown, plus a past-paper question log. | Test attempt and question log appear in tables and persist across reload. |
| 11 | View analytics | Open `/app/analytics`. | Score trend line chart, exam comparison bar chart, planned vs actual chart, adherence, weak-area table, consistency heatmap, and readiness score (with 4 inputs) render; "View as table" toggles work. |
| 12 | Export `.ics` | Open `/app/settings` and click Export calendar (`.ics`). | Downloads a valid `VCALENDAR` `.ics` file containing scheduled sessions and exams. |
| 13 | Change theme | Toggle Paper/Dark theme in Settings or top bar and reload page. | Theme updates via CSS variables and persists across page reload. |
| 14 | Delete account | In `/app/settings`, enter password in Delete account, confirm in modal. | Account and all linked user records are deleted; redirects to `/` and subsequent login fails. |
