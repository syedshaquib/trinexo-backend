const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'store.json');

// Auto-create required folders
[DATA_DIR, UPLOADS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Serve static frontend and uploaded media
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// Multer setup for Image & Video uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB max for videos/images
});

// Default Store Schema (Zero-Code Structure)
const defaultStore = {
  admin: {
    password: process.env.ADMIN_PASSWORD || 'admin123' // Apna purana password env me ya yahan set karein
  },
  settings: {
    storeName: 'TriNexo',
    storeNameColor: '#111827',
    storeNameFont: 'Inter, sans-serif',
    logoUrl: '',
    whatsappIconUrl: '',
    whatsappNumber: '',
    aiIconUrl: '',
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
    type: 'image', // 'image' or 'video'
    mediaUrl: '',
    title: 'Welcome to TriNexo',
    subtitle: 'Curated essentials delivered to your door.',
    ctaText: 'Shop Now',
    ctaLink: '#products'
  },
  categories: ['Electronics', 'Clothing', 'Accessories', 'Home'],
  products: [],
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
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// --- PUBLIC API (Used by index.html storefront) ---
app.get('/api/store', (req, res) => {
  const db = readDB();
  const { admin, ...publicData } = db;
  res.json(publicData);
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

// --- MEDIA UPLOAD API (Images, Icons, Videos) ---
app.post('/api/upload', verifyAdmin, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({
    url: `/uploads/${req.file.filename}`,
    type: req.file.mimetype.startsWith('video') ? 'video' : 'image'
  });
});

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

// --- PRODUCTS CRUD (With Variants: Sizes, Colors, Discounts, Multiple Images) ---
app.post('/api/admin/products', verifyAdmin, (req, res) => {
  const db = readDB();
  const product = {
    id: Date.now().toString(),
    title: req.body.title || 'Untitled Product',
    description: req.body.description || '',
    category: req.body.category || 'Uncategorized',
    price: Number(req.body.price) || 0,
    compareAtPrice: Number(req.body.compareAtPrice) || 0, // Discount calculation ke liye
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
