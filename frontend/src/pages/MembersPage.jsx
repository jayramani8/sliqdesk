import { useCallback, useEffect, useState } from 'react';
import { membersApi } from '../api/services';
import { extractErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { canManageMembers, formatDate } from '../utils/constants';
import { RoleBadge } from '../components/Badges';

export const MembersPage = () => {
  const { user, organization } = useAuth();
  const isAdmin = canManageMembers(user);

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'agent',
  });

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await membersApi.list();
      setMembers(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load members'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const created = await membersApi.add(form);
      setMembers((prev) => [...prev, created]);
      setForm({ name: '', email: '', password: '', role: 'agent' });
      setSuccess(`Added ${created.name} as ${created.role}.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to add member'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (memberId, nextRole) => {
    setError('');
    setSuccess('');
    try {
      const updated = await membersApi.updateRole(memberId, nextRole);
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setSuccess(`Updated ${updated.name}'s role to ${updated.role}.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update role'));
    }
  };

  const handleRemove = async (member) => {
    if (!window.confirm(`Remove ${member.name} (${member.email}) from ${organization?.name}?`)) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await membersApi.remove(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setSuccess(`Removed ${member.name} from organization.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to remove member'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Organization Members</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            {organization?.name} — {members.length} member{members.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      {isAdmin && (
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Add New Member</h2>
          <form onSubmit={handleAddMember}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="memberName">
                  Name
                </label>
                <input
                  id="memberName"
                  type="text"
                  className="form-control"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Jane Agent"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="memberEmail">
                  Email
                </label>
                <input
                  id="memberEmail"
                  type="email"
                  className="form-control"
                  required
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="jane@acme.com"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="memberPassword">
                  Temporary Password
                </label>
                <input
                  id="memberPassword"
                  type="password"
                  className="form-control"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="Min 8 chars"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="memberRole">
                  Role
                </label>
                <select
                  id="memberRole"
                  className="form-control"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                >
                  <option value="admin">Admin</option>
                  <option value="agent">Agent</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Adding...' : 'Add Member'}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading members...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Joined</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <strong>{member.name}</strong> {member.id === user.id && <span className="muted">(You)</span>}
                    </td>
                    <td>{member.email}</td>
                    <td>
                      {isAdmin ? (
                        <select
                          className="form-control"
                          style={{ width: 'auto', padding: '4px 8px' }}
                          value={member.role}
                          onChange={(e) => handleRoleChange(member.id, e.target.value)}
                        >
                          <option value="admin">Admin</option>
                          <option value="agent">Agent</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <RoleBadge role={member.role} />
                      )}
                    </td>
                    <td className="muted">{formatDate(member.createdAt)}</td>
                    {isAdmin && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={member.id === user.id}
                          onClick={() => handleRemove(member)}
                        >
                          Remove
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
