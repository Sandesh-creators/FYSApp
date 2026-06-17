const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_backbone_key';

// Registration Route
router.post('/register', async (req, res) => {
  const { email, password, name, role } = req.body;
  
  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return res.status(400).json({ error: 'Identity already exists' });

    const passwordHash = await bcrypt.hash(password, 12);
    
    // Split unified 'name' string into firstName & lastName for Prisma schema requirements
    const nameParts = (name || "New User").trim().split(" ");
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(" ") || "Account";

    // Dynamic Enum Mapping: Standardize incoming strings to match Prisma's PascalCase roles
    let determinedRole = 'Customer';
    if (role && role.toLowerCase() === 'professional') determinedRole = 'Professional';
    if (role && role.toLowerCase() === 'admin') determinedRole = 'Admin';

    const newUser = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: determinedRole,
        profile: {
          create: { 
            firstName, 
            lastName 
          }
        }
      }
    });

    return res.status(201).json({ message: 'User registered successfully.' });
  } catch (error) {
    console.error("❌ DATABASE PIPELINE CRASH:", error);
    return res.status(500).json({ error: 'Registration pipeline collapsed.' });
  }
});

// Login Route (Issues Role Token)
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(404).json({ error: 'Invalid credentials profile.' });

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) return res.status(401).json({ error: 'Invalid credentials profile.' });

    const token = jwt.sign(
      { id: user.id, role: user.role, email: user.email },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.status(200).json({ token, role: user.role });
  } catch (error) {
    console.error("❌ LOGIN SESSION CRASH:", error);
    return res.status(500).json({ error: 'Login session initialization failed.' });
  }
});

module.exports = router;
