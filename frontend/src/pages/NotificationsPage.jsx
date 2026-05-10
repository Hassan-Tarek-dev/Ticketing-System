import React, { useEffect, useState } from 'react';
import { notificationApi } from '../services/api.js';

export default function NotificationsPage() {
  const [data, setData] = useState({ notifications: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    notificationApi.getAll({ limit: 50 })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const eventColor = (t) => {
    if (t === 'ticket.created') return 'var(--accent)';
    if (t === 'ticket.responded') return 'var(--green)';
    return 'var(--yellow)';
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Notifications</div>
        <div className="page-subtitle">Simulated emails logged by the Notification Service via RabbitMQ</div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading">Loading notifications...</div>
      ) : data.notifications.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">◎</div>
          <div className="empty-title">No notifications yet</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Create a ticket or add a response to trigger notifications</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {data.notifications.map((n) => (
            <div key={n._id} className="card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 11, padding: '3px 10px', borderRadius: 20, background: `${eventColor(n.eventType)}22`, color: eventColor(n.eventType), fontWeight: 500 }}>
                    {n.eventType}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{n.subject}</span>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{new Date(n.createdAt).toLocaleString()}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                To: <span style={{ color: 'var(--accent)' }}>{n.recipient}</span>
              </div>
              <pre style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface2)', borderRadius: 6, padding: '10px 14px', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                {n.body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
