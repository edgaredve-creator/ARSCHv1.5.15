import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

export function SocketProvider({ children }) {
  const { token } = useAuth();
  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  // FIX: "authenticated" se activa solo cuando el servidor confirma auth_ok,
  // no cuando el socket TCP se conecta. Así los consumidores saben que ya
  // pueden emitir eventos que requieren usuario registrado.
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (!token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setConnected(false);
      setAuthenticated(false);
      return;
    }

    const newSocket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    newSocket.on('connect', () => {
      setConnected(true);
      setAuthenticated(false); // resetear hasta recibir auth_ok
      newSocket.emit('auth', { token });
    });

    // FIX: solo marcar como autenticado cuando el servidor lo confirma
    newSocket.on('auth_ok', () => {
      setAuthenticated(true);
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
      setAuthenticated(false);
    });

    newSocket.on('reconnect', () => {
      setAuthenticated(false);
      newSocket.emit('auth', { token });
    });

    socketRef.current = newSocket;
    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
      socketRef.current = null;
      setSocket(null);
      setAuthenticated(false);
    };
  }, [token]);

  return (
    <SocketContext.Provider value={{ socket, connected, authenticated }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
