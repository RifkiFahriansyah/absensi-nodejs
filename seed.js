/**
 * Seed script — tambah akun boss (dan settings default jika belum ada)
 * Cara pakai:
 *   1. Pastikan file .env sudah diisi (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME)
 *   2. Jalankan: node seed.js
 *   3. Bisa dijalankan berkali-kali — tidak akan duplikat (cek by email)
 */

require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

// ─── Konfigurasi akun boss ───────────────────────────────────────────────────
const BOSSES = [
  {
    name: 'Admin Boss',
    email: 'boss2@coffeeshop.com',
    password: 'password123',   // <-- ganti sesuai keinginan
    phone: '08123456789',
    role: 'boss',
  },
  {
    name: 'Admin Kedua',
    email: 'boss3@coffeeshop.com',
    password: 'password123',
    phone: '08123456780',
    role: 'boss',
  }
];
// ────────────────────────────────────────────────────────────────────────────

async function seed() {
  const isCloud = process.env.DB_HOST && !['localhost', '127.0.0.1'].includes(process.env.DB_HOST);

  const pool = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'absensi',
    ...(isCloud && process.env.DB_SSL !== 'false'
      ? { ssl: { rejectUnauthorized: false } }
      : {}),
  });

  console.log('✅ Terhubung ke database:', process.env.DB_NAME);

  // 1. Seed boss accounts
  for (const boss of BOSSES) {
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [boss.email]);

    if (existing.length > 0) {
      console.log(`⚠️  Akun boss dengan email "${boss.email}" sudah ada (id: ${existing[0].id}). Di-skip.`);
    } else {
      const hashed = await bcrypt.hash(boss.password, 10);
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

      await pool.execute(
        `INSERT INTO users (name, email, password, role, phone, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [boss.name, boss.email, hashed, boss.role, boss.phone, now, now]
      );

      console.log(`✅ Akun boss berhasil dibuat:`);
      console.log(`   Email    : ${boss.email}`);
      console.log(`   Password : ${boss.password}`);
      console.log(`   Role     : ${boss.role}`);
    }
  }

  // 2. Seed settings default (jika tabel kosong)
  const [settingsRows] = await pool.execute('SELECT id FROM settings LIMIT 1');

  if (settingsRows.length > 0) {
    console.log('⚠️  Settings sudah ada. Di-skip.');
  } else {
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await pool.execute(
      `INSERT INTO settings (office_lat, office_long, radius_meter, work_start, late_tolerance_minutes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [-6.2000000, 106.8166670, 75, '08:00:00', 15, now, now]
    );
    console.log('✅ Settings default berhasil dibuat.');
  }

  await pool.end();
  console.log('\nDone! 🎉');
}

seed().catch((err) => {
  console.error('❌ Error saat seed:', err.message);
  process.exit(1);
});
