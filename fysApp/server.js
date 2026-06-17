require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const authRoutes = require('./routes/auth');
const ticketRoutes = require('./routes/tickets');
const adminRoutes = require('./routes/admin');
const chatRoutes = require('./routes/chat');

const app = express();
app.use(cors());
app.use(express.json());

// Global Auth Context Middleware
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET || 'super_secret_backbone_key');
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired context token.' });
    }
  }
  next();
});

// Route Directives
app.use('/api/auth', authRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/chat', chatRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`[CORE SERVER] Operating system initialized on port ${PORT}`);
});
