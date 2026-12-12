import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';

export default function RequireAdmin({ children }) {
  const [state, setState] = useState('checking');
  const location = useLocation();

  useEffect(() => {
    let active = true;
    api
      .me()
      .then(() => active && setState('allowed'))
      .catch(() => active && setState('denied'));
    return () => {
      active = false;
    };
  }, []);

  if (state === 'checking') {
    return (
      <div className="auth-check">
        <div className="spinner" aria-label="Checking your session" />
      </div>
    );
  }

  if (state === 'denied') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}
