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
const httpRequestCounter = new client.Counter({
  name: 'reporting_service_http_requests_total',
  help: 'Total HTTP requests to reporting-service',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// ── Mongoose Schemas ──────────────────────────────────────────────────────────
const analyticsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, required: true },
    value: { type: Number, default: 0 },
  },
  { timestamps: true }
);
const Analytics = mongoose.model('Analytics', analyticsSchema);

const eventLogSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true },
    ticketId: { type: String },
    payload: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);
const EventLog = mongoose.model('EventLog', eventLogSchema);

// ── Analytics Helper ──────────────────────────────────────────────────────────
async function increment(key, amount = 1) {
  await Analytics.findOneAndUpdate({ key }, { $inc: { value: amount } }, { upsert: true, new: true });
}

// ── RabbitMQ Consumer ─────────────────────────────────────────────────────────
async function connectAndConsume() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    const channel = await conn.createChannel();
    await channel.assertExchange('ticket_events', 'topic', { durable: true });

    // ticket.created
    const createdQ = await channel.assertQueue('reporting_ticket_created', { durable: true });
    await channel.bindQueue(createdQ.queue, 'ticket_events', 'ticket.created');
    channel.consume(createdQ.queue, async (msg) => {
      if (!msg) return;
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed event: ticket.created', { ticketId: data._id });
      await increment('total_tickets');
      await increment(`priority_${data.priority}`);
      await increment(`category_${data.category || 'general'}`);
      await new EventLog({ eventType: 'ticket.created', ticketId: data._id, payload: data }).save();
      channel.ack(msg);
    });

    // ticket.responded
    const respondedQ = await channel.assertQueue('reporting_ticket_responded', { durable: true });
    await channel.bindQueue(respondedQ.queue, 'ticket_events', 'ticket.responded');
    channel.consume(respondedQ.queue, async (msg) => {
      if (!msg) return;
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed event: ticket.responded', { ticketId: data.ticketId });
      await increment('total_responses');
      await new EventLog({ eventType: 'ticket.responded', ticketId: data.ticketId, payload: data }).save();
      channel.ack(msg);
    });

    // ticket.updated
    const updatedQ = await channel.assertQueue('reporting_ticket_updated', { durable: true });
    await channel.bindQueue(updatedQ.queue, 'ticket_events', 'ticket.updated');
    channel.consume(updatedQ.queue, async (msg) => {
      if (!msg) return;
      const data = JSON.parse(msg.content.toString());
      logger.info('Consumed event: ticket.updated', { ticketId: data._id });
      if (data.status === 'resolved') await increment('total_resolved');
      await new EventLog({ eventType: 'ticket.updated', ticketId: data._id, payload: data }).save();
      channel.ack(msg);
    });

    logger.info('Reporting Service consuming RabbitMQ events');
  } catch (err) {
    logger.error('RabbitMQ connection failed, retrying in 5s...', { error: err.message });
    setTimeout(connectAndConsume, 5000);
  }
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/stats', async (req, res) => {
  try {
    const allStats = await Analytics.find();
    const stats = {};
    allStats.forEach((s) => (stats[s.key] = s.value));

    const result = {
      totalTickets: stats['total_tickets'] || 0,
      totalResponses: stats['total_responses'] || 0,
      totalResolved: stats['total_resolved'] || 0,
      byPriority: {
        low: stats['priority_low'] || 0,
        medium: stats['priority_medium'] || 0,
        high: stats['priority_high'] || 0,
        urgent: stats['priority_urgent'] || 0,
      },
      byCategory: {
        general: stats['category_general'] || 0,
        billing: stats['category_billing'] || 0,
        technical: stats['category_technical'] || 0,
        other: stats['category_other'] || 0,
      },
    };

    httpRequestCounter.inc({ method: 'GET', route: '/stats', status: 200 });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/events', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const events = await EventLog.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await EventLog.countDocuments();
    httpRequestCounter.inc({ method: 'GET', route: '/events', status: 200 });
    res.json({ events, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'reporting-service' }));

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  logger.info('MongoDB connected (reporting-service)');
  await connectAndConsume();
  app.listen(3004, () => logger.info('Reporting Service running on port 3004'));
}
start();
