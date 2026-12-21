const fs = require('node:fs');
const path = require('node:path');

const logDir = path.join(__dirname, '..', 'logs');
fs.mkdirSync(logDir, { recursive: true });

const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';

const colors = {
  INFO: '\x1b[36m',
  SUCCESS: '\x1b[32m',
  WARN: '\x1b[33m',
  ERROR: '\x1b[31m',
  DEBUG: '\x1b[90m',
};

const icons = {
  INFO: 'ℹ',
  SUCCESS: '✔',
  WARN: '⚠',
  ERROR: '✖',
  DEBUG: '·',
};

const eventNames = {
  '/': 'Dashboard loaded',
  '/profile': 'Profile loaded',
  '/reminders/upcoming': 'Upcoming reminders loaded',
  '/documents': 'Documents loaded',
  '/bills': 'Bills loaded',
  '/maintenance': 'Maintenance tasks loaded',
  '/chat-stream': 'Chat request completed',
};

function fit(value, width) {
  const str = String(value ?? '');
  if (str.length > width) return str.slice(0, width - 1) + '…';
  return str.padEnd(width, ' ');
}

function safeMeta(value, key = '') {
  if (/password|token|secret|api.?key|authorization|cookie|prompt|system.?instruction/i.test(key)) {
    return '[REDACTED]';
  }

  if (value instanceof Error) {
    return { name: value.name, message: value.message, code: value.code };
  }

  if (Array.isArray(value)) return value.map((v) => safeMeta(v));

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, safeMeta(v, k)])
    );
  }

  if (typeof value === 'string') {
    return value.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]');
  }

  return value;
}

function saveLog(timestamp, level, category, message, meta) {
  const filename = `homecare-${timestamp.slice(0, 10)}.log`;
  const record = {
    timestamp,
    level,
    category,
    message,
    ...(meta && Object.keys(meta).length ? { details: meta } : {}),
  };

  try {
    fs.appendFileSync(
      path.join(logDir, filename),
      JSON.stringify(record) + '\n',
      'utf8'
    );
  } catch (err) {
    console.error('[LOGGER] File write failed:', err.message);
  }
}

function write(level, category, message, meta) {
  const now = new Date();
  const timestamp = now.toISOString();
  const time = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const details = meta ? safeMeta(meta) : {};
  const color = colors[level] || '';
  const icon = icons[level] || '·';

  if (category === 'SERVER') {
    const width = 76;
    const border = '─'.repeat(width - 2);
    const row = (left, right = '') => {
      const contentWidth = width - 4;
      const content = (left + right).slice(0, contentWidth);
      return '│ ' + content.padEnd(contentWidth, ' ') + ' │';
    };

    console.log('');
    console.log('┌' + border + '┐');
    console.log(row('HOMECARE AI', 'SERVER: RUNNING'));
    console.log('├' + border + '┤');
    console.log(row('URL: ' + (details.url || 'http://localhost:5000')));
    console.log(row('DATABASE: ' + (details.database || 'SQLite')));
    console.log('└' + border + '┘');
    console.log('');

    saveLog(timestamp, level, category, message, details);
    return;
  }

  let event = message;
  let request = category;
  let duration = '--';

  if (category === 'HTTP') {
    const route = details.route || '-';
    request = `${details.method || ''} ${route}`.trim();
    event = eventNames[route] || 'HTTP request completed';

    if (Number(details.status) >= 500) {
      event = 'Request failed';
    } else if (Number(details.status) >= 400) {
      event = 'Request needs attention';
    }

    duration = details.durationMs == null
      ? '--'
      : `${Number(details.durationMs).toLocaleString('en-US')} ms`;

    // Successful cache responses are saved to file, not printed.
    if (Number(details.status) === 304) {
      saveLog(timestamp, level, category, message, details);
      return;
    }
  } else if (category === 'GEMINI' || category === 'AI') {
    request = 'Gemini AI';
    if (/streaming request started/i.test(message)) event = 'AI response started';
    else if (/request started/i.test(message)) event = 'AI request started';
    else if (/request completed/i.test(message)) event = 'AI response completed';

    if (details.durationMs != null) {
      duration = `${Number(details.durationMs).toLocaleString('en-US')} ms`;
    }
  }

  const levelText = `${icon} ${level}`;
  let statusLabel = level === 'ERROR' ? 'FAILED' :
    level === 'WARN' ? 'WARNING' : 'SUCCESS';

  if (category === 'HTTP') {
    const status = Number(details.status || 0);
    const labels = {
      200: '200 OK',
      201: '201 CREATED',
      202: '202 ACCEPTED',
      204: '204 NO CONTENT',
      301: '301 REDIRECT',
      302: '302 REDIRECT',
      304: '304 NOT MODIFIED',
      400: '400 BAD REQUEST',
      401: '401 UNAUTHORIZED',
      403: '403 FORBIDDEN',
      404: '404 NOT FOUND',
      409: '409 CONFLICT',
      413: '413 TOO LARGE',
      415: '415 UNSUPPORTED',
      422: '422 INVALID DATA',
      429: '429 RATE LIMITED',
      500: '500 SERVER ERROR',
      502: '502 BAD GATEWAY',
      503: '503 UNAVAILABLE',
    };
    statusLabel = labels[status] || (status ? `${status} HTTP STATUS` : 'NO STATUS');
  }

  const statusColor = statusLabel.startsWith('2') || statusLabel === 'SUCCESS'
    ? '\x1b[32m'
    : statusLabel.startsWith('3')
      ? '\x1b[36m'
      : statusLabel === 'WARNING'
        ? '\x1b[33m'
        : '\x1b[31m';

  const line =
    `${DIM}${time}${RESET}  ` +
    `${color}${fit(levelText, 10)}${RESET} ` +
    `${BOLD}${fit(event, 25)}${RESET} ` +
    `${fit(request, 20)} ` +
    `${fit(duration, 10)} ` +
    `${statusColor}${statusLabel}${RESET}`;

  console.log(line);

  if (level === 'ERROR' && Object.keys(details).length) {
    console.log(`${DIM}           Details: ${JSON.stringify(details)}${RESET}`);
  }

  saveLog(timestamp, level, category, message, details);
}

module.exports = {
  info: (category, message, meta) => write('INFO', category, message, meta),
  success: (category, message, meta) => write('SUCCESS', category, message, meta),
  warn: (category, message, meta) => write('WARN', category, message, meta),
  error: (category, message, meta) => write('ERROR', category, message, meta),
  debug: (category, message, meta) => {
    if (process.env.LOG_LEVEL === 'debug') write('DEBUG', category, message, meta);
  },
};
