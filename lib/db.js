const mysql = require('mysql2/promise');

let pool = null;

function getPool() {
  if (!pool) {
    const config = {
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '3306'),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0,
      timezone: '+00:00',
      typeCast: function (field, next) {
        // Return DECIMAL as string (like Laravel)
        if (field.type === 'NEWDECIMAL') {
          const val = field.string();
          return val === null ? null : val;
        }
        // Return DATE as YYYY-MM-DD string
        if (field.type === 'DATE') {
          return field.string();
        }
        return next();
      },
    };

    // Support DATABASE_URL (e.g., from PlanetScale, Railway)
    if (process.env.DATABASE_URL) {
      const url = new URL(process.env.DATABASE_URL);
      config.host = url.hostname;
      config.port = parseInt(url.port || '3306');
      config.user = url.username;
      config.password = url.password;
      config.database = url.pathname.slice(1);
      if (url.searchParams.has('ssl') || process.env.DB_SSL === 'true') {
        config.ssl = { rejectUnauthorized: true };
      }
    }

    if (process.env.DB_SSL === 'true') {
      config.ssl = { rejectUnauthorized: false };
    }

    // Clever Cloud & most cloud MySQL providers require SSL
    // Auto-enable SSL if host is not localhost/127.0.0.1
    const host = config.host || '';
    const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!isLocalhost && !config.ssl && process.env.DB_SSL !== 'false') {
      config.ssl = { rejectUnauthorized: false };
    }

    pool = mysql.createPool(config);
  }
  return pool;
}

async function query(sql, params = []) {
  const db = getPool();
  const [rows] = await db.execute(sql, params);
  return rows;
}

async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function insert(sql, params = []) {
  const db = getPool();
  const [result] = await db.execute(sql, params);
  return result;
}

module.exports = { getPool, query, queryOne, insert };
