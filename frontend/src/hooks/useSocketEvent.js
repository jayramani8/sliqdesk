import { useEffect, useRef } from 'react';
import { useSocket } from '../context/SocketContext';

/**
 * Subscribes to a Socket.IO event without churning listeners when handler identity changes.
 */
export const useSocketEvent = (eventName, handler) => {
  const { subscribe } = useSocket();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    return subscribe(eventName, (payload) => {
      if (handlerRef.current) {
        handlerRef.current(payload);
      }
    });
  }, [subscribe, eventName]);
};
