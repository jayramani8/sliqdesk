import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ticketsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useOrgMembers } from '../hooks/useOrgMembers';
import { useSocketEvent } from '../hooks/useSocketEvent';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  canCreateTicket,
  formatDate,
  formatLabel,
} from '../utils/constants';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/Badges';
import { Pagination } from '../components/Pagination';

export const TicketListPage = () => {
  const { user } = useAuth();
  const members = useOrgMembers(true);

  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState(null);
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    assigneeId: '',
    isOverdue: '',
    search: '',
    page: 1,
    limit: 10,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page: filters.page, limit: filters.limit };
      if (filters.status) {
        params.status = filters.status;
      }
      if (filters.priority) {
        params.priority = filters.priority;
      }
      if (filters.assigneeId) {
        params.assigneeId = filters.assigneeId;
      }
      if (filters.isOverdue) {
        params.isOverdue = filters.isOverdue;
      }
      if (filters.search.trim()) {
        params.search = filters.search.trim();
      }
      const result = await ticketsApi.list(params);
      setTickets(result.tickets);
      setMeta(result.meta);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load tickets'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  useSocketEvent('ticket:created', fetchTickets);
  useSocketEvent('ticket:updated', (updated) => {
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  });
  useSocketEvent('ticket:overdue', (payload) => {
    const overdueTicket = payload?.ticket;
    if (overdueTicket) {
      setTickets((prev) => prev.map((t) => (t.id === overdueTicket.id ? overdueTicket : t)));
    }
  });

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Tickets</h1>
        {canCreateTicket(user) && (
          <Link to="/tickets/new" className="btn btn-primary">
            + Create Ticket
          </Link>
        )}
      </div>

      <div className="card">
        <div className="filters-bar">
          <input
            type="text"
            className="form-control"
            placeholder="Search title..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />

          <select
            className="form-control"
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
          >
            <option value="">All Statuses</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatLabel(s)}
              </option>
            ))}
          </select>

          <select
            className="form-control"
            value={filters.priority}
            onChange={(e) => updateFilter('priority', e.target.value)}
          >
            <option value="">All Priorities</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {formatLabel(p)}
              </option>
            ))}
          </select>

          <select
            className="form-control"
            value={filters.assigneeId}
            onChange={(e) => updateFilter('assigneeId', e.target.value)}
          >
            <option value="">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            className="form-control"
            value={filters.isOverdue}
            onChange={(e) => updateFilter('isOverdue', e.target.value)}
          >
            <option value="">All SLA States</option>
            <option value="true">Overdue Only</option>
            <option value="false">On Track</option>
          </select>
        </div>

        {error && <div className="alert-error">{error}</div>}

        {loading ? (
          <div className="empty-state">Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="empty-state">No tickets match the current filters.</div>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                    <th>Created By</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link to={`/tickets/${t.id}`} style={{ fontWeight: 600 }}>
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
                      <td>{t.assignee ? t.assignee.name : 'Unassigned'}</td>
                      <td className="muted">{t.creator ? t.creator.name : '—'}</td>
                      <td className="muted">{formatDate(t.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              meta={meta}
              onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
            />
          </>
        )}
      </div>
    </div>
  );
};
