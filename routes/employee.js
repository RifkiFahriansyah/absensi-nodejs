const express = require('express');
const { query, queryOne, insert } = require('../lib/db');
const { authMiddleware } = require('../lib/auth');
const { validate } = require('../lib/validate');
const { isWithinRadius, getDistanceFromOffice } = require('../lib/gps');
const { getSettings } = require('../lib/settings');

const router = express.Router();

// All employee routes require auth
router.use(authMiddleware);

// Helper: get today's date string in YYYY-MM-DD
function todayStr() {
  const now = new Date();
  const options = { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' };
  // Format returns "DD/MM/YYYY" in id-ID normally, let's parse it safely
  const parts = new Intl.DateTimeFormat('id-ID', options).formatToParts(now);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  return `${year}-${month}-${day}`;
}

// Helper: get current time string in HH:MM:SS
function nowTimeStr() {
  const now = new Date();
  const options = { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
  return now.toLocaleTimeString('id-ID', options).replace(/\./g, ':');
}

// GET /api/employee/dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const today = todayStr();
    const attendance = await queryOne(
      'SELECT * FROM attendances WHERE user_id = ? AND date = ?',
      [req.user.id, today]
    );

    // Check if employee is on approved leave today
    const onLeave = await queryOne(
      `SELECT * FROM leaves WHERE user_id = ? AND status = 'approved' AND start_date <= ? AND end_date >= ?`,
      [req.user.id, today, today]
    );

    return res.json({
      user: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
      },
      attendance: attendance || null,
      onLeave: onLeave ? {
        id: onLeave.id,
        start_date: onLeave.start_date,
        end_date: onLeave.end_date,
        reason: onLeave.reason,
      } : null,
    });
  } catch (err) {
    console.error('Employee dashboard error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/employee/check-in
router.post('/check-in', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      latitude: 'required|numeric',
      longitude: 'required|numeric',
      photo: 'required|string',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    const today = todayStr();
    const userId = req.user.id;

    // Already checked in?
    const existing = await queryOne(
      'SELECT id FROM attendances WHERE user_id = ? AND date = ? AND check_in IS NOT NULL',
      [userId, today]
    );
    if (existing) {
      return res.status(422).json({ message: 'Anda sudah melakukan check-in hari ini.' });
    }

    // On approved leave?
    const onLeave = await queryOne(
      `SELECT id FROM leaves WHERE user_id = ? AND status = 'approved' AND start_date <= ? AND end_date >= ?`,
      [userId, today, today]
    );
    if (onLeave) {
      return res.status(422).json({ message: 'Anda tidak bisa absen karena sedang dalam masa cuti yang disetujui.' });
    }

    const settings = await getSettings();
    const latitude = parseFloat(req.body.latitude);
    const longitude = parseFloat(req.body.longitude);
    const officeLat = parseFloat(settings.office_lat);
    const officeLong = parseFloat(settings.office_long);

    if (!isWithinRadius(latitude, longitude, officeLat, officeLong, settings.radius_meter)) {
      const distance = getDistanceFromOffice(latitude, longitude, officeLat, officeLong);
      return res.status(422).json({
        message: `Anda berada di luar radius kantor (${distance} dari kantor). Maksimal ${settings.radius_meter} meter.`,
      });
    }

    // Determine late or on-time
    const now = new Date();
    const [wh, wm] = (settings.work_start || '08:00').toString().split(':').map(Number);
    const workStart = new Date(now);
    workStart.setHours(wh, wm, 0, 0);
    const lateThreshold = new Date(workStart.getTime() + settings.late_tolerance_minutes * 60000);
    const status = now > lateThreshold ? 'telat' : 'hadir';

    const timeNow = nowTimeStr();
    const result = await insert(
      `INSERT INTO attendances (user_id, date, check_in, check_in_lat, check_in_long, check_in_photo, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [userId, today, timeNow, latitude, longitude, req.body.photo, status]
    );

    const attendance = await queryOne('SELECT * FROM attendances WHERE id = ?', [result.insertId]);

    const message = status === 'telat'
      ? 'Check-in berhasil, tetapi Anda terlambat.'
      : 'Check-in berhasil! Selamat bekerja.';

    return res.json({ message, attendance });
  } catch (err) {
    console.error('Check-in error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/employee/check-out-info
router.get('/check-out-info', async (req, res) => {
  try {
    const today = todayStr();
    const attendance = await queryOne(
      'SELECT * FROM attendances WHERE user_id = ? AND date = ?',
      [req.user.id, today]
    );

    if (!attendance || !attendance.check_in) {
      return res.status(422).json({ message: 'Anda belum melakukan check-in hari ini.' });
    }
    if (attendance.check_out) {
      return res.status(422).json({ message: 'Anda sudah melakukan check-out hari ini.' });
    }

    return res.json({ attendance });
  } catch (err) {
    console.error('Check-out info error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/employee/check-out
router.post('/check-out', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      latitude: 'required|numeric',
      longitude: 'required|numeric',
      photo: 'required|string',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    const today = todayStr();
    const userId = req.user.id;

    const attendance = await queryOne(
      'SELECT * FROM attendances WHERE user_id = ? AND date = ? AND check_in IS NOT NULL AND check_out IS NULL',
      [userId, today]
    );
    if (!attendance) {
      return res.status(422).json({ message: 'Tidak dapat melakukan check-out.' });
    }

    // Block check-out during approved leave
    const onLeave = await queryOne(
      `SELECT id FROM leaves WHERE user_id = ? AND status = 'approved' AND start_date <= ? AND end_date >= ?`,
      [userId, today, today]
    );
    if (onLeave) {
      return res.status(422).json({ message: 'Anda tidak bisa check-out karena sedang dalam masa cuti yang disetujui.' });
    }

    const settings = await getSettings();
    const latitude = parseFloat(req.body.latitude);
    const longitude = parseFloat(req.body.longitude);
    const officeLat = parseFloat(settings.office_lat);
    const officeLong = parseFloat(settings.office_long);

    if (!isWithinRadius(latitude, longitude, officeLat, officeLong, settings.radius_meter)) {
      const distance = getDistanceFromOffice(latitude, longitude, officeLat, officeLong);
      return res.status(422).json({
        message: `Anda berada di luar radius kantor (${distance} dari kantor). Maksimal ${settings.radius_meter} meter.`,
      });
    }

    const timeNow = nowTimeStr();
    await insert(
      'UPDATE attendances SET check_out = ?, check_out_lat = ?, check_out_long = ?, check_out_photo = ?, updated_at = NOW() WHERE id = ?',
      [timeNow, latitude, longitude, req.body.photo, attendance.id]
    );

    const updated = await queryOne('SELECT * FROM attendances WHERE id = ?', [attendance.id]);

    return res.json({
      message: 'Check-out berhasil! Selamat istirahat.',
      attendance: updated,
    });
  } catch (err) {
    console.error('Check-out error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/employee/history
router.get('/history', async (req, res) => {
  try {
    const month = req.query.month || (() => {
      const now = new Date();
      return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    })();

    const [year, mon] = month.split('-').map(Number);

    const attendances = await query(
      `SELECT * FROM attendances
       WHERE user_id = ? AND YEAR(date) = ? AND MONTH(date) = ?
       ORDER BY date DESC`,
      [req.user.id, year, mon]
    );

    return res.json({ attendances, month });
  } catch (err) {
    console.error('History error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/employee/leaves
router.get('/leaves', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const perPage = 10;
    const offset = (page - 1) * perPage;

    const [totalResult] = await query(
      'SELECT COUNT(*) as total FROM leaves WHERE user_id = ?',
      [req.user.id]
    );
    const total = totalResult.total;

    const data = await query(
      `SELECT * FROM leaves WHERE user_id = ? ORDER BY created_at DESC LIMIT ${Number(perPage)} OFFSET ${Number(offset)}`,
      [req.user.id]
    );

    return res.json({
      data,
      current_page: page,
      per_page: perPage,
      total,
      last_page: Math.ceil(total / perPage),
    });
  } catch (err) {
    console.error('Employee leaves error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/employee/leaves
router.post('/leaves', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      start_date: 'required|date',
      end_date: 'required|date|after_or_equal:start_date',
      reason: 'required|string|max:500',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    const result = await insert(
      `INSERT INTO leaves (user_id, start_date, end_date, reason, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', NOW(), NOW())`,
      [req.user.id, req.body.start_date, req.body.end_date, req.body.reason]
    );

    const leave = await queryOne('SELECT * FROM leaves WHERE id = ?', [result.insertId]);

    return res.json({
      message: 'Pengajuan cuti berhasil dikirim.',
      leave,
    });
  } catch (err) {
    console.error('Store leave error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

module.exports = router;
