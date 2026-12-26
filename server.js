const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const DATA_FILE = path.join(__dirname, 'store-data.json');

// Default Shopify-like Store Data
const defaultData = {
  admin: { username: "admin", password: "trinexo@2026" },
  theme: {
    primaryColor: "#111111",
    accentColor: "#ff5722",
    bgColor: "#f8f9fa",
    textColor: "#111111",
    offerBandText: "All India Free Delivery • Flat 20% OFF on First Order • 7-Day Easy Returns"
  },
  header: {
    brandName: "TriNexo",
    logoUrl: "",
    searchPlaceholder: "Search products in TriNexo..."
  },
  heroSlides: [
    {
      badge: "NEW ARRIVALS",
      title: "Upgrade Your Lifestyle",
      subtitle: "Discover trending products at unbeatable prices.",
      btnText: "Shop Now",
      bgColor: "#18181b",
      imageUrl: ""
    },
    {
      badge: "MEGA SALE",
      title: "Smart Tech Essentials",
      subtitle: "Flat 40% off on audio & wearables this week.",
      btnText: "Explore Tech",
      bgColor: "#1e293b",
      imageUrl: ""
    },
    {
      badge: "HOME LIVING",
      title: "Modern Kitchen Gadgets",
      subtitle: "Make your daily routine effortless and smart.",
      btnText: "View Collection",
      bgColor: "#3f3f46",
      imageUrl: ""
    }
  ],
  categories: [
    { name: "Gadgets", icon: "⚡" },
    { name: "Home", icon: "🏠" },
    { name: "Kitchen", icon: "🍳" },
    { name: "Audio", icon: "🎧" },
    { name: "Watches", icon: "⌚" }
  ],
  products: [
    { id: 1, title: "Wireless Bass Earbuds Pro", price: 1199, oldPrice: 1999, discount: "-40%", image: "https://via.placeholder.com/300x300?text=Earbuds", category: "Audio" },
    { id: 2, title: "Smart Fitness Watch X2", price: 1599, oldPrice: 2499, discount: "-35%", image: "https://via.placeholder.com/300x300?text=Watch", category: "Watches" },
    { id: 3, title: "Mini Electric Kettle 1.2L", price: 899, oldPrice: 1199, discount: "-25%", image: "https://via.placeholder.com/300x300?text=Kettle", category: "Kitchen" },
    { id: 4, title: "Smart LED Night Lamp", price: 499, oldPrice: 999, discount: "-50%", image: "https://via.placeholder.com/300x300?text=Lamp", category: "Home" }
  ],
  footer: {
    about: "Your one-stop destination for trending gadgets, home essentials, and lifestyle products at unbeatable prices.",
    email: "customersupport.trinexo@gmail.com",
    copyright: "© 2026 TriNexo. All rights reserved."
  },
  support: {
    whatsappNumber: "919999999999",
    whatsappIcon: "💬",
    aiIcon: "✨"
  }
};

function readData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Public API for Frontend
app.get('/api/store', (req, res) => {
  const data = readData();
  const publicData = { ...data };
  delete publicData.admin; // Password hide rakhein
  res.json(publicData);
});

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  const data = readData();
  if (username === data.admin.username && password === data.admin.password) {
    return res.json({ success: true, token: "trinexo-admin-ok" });
  }
  res.status(401).json({ success: false, message: "Invalid credentials" });
});

// Update Store Settings from Admin
app.post('/api/admin/update', (req, res) => {
  const { token, updates } = req.body;
  if (token !== "trinexo-admin-ok") {
    return res.status(403).json({ success: false, message: "Unauthorized" });
  }
  const current = readData();
  const updated = { ...current, ...updates };
  writeData(updated);
  res.json({ success: true, message: "Store updated live!" });
});

// Update Admin Credentials
app.post('/api/admin/security', (req, res) => {
  const { token, username, password } = req.body;
  if (token !== "trinexo-admin-ok") return res.status(403).json({ success: false });
  const data = readData();
  data.admin.username = username || data.admin.username;
  data.admin.password = password || data.admin.password;
  writeData(data);
  res.json({ success: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`TriNexo Backend running on port ${PORT}`));
