import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { apiGetReminderStatus } from '../api';
import { formatLocalDateTag } from '../utils/dateHelpers';
import './ReminderBanner.css';

function getTodayBounds() {
  const now = new Date();
  const dateStr = formatLocalDateTag(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return { dateStr, start, end, hhmm };
}

function getDismissKey(userId, dateStr) {
  return `arkive_reminder_dismissed:${userId}:${dateStr}`;
}

function getNotifiedKey(userId, dateStr, timeStr) {
  return `arkive_reminder_notified:${userId}:${dateStr}:${timeStr}`;
}

export default function ReminderBanner() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);

  const userId = profile?.id || '';
  const reminder = profile?.preferences?.reminder;
  const enabled = Boolean(reminder?.enabled);
  const targetTime = reminder?.time || '22:00';
  const phrase = reminder?.phrase || 'diary rayu bro';
  const skipIfPostedToday = reminder?.skipIfPostedToday !== false;
  const browserNotifications = Boolean(reminder?.browserNotifications);

  useEffect(() => {
    if (!userId || !enabled) {
      return undefined;
    }

    let cancelled = false;

    async function checkDue() {
      const { dateStr, start, end, hhmm } = getTodayBounds();
      if (hhmm < targetTime) {
        if (!cancelled) setVisible(false);
        return;
      }

      try {
        if (localStorage.getItem(getDismissKey(userId, dateStr)) === '1') {
          if (!cancelled) setVisible(false);
          return;
        }
      } catch {
        // ignore storage error
      }

      if (skipIfPostedToday) {
        try {
          const status = await apiGetReminderStatus({ date: dateStr, start, end });
          if (status?.postedToday) {
            if (!cancelled) setVisible(false);
            return;
          }
        } catch {
          // non-fatal check failure
        }
      }

      if (cancelled) return;
      setVisible(true);

      if (
        browserNotifications &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const notifiedKey = getNotifiedKey(userId, dateStr, targetTime);
        let alreadyNotified = false;
        try {
          alreadyNotified = localStorage.getItem(notifiedKey) === '1';
        } catch {
          // ignore
        }
        if (!alreadyNotified) {
          try {
            if ('serviceWorker' in navigator) {
              navigator.serviceWorker.ready
                .then((reg) => {
                  if (reg?.showNotification) {
                    return reg.showNotification('arKive Reminder', {
                      body: phrase,
                      icon: '/icon-192.png',
                      tag: 'arkive-daily-reminder',
                      data: { url: '/create' },
                    });
                  }
                  new Notification('arKive Reminder', { body: phrase });
                  return undefined;
                })
                .catch(() => {
                  new Notification('arKive Reminder', { body: phrase });
                });
            } else {
              new Notification('arKive Reminder', { body: phrase });
            }
            localStorage.setItem(notifiedKey, '1');
          } catch {
            // ignore notification failure
          }
        }
      }
    }

    const initTimer = setTimeout(checkDue, 0);
    const interval = setInterval(checkDue, 60000);
    const onPostCreated = () => setVisible(false);

    window.addEventListener('arkive:post-created', onPostCreated);
    window.addEventListener('arkive:reminder-updated', checkDue);
    window.addEventListener('focus', checkDue);

    return () => {
      cancelled = true;
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener('arkive:post-created', onPostCreated);
      window.removeEventListener('arkive:reminder-updated', checkDue);
      window.removeEventListener('focus', checkDue);
    };
  }, [userId, enabled, targetTime, phrase, skipIfPostedToday, browserNotifications]);

  function handleDismissToday() {
    if (userId) {
      const { dateStr } = getTodayBounds();
      try {
        localStorage.setItem(getDismissKey(userId, dateStr), '1');
      } catch {
        // ignore
      }
    }
    setVisible(false);
  }

  if (!userId || !enabled || !visible) return null;

  return (
    <div className="reminder-banner" role="status" aria-live="polite">
      <div className="reminder-banner-body">
        <span className="reminder-banner-dot" aria-hidden="true" />
        <div className="reminder-banner-text">
          <strong>{phrase}</strong>
          <span className="reminder-banner-time">Daily reminder · {targetTime}</span>
        </div>
      </div>
      <div className="reminder-banner-actions">
        <button
          type="button"
          className="btn-primary reminder-write-btn"
          onClick={() => navigate('/create')}
        >
          Write now
        </button>
        <button
          type="button"
          className="btn-ghost reminder-dismiss-btn"
          onClick={handleDismissToday}
        >
          Dismiss today
        </button>
      </div>
    </div>
  );
}
