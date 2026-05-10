import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ticketApi } from '../services/api.js';

export default function CreateTicketPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: '', description: '', customerName: '', customerEmail: '',
    priority: 'medium', category: 'general',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function handleSubmit() {
    if (!form.title || !form.description || !form.customerName || !form.customerEmail) {
      setError('All fields are required.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const ticket = await ticketApi.create(form);
      navigate(`/tickets/${ticket._id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-header">
        <div className="page-title">New Support Ticket</div>
        <div className="page-subtitle">Submit a customer inquiry for the support team</div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Customer Name</label>
            <input value={form.customerName} onChange={set('customerName')} placeholder="Jane Smith" />
          </div>
          <div className="form-group">
            <label className="form-label">Customer Email</label>
            <input type="email" value={form.customerEmail} onChange={set('customerEmail')} placeholder="jane@example.com" />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Ticket Title</label>
          <input value={form.title} onChange={set('title')} placeholder="Brief description of the issue" />
        </div>

        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea value={form.description} onChange={set('description')} placeholder="Describe the issue in detail..." rows={5} />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Priority</label>
            <select value={form.priority} onChange={set('priority')}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select value={form.category} onChange={set('category')}>
              <option value="general">General</option>
              <option value="billing">Billing</option>
              <option value="technical">Technical</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div className="form-actions">
          <button className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? 'Submitting...' : '✦ Submit Ticket'}
          </button>
          <button className="btn btn-ghost" onClick={() => navigate('/tickets')}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
