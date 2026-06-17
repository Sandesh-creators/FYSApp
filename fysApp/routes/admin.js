const express = require('express');
const router = express.Router();
// ADD THIS INSTEAD:
const prisma = require('../db');

// Ensure executing identity claims match Admin records
const verifyAdmin = (req, res, next) => {
  if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Access Denied: Administrative Access Clearance Level Required.' });
  next();
};

router.patch('/verify-professional/:credentialId', verifyAdmin, async (req, res) => {
  const { credentialId } = req.params;
  const { action } = req.body; // Expecting 'Approved' or 'Rejected'

  if (!['Approved', 'Rejected'].includes(action)) {
    return res.status(400).json({ error: 'Invalid verification matrix parameters supplied' });
  }

  try {
    const updatedCredential = await prisma.professional_credentials.update({
      where: { id: parseInt(credentialId) },
      data: {
        status: action,
        reviewed_by: req.user.id,
        reviewed_at: new Date()
      }
    });

    // If approved, elevate structural role to Professional inside security domain
    if (action === 'Approved') {
      await prisma.users.update({
        where: { id: updatedCredential.user_id },
        data: { role: 'Professional' }
      });
    }

    return res.status(200).json({ message: `Credential file successfully marked as: ${action}` });
  } catch (error) {
    return res.status(500).json({ error: 'Administrative Data Mutator Exception Encountered' });
  }
});

module.exports = router;
