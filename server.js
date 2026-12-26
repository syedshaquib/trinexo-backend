const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const multer = require('multer');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'store.json');

[DATA_DIR, UPLOADS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }
});

const defaultStore = {
  admin: {
    password: process.env.ADMIN_PASSWORD || 'Shaquib95235'
  },
  settings: {
    storeName: 'TriNexo',
    storeNameColor: '#111827',
    storeNameFont: 'Inter, sans-serif',
    logoUrl: '',
    whatsappIconUrl: '',
    whatsappNumber: '',
    aiIconUrl: '',
    upiId: 'drsyedshaquib-2@okicici',
    payments: {
      upiId: 'drsyedshaquib-2@okicici',
      upiName: 'TriNexo',
      note: 'After completing UPI payment, please share the screenshot on WhatsApp for quick confirmation.',
      codEnabled: true,
      upiEnabled: true
    },
    searchBarPlaceholder: 'Search products in TriNexo...',
    searchBarEnabled: true,
    colors: {
      background: '#ffffff',
      surface: '#f9fafb',
      text: '#111827',
      primary: '#111827',
      accent: '#2563eb'
    }
  },
  hero: {
    type: 'image',
    mediaUrl: '',
    title: 'Welcome to TriNexo',
    subtitle: 'Curated essentials delivered to your door.',
    ctaText: 'Shop Now',
    ctaLink: '#products'
  },
  categories: ['Electronics', 'Clothing', 'Accessories', 'Home'],
  products: [],
  orders: [],
  customers: [],
  pages: {
    privacyPolicy: 'Write your Privacy Policy here from the Admin Panel.',
    terms: 'Write your Terms & Conditions here.',
    shippingPolicy: 'Write your Shipping Policy here.',
    refundPolicy: 'Write your Refund Policy here.'
  }
};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultStore, null, 2));
    return defaultStore;
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (!Array.isArray(db.orders)) db.orders = [];
  if (!Array.isArray(db.customers)) db.customers = [];
  if (!db.settings) db.settings = defaultStore.settings;
  if (!db.settings.payments) db.settings.payments = defaultStore.settings.payments;
  return db;
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// --- EMAIL HELPER (Order Confirmations) ---
async function sendOrderEmails(order, storeName) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return; // Skips silently if SMTP env vars aren't set

  const transporter = nodemailer.createTransport({
    service: process.env.SMTP_SERVICE || 'gmail',
    auth: { user, pass }
  });

  const itemsText = (order.items || [])
    .map(i => `- ${i.title} x${i.qty} (${i.price})`)
    .join('\n');

  const summary = `Order #${order.id}\nCustomer: ${order.customer.name}\nPhone: ${order.customer.phone}\nAddress: ${order.customer.address}\nPayment: ${order.paymentMethod}\nTotal: ${order.total}\n\nItems:\n${itemsText}`;

  const ownerEmail = process.env.OWNER_EMAIL || user;
  await transporter.sendMail({
    from: `"${storeName}" <${user}>`,
    to: ownerEmail,
    subject: `New Order #${order.id} — ${storeName}`,
    text: `You received a new order!\n\n${summary}`
  });

  if (order.customer.email) {
    await transporter.sendMail({
      from: `"${storeName}" <${user}>`,
      to: order.customer.email,
      subject: `Order Confirmed #${order.id} — ${storeName}`,
      text: `Hi ${order.customer.name},\n\nThank you for shopping with ${storeName}! Your order has been received.\n\n${summary}\n\nWe will notify you when your order ships.`
    });
  }
}

// --- PUBLIC STORE API ---
app.get('/api/store', (req, res) => {
  const db = readDB();
  const { admin, orders, customers, ...publicData } = db;
  res.json(publicData);
});

