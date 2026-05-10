# SupportDesk — Customer Support Ticketing System

A cloud-native **Customer Support Ticketing System** built with a **Microservices Architecture** on Node.js/Express, React, MongoDB, and RabbitMQ. Developed as a Cloud Computing course project demonstrating service decomposition, asynchronous event-driven communication, structured logging, and Prometheus metrics exposure.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Folder Structure](#folder-structure)
3. [Services](#services)
4. [Event Flow (RabbitMQ)](#event-flow-rabbitmq)
5. [Bonus: Logging & Monitoring](#bonus-logging--monitoring)
6. [Running the Project](#running-the-project)
7. [API Reference](#api-reference)
8. [Environment Variables](#environment-variables)
9. [Infrastructure Notes](#infrastructure-notes)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         User Browser                            │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTP (REST)
                            ▼
┌───────────────────────────────────────────────────────┐
│                  React Frontend (Port 80)              │
│               Nginx reverse proxy + SPA               │
└───┬────────────┬────────────┬─────────────┬───────────┘
    │            │            │             │
    ▼            ▼            ▼             ▼
 :3001        :3002        :3003          :3004
Ticket      Support    Notification    Reporting
Service     Service      Service        Service
    │            │            │             │
    └────────────┴─────────────────────────┘
                      │  RabbitMQ AMQP
                      ▼
           ┌─────────────────────┐
           │  RabbitMQ :5672     │
           │  Exchange: ticket_  │
           │  events (topic)     │
           └─────────────────────┘
                      │
           ┌──────────┴──────────┐
           ▼                     ▼
    notification-service   reporting-service
    (consumer)             (consumer)

           MongoDB :27017
    ticket_db | support_db | notification_db | reporting_db
```

**Communication patterns:**
- **REST (HTTP):** Frontend ↔ All backend services
- **RabbitMQ (AMQP):** Ticket Service → Exchange → Notification & Reporting Services

---

## Folder Structure

```
support-ticketing/
├── docker-compose.yml
├── README.md
│
├── ticket-service/
│   ├── index.js
│   ├── package.json
│   └── Dockerfile
│
├── support-service/
│   ├── index.js
│   ├── package.json
│   └── Dockerfile
│
├── notification-service/
│   ├── index.js
│   ├── package.json
│   └── Dockerfile
│
├── reporting-service/
│   ├── index.js
│   ├── package.json
│   └── Dockerfile
│
└── frontend/
    ├── Dockerfile
    ├── nginx.conf
    ├── vite.config.js
    ├── package.json
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── App.css
        ├── index.css
        ├── services/
        │   └── api.js
        └── pages/
            ├── DashboardPage.jsx
            ├── TicketsPage.jsx
            ├── CreateTicketPage.jsx
            ├── TicketDetailPage.jsx
            └── NotificationsPage.jsx
```

---

## Services

### 1. Ticket Service (Port 3001)

**Responsibility:** Full CRUD management of support tickets.

**Database:** `ticket_db` (MongoDB)

**REST Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/tickets` | Create a new ticket |
| `GET` | `/tickets` | List all tickets (with filters & pagination) |
| `GET` | `/tickets/:id` | Get a single ticket |
| `PATCH` | `/tickets/:id` | Update ticket fields (e.g. status) |
| `DELETE` | `/tickets/:id` | Delete a ticket |
| `GET` | `/health` | Health check |
| `GET` | `/metrics` | Prometheus metrics |

**Events Published:**
- `ticket.created` — when a ticket is created
- `ticket.updated` — when a ticket is updated

**Ticket Schema:**
```json
{
  "title": "string (required)",
  "description": "string (required)",
  "customerName": "string (required)",
  "customerEmail": "string (required)",
  "status": "open | in-progress | resolved | closed",
  "priority": "low | medium | high | urgent",
  "category": "string"
}
```

---

### 2. Support Service (Port 3002)

**Responsibility:** Agent responses to tickets.

**Database:** `support_db` (MongoDB)

**REST Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/responses` | Add a response to a ticket |
| `GET` | `/responses/ticket/:ticketId` | Get all responses for a ticket |
| `GET` | `/responses` | List all responses (paginated) |
| `DELETE` | `/responses/:id` | Delete a response |
| `GET` | `/health` | Health check |
| `GET` | `/metrics` | Prometheus metrics |

**Events Published:**
- `ticket.responded` — when an agent adds a response

**Response Schema:**
```json
{
  "ticketId": "string (required)",
  "agentName": "string (required)",
  "agentEmail": "string (required)",
  "message": "string (required)",
  "isInternal": "boolean (default: false)"
}
```

---

### 3. Notification Service (Port 3003)

**Responsibility:** Consumes RabbitMQ events and simulates email notifications. Logs all notifications to `notification_db`.

**Database:** `notification_db` (MongoDB)

**RabbitMQ Queues Consumed:**
- `notification_ticket_created` — bound to `ticket.created`
- `notification_ticket_responded` — bound to `ticket.responded`

**REST Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/notifications` | List logged notifications (paginated) |
| `GET` | `/health` | Health check |
| `GET` | `/metrics` | Prometheus metrics |

**How it works:** Upon receiving an event, it logs a simulated email to `stdout` using `winston` (visible in `docker logs`) and persists it to MongoDB. No real SMTP is used — the log output is the "email".

---

### 4. Reporting Service (Port 3004)

**Responsibility:** Consumes RabbitMQ events to build real-time analytics. Provides a REST API for the dashboard.

**Database:** `reporting_db` (MongoDB)

**RabbitMQ Queues Consumed:**
- `reporting_ticket_created` — bound to `ticket.created`
- `reporting_ticket_responded` — bound to `ticket.responded`
- `reporting_ticket_updated` — bound to `ticket.updated`

**REST Endpoints:**

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/stats` | Aggregated analytics (totals, by priority, by category) |
| `GET` | `/events` | Full event log (paginated) |
| `GET` | `/health` | Health check |
| `GET` | `/metrics` | Prometheus metrics |

**Stats Response Example:**
```json
{
  "totalTickets": 42,
  "totalResponses": 18,
  "totalResolved": 7,
  "byPriority": { "low": 5, "medium": 20, "high": 12, "urgent": 5 },
  "byCategory": { "general": 15, "billing": 8, "technical": 14, "other": 5 }
}
```

---

## Event Flow (RabbitMQ)

All events flow through a single **topic exchange** named `ticket_events`.

```
Ticket Service          RabbitMQ Exchange        Consumers
─────────────           ─────────────────        ─────────
POST /tickets    ──→    ticket.created    ──→    notification-service
PATCH /tickets   ──→    ticket.updated    ──→    reporting-service
                                          ──→    reporting-service

Support Service
───────────────
POST /responses  ──→    ticket.responded  ──→    notification-service
                                          ──→    reporting-service
```

Each consumer has its own **durable queue** so events are not lost if a service restarts. Messages are acknowledged only after successful processing.

---

## Bonus: Logging & Monitoring

### Structured Logging (ELK-ready)

Every service uses **Winston** to output structured **JSON logs** to `stdout`:

```json
{
  "level": "info",
  "message": "Event published: ticket.created",
  "payload": { "_id": "...", "title": "Login issue", "priority": "high" },
  "timestamp": "2024-01-15T10:23:45.123Z"
}
```

HTTP access logs are piped through **Morgan** → Winston. The ELK stack (Filebeat/Logstash) can collect these from Docker container logs without any additional configuration.

### Prometheus Metrics (`/metrics`)

Every service exposes a `/metrics` endpoint via **prom-client** with:
- Default Node.js metrics (heap, GC, event loop, etc.)
- Custom service-level counters (e.g. `ticket_service_http_requests_total`)

**Prometheus scrape config example:**
```yaml
scrape_configs:
  - job_name: 'ticket-service'
    static_configs:
      - targets: ['ticket-service:3001']
  - job_name: 'support-service'
    static_configs:
      - targets: ['support-service:3002']
  - job_name: 'notification-service'
    static_configs:
      - targets: ['notification-service:3003']
  - job_name: 'reporting-service'
    static_configs:
      - targets: ['reporting-service:3004']
```

---

## Running the Project

### Prerequisites

- Docker Engine 20+
- Docker Compose v2+

### Quick Start

```bash
# 1. Clone / place the project
cd support-ticketing

# 2. Build and start all services
docker compose up --build

# 3. Access the application
open http://localhost          # React frontend
open http://localhost:15672    # RabbitMQ Management (guest/guest)
```

### Useful Commands

```bash
# View logs for a specific service
docker compose logs -f ticket-service

# View all logs
docker compose logs -f

# Stop all services
docker compose down

# Stop and remove volumes (clean slate)
docker compose down -v

# Rebuild a single service
docker compose up --build ticket-service

# Scale a service (if needed)
docker compose up --scale ticket-service=2
```

### Verifying Services

```bash
# Health checks
curl http://localhost:3001/health   # Ticket Service
curl http://localhost:3002/health   # Support Service
curl http://localhost:3003/health   # Notification Service
curl http://localhost:3004/health   # Reporting Service

# Metrics
curl http://localhost:3001/metrics

# Create a test ticket
curl -X POST http://localhost:3001/tickets \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Cannot login to account",
    "description": "I have been unable to log in since yesterday.",
    "customerName": "Alice Johnson",
    "customerEmail": "alice@example.com",
    "priority": "high",
    "category": "technical"
  }'

# View stats (wait a moment for RabbitMQ event processing)
curl http://localhost:3004/stats
```

### Development (without Docker)

```bash
# Start MongoDB and RabbitMQ via Docker only
docker compose up mongodb rabbitmq

# In separate terminals, run each service:
cd ticket-service && MONGO_URI=mongodb://localhost:27017/ticket_db RABBITMQ_URL=amqp://localhost:5672 npm start
cd support-service && MONGO_URI=mongodb://localhost:27017/support_db RABBITMQ_URL=amqp://localhost:5672 npm start
cd notification-service && MONGO_URI=mongodb://localhost:27017/notification_db RABBITMQ_URL=amqp://localhost:5672 npm start
cd reporting-service && MONGO_URI=mongodb://localhost:27017/reporting_db RABBITMQ_URL=amqp://localhost:5672 npm start

# Frontend
cd frontend && npm install && npm run dev
```

---

## API Reference

### Create Ticket
```http
POST http://localhost:3001/tickets
Content-Type: application/json

{
  "title": "Billing issue",
  "description": "I was charged twice for last month.",
  "customerName": "Bob Smith",
  "customerEmail": "bob@example.com",
  "priority": "urgent",
  "category": "billing"
}
```

### List Tickets with Filters
```http
GET http://localhost:3001/tickets?status=open&priority=high&page=1&limit=10
```

### Add Agent Response
```http
POST http://localhost:3002/responses
Content-Type: application/json

{
  "ticketId": "<ticket_id>",
  "agentName": "Sara Agent",
  "agentEmail": "sara@support.com",
  "message": "We have identified the issue and are working on a fix.",
  "isInternal": false
}
```

### Get Analytics
```http
GET http://localhost:3004/stats
```

### Get Notification Log
```http
GET http://localhost:3003/notifications?page=1&limit=20
```

---

## Environment Variables

| Variable | Used By | Value |
|---|---|---|
| `MONGO_URI` | All backend services | `mongodb://mongodb:27017/<db_name>` |
| `RABBITMQ_URL` | All backend services | `amqp://guest:guest@rabbitmq:5672` |
| `VITE_TICKET_SERVICE_URL` | Frontend (dev only) | `http://localhost:3001` |
| `VITE_SUPPORT_SERVICE_URL` | Frontend (dev only) | `http://localhost:3002` |
| `VITE_NOTIFICATION_SERVICE_URL` | Frontend (dev only) | `http://localhost:3003` |
| `VITE_REPORTING_SERVICE_URL` | Frontend (dev only) | `http://localhost:3004` |

> In Docker, the frontend proxies API calls through Nginx — no `VITE_*` vars needed in production.

---

## Infrastructure Notes

- **No hardcoded URLs:** All service URLs are injected via environment variables as required.
- **Independent databases:** Each service has its own MongoDB database, enforcing data isolation per microservice principles.
- **Durable queues & persistent messages:** RabbitMQ queues and messages are configured as durable/persistent so no events are lost on restart.
- **Retry logic:** All services retry RabbitMQ connection every 5 seconds on failure, so startup order doesn't matter (though `depends_on` healthcheck handles this in Compose).
- **Graceful scaling:** Each consumer queue is uniquely named per service, so adding instances won't cause duplicate event processing (competing consumers on the same queue).
