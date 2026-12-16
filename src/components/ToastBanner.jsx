import { useEffect, useState } from 'react';
import { CloseIcon } from './MetaGlyphs';
import './ToastBanner.css';

export default function ToastBanner() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    function handleToast(event) {
      const item = event.detail;
      if (!item?.message) return;
      setToasts((prev) => [...prev.slice(-2), item]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4500);
    }

    window.addEventListener('arkive:toast', handleToast);
    return () => window.removeEventListener('arkive:toast', handleToast);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((item) => (
        <div key={item.id} className={`toast-item toast-${item.type || 'error'}`}>
          <span className="toast-message">{item.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => setToasts((prev) => prev.filter((t) => t.id !== item.id))}
            aria-label="Dismiss message"
          >
            <CloseIcon size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
