const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const { startCronJobs } = require('./jobs/cronJobs');
const { seedDemoData } = require('./scripts/seed');

let server = null;
let cronTasks = [];

async function start() {
  try {
    await connectDB();
    if (env.nodeEnv === 'development' && env.useMemoryDb) {
      await seedDemoData();
    }
    if (env.nodeEnv !== 'test') {
      require('./services/resetService').startPurgeJob();
      cronTasks = startCronJobs();
    }
    server = app.listen(env.port, () => {
      console.log(`StepPrep server listening on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('Failed to start StepPrep server:', err.message);
    process.exit(1);
  }
}

async function shutdown() {
  cronTasks.forEach((task) => task.stop());
  if (server) {
    server.close();
  }
  await disconnectDB();
  process.exit(0);
}

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason instanceof Error ? reason.stack || reason.message : reason);
});
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (require.main === module) {
  start();
}

module.exports = { start, shutdown };
