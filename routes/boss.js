const express = require('express');
const bcrypt = require('bcryptjs');
const { query, queryOne, insert } = require('../lib/db');
const { authMiddleware } = require('../lib/auth');
const { validate } = require('../lib/validate');
const { getSettings } = require('../lib/settings');

const router = express.Router();

// All boss routes require auth
router.use(authMiddleware);

// Helper: today string
function todayStr() {
  const now = new Date();
  const options = { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' };
  const parts = new Intl.DateTimeFormat('id-ID', options).formatToParts(now);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  return `${year}-${month}-${day}`;
}

// GET /api/boss/dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const today = todayStr();

    const [{ total: totalEmployees }] = await query(
      "SELECT COUNT(*) as total FROM users WHERE role = 'employee'"
    );
    const [{ total: presentToday }] = await query(
      'SELECT COUNT(*) as total FROM attendances WHERE date = ? AND check_in IS NOT NULL',
      [today]
    );
    const [{ total: lateToday }] = await query(
      "SELECT COUNT(*) as total FROM attendances WHERE date = ? AND status = 'telat'",
      [today]
    );
    const absentToday = totalEmployees - presentToday;

    // Chart data
    const month = req.query.chart_month || (() => {
      const now = new Date();
      const options = { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' };
      const parts = new Intl.DateTimeFormat('id-ID', options).formatToParts(now);
      const year = parts.find(p => p.type === 'year').value;
      const mon = parts.find(p => p.type === 'month').value;
      return `${year}-${mon}`;
    })();

    const [year, mon] = month.split('-').map(Number);
    const daysInMonth = new Date(year, mon, 0).getDate();

    const chartData = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const [{ total: present }] = await query(
        "SELECT COUNT(*) as total FROM attendances WHERE date = ? AND status = 'hadir'",
        [date]
      );
      const [{ total: late }] = await query(
        "SELECT COUNT(*) as total FROM attendances WHERE date = ? AND status = 'telat'",
        [date]
      );
      chartData.push({ date: day, present, late });
    }

    return res.json({
      totalEmployees,
      presentToday,
      lateToday,
      absentToday,
      chartData,
      month,
    });
  } catch (err) {
    console.error('Boss dashboard error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/boss/monitor
router.get('/monitor', async (req, res) => {
  try {
    const today = todayStr();

    const employees = await query(
      "SELECT id, name, email FROM users WHERE role = 'employee' ORDER BY name"
    );

    const result = [];
    for (const emp of employees) {
      const attendance = await queryOne(
        'SELECT * FROM attendances WHERE user_id = ? AND date = ?',
        [emp.id, today]
      );

      const onLeave = await queryOne(
        `SELECT id FROM leaves WHERE user_id = ? AND status = 'approved' AND start_date <= ? AND end_date >= ?`,
        [emp.id, today, today]
      );

      let status = 'absent';
      if (onLeave) {
        status = 'cuti';
      } else if (attendance) {
        status = attendance.status;
      }

      result.push({
        id: emp.id,
        name: emp.name,
        email: emp.email,
        check_in: attendance ? attendance.check_in : null,
        check_out: attendance ? attendance.check_out : null,
        check_in_photo: attendance ? attendance.check_in_photo : null,
        check_out_photo: attendance ? attendance.check_out_photo : null,
        status,
      });
    }

    // Format date
    const now = new Date();
    const dateStr = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(now);

    return res.json({
      employees: result,
      date: dateStr,
    });
  } catch (err) {
    console.error('Boss monitor error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/boss/employees
router.get('/employees', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const perPage = 15;
    const offset = (page - 1) * perPage;

    const [{ total }] = await query(
      "SELECT COUNT(*) as total FROM users WHERE role = 'employee'"
    );

    const data = await query(
      `SELECT id, name, email, phone, created_at, updated_at FROM users WHERE role = 'employee' ORDER BY name LIMIT ${Number(perPage)} OFFSET ${Number(offset)}`
    );

    return res.json({
      data,
      current_page: page,
      per_page: perPage,
      total,
      last_page: Math.ceil(total / perPage),
    });
  } catch (err) {
    console.error('Boss employees error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/boss/employees
router.post('/employees', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      name: 'required|string|max:255',
      email: 'required|email',
      password: 'required|string|min:6|confirmed',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    // Check email uniqueness
    const existingUser = await queryOne('SELECT id FROM users WHERE email = ?', [req.body.email]);
    if (existingUser) {
      return res.status(422).json({
        message: 'Validation failed.',
        errors: { email: ['Email sudah digunakan.'] },
      });
    }

    const hashedPassword = await bcrypt.hash(req.body.password, 12);

    const result = await insert(
      `INSERT INTO users (name, email, phone, password, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'employee', NOW(), NOW())`,
      [req.body.name, req.body.email, req.body.phone || null, hashedPassword]
    );

    const employee = await queryOne(
      'SELECT id, name, email, phone, role, created_at, updated_at FROM users WHERE id = ?',
      [result.insertId]
    );

    return res.json({
      message: 'Karyawan berhasil ditambahkan.',
      employee,
    });
  } catch (err) {
    console.error('Store employee error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/boss/employees/:id
router.get('/employees/:id', async (req, res) => {
  try {
    const employee = await queryOne(
      'SELECT id, name, email, phone, role, created_at, updated_at FROM users WHERE id = ?',
      [req.params.id]
    );
    if (!employee) {
      return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
    }
    return res.json(employee);
  } catch (err) {
    console.error('Show employee error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// PUT /api/boss/employees/:id
router.put('/employees/:id', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      name: 'required|string|max:255',
      email: 'required|email',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    const employee = await queryOne('SELECT id FROM users WHERE id = ?', [req.params.id]);
    if (!employee) {
      return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
    }

    // Check email uniqueness (excluding current user)
    const emailTaken = await queryOne(
      'SELECT id FROM users WHERE email = ? AND id != ?',
      [req.body.email, req.params.id]
    );
    if (emailTaken) {
      return res.status(422).json({
        message: 'Validation failed.',
        errors: { email: ['Email sudah digunakan.'] },
      });
    }

    let updateSql = 'UPDATE users SET name = ?, email = ?, phone = ?, updated_at = NOW() WHERE id = ?';
    let params = [req.body.name, req.body.email, req.body.phone || null, req.params.id];

    if (req.body.password) {
      // Validate password if provided
      if (req.body.password.length < 6) {
        return res.status(422).json({
          message: 'Validation failed.',
          errors: { password: ['password minimal 6 karakter.'] },
        });
      }
      if (req.body.password !== req.body.password_confirmation) {
        return res.status(422).json({
          message: 'Validation failed.',
          errors: { password: ['Konfirmasi password tidak cocok.'] },
        });
      }
      const hashedPassword = await bcrypt.hash(req.body.password, 12);
      updateSql = 'UPDATE users SET name = ?, email = ?, phone = ?, password = ?, updated_at = NOW() WHERE id = ?';
      params = [req.body.name, req.body.email, req.body.phone || null, hashedPassword, req.params.id];
    }

    await insert(updateSql, params);

    const updated = await queryOne(
      'SELECT id, name, email, phone, role, created_at, updated_at FROM users WHERE id = ?',
      [req.params.id]
    );

    return res.json({
      message: 'Data karyawan berhasil diperbarui.',
      employee: updated,
    });
  } catch (err) {
    console.error('Update employee error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// DELETE /api/boss/employees/:id
router.delete('/employees/:id', async (req, res) => {
  try {
    const employee = await queryOne('SELECT id FROM users WHERE id = ?', [req.params.id]);
    if (!employee) {
      return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
    }

    await insert('DELETE FROM users WHERE id = ?', [req.params.id]);

    return res.json({ message: 'Karyawan berhasil dihapus.' });
  } catch (err) {
    console.error('Delete employee error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/boss/employees/:id/reset-password
router.post('/employees/:id/reset-password', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      password: 'required|string|min:6|confirmed',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    const employee = await queryOne('SELECT id FROM users WHERE id = ?', [req.params.id]);
    if (!employee) {
      return res.status(404).json({ message: 'Karyawan tidak ditemukan.' });
    }

    const hashedPassword = await bcrypt.hash(req.body.password, 12);
    await insert('UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, req.params.id]);

    return res.json({ message: 'Password berhasil direset.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/boss/leaves
router.get('/leaves', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const perPage = 15;
    const offset = (page - 1) * perPage;

    const [{ total }] = await query('SELECT COUNT(*) as total FROM leaves');

    const data = await query(
      `SELECT l.*, u.name as user_name, u.email as user_email
       FROM leaves l
       JOIN users u ON l.user_id = u.id
       ORDER BY FIELD(l.status, 'pending', 'approved', 'rejected'), l.created_at DESC
       LIMIT ${Number(perPage)} OFFSET ${Number(offset)}`
    );

    // Transform to match Laravel's nested user format
    const transformed = data.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      start_date: row.start_date,
      end_date: row.end_date,
      reason: row.reason,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      user: {
        id: row.user_id,
        name: row.user_name,
        email: row.user_email,
      },
    }));

    return res.json({
      data: transformed,
      current_page: page,
      per_page: perPage,
      total,
      last_page: Math.ceil(total / perPage),
    });
  } catch (err) {
    console.error('Boss leaves error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/boss/leaves/:id/approve
router.post('/leaves/:id/approve', async (req, res) => {
  try {
    const leave = await queryOne('SELECT id FROM leaves WHERE id = ?', [req.params.id]);
    if (!leave) {
      return res.status(404).json({ message: 'Cuti tidak ditemukan.' });
    }

    await insert("UPDATE leaves SET status = 'approved', updated_at = NOW() WHERE id = ?", [req.params.id]);

    return res.json({ message: 'Cuti berhasil disetujui.' });
  } catch (err) {
    console.error('Approve leave error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// POST /api/boss/leaves/:id/reject
router.post('/leaves/:id/reject', async (req, res) => {
  try {
    const leave = await queryOne('SELECT id FROM leaves WHERE id = ?', [req.params.id]);
    if (!leave) {
      return res.status(404).json({ message: 'Cuti tidak ditemukan.' });
    }

    await insert("UPDATE leaves SET status = 'rejected', updated_at = NOW() WHERE id = ?", [req.params.id]);

    return res.json({ message: 'Cuti berhasil ditolak.' });
  } catch (err) {
    console.error('Reject leave error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/boss/reports
router.get('/reports', async (req, res) => {
  try {
    const month = req.query.month || (() => {
      const now = new Date();
      const options = { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' };
      const parts = new Intl.DateTimeFormat('id-ID', options).formatToParts(now);
      const year = parts.find(p => p.type === 'year').value;
      const mon = parts.find(p => p.type === 'month').value;
      return `${year}-${mon}`;
    })();
    const employeeId = req.query.employee_id || null;

    const [year, mon] = month.split('-').map(Number);

    // Get all employees for filter dropdown
    const employees = await query(
      "SELECT id, name FROM users WHERE role = 'employee' ORDER BY name"
    );

    // Build attendance query
    let attendanceSql = `
      SELECT a.*, u.name as user_name, u.email as user_email
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      WHERE YEAR(a.date) = ? AND MONTH(a.date) = ?
    `;
    const attendanceParams = [year, mon];

    if (employeeId) {
      attendanceSql += ' AND a.user_id = ?';
      attendanceParams.push(employeeId);
    }
    attendanceSql += ' ORDER BY a.date DESC';

    const attendanceRows = await query(attendanceSql, attendanceParams);

    // Transform attendances with nested user
    const attendances = attendanceRows.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      date: row.date,
      check_in: row.check_in,
      check_out: row.check_out,
      check_in_lat: row.check_in_lat,
      check_in_long: row.check_in_long,
      check_out_lat: row.check_out_lat,
      check_out_long: row.check_out_long,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      user: { id: row.user_id, name: row.user_name, email: row.user_email },
    }));

    // Date boundaries for this month (use UTC to avoid timezone issues)
    const monthStartStr = `${year}-${String(mon).padStart(2, '0')}-01`;
    const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    const monthEndStr = `${year}-${String(mon).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    let leavesSql = `
      SELECT l.*, u.name as user_name, u.email as user_email
      FROM leaves l
      JOIN users u ON l.user_id = u.id
      WHERE l.status = 'approved'
      AND l.start_date <= ? AND l.end_date >= ?
    `;
    const leavesParams = [monthEndStr, monthStartStr];

    if (employeeId) {
      leavesSql += ' AND l.user_id = ?';
      leavesParams.push(employeeId);
    }

    const approvedLeaves = await query(leavesSql, leavesParams);

    // Add leave days as virtual attendance entries

    for (const leave of approvedLeaves) {
      // Parse all dates as UTC to avoid timezone issues
      let start = new Date(leave.start_date + 'T00:00:00Z');
      let end = new Date(leave.end_date + 'T00:00:00Z');
      const mStart = new Date(monthStartStr + 'T00:00:00Z');
      const mEnd = new Date(monthEndStr + 'T00:00:00Z');
      if (start < mStart) start = new Date(mStart);
      if (end > mEnd) end = new Date(mEnd);

      for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        const dateStr = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
        const exists = attendances.find(
          (a) => a.user_id === leave.user_id && a.date === dateStr
        );
        if (!exists) {
          attendances.push({
            id: 'leave_' + leave.id + '_' + dateStr,
            user_id: leave.user_id,
            date: dateStr,
            check_in: null,
            check_out: null,
            status: 'cuti',
            leave_start: leave.start_date,
            leave_end: leave.end_date,
            user: { id: leave.user_id, name: leave.user_name, email: leave.user_email },
          });
        }
      }
    }

    // Sort by date desc
    attendances.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));

    const totalPresent = attendances.filter((a) => a.status === 'hadir').length;
    const totalLate = attendances.filter((a) => a.status === 'telat').length;
    const totalCuti = attendances.filter((a) => a.status === 'cuti').length;

    return res.json({
      attendances,
      employees,
      month,
      employeeId: employeeId || null,
      totalPresent,
      totalLate,
      totalCuti,
    });
  } catch (err) {
    console.error('Boss reports error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// GET /api/boss/settings
router.get('/settings', async (req, res) => {
  try {
    const settings = await getSettings();
    return res.json(settings);
  } catch (err) {
    console.error('Get settings error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

// PUT /api/boss/settings
router.put('/settings', async (req, res) => {
  try {
    const { valid, errors } = validate(req.body, {
      office_lat: 'required|numeric',
      office_long: 'required|numeric',
      radius_meter: 'required|numeric',
      work_start: 'required',
      late_tolerance_minutes: 'required|numeric',
    });
    if (!valid) return res.status(422).json({ message: 'Validation failed.', errors });

    await insert(
      `UPDATE settings SET office_lat = ?, office_long = ?, radius_meter = ?,
       work_start = ?, late_tolerance_minutes = ?, updated_at = NOW() WHERE id = 1`,
      [
        req.body.office_lat,
        req.body.office_long,
        req.body.radius_meter,
        req.body.work_start,
        req.body.late_tolerance_minutes,
      ]
    );

    const settings = await getSettings();

    return res.json({
      message: 'Pengaturan berhasil disimpan.',
      settings,
    });
  } catch (err) {
    console.error('Update settings error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

module.exports = router;
