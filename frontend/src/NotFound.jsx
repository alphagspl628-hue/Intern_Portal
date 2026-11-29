import React from 'react';
import { useNavigate } from 'react-router-dom';

// Shared 404 page. Used both for unknown routes and for a deleted intern account.
const NotFound = ({
  title = 'Page not found',
  message = "The page you're looking for doesn't exist or has been moved.",
  actionLabel = 'Back to login',
  actionTo = '/',
}) => {
  const navigate = useNavigate();
  return (
    <div className="auth-screen">
      <div className="not-found">
        <div className="nf-code">404</div>
        <h1>{title}</h1>
        <p className="muted">{message}</p>
        <button className="btn-primary" onClick={() => navigate(actionTo)}>
          <span className="material-symbols-outlined">login</span>{actionLabel}
        </button>
      </div>
    </div>
  );
};

export default NotFound;
