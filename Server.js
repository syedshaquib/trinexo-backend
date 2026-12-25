const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const JWT_SECRET = process.env.JWT_SECRET || 'trinexo_fallback_secret_2026';

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB Error:', err));

const SettingsSchema = new mongoose.Schema({
  storeName: { type: String, default: 'TriNexo' },
  logoUrl: { type: String, default: '' },
  offerBandColor: { type: String, default: '#111111' },
  accentColor: { type: String, default: '#ff0033' },
  offerText: { type: String, default: '🚚 All India Free Delivery • 🔥 Flat 20% OFF on First Order' },
  supportEmail: { type: String, default: 'Customersupport.trinexo@gmail.com' },
  whatsappNumber: { type: String, default: '910000000000' },
  whatsappIconUrl: { type: String, default: '' },
  aiIconUrl: { type: String, default: '' },
  showWhatsapp: { type: Boolean, default: true },
  showAI: { type: Boolean, default: true },
  heroSlides: { type: Array, default: [
    { tag: 'New Arrivals', title: 'Upgrade Your Lifestyle', desc: 'Discover trending products at unbeatable prices.', btnText: 'Shop Now', imageUrl: '' },
    { tag: 'Mega Sale', title: 'Flat 50% Off Today', desc: 'Limited time offers on our best-selling items.', btnText: 'Grab Deals', imageUrl: '' },
    { tag: 'Fast Shipping', title: 'Free Delivery Nationwide', desc: 'Cash on Delivery & Easy 7-Day Returns available.', btnText: 'Explore More', imageUrl: '' }
  ] }
}, { timestamps: true });

const Settings = mongoose.model('Settings', SettingsSchema);

const ProductSchema = new mongoose.Schema({
  name: { type: String, required: true },
  price: { type: Number, required: true },
  oldPrice: { type: Number, required: true },
  img: { type: String, default: '📦' },
  category: { type: String, default: 'Gadgets' }
}, { timestamps: true });

const Product = mongoose.model('Product', ProductSchema);

function verifyAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.email !== ADMIN_EMAIL || decoded.password !== ADMIN_PASSWORD) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  } catch (error) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body;
  if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
    const token = jwt.sign({ email, password }, JWT_SECRET, { expiresIn: '1h' });
    return res.json({ token });
  }
  return res.status(401).json({ error: 'Invalid admin credentials' });
});

app.get('/api/settings', async (req, res) => {
  try {
    let settings = await Settings.findOne();
    if (!settings) settings = await Settings.create({});
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/settings', verifyAdmin, async (req, res) => {
  try {
    const settings = await Settings.findOneAndUpdate({}, req.body, { new: true, upsert: true });
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', verifyAdmin, async (req, res) => {
  try {
    const product = await Product.create(req.body);
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', verifyAdmin, async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT || 5000, () => {
  console.log(`🚀 Server running on port ${process.env.PORT || 5000}`);
});
