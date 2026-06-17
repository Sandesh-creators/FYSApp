const express = require('express');
const router = express.Router();
const { OpenAI } = require('openai');
// ADD THIS INSTEAD:
const prisma = require('../db');
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Middleware validating that incoming traffic belongs to verified professionals
const verifyProfessional = async (req, res, next) => {
  const user = req.user; // Appended via your auth middleware
  if (user.role !== 'Professional') return res.status(403).json({ error: 'Access Denied: Professional Context Required' });
  next();
};

router.post('/:ticketId/flag-minor', verifyProfessional, async (req, res) => {
  const { ticketId } = req.params;

  try {
    const ticket = await prisma.tickets.findUnique({ where: { id: parseInt(ticketId) } });
    if (!ticket) return res.status(404).json({ error: 'Ticket profile resource not found' });

    // Mark as flagged by the engineer
    await prisma.tickets.update({
      where: { id: parseInt(ticketId) },
      data: { is_flagged_minor: true }
    });

    // Invoke automated generative reasoning to evaluate technical risk profile
    const prompt = `You are an elite hardware automation routing system. Analyze the following user problem report:
    "${ticket.description}"
    
    Determine if this problem can safely and effectively be resolved via conversational self-service troubleshooting text instructions.
    Respond with exactly one word: "VERIFIED" if it is safe for DIY, or "DENIED" if it requires manual field intervention.`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
    });

    const aiDecision = response.choices[0].message.content.trim();

    if (aiDecision === 'VERIFIED') {
      await prisma.tickets.update({
        where: { id: parseInt(ticketId) },
        data: { ai_verification_passed: true }
      });
      return res.status(200).json({ status: 'Verified', message: 'AI diagnostics unlocked for client stream.' });
    } else {
      return res.status(200).json({ status: 'Denied', message: 'Automated remediation unsafe. Field operation mandatory.' });
    }

  } catch (error) {
    console.error('System Exception in AI Verification Engine:', error);
    return res.status(500).json({ error: 'Internal Core Processing Failure' });
  }
});

module.exports = router;
