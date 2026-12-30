import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';

export default function ProtectedRoute({ children }) {
  const { ownerSession } = useShop();
  const location = useLocation();

  if (!ownerSession) {
    return <Navigate to="/owner/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}
