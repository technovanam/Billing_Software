// Firebase entry point: the Express app as one HTTPS function, plus the
// scheduled jobs. Hosting rewrites /api/** and the other backend paths to the
// `api` function (see firebase.json), so the website calls its own origin.
//
// Plain settings come from .env.<project-id> (deployed with the function).
// Secrets live in Secret Manager: list their names in BILLAI_SECRETS in that
// file and set each value once with
//   firebase functions:secrets:set NAME
// They reach the code as ordinary environment variables.
const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { setGlobalOptions } = require('firebase-functions/v2');

const REGION = 'asia-south1'; // Mumbai
const SECRETS = String(process.env.BILLAI_SECRETS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

setGlobalOptions({ region: REGION, secrets: SECRETS });

// Loaded lazily so deploy-time analysis does not start the whole server.
let loaded;
const backend = () => (loaded ||= require('./server'));

exports.api = onRequest(
  {
    memory: '2GiB', // headless Chrome for PDFs
    cpu: 1,
    timeoutSeconds: 120,
    concurrency: 20,
    minInstances: 0,
    maxInstances: 10,
  },
  (req, res) => backend().app(req, res)
);

const job = (name) => async () => {
  try {
    await backend().jobs[name]();
  } catch (err) {
    console.error(`Scheduled job ${name} failed:`, err);
    throw err;
  }
};

const daily = { timeZone: 'Asia/Kolkata', memory: '512MiB', timeoutSeconds: 540 };
exports.recurringInvoices = onSchedule({ ...daily, schedule: 'every 15 minutes' }, job('recurringInvoices'));
exports.subscriptionLifecycle = onSchedule({ ...daily, schedule: '7 * * * *' }, job('subscriptions'));
exports.platformAnalytics = onSchedule({ ...daily, schedule: '17 * * * *' }, job('analytics'));
exports.aiStatsNightly = onSchedule({ ...daily, schedule: '30 2 * * *' }, job('aiNightly'));
