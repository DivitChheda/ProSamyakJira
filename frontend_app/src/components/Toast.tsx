import React from 'react';
import { CheckCircle, XCircle, Info, AlertTriangle } from 'lucide-react';

interface ToastProps {
  msg: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

const Toast: React.FC<ToastProps> = ({ msg, type }) => {
  const iconMap = {
    success: <CheckCircle size={16} className="toast-icon" />,
    error:   <XCircle size={16} className="toast-icon" />,
    info:    <Info size={16} className="toast-icon" />,
    warning: <AlertTriangle size={16} className="toast-icon" />,
  };

  return (
    <div className={`toast toast-in toast-${type}`}>
      {iconMap[type]}
      <div className="toast-body">{msg}</div>
    </div>
  );
};

export default Toast;
