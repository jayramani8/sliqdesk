import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ticketsApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { canAssignTicket } from '../utils/constants';
import { useOrgMembers } from '../hooks/useOrgMembers';
import { TicketForm } from '../components/TicketForm';

export const CreateTicketPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = canAssignTicket(user);
  const members = useOrgMembers(isAdmin);

  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    assigneeId: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
        priority: form.priority,
      };
      if (isAdmin && form.assigneeId) {
        payload.assigneeId = form.assigneeId;
      }
      const created = await ticketsApi.create(payload);
      navigate(`/tickets/${created.id}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to create ticket'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Create Ticket</h1>
        <Link to="/tickets" className="btn btn-secondary">
          Cancel
        </Link>
      </div>

      <TicketForm
        form={form}
        onChange={handleFieldChange}
        onSubmit={handleSubmit}
        submitting={submitting}
        submitLabel="Create Ticket"
        submittingLabel="Creating..."
        canAssign={isAdmin}
        members={members}
        error={error}
      />
    </div>
  );
};
