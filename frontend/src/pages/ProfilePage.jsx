import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { RoleBadge } from '../components/Badges';
import { formatDate } from '../utils/constants';

const ROLE_CAPABILITIES = {
  admin: [
    'View all organization tickets and comments',
    'Create, update, and assign any ticket',
    'Add comments to open tickets',
    'Add, update roles, and remove organization members',
  ],
  agent: [
    'View all organization tickets and comments',
    'Create tickets and add comments',
    'Update unassigned tickets or tickets assigned to you',
  ],
  viewer: [
    'Read-only access to organization tickets and comments',
    'Receive real-time ticket and SLA alerts',
  ],
};

export const ProfilePage = () => {
  const { user, organization, logout } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">User Profile</h1>
        <button type="button" className="btn btn-danger" onClick={handleLogout}>
          Sign Out
        </button>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Account Details</h2>
        <div className="meta-grid">
          <div>
            <div className="meta-label">Name</div>
            <div className="meta-value">{user?.name}</div>
          </div>
          <div>
            <div className="meta-label">Email</div>
            <div className="meta-value">{user?.email}</div>
          </div>
          <div>
            <div className="meta-label">Role</div>
            <div className="meta-value">
              <RoleBadge role={user?.role} />
            </div>
          </div>
          <div>
            <div className="meta-label">Organization</div>
            <div className="meta-value">{organization?.name}</div>
          </div>
          <div>
            <div className="meta-label">Member Since</div>
            <div className="meta-value">{formatDate(user?.createdAt)}</div>
          </div>
          <div>
            <div className="meta-label">Real-Time Channel</div>
            <div className="meta-value">
              {connected ? `Connected (org:${organization?.id})` : 'Disconnected'}
            </div>
          </div>
        </div>

        <h3 style={{ fontSize: '0.95rem', marginBottom: 8 }}>Your Role Permissions</h3>
        <ul style={{ marginTop: 0, paddingLeft: 20 }}>
          {(ROLE_CAPABILITIES[user?.role] || []).map((cap) => (
            <li key={cap} className="muted" style={{ marginBottom: 4 }}>
              {cap}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
