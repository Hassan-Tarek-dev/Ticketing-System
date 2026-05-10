const express = require('express');
const mongoose = require('mongoose');
const amqp = require('amqplib');
const morgan = require('morgan');
const winston = require('winston');
const client = require('prom-client');

const app = express();
const cors = require("cors");
app.use(cors());
app.use(express.json());

// ── Logger ────────────────────────────────────────────────────────────────────
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()],
});
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));

// ── Prometheus ────────────────────────────────────────────────────────────────
const register = new client.Registry();
client.collectDefaultMetrics({ register });
const notificationsCounter = new client.Counter({
  name: 'notification_service_notifications_total',
  help: 'Total notifications sent by notification-service',
  labelNames: ['type'],
  registers: [register],
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// ── Mongoose Schema ───────────────────────────────────────────────────────────
const notificationSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true },
    recipient: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    ticketId: { type: String },
    status: { type: String, default: 'sent' },
  },
  { timestamps: true }
);
const Notification = mongoose.model('Notification', notificationSchema);

// ── Simulated Email Sender ────────────────────────────────────────────────────
async function sendSimulatedEmail({ to, subject, body, ticketId, eventType }) {
  logger.info('📧 [SIMULATED EMAIL SENT]', { to, subject, body, ticketId, eventType });
  const notification = new Notification({ eventType, recipient: to, subject, body, ticketId });
  await notification.save();
  notificationsCounter.inc({ type: eventType });
}

// ── RabbitMQ Consumer ─────────────────────────────────────────────────────────
async function connectAndConsume() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    const channel = await conn.createChannel();
    await channel.assertExchange('ticket_events', 'topic', { durable: true });

    // Queue for ticket.created
    const createdQ = await channel.assertQueue('notification_ticket_created', { durable: true });
    await channel.bindQueue(createdQ.queue, 'ticket_events', 'ticket.created');
    channel.consume(createdQ.queue, async (msg) => {
      if (!msg) return;
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed event: ticket.created', { ticketId: data._id });
      await sendSimulatedEmail({
        to: data.customerEmail,
        subject: `[Ticket #${data._id}] Your support request has been received`,
        body: `Hi ${data.customerName},\n\nThank you for contacting us. Your ticket titled "${data.title}" has been created and our team will respond shortly.\n\nTicket ID: ${data._id}\nPriority: ${data.priority}\n\nBest regards,\nSupport Team`,
        ticketId: data._id,
        eventType: 'ticket.created',
      });
      channel.ack(msg);
    });

    // Queue for ticket.responded
    const respondedQ = await channel.assertQueue('notification_ticket_responded', { durable: true });
    await channel.bindQueue(respondedQ.queue, 'ticket_events', 'ticket.responded');
    channel.consume(respondedQ.queue, async (msg) => {
      if (!msg) return;
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed event: ticket.responded', { ticketId: data.ticketId });
      await sendSimulatedEmail({
        to: 'customer@example.com',
        subject: `[Ticket #${data.ticketId}] New response from support agent`,
        body: `Hi,\n\nSupport agent ${data.agentName} has responded to your ticket.\n\nResponse:\n${data.message}\n\nBest regards,\nSupport Team`,
        ticketId: data.ticketId,
        eventType: 'ticket.responded',
      });
      channel.ack(msg);
    });

    logger.info('Notification Service consuming RabbitMQ events');
  } catch (err) {
    logger.error('RabbitMQ connection failed, retrying in 5s...', { error: err.message });
    setTimeout(connectAndConsume, 5000);
  }
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/notifications', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const notifications = await Notification.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await Notification.countDocuments();
    res.json({ notifications, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'notification-service' }));

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  logger.info('MongoDB connected (notification-service)');
  await connectAndConsume();
  app.listen(3003, () => logger.info('Notification Service running on port 3003'));
}
start();
