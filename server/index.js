import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import pg from "pg";
import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";

const { Pool } = pg;
const app = express();
const PORT = process.env.PORT || 10000;
const DATABASE_URL = process.env.DATABASE_URL;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DELIVERY_SIGNUP_CODE = process.env.DELIVERY_SIGNUP_CODE;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "https://debupanwar727-collab.github.io";

if (!DATABASE_URL || !JWT_SECRET || !ADMIN_PASSWORD) {
  console.error("Missing DATABASE_URL, JWT_SECRET or ADMIN_PASSWORD_HASH environment variable.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false }
});

app.use(helmet());
app.use(cors({ origin: [FRONTEND_ORIGIN, "http://localhost:5173"], methods: ["GET","POST","PATCH","OPTIONS"], allowedHeaders: ["Content-Type","Authorization"] }));
app.use(express.json({ limit: "100kb" }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 }));
app.use("/api/orders", rateLimit({ windowMs: 15 * 60 * 1000, limit: 15 }));

const catalog = {
  1: { name: "आटा 5 किलो", price: 220 },
  2: { name: "बासमती चावल 1 किलो", price: 95 },
  3: { name: "ताज़े आलू 1 किलो", price: 30 },
  4: { name: "सेब 1 किलो", price: 140 },
  5: { name: "दूध 1 लीटर", price: 64 },
  6: { name: "दही 400 ग्राम", price: 45 },
  7: { name: "नहाने का साबुन", price: 38 },
  8: { name: "टूथपेस्ट", price: 65 },
  9: { name: "नमकीन", price: 30 },
  10: { name: "चाय 250 ग्राम", price: 125 },
  11: { name: "केले 1 दर्जन", price: 60 },
  12: { name: "पनीर 200 ग्राम", price: 90 }
};

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id UUID PRIMARY KEY,
      tracking_token TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      items JSONB NOT NULL,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      assigned_to UUID,
      delivery_name TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS delivery_users (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS orders_status_created_idx ON orders(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS orders_assigned_idx ON orders(assigned_to, created_at DESC);
  `);
}

function auth(role) {
  return (req, res, next) => {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (role && payload.role !== role) return res.status(403).json({ error: "इस पेज की अनुमति नहीं है।" });
      req.user = payload;
      next();
    } catch {
      return res.status(401).json({ error: "लॉगिन समाप्त या अमान्य है।" });
    }
  };
}

function safeOrder(row, revealContact = false) {
  const result = {
    id: row.id, items: row.items, total: row.total, status: row.status,
    createdAt: row.created_at, updatedAt: row.updated_at,
    customerName: row.customer_name
  };
  if (revealContact) {
    result.phone = row.phone;
    result.address = row.address;
  }
  return result;
}

app.get("/health", (_req, res) => res.json({ status: "ok", service: "srinagar-gola-market-api" }));

app.post("/api/orders", async (req, res) => {
  try {
    const { name, phone, address, items } = req.body || {};
    if (typeof name !== "string" || name.trim().length < 2 || name.length > 80) return res.status(400).json({ error: "सही नाम भरें।" });
    if (!/^[6-9]\d{9}$/.test(String(phone || ""))) return res.status(400).json({ error: "10 अंकों का सही मोबाइल नंबर भरें।" });
    if (typeof address !== "string" || address.trim().length < 8 || address.length > 500) return res.status(400).json({ error: "पूरा पता भरें।" });
    if (!Array.isArray(items) || items.length < 1 || items.length > 30) return res.status(400).json({ error: "कार्ट खाली है या बहुत बड़ा है।" });

    const normalized = [];
    for (const item of items) {
      const product = catalog[Number(item.productId)];
      const qty = Number(item.qty);
      if (!product || !Number.isInteger(qty) || qty < 1 || qty > 50) return res.status(400).json({ error: "कार्ट में अमान्य सामान है।" });
      normalized.push({ productId: Number(item.productId), name: product.name, qty, price: product.price, subtotal: qty * product.price });
    }
    const total = normalized.reduce((sum, item) => sum + item.subtotal, 0);
    const id = randomUUID();
    const trackingToken = randomBytes(24).toString("hex");
    await pool.query(
      "INSERT INTO orders (id, tracking_token, customer_name, phone, address, items, total) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [id, trackingToken, name.trim(), String(phone), address.trim(), JSON.stringify(normalized), total]
    );
    res.status(201).json({ success: true, orderId: id, trackingToken, total, message: "ऑर्डर सफलतापूर्वक भेज दिया गया।" });
  } catch (error) {
    console.error("create order:", error);
    res.status(500).json({ error: "ऑर्डर सेव नहीं हो पाया। कृपया दोबारा कोशिश करें।" });
  }
});

app.get("/api/track/:token", async (req, res) => {
  const { rows } = await pool.query("SELECT id, customer_name, items, total, status, created_at, updated_at FROM orders WHERE tracking_token=$1", [req.params.token]);
  if (!rows.length) return res.status(404).json({ error: "ऑर्डर नहीं मिला।" });
  const row = rows[0];
  res.json({ order: { id: row.id, customerName: row.customer_name, items: row.items, total: row.total, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at } });
});

app.post("/api/auth/admin", async (req, res) => {
  const password = String(req.body?.password || "");
  const supplied = Buffer.from(password);\n  const expected = Buffer.from(ADMIN_PASSWORD);\n  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(401).json({ error: "पासवर्ड गलत है।" });
  const token = jwt.sign({ role: "admin" }, JWT_SECRET, { expiresIn: "12h" });
  res.json({ token, role: "admin" });
});

app.post("/api/auth/delivery", async (req, res) => {
  const phone = String(req.body?.phone || "");
  const password = String(req.body?.password || "");
  const { rows } = await pool.query("SELECT id,name,phone,password_hash FROM delivery_users WHERE phone=$1 AND active=TRUE", [phone]);
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(401).json({ error: "मोबाइल नंबर या पासवर्ड गलत है।" });
  const user = rows[0];
  const token = jwt.sign({ role: "delivery", userId: user.id, name: user.name }, JWT_SECRET, { expiresIn: "12h" });
  res.json({ token, role: "delivery", name: user.name });
});

app.get("/api/admin/orders", auth("admin"), async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 300");
  res.json({ orders: rows.map(row => safeOrder(row, true)) });
});

app.patch("/api/admin/orders/:id", auth("admin"), async (req, res) => {
  const status = String(req.body?.status || "");
  if (!["accepted", "cancelled"].includes(status)) return res.status(400).json({ error: "अमान्य स्टेटस।" });
  const { rows } = await pool.query("UPDATE orders SET status=$1, updated_at=NOW() WHERE id=$2 AND status='pending' RETURNING id,status", [status, req.params.id]);
  if (!rows.length) return res.status(409).json({ error: "ऑर्डर नहीं मिला या पहले ही अपडेट हो चुका है।" });
  res.json({ success: true, order: rows[0] });
});

app.post("/api/admin/delivery-users", auth("admin"), async (req, res) => {
  const { name, phone, password } = req.body || {};
  if (typeof name !== "string" || name.trim().length < 2 || !/^[6-9]\d{9}$/.test(String(phone || "")) || typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "नाम, सही मोबाइल और कम से कम 8 अक्षर का पासवर्ड जरूरी है।" });
  }
  try {
    const id = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query("INSERT INTO delivery_users (id,name,phone,password_hash) VALUES ($1,$2,$3,$4)", [id,name.trim(),String(phone),passwordHash]);
    res.status(201).json({ success: true, id, name: name.trim(), phone: String(phone) });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "यह मोबाइल पहले से रजिस्टर्ड है।" });
    throw error;
  }
});

app.get("/api/delivery/orders", auth("delivery"), async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM orders WHERE (status='accepted' AND assigned_to IS NULL) OR assigned_to=$1 ORDER BY created_at ASC LIMIT 100",
    [req.user.userId]
  );
  res.json({ orders: rows.map(row => safeOrder(row, row.assigned_to === req.user.userId)) });
});

app.post("/api/delivery/orders/:id/claim", auth("delivery"), async (req, res) => {
  const { rows } = await pool.query(
    "UPDATE orders SET assigned_to=$1, delivery_name=$2, status='assigned', updated_at=NOW() WHERE id=$3 AND status='accepted' AND assigned_to IS NULL RETURNING *",
    [req.user.userId, req.user.name, req.params.id]
  );
  if (!rows.length) return res.status(409).json({ error: "यह ऑर्डर किसी दूसरे डिलीवरी बॉय ने ले लिया है या उपलब्ध नहीं है।" });
  res.json({ success: true, order: safeOrder(rows[0], true) });
});

app.patch("/api/delivery/orders/:id/status", auth("delivery"), async (req, res) => {
  const status = String(req.body?.status || "");
  if (!["picked_up", "out_for_delivery", "delivered"].includes(status)) return res.status(400).json({ error: "अमान्य स्टेटस।" });
  const allowed = { picked_up: "assigned", out_for_delivery: "picked_up", delivered: "out_for_delivery" };
  const { rows } = await pool.query(
    "UPDATE orders SET status=$1, updated_at=NOW() WHERE id=$2 AND assigned_to=$3 AND status=$4 RETURNING id,status",
    [status, req.params.id, req.user.userId, allowed[status]]
  );
  if (!rows.length) return res.status(409).json({ error: "ऑर्डर स्टेटस अपडेट नहीं हो पाया।" });
  res.json({ success: true, order: rows[0] });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "सर्वर में समस्या आई।" });
});

initDb().then(() => app.listen(PORT, () => console.log(`Srinagar Gola Market API listening on ${PORT}`))).catch(error => {
  console.error("Database initialization failed:", error);
  process.exit(1);
});
