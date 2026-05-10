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
  name: 'ticket_service_http_requests_total',
  help: 'Total HTTP requests to ticket-service',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// ── Mongoose Schema ───────────────────────────────────────────────────────────
const ticketSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    status: { type: String, enum: ['open', 'in-progress', 'resolved', 'closed'], default: 'open' },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
    category: { type: String, default: 'general' },
  },
  { timestamps: true }
);
const Ticket = mongoose.model('Ticket', ticketSchema);

// ── RabbitMQ ──────────────────────────────────────────────────────────────────
let channel;
async function connectRabbitMQ() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    channel = await conn.createChannel();
    await channel.assertExchange('ticket_events', 'topic', { durable: true });
    logger.info('RabbitMQ connected (ticket-service)');
  } catch (err) {
    logger.error('RabbitMQ connection failed, retrying in 5s...', { error: err.message });
    setTimeout(connectRabbitMQ, 5000);
  }
}

function publishEvent(routingKey, payload) {
  if (!channel) return;
  channel.publish('ticket_events', routingKey, Buffer.from(JSON.stringify(payload)), { persistent: true });
  logger.info(`Event published: ${routingKey}`, { payload });
}

// ── Routes ────────────────────────────────────────────────────────────────────
// CREATE
app.post('/tickets', async (req, res) => {
  try {
    const ticket = new Ticket(req.body);
    await ticket.save();
    publishEvent('ticket.created', ticket.toObject());
    httpRequestCounter.inc({ method: 'POST', route: '/tickets', status: 201 });
    res.status(201).json(ticket);
  } catch (err) {
    logger.error('Error creating ticket', { error: err.message });
    res.status(400).json({ error: err.message });
  }
});

// GET ALL
app.get('/tickets', async (req, res) => {
  try {
    const { status, priority, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    const tickets = await Ticket.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await Ticket.countDocuments(filter);
    httpRequestCounter.inc({ method: 'GET', route: '/tickets', status: 200 });
    res.json({ tickets, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET ONE
app.get('/tickets/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    httpRequestCounter.inc({ method: 'GET', route: '/tickets/:id', status: 200 });
    res.json(ticket);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE
app.patch('/tickets/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    publishEvent('ticket.updated', ticket.toObject());
    httpRequestCounter.inc({ method: 'PATCH', route: '/tickets/:id', status: 200 });
    res.json(ticket);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE
app.delete('/tickets/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findByIdAndDelete(req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    httpRequestCounter.inc({ method: 'DELETE', route: '/tickets/:id', status: 200 });
    res.json({ message: 'Ticket deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'ticket-service' }));

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  logger.info('MongoDB connected (ticket-service)');
  await connectRabbitMQ();
  app.listen(3001, () => logger.info('Ticket Service running on port 3001'));
}
start();
