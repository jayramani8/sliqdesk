import { TICKET_PRIORITIES, formatLabel } from '../utils/constants';

export const TicketForm = ({
  form,
  onChange,
  onSubmit,
  submitting,
  submitLabel,
  submittingLabel,
  showStatus = false,
  allowedStatuses = [],
  canAssign = false,
  members = [],
  error = '',
}) => {
  return (
    <div className="card">
      {error && <div className="alert-error">{error}</div>}

      <form onSubmit={onSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="ticket-title">
            Title
          </label>
          <input
            id="ticket-title"
            type="text"
            className="form-control"
            required
            minLength={3}
            maxLength={200}
            value={form.title}
            onChange={(e) => onChange('title', e.target.value)}
            placeholder="Short summary of the issue"
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ticket-description">
            Description
          </label>
          <textarea
            id="ticket-description"
            className="form-control"
            required
            value={form.description}
            onChange={(e) => onChange('description', e.target.value)}
            placeholder="Detailed reproduction steps, impact, and context"
          />
        </div>

        <div className="form-row">
          {showStatus && (
            <div className="form-group">
              <label className="form-label" htmlFor="ticket-status">
                Status
              </label>
              <select
                id="ticket-status"
                className="form-control"
                value={form.status}
                onChange={(e) => onChange('status', e.target.value)}
              >
                {allowedStatuses.map((s) => (
                  <option key={s} value={s}>
                    {formatLabel(s)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="ticket-priority">
              Priority
            </label>
            <select
              id="ticket-priority"
              className="form-control"
              value={form.priority}
              onChange={(e) => onChange('priority', e.target.value)}
            >
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {formatLabel(p)}
                </option>
              ))}
            </select>
            <span className="muted">
              High &amp; Urgent tickets automatically start persistent SLA monitoring.
            </span>
          </div>

          {canAssign && (
            <div className="form-group">
              <label className="form-label" htmlFor="ticket-assignee">
                Assignee {showStatus ? '' : '(Optional)'}
              </label>
              <select
                id="ticket-assignee"
                className="form-control"
                value={form.assigneeId}
                onChange={(e) => onChange('assigneeId', e.target.value)}
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </button>
      </form>
    </div>
  );
};
