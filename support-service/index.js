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
  name: 'support_service_http_requests_total',
  help: 'Total HTTP requests to support-service',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// ── Mongoose Schemas ──────────────────────────────────────────────────────────
const responseSchema = new mongoose.Schema(
  {
    ticketId: { type: String, required: true, index: true },
    agentName: { type: String, required: true },
    agentEmail: { type: String, required: true },
    message: { type: String, required: true },
    isInternal: { type: Boolean, default: false },
  },
  { timestamps: true }
);
const Response = mongoose.model('Response', responseSchema);

// ── RabbitMQ ──────────────────────────────────────────────────────────────────
let channel;
async function connectRabbitMQ() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    channel = await conn.createChannel();
    await channel.assertExchange('ticket_events', 'topic', { durable: true });
    logger.info('RabbitMQ connected (support-service)');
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
// Add response to a ticket
app.post('/responses', async (req, res) => {
  try {
    const response = new Response(req.body);
    await response.save();
    publishEvent('ticket.responded', response.toObject());
    httpRequestCounter.inc({ method: 'POST', route: '/responses', status: 201 });
    res.status(201).json(response);
  } catch (err) {
    logger.error('Error creating response', { error: err.message });
    res.status(400).json({ error: err.message });
  }
});

// Get all responses for a ticket
app.get('/responses/ticket/:ticketId', async (req, res) => {
  try {
    const responses = await Response.find({ ticketId: req.params.ticketId }).sort({ createdAt: 1 });
    httpRequestCounter.inc({ method: 'GET', route: '/responses/ticket/:ticketId', status: 200 });
    res.json(responses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all responses (paginated)
app.get('/responses', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const responses = await Response.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    const total = await Response.countDocuments();
    httpRequestCounter.inc({ method: 'GET', route: '/responses', status: 200 });
    res.json({ responses, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a response
app.delete('/responses/:id', async (req, res) => {
  try {
    const response = await Response.findByIdAndDelete(req.params.id);
    if (!response) return res.status(404).json({ error: 'Response not found' });
    httpRequestCounter.inc({ method: 'DELETE', route: '/responses/:id', status: 200 });
    res.json({ message: 'Response deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'support-service' }));

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  logger.info('MongoDB connected (support-service)');
  await connectRabbitMQ();
  app.listen(3002, () => logger.info('Support Service running on port 3002'));
}
start();
