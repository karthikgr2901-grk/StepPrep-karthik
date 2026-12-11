/** Failures carry a category so the UI can say what really went wrong (never "no timetable" for a service error). */
class TimetableError extends Error {
  constructor(code, message, status = 422, retriable = false) {
    super(message);
    this.code = code;
    this.status = status;
    this.retriable = retriable;
  }
}

function logStage(reqId, stage, data = {}) {
  // Structured, content-free logging: sizes, counts and codes only. Never file contents or secrets.
  console.log(JSON.stringify({ scope: 'timetable', reqId, stage, ...data }));
}

module.exports = { TimetableError, logStage };
