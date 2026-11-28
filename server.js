require('dotenv').config();
const express = require('express'), crypto = require('crypto'), path = require('path'), fs = require('fs');
const Database = require('better-sqlite3');
const { PORT = 3000, ADMIN_PASSWORD, SESSION_SECRET, BASE_URL = '' } = process.env;
if (!ADMIN_PASSWORD || !SESSION_SECRET) throw new Error('Set ADMIN_PASSWORD and SESSION_SECRET in .env');

fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
const db = new Database(path.join(__dirname, 'data', 'store.db'));
db.exec(`
create table if not exists products(id integer primary key, name text, category text, price real, description text, created integer);
create table if not exists orders(id integer primary key, name text, contact text, total real, status text default 'new', created integer);
create table if not exists order_items(order_id integer, product_id integer, name text);
create table if not exists settings(k text primary key, v text);`);

const sha = v => crypto.createHash('sha256').update(String(v)).digest();
const sign = v => crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('hex');
function isAdmin(req) {
  const m = /(?:^|; )adm=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig = ''] = m[1].split('.');
  const good = sign(exp);
  return +exp > Date.now() && sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
const needAdmin = (req, res, next) => isAdmin(req) ? next() : res.status(401).json({ error: 'غير مصرّح' });

const app = express();
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin'
  });
  next();
});
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Public API
app.get('/api/products', (req, res) =>
  res.json(db.prepare('select id,name,category,price,description from products order by id desc').all()));
app.get('/api/settings', (req, res) =>
  res.json(Object.fromEntries(db.prepare('select k,v from settings').all().map(r => [r.k, r.v]))));

const lastOrder = new Map();
app.post('/api/orders', (req, res) => {
  if (Date.now() - (lastOrder.get(req.ip) || 0) < 5000) return res.status(429).json({ error: 'انتظر قليلًا ثم أعد المحاولة' });
  lastOrder.set(req.ip, Date.now());
  const { ids, name, contact } = req.body || {};
  if (!Array.isArray(ids) || !ids.length || !String(name || '').trim() || !String(contact || '').trim())
    return res.status(400).json({ error: 'أدخل الاسم ووسيلة التواصل' });
  const get = db.prepare('select id,name,price from products where id=?');
  const items = [...new Set(ids.map(Number))].map(i => get.get(i)).filter(Boolean);
  if (!items.length) return res.status(400).json({ error: 'السلة فارغة' });
  const o = db.prepare('insert into orders(name,contact,total,created) values(?,?,?,?)')
    .run(String(name).trim().slice(0, 100), String(contact).trim().slice(0, 120), items.reduce((a, p) => a + p.price, 0), Date.now());
  const ins = db.prepare('insert into order_items values(?,?,?)');
  items.forEach(p => ins.run(o.lastInsertRowid, p.id, p.name));
  res.json({ ok: true });
});

// Admin API
const tries = new Map();
app.post('/api/admin/login', (req, res) => {
  const n = (tries.get(req.ip) || 0) + 1; tries.set(req.ip, n);
  setTimeout(() => tries.delete(req.ip), 15 * 60 * 1000).unref();
  if (n > 10) return res.status(429).json({ error: 'محاولات كثيرة، حاول لاحقًا' });
  if (!crypto.timingSafeEqual(sha(req.body && req.body.password || ''), sha(ADMIN_PASSWORD)))
    return res.status(401).json({ error: 'كلمة المرور غير صحيحة' });
  const exp = String(Date.now() + 7 * 864e5);
  res.cookie('adm', `${exp}.${sign(exp)}`, { httpOnly: true, sameSite: 'strict', secure: BASE_URL.startsWith('https'), maxAge: 7 * 864e5 });
  res.json({ ok: true });
});
app.get('/api/admin/me', needAdmin, (req, res) => res.json({ ok: true }));

app.post('/api/admin/products', needAdmin, (req, res) => {
  const { name = '', category = '', description = '' } = req.body || {}, price = parseFloat(req.body && req.body.price);
  if (!String(name).trim() || !(price >= 0)) return res.status(400).json({ error: 'الاسم والسعر مطلوبان' });
  db.prepare('insert into products(name,category,price,description,created) values(?,?,?,?,?)')
    .run(String(name).trim().slice(0, 120), String(category).trim().slice(0, 60) || 'عام', price, String(description).trim().slice(0, 1000), Date.now());
  res.json({ ok: true });
});
app.delete('/api/admin/products/:id', needAdmin, (req, res) => {
  db.prepare('delete from products where id=?').run(req.params.id);
  res.json({ ok: true });
});
app.put('/api/admin/settings', needAdmin, (req, res) => {
  const up = db.prepare('insert into settings(k,v) values(?,?) on conflict(k) do update set v=excluded.v');
  ['w', 'e', 'i'].forEach(k => up.run(k, String((req.body || {})[k] || '').slice(0, 120)));
  res.json({ ok: true });
});
app.get('/api/admin/orders', needAdmin, (req, res) =>
  res.json(db.prepare("select o.id,o.name,o.contact,o.total,o.status,o.created,(select group_concat(name,'، ') from order_items where order_id=o.id) items from orders o order by o.id desc limit 200").all()));
app.put('/api/admin/orders/:id', needAdmin, (req, res) => {
  db.prepare("update orders set status=case status when 'new' then 'done' else 'new' end where id=?").run(req.params.id);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Running on port ${PORT}`));
