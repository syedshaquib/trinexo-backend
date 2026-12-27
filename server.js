require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const multer = require('multer');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- CLOUDINARY CONFIG ---
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Memory storage for direct Cloudinary upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }
});

// --- MONGODB CONNECTION ---
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB Connection Error:', err.message));

// --- SCHEMAS & MODELS ---
const StoreSchema = new mongoose.Schema({
  key: { type: String, default: 'main', unique: true },
  adminPassword: { type: String, default: process.env.ADMIN_PASSWORD || 'Shaquib95235' },
  settings: { type: Object, default: {} },
  hero: { type: Object, default: {} },
  categories: { type: [String], default: ['Electronics', 'Clothing', 'Accessories', 'Home'] },
  pages: { type: Object, default: {} }
});

const ProductSchema = new mongoose.Schema({
  title: { type: String, default: 'Untitled Product' },
  description: { type: String, default: '' },
  category: { type: String, default: 'Uncategorized' },
  price: { type: Number, default: 0 },
  compareAtPrice: { type: Number, default: 0 },
  comparePrice: { type: Number, default: 0 },
  stock: { type: Number, default: 0 },
  images: { type: [String], default: [] },
  sizes: { type: [String], default: [] },
  colors: { type: [String], default: [] },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const OrderSchema = new mongoose.Schema({
  customerContact: { type: String, default: '' },
  customer: {
    name: String,
    phone: String,
    email: String,
    address: String
  },
  paymentMethod: { type: String, default: 'COD' },
  utrNumber: { type: String, default: '' },
  items: { type: Array, default: [] },
  total: { type: Number, default: 0 },
  status: { type: String, default: 'Pending' }
}, { timestamps: true });

const CustomerSchema = new mongoose.Schema({
  name: String,
  contact: { type: String, unique: true, lowercase: true, trim: true },
  password: String
}, { timestamps: true });

const Store = mongoose.model('Store', StoreSchema);
const Product = mongoose.model('Product', ProductSchema);
const Order = mongoose.model('Order', OrderSchema);
const Customer = mongoose.model('Customer', CustomerSchema);

// Default Store Seed
async function getStoreDoc() {
  let doc = await Store.findOne({ key: 'main' });
  if (!doc) {
    doc = await Store.create({
      key: 'main',
      adminPassword: process.env.ADMIN_PASSWORD || 'Shaquib95235',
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
          note: 'After completing UPI payment, please enter your 12-digit UTR number.',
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
        mediaType: 'image',
        mediaUrl: '',
        title: 'Welcome to TriNexo',
        subtitle: 'Curated essentials delivered to your door.',
        ctaText: 'Shop Now',
        ctaLink: '#products',
        slides: [
          {
            id: 'slide-default',
            type: 'image',
            mediaType: 'image',
            mediaUrl: '',
            title: 'Welcome to TriNexo',
            subtitle: 'Curated essentials delivered to your door.',
            ctaText: 'Shop Now',
            ctaLink: '#products'
          }
        ]
      },
      categories: ['Electronics', 'Clothing', 'Accessories', 'Home'],
      pages: {
        privacyPolicy: 'Write your Privacy Policy here from the Admin Panel.',
        terms: 'Write your Terms & Conditions here.',
        shippingPolicy: 'Write your Shipping Policy here.',
        refundPolicy: 'Write your Refund Policy here.',
        privacy: '',
        shipping: '',
        refund: ''
      }
    });
  }
  return doc;
}

// --- EMAIL HELPERS (Using Resend HTTPS API - Works on Render Free Plan) ---
async function sendEmailViaResend({ to, subject, text, storeName }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('⚠️ Email skipped: RESEND_API_KEY not set in Render Environment Variables.');
    return;
  }

  // Uses FROM_EMAIL (or RESEND_FROM) from Render Environment Variables
  const fromEmail = process.env.FROM_EMAIL || process.env.RESEND_FROM || 'noreply@trinexo.in';
  const from = `${storeName} <${fromEmail}>`;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      text
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Resend API Error (${response.status}): ${errText}`);
  }

  return await response.json();
}

async function sendOrderEmails(order, storeName) {
  const itemsText = (order.items || [])
    .map(i => `- ${i.title} x${i.qty} (₹${i.price})`)
    .join('\n');

  const utrLine = order.utrNumber ? `\nUTR / Transaction ID: ${order.utrNumber}` : '';
  const summary = `Order #${order.id}\nCustomer: ${order.customer.name}\nPhone: ${order.customer.phone}\nEmail: ${order.customer.email || 'N/A'}\nAddress: ${order.customer.address}\nPayment: ${order.paymentMethod}${utrLine}\nTotal: ₹${order.total}\n\nItems:\n${itemsText}`;

  const ownerEmail = process.env.OWNER_EMAIL || process.env.SMTP_USER || process.env.EMAIL_USER;
  if (ownerEmail) {
    await sendEmailViaResend({
      to: ownerEmail,
      subject: `New Order #${order.id} — ${storeName}`,
      text: `You received a new order!\n\n${summary}`,
      storeName
    });
  }

  if (order.customer.email) {
    await sendEmailViaResend({
      to: order.customer.email,
      subject: `Order Received #${order.id} — ${storeName}`,
      text: `Hi ${order.customer.name},\n\nThank you for shopping with ${storeName}! Your order has been received and is currently Pending verification.\n\n${summary}\n\nWe will email you again as soon as your order is confirmed.`,
      storeName
    });
  }
  console.log(`✅ Order received emails sent for #${order.id}`);
}

