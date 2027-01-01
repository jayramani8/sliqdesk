import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export const SocketProvider = ({ children }) => {
  const { token, isAuthenticated } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [overdueAlerts, setOverdueAlerts] = useState([]);

  const dismissAlert = useCallback((alertId) => {
    setOverdueAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      setOverdueAlerts([]);
      return undefined;
    }

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
    });

    socketRef.current = socket;

    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);
    const handleOverdue = (payload) => {
      const alertId = `${payload?.ticket?.id || Date.now()}-${Date.now()}`;
      setOverdueAlerts((prev) => [
        {
          id: alertId,
          ticketId: payload?.ticket?.id,
          title: payload?.ticket?.title || 'Ticket overdue',
          message: payload?.message || 'A high-priority ticket breached its SLA deadline.',
          triggeredAt: payload?.triggeredAt || new Date().toISOString(),
        },
        ...prev.slice(0, 4),
      ]);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('ticket:overdue', handleOverdue);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('ticket:overdue', handleOverdue);
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [isAuthenticated, token]);

  const subscribe = useCallback((eventName, handler) => {
    const socket = socketRef.current;
    if (!socket) {
      return () => {};
    }
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }, []);

  const value = useMemo(
    () => ({
      connected,
      overdueAlerts,
      dismissAlert,
      subscribe,
    }),
    [connected, overdueAlerts, dismissAlert, subscribe]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used inside SocketProvider');
  }
  return ctx;
};
