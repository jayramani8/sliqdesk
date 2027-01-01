import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ticketsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ALLOWED_STATUS_TRANSITIONS, canAssignTicket, canEditTicket } from '../utils/constants';
import { useOrgMembers } from '../hooks/useOrgMembers';
import { TicketForm } from '../components/TicketForm';

export const EditTicketPage = () => {
  const { ticketId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = canAssignTicket(user);
  const members = useOrgMembers(isAdmin);

  const [ticket, setTicket] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    status: 'open',
    priority: 'medium',
    assigneeId: '',
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    ticketsApi
      .getById(ticketId)
      .then((data) => {
        if (!active) {
          return;
        }
        setTicket(data);
        setForm({
          title: data.title,
          description: data.description,
          status: data.status,
          priority: data.priority,
          assigneeId: data.assigneeId || '',
        });
      })
      .catch((err) => {
        if (active) {
          setError(extractErrorMessage(err, 'Failed to load ticket'));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [ticketId]);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        status: form.status,
        priority: form.priority,
      };
      if (isAdmin) {
        payload.assigneeId = form.assigneeId || null;
      }
      await ticketsApi.update(ticketId, payload);
      navigate(`/tickets/${ticketId}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update ticket'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="card">Loading ticket...</div>;
  }

  if (!ticket || !canEditTicket(user, ticket)) {
    return (
      <div className="card">
        <div className="alert-error">
          {error || 'You do not have permission to edit this ticket, or it is closed.'}
        </div>
        <Link to={`/tickets/${ticketId}`} className="btn btn-secondary">
          Back to Ticket
        </Link>
      </div>
    );
  }

  const allowedStatuses = ALLOWED_STATUS_TRANSITIONS[ticket.status] || [ticket.status];

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Edit Ticket</h1>
        <Link to={`/tickets/${ticketId}`} className="btn btn-secondary">
          Cancel
        </Link>
      </div>

      <TicketForm
        form={form}
        onChange={handleFieldChange}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel="Save Changes"
        submittingLabel="Saving..."
        showStatus
        allowedStatuses={allowedStatuses}
        canAssign={isAdmin}
        members={members}
        error={error}
      />
    </div>
  );
};
