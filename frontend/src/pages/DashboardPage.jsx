import React, { useEffect, useState } from 'react';
import { reportingApi } from '../services/api.js';

function BarSegment({ label, value, max, color }) {
  const pct = max ? (value / max) * 100 : 0;
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 12 }}>
        <span style={{ textTransform: 'capitalize', color: 'var(--text-muted)' }}>{label}</span>
        <span className="mono" style={{ color: 'var(--text)' }}>{value}</span>
      </div>
      <div style={{ background: 'var(--surface2)', borderRadius: 4, height: 6, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4, transition: 'width 0.6s ease' }} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const [s, e] = await Promise.all([
          reportingApi.getStats(),
          reportingApi.getEvents({ limit: 8 }),
        ]);
        setStats(s);
        setEvents(e.events || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const maxPriority = stats ? Math.max(...Object.values(stats.byPriority), 1) : 1;

  const dotClass = (type) => {
    if (type === 'ticket.created') return 'event-created';
    if (type === 'ticket.responded') return 'event-responded';
    return 'event-updated';
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Dashboard</div>
        <div className="page-subtitle">Real-time analytics from Reporting Service</div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading">Loading analytics...</div>
      ) : stats ? (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Total Tickets</div>
              <div className="stat-value stat-accent">{stats.totalTickets}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Responses Sent</div>
              <div className="stat-value stat-green">{stats.totalResponses}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Resolved</div>
              <div className="stat-value stat-yellow">{stats.totalResolved}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Resolution Rate</div>
              <div className="stat-value" style={{ fontSize: 28 }}>
                {stats.totalTickets > 0 ? Math.round((stats.totalResolved / stats.totalTickets) * 100) : 0}
                <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>%</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
            <div className="card">
              <div className="section-title">Tickets by Priority</div>
              {Object.entries(stats.byPriority).map(([k, v]) => (
                <BarSegment key={k} label={k} value={v} max={maxPriority}
                  color={k === 'urgent' ? 'var(--red)' : k === 'high' ? 'var(--orange)' : k === 'medium' ? 'var(--accent)' : 'var(--green)'} />
              ))}
            </div>
            <div className="card">
              <div className="section-title">Tickets by Category</div>
              {Object.entries(stats.byCategory).map(([k, v]) => (
                <BarSegment key={k} label={k} value={v} max={Math.max(...Object.values(stats.byCategory), 1)} color="var(--accent)" />
              ))}
            </div>
          </div>

          <div className="card">
            <div className="section-title">Recent Events (RabbitMQ Log)</div>
            {events.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No events yet. Create a ticket to see events appear here.</div>
            ) : (
              <div className="event-list">
                {events.map((ev) => (
                  <div key={ev._id} className="event-item">
                    <div className={`event-dot ${dotClass(ev.eventType)}`} />
                    <span className="event-type">{ev.eventType}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>ticket: </span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ev.ticketId?.slice(-8)}</span>
                    <span className="event-time">{new Date(ev.createdAt).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
