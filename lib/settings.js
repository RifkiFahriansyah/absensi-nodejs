/**
 * Helper to get settings (with auto-create default)
 */
const { queryOne, insert } = require('./db');

async function getSettings() {
  let settings = await queryOne('SELECT * FROM settings WHERE id = 1');
  if (!settings) {
    await insert(
      `INSERT INTO settings (id, office_lat, office_long, radius_meter, work_start, late_tolerance_minutes, created_at, updated_at)
       VALUES (1, -6.2000000, 106.8166670, 75, '08:00:00', 15, NOW(), NOW())`
    );
    settings = await queryOne('SELECT * FROM settings WHERE id = 1');
  }
  return settings;
}

module.exports = { getSettings };
