import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ticketsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useSocketEvent } from '../hooks/useSocketEvent';
import { canCreateTicket, formatDate } from '../utils/constants';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/Badges';

const getInitials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';

const pct = (count, total) => (total > 0 ? Math.round((count / total) * 100) : 0);

export const DashboardPage = () => {
  const { user, organization } = useAuth();
  const { connected } = useSocket();
  const [stats, setStats] = useState(null);
  const [recentTickets, setRecentTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const [statsData, listData] = await Promise.all([
        ticketsApi.stats(),
        ticketsApi.list({ page: 1, limit: 6 }),
      ]);
      setStats(statsData);
      setRecentTickets(listData.tickets);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useSocketEvent('ticket:created', loadDashboard);
  useSocketEvent('ticket:updated', loadDashboard);
  useSocketEvent('ticket:overdue', loadDashboard);

  const total = stats?.total || 0;
  const overdue = stats?.overdue || 0;
  const slaHealth = total > 0 ? Math.max(0, Math.round(((total - overdue) / total) * 100)) : 100;
  const ringCircumference = 2 * Math.PI * 42;
  const ringOffset = ringCircumference * (1 - slaHealth / 100);

  const kpiCards = stats
    ? [
        {
          label: 'Total Tickets',
          value: stats.total,
          theme: 'kpi-indigo',
          to: '/tickets',
          sub: 'All org requests',
          icon: '📊',
        },
        {
          label: 'Open',
          value: stats.byStatus.open,
          theme: 'kpi-sky',
          to: '/tickets',
          sub: `${pct(stats.byStatus.open, total)}% of queue`,
          icon: '📬',
        },
        {
          label: 'In Progress',
          value: stats.byStatus.in_progress,
          theme: 'kpi-amber',
          to: '/tickets',
          sub: 'Actively worked',
          icon: '⚡',
        },
        {
          label: 'Resolved',
          value: stats.byStatus.resolved,
          theme: 'kpi-emerald',
          to: '/tickets',
          sub: `${stats.byStatus.closed} closed`,
          icon: '✅',
        },
        {
          label: 'Unassigned',
          value: stats.unassigned,
          theme: 'kpi-violet',
          to: '/tickets',
          sub: 'Needs triage',
          icon: '🎯',
        },
        {
          label: 'SLA Overdue',
          value: stats.overdue,
          theme: stats.overdue > 0 ? 'kpi-rose kpi-pulse' : 'kpi-teal',
          to: '/tickets',
          sub: stats.overdue > 0 ? 'Immediate action' : 'All SLAs healthy',
          icon: stats.overdue > 0 ? '🚨' : '🛡️',
        },
      ]
    : [];

  const statusBars = stats
    ? [
        { key: 'open', label: 'Open', count: stats.byStatus.open, cls: 'bar-sky' },
        {
          key: 'in_progress',
          label: 'In Progress',
          count: stats.byStatus.in_progress,
          cls: 'bar-amber',
        },
        { key: 'resolved', label: 'Resolved', count: stats.byStatus.resolved, cls: 'bar-emerald' },
        { key: 'closed', label: 'Closed', count: stats.byStatus.closed, cls: 'bar-slate' },
      ]
    : [];

  const priorityBars = stats
    ? [
        { key: 'urgent', label: 'Urgent', count: stats.byPriority.urgent, cls: 'bar-rose' },
        { key: 'high', label: 'High', count: stats.byPriority.high, cls: 'bar-orange' },
        { key: 'medium', label: 'Medium', count: stats.byPriority.medium, cls: 'bar-indigo' },
        { key: 'low', label: 'Low', count: stats.byPriority.low, cls: 'bar-teal' },
      ]
    : [];

  return (
    <div className="dashboard-page">
      {/* Vibrant Hero Header */}
      <section className="dash-hero">
        <div className="dash-hero-content">
          <div className="dash-hero-eyebrow">
            <span className="dash-org-chip">{organization?.name}</span>
            <span className={`dash-live-chip ${connected ? 'is-live' : ''}`}>
              <span className={`live-dot ${connected ? 'online' : 'offline'}`} />
              {connected ? 'Real-Time Sync Active' : 'Reconnecting...'}
            </span>
          </div>
          <h1 className="dash-hero-title">Welcome back, {user?.name?.split(' ')[0]} 👋</h1>
          <p className="dash-hero-subtitle">
            Monitor live support velocity, priority queues, and SLA compliance across your
            organization.
          </p>
        </div>

        <div className="dash-hero-actions">
          <Link to="/tickets" className="btn dash-btn-glass">
            Browse Queue
          </Link>
          {canCreateTicket(user) && (
            <Link to="/tickets/new" className="btn dash-btn-white">
              + Create Ticket
            </Link>
          )}
        </div>
      </section>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading live dashboard metrics...</div>
      ) : (
        <>
          {/* Colorful KPI Grid */}
          <section className="kpi-grid">
            {kpiCards.map((card) => (
              <Link key={card.label} to={card.to} className={`kpi-card ${card.theme}`}>
                <div className="kpi-top">
                  <span className="kpi-label">{card.label}</span>
                  <span className="kpi-icon" aria-hidden="true">
                    {card.icon}
                  </span>
                </div>
                <div className="kpi-value">{card.value}</div>
                <div className="kpi-sub">{card.sub}</div>
              </Link>
            ))}
          </section>

          {/* Visual Breakdown Row */}
          {stats && (
            <section className="dash-analytics-grid">
              <div className="card dash-panel">
                <div className="dash-panel-header">
                  <h2>Status Distribution</h2>
                  <span className="muted">{total} total</span>
                </div>
                <div className="bar-list">
                  {statusBars.map((item) => {
                    const percent = pct(item.count, total);
                    return (
                      <div key={item.key} className="bar-row">
                        <div className="bar-row-meta">
                          <span className="bar-label">{item.label}</span>
                          <span className="bar-count">
                            <strong>{item.count}</strong> ({percent}%)
                          </span>
                        </div>
                        <div className="bar-track">
                          <div
                            className={`bar-fill ${item.cls}`}
                            style={{ width: `${Math.max(percent, item.count > 0 ? 6 : 0)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="card dash-panel">
                <div className="dash-panel-header">
                  <h2>Priority Breakdown</h2>
                  <span className="muted">SLA-tracked: High &amp; Urgent</span>
                </div>
                <div className="bar-list">
                  {priorityBars.map((item) => {
                    const percent = pct(item.count, total);
                    return (
                      <div key={item.key} className="bar-row">
                        <div className="bar-row-meta">
                          <span className="bar-label">{item.label}</span>
                          <span className="bar-count">
                            <strong>{item.count}</strong> ({percent}%)
                          </span>
                        </div>
                        <div className="bar-track">
                          <div
                            className={`bar-fill ${item.cls}`}
                            style={{ width: `${Math.max(percent, item.count > 0 ? 6 : 0)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="card dash-panel dash-sla-panel">
                <div className="dash-panel-header">
                  <h2>SLA Health</h2>
                  <span className={`badge ${overdue > 0 ? 'badge-urgent' : 'badge-resolved'}`}>
                    {overdue > 0 ? `${overdue} Breached` : 'On Track'}
                  </span>
                </div>
                <div className="sla-ring-wrap">
                  <svg className="sla-ring" viewBox="0 0 100 100" aria-label="SLA Health Gauge">
                    <defs>
                      <linearGradient id="slaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={overdue > 0 ? '#f43f5e' : '#10b981'} />
                        <stop offset="100%" stopColor={overdue > 0 ? '#f97316' : '#06b6d4'} />
                      </linearGradient>
                    </defs>
                    <circle className="sla-ring-bg" cx="50" cy="50" r="42" />
                    <circle
                      className="sla-ring-progress"
                      cx="50"
                      cy="50"
                      r="42"
                      stroke="url(#slaGrad)"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="sla-ring-center">
                    <span className="sla-ring-pct">{slaHealth}%</span>
                    <span className="sla-ring-caption">Compliant</span>
                  </div>
                </div>
                <p className="muted" style={{ textAlign: 'center', margin: '8px 0 0' }}>
                  {total - overdue} of {total} tickets within SLA targets
                </p>
              </div>
            </section>
          )}

          {/* Recent Tickets Table */}
          <section className="card dash-recent-card">
            <div className="dash-panel-header" style={{ marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0 }}>Recent Tickets</h2>
                <span className="muted">Latest activity across {organization?.name}</span>
              </div>
              <Link to="/tickets" className="btn btn-secondary btn-sm">
                View Full Queue &rarr;
              </Link>
            </div>

            {recentTickets.length === 0 ? (
              <div className="empty-state">No tickets yet for this organization.</div>
            ) : (
              <div className="table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Ticket</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Assignee</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTickets.map((t) => (
                      <tr key={t.id} className={`ticket-row priority-stripe-${t.priority}`}>
                        <td>
                          <Link to={`/tickets/${t.id}`} className="ticket-title-link">
                            {t.title}
                          </Link>{' '}
                          {t.isOverdue && <OverdueBadge />}
                        </td>
                        <td>
                          <StatusBadge status={t.status} />
                        </td>
                        <td>
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td>
                          {t.assignee ? (
                            <span className="assignee-chip">
                              <span className="avatar-dot">{getInitials(t.assignee.name)}</span>
                              {t.assignee.name}
                            </span>
                          ) : (
                            <span className="muted">Unassigned</span>
                          )}
                        </td>
                        <td className="muted">{formatDate(t.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
