require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret-in-production';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';
const COMMISSION = 0.12; // platforma komissiyasi: 12%

const KASB_LIST = ['elektrik', 'santexnik', 'konditsioner', 'tozalik'];

/* ---------------- helpers ---------------- */
function sign(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}
function auth(requiredRole) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Token topilmadi' });
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (requiredRole && payload.role !== requiredRole) {
        return res.status(403).json({ error: 'Ruxsat yo\'q' });
      }
      req.user = payload;
      next();
    } catch (e) {
      return res.status(401).json({ error: 'Token yaroqsiz yoki muddati o\'tgan' });
    }
  };
}
function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

/* ---------------- health ---------------- */
app.get('/', (req, res) => res.json({ ok: true, service: 'Mahalla Usta API' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));

/* ---------------- AUTH: register / login ---------------- */
// Mijoz yoki Usta ro'yxatdan o'tishi
app.post('/api/auth/register', async (req, res) => {
  try {
    const { role, name, phone, password, addr, kasb, narx } = req.body;
    if (!role || !['mijoz', 'usta'].includes(role)) {
      return res.status(400).json({ error: 'role mijoz yoki usta bo\'lishi kerak' });
    }
    if (!name || !phone || !password || password.length < 4) {
      return res.status(400).json({ error: 'Ism, telefon va parol (kamida 4 belgi) majburiy' });
    }
    if (role === 'usta' && !KASB_LIST.includes(kasb)) {
      return res.status(400).json({ error: 'Kasb turi noto\'g\'ri' });
    }
    const existing = await pool.query('SELECT id FROM users WHERE phone=$1', [phone]);
    if (existing.rows.length) {
      return res.status(409).json({ error: 'Bu telefon raqam allaqachon ro\'yxatdan o\'tgan' });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (role, name, phone, password_hash, addr, kasb, narx)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [role, name, phone, hash, addr || null, kasb || null, role === 'usta' ? (parseInt(narx) || 20000) : null]
    );
    const user = result.rows[0];
    const token = sign({ id: user.id, role: user.role, name: user.name });
    res.json({ token, user: publicUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server xatosi' });
  }
});

// Mijoz yoki Usta kirishi
app.post('/api/auth/login', async (req, res) => {
  try {
    const { role, phone, password } = req.body;
    if (!role || !phone || !password) return res.status(400).json({ error: 'Hamma maydonlar majburiy' });
    const result = await pool.query('SELECT * FROM users WHERE phone=$1 AND role=$2', [phone, role]);
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'Telefon yoki parol xato' });
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Telefon yoki parol xato' });
    const token = sign({ id: user.id, role: user.role, name: user.name });
    res.json({ token, user: publicUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server xatosi' });
  }
});

// Admin kirishi — sobit login/parol (.env orqali sozlanadi)
app.post('/api/auth/admin-login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = sign({ id: 0, role: 'admin', name: 'Admin' });
    return res.json({ token, user: { id: 0, role: 'admin', name: 'Admin' } });
  }
  res.status(401).json({ error: 'Login yoki parol xato' });
});

app.get('/api/auth/me', auth(), async (req, res) => {
  if (req.user.role === 'admin') return res.json({ user: req.user });
  const result = await pool.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
  res.json({ user: publicUser(result.rows[0]) });
});

/* ---------------- USTALAR (public list) ---------------- */
app.get('/api/ustalar', async (req, res) => {
  const { kasb } = req.query;
  const q = kasb
    ? await pool.query("SELECT id,name,kasb,narx,reyting,masofa,faol FROM users WHERE role='usta' AND kasb=$1 ORDER BY faol DESC, reyting DESC", [kasb])
    : await pool.query("SELECT id,name,kasb,narx,reyting,masofa,faol FROM users WHERE role='usta' ORDER BY faol DESC, reyting DESC");
  res.json({ ustalar: q.rows });
});

/* ---------------- ORDERS ---------------- */
// Mijoz buyurtma yaratadi
app.post('/api/orders', auth('mijoz'), async (req, res) => {
  const { ustaId, muammo, manzil, vaqt } = req.body;
  const u = await pool.query('SELECT * FROM users WHERE id=$1 AND role=$2', [ustaId, 'usta']);
  if (!u.rows[0]) return res.status(404).json({ error: 'Usta topilmadi' });
  const usta = u.rows[0];
  const result = await pool.query(
    `INSERT INTO orders (kasb, mijoz_id, usta_id, muammo, manzil, vaqt, narx, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'kutilmoqda') RETURNING *`,
    [usta.kasb, req.user.id, usta.id, muammo || '', manzil || '', vaqt || '', usta.narx]
  );
  res.json({ order: result.rows[0] });
});

// Mijozning o'z buyurtmalari
app.get('/api/orders/mine', auth('mijoz'), async (req, res) => {
  const q = await pool.query(
    `SELECT o.*, u.name as usta_name FROM orders o LEFT JOIN users u ON u.id=o.usta_id
     WHERE o.mijoz_id=$1 ORDER BY o.created_at DESC`, [req.user.id]
  );
  res.json({ orders: q.rows });
});

// Usta uchun yangi (kutilmoqda) buyurtmalar feed'i — o'z kasbiga mos
app.get('/api/orders/feed', auth('usta'), async (req, res) => {
  const me = await pool.query('SELECT kasb FROM users WHERE id=$1', [req.user.id]);
  const kasb = me.rows[0].kasb;
  const q = await pool.query(
    `SELECT o.*, m.name as mijoz_name, m.phone as mijoz_phone FROM orders o
     JOIN users m ON m.id=o.mijoz_id
     WHERE o.kasb=$1 AND o.status='kutilmoqda' ORDER BY o.created_at DESC`, [kasb]
  );
  res.json({ orders: q.rows });
});

// Usta o'z qabul qilgan/yakunlagan ishlari
app.get('/api/orders/my-jobs', auth('usta'), async (req, res) => {
  const q = await pool.query(
    `SELECT o.*, m.name as mijoz_name FROM orders o JOIN users m ON m.id=o.mijoz_id
     WHERE o.usta_id=$1 AND o.status!='kutilmoqda' ORDER BY o.created_at DESC`, [req.user.id]
  );
  res.json({ orders: q.rows });
});

// Usta daromad hisobi
app.get('/api/orders/earnings', auth('usta'), async (req, res) => {
  const q = await pool.query(
    `SELECT COALESCE(SUM(narx),0) as jami, COUNT(*) as soni FROM orders WHERE usta_id=$1 AND status='tugallandi'`,
    [req.user.id]
  );
  const jami = parseInt(q.rows[0].jami);
  const komissiya = Math.round(jami * COMMISSION);
  res.json({ jami, komissiya, sof: jami - komissiya, soni: parseInt(q.rows[0].soni), komissiyaFoiz: COMMISSION * 100 });
});

app.post('/api/orders/:id/accept', auth('usta'), async (req, res) => {
  const q = await pool.query(
    `UPDATE orders SET status='qabul qilindi' WHERE id=$1 AND usta_id=$2 AND status='kutilmoqda' RETURNING *`,
    [req.params.id, req.user.id]
  );
  if (!q.rows[0]) return res.status(404).json({ error: 'Buyurtma topilmadi yoki allaqachon band' });
  res.json({ order: q.rows[0] });
});

app.post('/api/orders/:id/reject', auth('usta'), async (req, res) => {
  const q = await pool.query(
    `UPDATE orders SET usta_id=NULL WHERE id=$1 AND usta_id=$2 RETURNING *`,
    [req.params.id, req.user.id]
  );
  res.json({ order: q.rows[0] });
});

app.post('/api/orders/:id/finish', auth('usta'), async (req, res) => {
  const q = await pool.query(
    `UPDATE orders SET status='tugallandi' WHERE id=$1 AND usta_id=$2 RETURNING *`,
    [req.params.id, req.user.id]
  );
  res.json({ order: q.rows[0] });
});

/* ---------------- ADMIN ---------------- */
app.get('/api/admin/stats', auth('admin'), async (req, res) => {
  const jami = await pool.query('SELECT COUNT(*) FROM orders');
  const tugallandi = await pool.query("SELECT COALESCE(SUM(narx),0) as s, COUNT(*) as c FROM orders WHERE status='tugallandi'");
  const faolUsta = await pool.query("SELECT COUNT(*) FROM users WHERE role='usta' AND faol=true");
  const jamiUsta = await pool.query("SELECT COUNT(*) FROM users WHERE role='usta'");
  const jamiMijoz = await pool.query("SELECT COUNT(*) FROM users WHERE role='mijoz'");
  const byStatus = await pool.query('SELECT status, COUNT(*) as c FROM orders GROUP BY status');
  const aylanma = parseInt(tugallandi.rows[0].s);
  res.json({
    jamiBuyurtma: parseInt(jami.rows[0].count),
    aylanma,
    komissiyaDaromadi: Math.round(aylanma * COMMISSION),
    faolUsta: parseInt(faolUsta.rows[0].count),
    jamiUsta: parseInt(jamiUsta.rows[0].count),
    jamiMijoz: parseInt(jamiMijoz.rows[0].count),
    byStatus: byStatus.rows,
  });
});

app.get('/api/admin/orders', auth('admin'), async (req, res) => {
  const q = await pool.query(
    `SELECT o.*, u.name as usta_name, m.name as mijoz_name FROM orders o
     LEFT JOIN users u ON u.id=o.usta_id LEFT JOIN users m ON m.id=o.mijoz_id
     ORDER BY o.created_at DESC LIMIT 200`
  );
  res.json({ orders: q.rows });
});

app.get('/api/admin/ustalar', auth('admin'), async (req, res) => {
  const q = await pool.query(
    `SELECT u.id, u.name, u.phone, u.kasb, u.narx, u.reyting, u.faol,
     (SELECT COUNT(*) FROM orders o WHERE o.usta_id=u.id AND o.status='tugallandi') as ishlar
     FROM users u WHERE role='usta' ORDER BY u.created_at DESC`
  );
  res.json({ ustalar: q.rows });
});

app.get('/api/admin/mijozlar', auth('admin'), async (req, res) => {
  const q = await pool.query(
    `SELECT id, name, phone, addr, created_at FROM users WHERE role='mijoz' ORDER BY created_at DESC`
  );
  res.json({ mijozlar: q.rows });
});

/* ---------------- start ---------------- */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Mahalla Usta API ${PORT}-portda ishlamoqda`));
