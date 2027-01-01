import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ticketsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useOrgMembers } from '../hooks/useOrgMembers';
import { useSocketEvent } from '../hooks/useSocketEvent';
import {
  canAssignTicket,
  canCommentOnTicket,
  canEditTicket,
  formatDate,
} from '../utils/constants';
import { OverdueBadge, PriorityBadge, RoleBadge, StatusBadge } from '../components/Badges';

export const TicketDetailPage = () => {
  const { ticketId } = useParams();
  const { user } = useAuth();
  const members = useOrgMembers(canAssignTicket(user));

  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentBody, setCommentBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ticketData, commentsData] = await Promise.all([
        ticketsApi.getById(ticketId),
        ticketsApi.listComments(ticketId),
      ]);
      setTicket(ticketData);
      setComments(commentsData);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load ticket'));
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSocketEvent('ticket:updated', (updated) => {
    if (updated.id === ticketId) {
      setTicket(updated);
    }
  });
  useSocketEvent('ticket:overdue', (payload) => {
    if (payload?.ticket?.id === ticketId) {
      setTicket(payload.ticket);
    }
  });
  useSocketEvent('comment:created', (newComment) => {
    if (newComment.ticketId === ticketId) {
      setComments((prev) =>
        prev.some((c) => c.id === newComment.id) ? prev : [...prev, newComment]
      );
    }
  });

  const handleAssign = async (e) => {
    const nextAssignee = e.target.value;
    setAssigning(true);
    setError('');
    try {
      const updated = await ticketsApi.assign(ticketId, nextAssignee || null);
      setTicket(updated);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update assignment'));
    } finally {
      setAssigning(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentBody.trim()) {
      return;
    }
    setSubmittingComment(true);
    setError('');
    try {
      const created = await ticketsApi.addComment(ticketId, commentBody.trim());
      setComments((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]));
      setCommentBody('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to post comment'));
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return <div className="card">Loading ticket details...</div>;
  }

  if (!ticket) {
    return (
      <div className="card">
        <div className="alert-error">{error || 'Ticket not found'}</div>
        <Link to="/tickets" className="btn btn-secondary">
          Back to Tickets
        </Link>
      </div>
    );
  }

  const editable = canEditTicket(user, ticket);
  const commentable = canCommentOnTicket(user, ticket);

  return (
    <div>
      <div className="page-header">
        <div>
          <Link to="/tickets" className="muted">
            &larr; Back to Tickets
          </Link>
          <h1 className="page-title" style={{ marginTop: 6 }}>
            {ticket.title}
          </h1>
        </div>
        <div className="flex-gap">
          {editable && (
            <Link to={`/tickets/${ticket.id}/edit`} className="btn btn-primary">
              Edit Ticket
            </Link>
          )}
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="card">
        <div className="flex-gap" style={{ marginBottom: 14 }}>
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          {ticket.isOverdue && <OverdueBadge />}
          {ticket.slaMetAt && <span className="badge badge-resolved">SLA Met</span>}
        </div>

        <p style={{ whiteSpace: 'pre-wrap', marginTop: 0 }}>{ticket.description}</p>

        <div className="meta-grid">
          <div>
            <div className="meta-label">Assignee</div>
            <div className="meta-value">
              {canAssignTicket(user) && ticket.status !== 'closed' ? (
                <select
                  className="form-control"
                  value={ticket.assigneeId || ''}
                  disabled={assigning}
                  onChange={handleAssign}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              ) : ticket.assignee ? (
                ticket.assignee.name
              ) : (
                'Unassigned'
              )}
            </div>
          </div>
          <div>
            <div className="meta-label">Created By</div>
            <div className="meta-value">{ticket.creator ? ticket.creator.name : '—'}</div>
          </div>
          <div>
            <div className="meta-label">Created At</div>
            <div className="meta-value">{formatDate(ticket.createdAt)}</div>
          </div>
          <div>
            <div className="meta-label">SLA Deadline</div>
            <div className="meta-value">
              {ticket.slaDeadline ? formatDate(ticket.slaDeadline) : 'Not applicable'}
            </div>
          </div>
        </div>

        {ticket.status === 'closed' && (
          <p className="muted" style={{ marginBottom: 0 }}>
            This ticket is closed and can no longer be modified or commented on.
          </p>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Comments ({comments.length})</h2>

        {comments.length === 0 ? (
          <div className="empty-state">No comments yet.</div>
        ) : (
          comments.map((comment) => (
            <div key={comment.id} className="comment-item">
              <div className="comment-header">
                <span className="flex-gap">
                  <strong>{comment.author?.name || 'Former Member'}</strong>
                  {comment.author?.role && <RoleBadge role={comment.author.role} />}
                </span>
                <span className="muted">{formatDate(comment.createdAt)}</span>
              </div>
              <p className="comment-body">{comment.body}</p>
            </div>
          ))
        )}

        {commentable ? (
          <form onSubmit={handleAddComment} style={{ marginTop: 16 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="commentBody">
                Add Comment
              </label>
              <textarea
                id="commentBody"
                className="form-control"
                required
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a response..."
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={submittingComment}>
              {submittingComment ? 'Posting...' : 'Post Comment'}
            </button>
          </form>
        ) : (
          <p className="muted" style={{ marginBottom: 0 }}>
            {ticket.status === 'closed'
              ? 'Comments are disabled on closed tickets.'
              : 'Viewers have read-only access and cannot post comments.'}
          </p>
        )}
      </div>
    </div>
  );
};
