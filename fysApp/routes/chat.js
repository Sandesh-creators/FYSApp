const express = require('express');
const router = express.Router();
const { OpenAI } = require('openai');
// ADD THIS INSTEAD:
const prisma = require('../db');
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

router.post('/:ticketId/message', async (req, res) => {
  const { ticketId } = req.params;
  const { message } = req.body;

  try {
    const ticket = await prisma.ticket.findUnique({ where: { id: parseInt(ticketId) } });
    if (!ticket || !ticket.aiVerificationPassed) {
      return res.status(403).json({ error: 'AI remediation channel inactive for this record.' });
    }

    // Persist Customer Message
    await prisma.aiChatMessage.create({
      data: { ticketId: parseInt(ticketId), sender: 'Customer', messageText: message }
    });

    // Pull past chat history for context continuity
    const history = await prisma.aiChatMessage.findMany({
      where: { ticketId: parseInt(ticketId) },
      orderBy: { createdAt: 'asc' }
    });

    const formattedHistory = history.map(msg => ({
      role: msg.sender === 'Customer' ? 'user' : 'assistant',
      content: msg.messageText
    }));

    // Inject System Guardrails
    const systemInstruction = {
      role: 'system',
      content: `You are an expert home repair AI assistant. You are helping a homeowner fix a minor hardware problem defined here: "${ticket.description}". Provide actionable, safety-first steps. If the user's issue seems too complex or hazardous, instruct them to wait for their field specialist.`
    };

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [systemInstruction, ...formattedHistory]
    });

    const aiReply = completion.choices[0].message.content;

    // Persist AI Response
    await prisma.aiChatMessage.create({
      data: { ticketId: parseInt(ticketId), sender: 'AI', messageText: aiReply }
    });

    return res.status(200).json({ reply: aiReply });
  } catch (error) {
    return res.status(500).json({ error: 'Conversational engine exception occurred.' });
  }
});

module.exports = router;
