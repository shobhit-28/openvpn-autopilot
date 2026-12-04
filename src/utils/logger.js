
const fs = require('fs');
const path = require('path');

// One JSON object per line. When the file passes MAX_SIZE it is renamed to
// autopilot.log.1 (replacing the previous one), so at most ~2 MB is kept.
const MAX_SIZE = 1024 * 1024;

let logFile = null;

/** Call once at startup; until then messages only go to the console. */
function configureLogger(directory) {
  fs.mkdirSync(directory, { recursive: true });
  logFile = path.join(directory, 'autopilot.log');
}

function rotateIfNeeded() {
  try {
    if (fs.statSync(logFile).size > MAX_SIZE) {
      fs.renameSync(logFile, `${logFile}.1`);
    }
  } catch {
    // File does not exist yet.
  }
}

function write(level, scope, message, details) {
  const entry = {
    time: new Date().toISOString(),
    level,
    scope,
    message,
    ...(details ? { details } : {})
  };

  if (level === 'error' || process.env.AUTOPILOT_DEBUG) {
    console.log(`[${scope}] ${message}`, details || '');
  }

  if (!logFile) {
    return;
  }

  try {
    rotateIfNeeded();
    fs.appendFileSync(logFile, `${JSON.stringify(entry)}\n`);
  } catch {
    // Logging must never break the app.
  }
}

/** @param {string} scope e.g. 'automation' */
function createLogger(scope) {
  return {
    info: (message, details) => write('info', scope, message, details),
    warn: (message, details) => write('warn', scope, message, details),
    error: (message, details) => write('error', scope, message, details)
  };
}

module.exports = {
  configureLogger,
  createLogger,
  getLogFile: () => logFile
};
