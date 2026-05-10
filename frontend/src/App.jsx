import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom';
import TicketsPage from './pages/TicketsPage.jsx';
import TicketDetailPage from './pages/TicketDetailPage.jsx';
import CreateTicketPage from './pages/CreateTicketPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import './App.css';

function Sidebar() {
  const loc = useLocation();
  const links = [
    { to: '/', label: 'Dashboard', icon: '◈' },
    { to: '/tickets', label: 'Tickets', icon: '⊞' },
    { to: '/tickets/new', label: 'New Ticket', icon: '+' },
    { to: '/notifications', label: 'Notifications', icon: '◎' },
  ];
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-icon">✦</span>
        <span className="brand-name">SupportDesk</span>
      </div>
      <nav className="sidebar-nav">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <span className="nav-icon mono">{l.icon}</span>
            {l.label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer mono">
        <span>v1.0.0</span>
        <span className="status-dot" />
        <span>Live</span>
      </div>
    </aside>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/tickets" element={<TicketsPage />} />
            <Route path="/tickets/new" element={<CreateTicketPage />} />
            <Route path="/tickets/:id" element={<TicketDetailPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
