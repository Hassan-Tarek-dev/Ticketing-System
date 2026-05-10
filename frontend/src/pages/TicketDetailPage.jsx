import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ticketApi, supportApi } from '../services/api.js';

function Badge({ value }) {
  return <span className={`badge badge-${value}`}>{value}</span>;
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState(null);
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [responseForm, setResponseForm] = useState({ agentName: '', agentEmail: '', message: '', isInternal: false });
  const [statusUpdate, setStatusUpdate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    try {
      const [t, r] = await Promise.all([ticketApi.getOne(id), supportApi.getByTicket(id)]);
      setTicket(t);
      setResponses(r);
      setStatusUpdate(t.status);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [id]);

  async function handleRespond() {
    if (!responseForm.agentName || !responseForm.message) {
      setError('Agent name and message are required.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await supportApi.addResponse({ ...responseForm, ticketId: id });
      setSuccess('Response added successfully!');
      setResponseForm({ agentName: '', agentEmail: '', message: '', isInternal: false });
      await load();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusUpdate() {
    try {
      await ticketApi.update(id, { status: statusUpdate });
      setSuccess('Status updated!');
      await load();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete() {
    if (!confirm('Delete this ticket?')) return;
    await ticketApi.remove(id);
    navigate('/tickets');
  }

  if (loading) return <div className="loading">Loading ticket...</div>;

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/tickets')}>← Back to Tickets</button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {ticket && (
        <>
          <div className="detail-header">
            <div style={{ flex: 1 }}>
              <div className="detail-title">{ticket.title}</div>
              <div className="detail-meta">
                <Badge value={ticket.status} />
                <Badge value={ticket.priority} />
                <span className="meta-item mono" style={{ fontSize: 11 }}>#{ticket._id.slice(-8)}</span>
                <span className="meta-item">· {ticket.customerName} ({ticket.customerEmail})</span>
              </div>
            </div>
            <button className="btn btn-danger btn-sm" onClick={handleDelete}>Delete</button>
          </div>

          <div className="detail-grid">
            {/* Left: description + responses */}
            <div>
              <div className="section-title">Description</div>
              <div className="ticket-description">{ticket.description}</div>

              <div className="section-title">
                Responses ({responses.length})
              </div>

              {responses.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>No responses yet.</div>
              ) : (
                <div className="responses-list">
                  {responses.map((r) => (
                    <div key={r._id} className="response-card">
                      <div className="response-header">
                        <div>
                          <span className="response-agent">{r.agentName}</span>
                          {r.isInternal && (
                            <span className="badge" style={{ marginLeft: 8, background: 'var(--yellow-dim)', color: 'var(--yellow)' }}>internal</span>
                          )}
                        </div>
                        <span className="response-time">{new Date(r.createdAt).toLocaleString()}</span>
                      </div>
                      <div className="response-body">{r.message}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add response */}
              <div className="section-title">Add Response</div>
              <div className="card">
                <div className="form-row" style={{ marginBottom: 14 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Agent Name</label>
                    <input value={responseForm.agentName} onChange={(e) => setResponseForm((f) => ({ ...f, agentName: e.target.value }))} placeholder="Support Agent" />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Agent Email</label>
                    <input type="email" value={responseForm.agentEmail} onChange={(e) => setResponseForm((f) => ({ ...f, agentEmail: e.target.value }))} placeholder="agent@company.com" />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Message</label>
                  <textarea value={responseForm.message} onChange={(e) => setResponseForm((f) => ({ ...f, message: e.target.value }))} placeholder="Type your response..." rows={4} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                  <input type="checkbox" id="internal" checked={responseForm.isInternal}
                    onChange={(e) => setResponseForm((f) => ({ ...f, isInternal: e.target.checked }))}
                    style={{ width: 'auto' }} />
                  <label htmlFor="internal" style={{ fontSize: 13, color: 'var(--text-muted)', cursor: 'pointer' }}>Internal note (not visible to customer)</label>
                </div>
                <button className="btn btn-primary" onClick={handleRespond} disabled={submitting}>
                  {submitting ? 'Sending...' : '→ Send Response'}
                </button>
              </div>
            </div>

            {/* Right: metadata + status */}
            <div>
              <div className="card">
                <div className="section-title">Update Status</div>
                <select value={statusUpdate} onChange={(e) => setStatusUpdate(e.target.value)} style={{ marginBottom: 12 }}>
                  <option value="open">Open</option>
                  <option value="in-progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <button className="btn btn-ghost" style={{ width: '100%' }} onClick={handleStatusUpdate}>Update Status</button>
              </div>

              <div className="card" style={{ marginTop: 16 }}>
                <div className="section-title">Ticket Info</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    ['Category', ticket.category],
                    ['Created', new Date(ticket.createdAt).toLocaleString()],
                    ['Updated', new Date(ticket.updatedAt).toLocaleString()],
                  ].map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{k}</span>
                      <span className="mono" style={{ fontSize: 12 }}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