async function sendStatusUpdateEmail(order, storeName, newStatus) {
  if (!order.customer || !order.customer.email) return;

  const itemsText = (order.items || [])
    .map(i => `- ${i.title} x${i.qty} (₹${i.price})`)
    .join('\n');

  const utrLine = order.utrNumber ? `\nUTR / Transaction ID: ${order.utrNumber}` : '';
  await sendEmailViaResend({
    to: order.customer.email,
    subject: `Order ${newStatus} #${order.id} — ${storeName}`,
    text: `Hi ${order.customer.name},\n\nYour order status at ${storeName} has been updated to: ${newStatus}.\n\nOrder #${order.id}\nPayment: ${order.paymentMethod}${utrLine}\nTotal: ₹${order.total}\n\nItems:\n${itemsText}\n\nThank you for shopping with ${storeName}!`,
    storeName
  });
  console.log(`✅ Status update email (${newStatus}) sent to ${order.customer.email}`);
}

// --- HEALTH CHECK ---
app.get('/', (req, res) => {
  res.send('TriNexo backend running with MongoDB & Cloudinary!');
});

// --- PUBLIC STORE API ---
app.get('/api/store', async (req, res) => {
  try {
    const doc = await getStoreDoc();
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    res.json({
      settings: doc.settings,
      hero: doc.hero,
      categories: doc.categories,
      pages: doc.pages,
      products: products.map(p => ({ ...p, id: p._id.toString() }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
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
    const doc = await getStoreDoc();
    const storeName = (doc.settings && doc.settings.storeName) || 'TriNexo';
    const activeProducts = await Product.find({ active: { $ne: false } }).limit(30).lean();
    const productSummary = activeProducts
      .map(p => `${p.title} (${p.category}, Price: ${p.price})`)
      .join('; ');

    const systemPrompt = `You are the helpful shopping assistant for ${storeName}. Keep answers concise, friendly, and in English. Available products: ${productSummary || 'None listed yet'}. Payment options: COD and UPI.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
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

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Gemini API Error:', response.status, errorText);
      return res.status(response.status).json({
        error: 'Failed to communicate with AI service.',
        details: errorText
      });
    }

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Sorry, I could not generate a response right now. Please try again.';
    res.json({ reply });
  } catch (err) {
    console.error('❌ AI Chat Catch Error:', err);
    res.status(500).json({ error: 'AI service error. Please try again shortly.' });
  }
});

// --- CUSTOMER AUTH & ORDER HISTORY ---
app.post('/api/customer/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const contact = String(req.body.contact || '').trim().toLowerCase();
    const password = String(req.body.password || '').trim();

    if (!name || !contact || password.length < 4) {
      return res.status(400).json({ error: 'Name, email/phone, and password (min 4 chars) are required.' });
    }

    const exists = await Customer.findOne({ contact });
    if (exists) {
      return res.status(409).json({ error: 'An account with this email/phone already exists. Please sign in.' });
    }

    const customer = await Customer.create({ name, contact, password });
    res.status(201).json({
      success: true,
      customer: { id: customer._id.toString(), name: customer.name, contact: customer.contact }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customer/login', async (req, res) => {
  try {
    const contact = String(req.body.contact || '').trim().toLowerCase();
    const password = String(req.body.password || '').trim();

    const customer = await Customer.findOne({ contact, password });
    if (!customer) {
      return res.status(401).json({ error: 'Invalid email/phone or password.' });
    }
    res.json({
      success: true,
      customer: { id: customer._id.toString(), name: customer.name, contact: customer.contact }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/customer/orders', async (req, res) => {
  try {
    const contact = String(req.query.contact || '').trim().toLowerCase();
    if (!contact) return res.status(400).json({ error: 'Contact is required.' });

    const orders = await Order.find({
      $or: [
        { customerContact: contact },
        { 'customer.phone': new RegExp(`^${contact}$`, 'i') },
        { 'customer.email': new RegExp(`^${contact}$`, 'i') }
      ]
    }).sort({ createdAt: -1 }).lean();

    res.json({ orders: orders.map(o => ({ ...o, id: o._id.toString() })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- PLACE ORDER ---
app.post('/api/orders', async (req, res) => {
  try {
    const { customer, paymentMethod, utrNumber, items, total, customerContact } = req.body || {};

    if (!customer || !customer.name || !customer.phone || !customer.address) {
      return res.status(400).json({ error: 'Customer name, phone, and address are required.' });
    }
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Order must contain at least one item.' });
    }
    if (paymentMethod === 'UPI' && !String(utrNumber || '').trim()) {
      return res.status(400).json({ error: 'Please enter the 12-digit UTR / Transaction ID for UPI payment.' });
    }

    const orderDoc = await Order.create({
      customerContact: String(customerContact || '').trim().toLowerCase(),
      customer: {
        name: String(customer.name).trim(),
        phone: String(customer.phone).trim(),
        email: String(customer.email || '').trim(),
        address: String(customer.address).trim()
      },
      paymentMethod: paymentMethod || 'COD',
      utrNumber: paymentMethod === 'UPI' ? String(utrNumber || '').trim() : '',
      items,
      total: Number(total) || 0,
      status: 'Pending'
    });

    const order = { ...orderDoc.toObject(), id: orderDoc._id.toString() };
    const doc = await getStoreDoc();

    sendOrderEmails(order, doc.settings?.storeName || 'TriNexo').catch(err => {
      console.error('❌ Email notification failed:', err.message);
    });

    res.status(201).json({ success: true, order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- ADMIN AUTH ---
async function verifyAdmin(req, res, next) {
  try {
    const doc = await getStoreDoc();
    const token = req.headers['x-admin-password'];
    if (!token || token !== doc.adminPassword) {
      return res.status(401).json({ error: 'Unauthorized: Invalid admin password' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

app.post('/api/admin/login', async (req, res) => {
  const doc = await getStoreDoc();
  if (req.body.password === doc.adminPassword) {
    return res.json({ success: true });
  }
  res.status(401).json({ success: false, error: 'Wrong password' });
});

app.put('/api/admin/password', verifyAdmin, async (req, res) => {
  if (!req.body.newPassword || req.body.newPassword.length < 4) {
    return res.status(400).json({ error: 'Password too short' });
  }
  const doc = await getStoreDoc();
  doc.adminPassword = req.body.newPassword;
  await doc.save();
  res.json({ success: true });
});

// --- ADMIN ORDERS API ---
app.get('/api/admin/orders', verifyAdmin, async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).lean();
    res.json({ orders: orders.map(o => ({ ...o, id: o._id.toString() })) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/orders/:id', verifyAdmin, async (req, res) => {
  try {
    const allowedStatuses = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
    const newStatus = req.body.status;
    if (!newStatus || !allowedStatuses.includes(newStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const orderDoc = await Order.findByIdAndUpdate(req.params.id, { status: newStatus }, { new: true });
    if (!orderDoc) return res.status(404).json({ error: 'Order not found' });

    const order = { ...orderDoc.toObject(), id: orderDoc._id.toString() };
    const doc = await getStoreDoc();

    // Send automatic email when admin updates status
    sendStatusUpdateEmail(order, doc.settings?.storeName || 'TriNexo', newStatus).catch(err => {
      console.error('❌ Status update email failed:', err.message);
    });

    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/orders/:id', verifyAdmin, async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ success: true, message: 'Order deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CLOUDINARY MEDIA UPLOAD API ---
function handleUpload(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const stream = cloudinary.uploader.upload_stream(
    { folder: 'trinexo', resource_type: 'auto' },
    (error, result) => {
      if (error) return res.status(500).json({ error: error.message });
      res.json({
        url: result.secure_url,
        fileUrl: result.secure_url,
        type: req.file.mimetype.startsWith('video') ? 'video' : 'image'
      });
    }
  );
  stream.end(req.file.buffer);
}

app.post('/api/upload', verifyAdmin, upload.single('file'), handleUpload);
app.post('/api/admin/upload', verifyAdmin, upload.single('file'), handleUpload);

// --- SETTINGS, THEME, BRANDING & HERO ---
app.put('/api/admin/settings', verifyAdmin, async (req, res) => {
  const doc = await getStoreDoc();
  doc.settings = { ...doc.settings, ...req.body };
  doc.markModified('settings');
  await doc.save();
  res.json(doc.settings);
});

app.put('/api/admin/hero', verifyAdmin, async (req, res) => {
  const doc = await getStoreDoc();
  const body = req.body || {};

  if (Array.isArray(body.slides)) {
    const cleanSlides = body.slides.map((s, idx) => ({
      id: s.id || `slide-${Date.now()}-${idx}`,
      mediaType: s.mediaType === 'video' || s.type === 'video' ? 'video' : 'image',
      type: s.mediaType === 'video' || s.type === 'video' ? 'video' : 'image',
      mediaUrl: String(s.mediaUrl || '').trim(),
      title: String(s.title || '').trim(),
      subtitle: String(s.subtitle || '').trim(),
      ctaText: String(s.ctaText || '').trim(),
      ctaLink: String(s.ctaLink || '#products').trim()
    }));

    const first = cleanSlides[0] || {
      mediaType: 'image',
      type: 'image',
      mediaUrl: '',
      title: '',
      subtitle: '',
      ctaText: '',
      ctaLink: '#products'
    };

    doc.hero = { ...doc.hero, ...first, slides: cleanSlides };
  } else {
    doc.hero = { ...doc.hero, ...body };
  }

  doc.markModified('hero');
  await doc.save();
  res.json(doc.hero);
});

app.put('/api/admin/pages', verifyAdmin, async (req, res) => {
  const doc = await getStoreDoc();
  const body = req.body || {};
  doc.pages = {
    ...doc.pages,
    ...body,
    privacyPolicy: body.privacyPolicy || body.privacy || doc.pages.privacyPolicy || '',
    privacy: body.privacy || body.privacyPolicy || doc.pages.privacy || '',
    shippingPolicy: body.shippingPolicy || body.shipping || doc.pages.shippingPolicy || '',
    shipping: body.shipping || body.shippingPolicy || doc.pages.shipping || '',
    refundPolicy: body.refundPolicy || body.refund || doc.pages.refundPolicy || '',
    refund: body.refund || body.refundPolicy || doc.pages.refund || '',
    terms: body.terms || doc.pages.terms || ''
  };
  doc.markModified('pages');
  await doc.save();
  res.json(doc.pages);
});

app.put('/api/admin/categories', verifyAdmin, async (req, res) => {
  const doc = await getStoreDoc();
  if (Array.isArray(req.body.categories)) {
    doc.categories = req.body.categories;
    await doc.save();
  }
  res.json(doc.categories);
});

// --- PRODUCTS CRUD ---
app.post('/api/admin/products', verifyAdmin, async (req, res) => {
  try {
    const product = await Product.create({
      title: req.body.title || 'Untitled Product',
      description: req.body.description || '',
      category: req.body.category || 'Uncategorized',
      price: Number(req.body.price) || 0,
      compareAtPrice: Number(req.body.compareAtPrice || req.body.comparePrice) || 0,
      comparePrice: Number(req.body.comparePrice || req.body.compareAtPrice) || 0,
      stock: Number(req.body.stock) || 0,
      images: Array.isArray(req.body.images) ? req.body.images : [],
      sizes: Array.isArray(req.body.sizes) ? req.body.sizes : [],
      colors: Array.isArray(req.body.colors) ? req.body.colors : [],
      active: req.body.active !== false
    });
    res.json({ ...product.toObject(), id: product._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/products/:id', verifyAdmin, async (req, res) => {
  try {
    const p = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!p) return res.status(404).json({ error: 'Product not found' });
    res.json({ ...p.toObject(), id: p._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/products/:id', verifyAdmin, async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`TriNexo backend running on port ${PORT}`);
});
