const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const mongoSanitize = require('express-mongo-sanitize');
const path = require('path');
const env = require('./config/env');
const { getDbStatus } = require('./config/db');
const { sendSuccess } = require('./utils/apiResponse');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const examRoutes = require('./routes/examRoutes');
const unitRoutes = require('./routes/unitRoutes');
const topicRoutes = require('./routes/topicRoutes');
const syllabusRoutes = require('./routes/syllabusRoutes');
const planRoutes = require('./routes/planRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const noteRoutes = require('./routes/noteRoutes');
const flashcardRoutes = require('./routes/flashcardRoutes');
const testRoutes = require('./routes/testRoutes');
const questionRoutes = require('./routes/questionRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const libraryRoutes = require('./routes/libraryRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const timetableRoutes = require('./routes/timetableRoutes');
const resetRoutes = require('./routes/resetRoutes');
const exportController = require('./controllers/exportController');
const requireAuth = require('./middleware/auth');

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = env.clientOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

// gzip/deflate for JSON and text responses (the host terminates TLS/HTTP2 in front of this).
app.use(compression({ threshold: 1024 }));

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
  // Log slow requests (> 200 ms) so they are easy to find in the host's logs.
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      if (ms > 200) console.warn(`[slow] ${req.method} ${req.originalUrl.split('?')[0]} ${Math.round(ms)}ms`);
    });
    next();
  });
}

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(mongoSanitize());

app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '1h', etag: true }));

app.get('/api/v1/health', (req, res) => {
  const dbStatus = getDbStatus();
  return sendSuccess(res, {
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    database: dbStatus,
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/subjects', subjectRoutes);
app.use('/api/v1/exams', examRoutes);
app.use('/api/v1/units', unitRoutes);
app.use('/api/v1/topics', topicRoutes);
app.use('/api/v1/syllabus', syllabusRoutes);
app.use('/api/v1/plans', planRoutes);
app.use('/api/v1/sessions', sessionRoutes);
app.use('/api/v1/notes', noteRoutes);
app.use('/api/v1/flashcards', flashcardRoutes);
app.use('/api/v1/tests', testRoutes);
app.use('/api/v1/questions', questionRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/library', libraryRoutes);
app.use('/api/v1/reminders', reminderRoutes);
app.use('/api/v1/timetable', timetableRoutes);
app.use('/api/v1/reset', resetRoutes);
app.get('/api/v1/calendar.ics', requireAuth, exportController.exportCalendarIcs);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
