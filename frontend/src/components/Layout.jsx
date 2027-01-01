import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import { canCreateTicket } from '../utils/constants';
import { RoleBadge } from './Badges';

export const Layout = () => {
  const { user, organization } = useAuth();
  const { connected, overdueAlerts, dismissAlert } = useSocket();
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="nav-left">
          <Link to="/dashboard" className="brand-link">
            SliqDesk
            {organization && <span className="org-pill">{organization.name}</span>}
          </Link>
          <nav className="nav-links">
            <NavLink to="/dashboard" className="nav-link">
              Dashboard
            </NavLink>
            <NavLink to="/tickets" end className="nav-link">
              Tickets
            </NavLink>
            {canCreateTicket(user) && (
              <NavLink to="/tickets/new" className="nav-link">
                New Ticket
              </NavLink>
            )}
            <NavLink to="/members" className="nav-link">
              Members
            </NavLink>
          </nav>
        </div>
        <div className="nav-right">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <span>{isDark ? '☀️' : '🌙'}</span>
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
          <span className="muted flex-gap" title={connected ? 'Real-time connected' : 'Offline'}>
            <span className={`live-dot ${connected ? 'online' : 'offline'}`} />
            {connected ? 'Live' : 'Reconnecting'}
          </span>
          {user && (
            <NavLink to="/profile" className="profile-nav-pill" title="View Profile & Sign Out">
              <span className="avatar-dot">
                {user.name
                  ?.split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0].toUpperCase())
                  .join('') || 'U'}
              </span>
              <span className="profile-nav-name">{user.name}</span>
              <RoleBadge role={user.role} />
            </NavLink>
          )}
        </div>
      </header>

      <main className="main-content">
        {overdueAlerts.length > 0 && (
          <div className="overdue-banner-stack" role="alert">
            {overdueAlerts.map((alert) => (
              <div key={alert.id} className="overdue-banner">
                <div>
                  <strong>SLA Breach Alert:</strong> {alert.message}{' '}
                  {alert.ticketId && (
                    <Link to={`/tickets/${alert.ticketId}`} style={{ fontWeight: 600 }}>
                      View ticket
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => dismissAlert(alert.id)}
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        )}

        <Outlet />
      </main>
    </div>
  );
};
