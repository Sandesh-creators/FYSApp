const Queue = require('bullmq').Queue;
const Worker = require('bullmq').Worker;
const { sendSms } = require('./twilioClient'); // Abstracted communication services
const { sendEmail } = require('./sendgridClient');

// ADD THIS INSTEAD:
const prisma = require('../db');
const slaQueue = new Queue('SLA_Tracking_Engine', { connection: { host: '127.0.0.1', port: 6379 } });

/**
 * Enqueues an automated checkpoint validation task immediately when a ticket is instantiated.
 */
async function scheduleSlaTrackingJob(ticketId) {
  const DelayDuration = 72 * 60 * 60 * 1000; // Exact 72 hour conversion window
  await slaQueue.add('evaluateSlaBreach', { ticketId }, { delay: DelayDuration });
}

/**
 * Worker polling process evaluating ticket statuses when timeouts lapse
 */
const slaWorker = new Worker('SLA_Tracking_Engine', async (job) => {
  const { ticketId } = job.data;
  
  const ticket = await prisma.tickets.findUnique({
    where: { id: ticketId },
    include: { customer: true, professional: true }
  });

  // If status resolved or deleted, terminate operational loop
  if (!ticket || ticket.status === 'Solved') return;

  // Breach Condition Confirmed (Still Pending or Active after 72 hours)
  console.warn(`[SLA BREACH ALERT] Ticket ${ticket.id} violated SLA timeline window.`);

  // Task 1: Alert Administrations via Unified Comms
  const adminPayload = `ALERT: Escalation breached for Ticket #${ticket.id}. Unresolved for 72 hours. Status: ${ticket.status}.`;
  await sendEmail(process.env.ADMIN_ALERTS_EMAIL, 'CRITICAL: SLA Breach Escalation', adminPayload);

  // Task 2: Dispatch Client Prioritization Reassurance SMS
  const customerSms = `Hello ${ticket.customer.first_name}, your maintenance ticket is currently being prioritized by our administrative leads. An update is scheduled shortly.`;
  await sendSms(ticket.customer.phone_number, customerSms);

  // Task 3: Dispatch Pro Urgent Interventions Instruction
  if (ticket.professional) {
    const proSms = `URGENT: Ticket assignments assigned to you has exceeded the 72-hour SLA allowance limit. Coordinate immediately to schedule an on-site visit or hardware retrieval drop-off at your workshop.`;
    await sendSms(ticket.professional.phone_number, proSms);
  }
}, { connection: { host: '127.0.0.1', port: 6379 } });

module.exports = { scheduleSlaTrackingJob };