// --- AI ASSISTANT CHAT API ---
app.post('/api/ai-chat', async (req, res) => {
  const message = String((req.body && req.body.message) || '').trim();
  if (!message) return res.status(400).json({ error: 'Message is required.' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({
      reply: 'The AI Assistant is almost ready! Please add GEMINI_API_KEY in Render Environment Variables to activate live replies.'
    });
  }

  try {
    const db = readDB();
    const storeName = (db.settings && db.settings.storeName) || 'TriNexo';
    const productSummary = (db.products || [])
      .filter(p => p.active !== false)
      .slice(0, 30)
      .map(p => `${p.title} (${p.category}, Price: ${p.price})`)
      .join('; ');

    const systemPrompt = `You are the helpful shopping assistant for ${storeName}. Keep answers concise, friendly, and in English. Available products: ${productSummary || 'None listed yet'}. Payment options: COD and UPI.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            { role: 'user', parts: [{ text: `${systemPrompt}\n\nCustomer question: ${message}` }] }
          ]
        })
      }
    );

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Sorry, I could not generate a response right now. Please try again.';
    res.json({ reply });
  } catch (err) {
    res.status(500).json({ error: 'AI service error. Please try again shortly.' });
  }
});

// --- CUSTOMER AUTH & ORDER HISTORY ---
app.post('/api/customer/register', (req, res) => {
  const db = readDB();
  const name = String(req.body.name || '').trim();
  const contact = String(req.body.contact || '').trim().toLowerCase();
  const password = String(req.body.password || '').trim();

  if (!name || !contact || password.length < 4) {
    return res.status(400).json({ error: 'Name, email/phone, and password (min 4 chars) are required.' });
  }

  const exists = db.customers.find(c => c.contact === contact);
  if (exists) {
    return res.status(409).json({ error: 'An account with this email/phone already exists. Please sign in.' });
  }

  const customer = {
    id: Date.now().toString(),
    name,
    contact,
    password,
    createdAt: new Date().toISOString()
  };
  db.customers.push(customer);
  writeDB(db);
  res.status(201).json({
    success: true,
    customer: { id: customer.id, name: customer.name, contact: customer.contact }
  });
});

app.post('/api/customer/login', (req, res) => {
  const db = readDB();
  const contact = String(req.body.contact || '').trim().toLowerCase();
  const password = String(req.body.password || '').trim();

  const customer = db.customers.find(c => c.contact === contact && c.password === password);
  if (!customer) {
    return res.status(401).json({ error: 'Invalid email/phone or password.' });
  }
  res.json({
    success: true,
    customer: { id: customer.id, name: customer.name, contact: customer.contact }
  });
});

app.get('/api/customer/orders', (req, res) => {
  const db = readDB();
  const contact = String(req.query.contact || '').trim().toLowerCase();
  if (!contact) return res.status(400).json({ error: 'Contact is required.' });

  const orders = (db.orders || []).filter(o => {
    const phone = String(o.customer?.phone || '').trim().toLowerCase();
    const email = String(o.customer?.email || '').trim().toLowerCase();
    const accountContact = String(o.customerContact || '').trim().toLowerCase();
    return phone === contact || email === contact || accountContact === contact;
  });
  res.json({ orders });
});

// --- PLACE ORDER ---
app.post('/api/orders', async (req, res) => {
  const db = readDB();
  const { customer, paymentMethod, items, total, customerContact } = req.body || {};

  if (!customer || !customer.name || !customer.phone || !customer.address) {
    return res.status(400).json({ error: 'Customer name, phone, and address are required.' });
  }
  if (!Array.isArray(items) || !items.length) {
    return res.status(400).json({ error: 'Order must contain at least one item.' });
  }

  const order = {
    id: Date.now().toString(),
    customerContact: String(customerContact || '').trim().toLowerCase(),
    customer: {
      name: String(customer.name).trim(),
      phone: String(customer.phone).trim(),
      email: String(customer.email || '').trim(),
      address: String(customer.address).trim()
    },
    paymentMethod: paymentMethod || 'COD',
    items,
    total: Number(total) || 0,
    status: 'Pending',
    createdAt: new Date().toISOString()
  };

  db.orders.unshift(order);
  writeDB(db);

  sendOrderEmails(order, db.settings?.storeName || 'TriNexo').catch(err => {
    console.error('Email notification failed:', err.message);
  });

  res.status(201).json({ success: true, order });
});

// --- ADMIN AUTH ---
function verifyAdmin(req, res, next) {
  const db = readDB();
  const token = req.headers['x-admin-password'];
  if (!token || token !== db.admin.password) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin password' });
  }
  next();
}

app.post('/api/admin/login', (req, res) => {
  const db = readDB();
  if (req.body.password === db.admin.password) {
    return res.json({ success: true });
  }
  res.status(401).json({ success: false, error: 'Wrong password' });
});

app.put('/api/admin/password', verifyAdmin, (req, res) => {
  const db = readDB();
  if (!req.body.newPassword || req.body.newPassword.length < 4) {
    return res.status(400).json({ error: 'Password too short' });
  }
  db.admin.password = req.body.newPassword;
  writeDB(db);
  res.json({ success: true });
});

// --- ADMIN ORDERS API ---
app.get('/api/admin/orders', verifyAdmin, (req, res) => {
  const db = readDB();
  res.json({ orders: db.orders || [] });
});

app.put('/api/admin/orders/:id', verifyAdmin, (req, res) => {
  const db = readDB();
  const idx = db.orders.findIndex(o => String(o.id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Order not found' });

  const allowedStatuses = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
  const newStatus = req.body.status;
  if (newStatus && allowedStatuses.includes(newStatus)) {
    db.orders[idx].status = newStatus;
  }
  writeDB(db);
  res.json({ success: true, order: db.orders[idx] });
});

// --- MEDIA UPLOAD API ---
function handleUpload(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({
    url: `/uploads/${req.file.filename}`,
    type: req.file.mimetype.startsWith('video') ? 'video' : 'image'
  });
}

app.post('/api/upload', verifyAdmin, upload.single('file'), handleUpload);
app.post('/api/admin/upload', verifyAdmin, upload.single('file'), handleUpload);

// --- SETTINGS, THEME, BRANDING & HERO ---
app.put('/api/admin/settings', verifyAdmin, (req, res) => {
  const db = readDB();
  db.settings = { ...db.settings, ...req.body };
  writeDB(db);
  res.json(db.settings);
});

app.put('/api/admin/hero', verifyAdmin, (req, res) => {
  const db = readDB();
  db.hero = { ...db.hero, ...req.body };
  writeDB(db);
  res.json(db.hero);
});

app.put('/api/admin/pages', verifyAdmin, (req, res) => {
  const db = readDB();
  db.pages = { ...db.pages, ...req.body };
  writeDB(db);
  res.json(db.pages);
});

app.put('/api/admin/categories', verifyAdmin, (req, res) => {
  const db = readDB();
  if (Array.isArray(req.body.categories)) {
    db.categories = req.body.categories;
    writeDB(db);
  }
  res.json(db.categories);
});

// --- PRODUCTS CRUD ---
app.post('/api/admin/products', verifyAdmin, (req, res) => {
  const db = readDB();
  const product = {
    id: Date.now().toString(),
    title: req.body.title || 'Untitled Product',
    description: req.body.description || '',
    category: req.body.category || 'Uncategorized',
    price: Number(req.body.price) || 0,
    compareAtPrice: Number(req.body.compareAtPrice) || 0,
    stock: Number(req.body.stock) || 0,
    images: Array.isArray(req.body.images) ? req.body.images : [],
    sizes: Array.isArray(req.body.sizes) ? req.body.sizes : [],
    colors: Array.isArray(req.body.colors) ? req.body.colors : [],
    active: req.body.active !== false,
    createdAt: new Date().toISOString()
  };
  db.products.unshift(product);
  writeDB(db);
  res.json(product);
});

app.put('/api/admin/products/:id', verifyAdmin, (req, res) => {
  const db = readDB();
  const idx = db.products.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Product not found' });
  db.products[idx] = { ...db.products[idx], ...req.body, id: req.params.id };
  writeDB(db);
  res.json(db.products[idx]);
});

app.delete('/api/admin/products/:id', verifyAdmin, (req, res) => {
  const db = readDB();
  db.products = db.products.filter(p => p.id !== req.params.id);
  writeDB(db);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`TriNexo backend running on http://localhost:${PORT}`);
});
