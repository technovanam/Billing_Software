// Keep Puppeteer's Chrome inside the project, so the copy downloaded during
// the Cloud Functions build is deployed with the function.
const { join } = require('path');

module.exports = {
  cacheDirectory: join(__dirname, '.cache', 'puppeteer'),
};
