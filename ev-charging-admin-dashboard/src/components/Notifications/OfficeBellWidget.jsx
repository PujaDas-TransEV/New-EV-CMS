import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CheckCheck, ExternalLink, Loader2 } from 'lucide-react';
import { useAuth } from '../Authentication/AuthContext';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';
const OFFICE_MESSAGES_API = `${API_BASE_URL}/api/v1/cpo/office-messages`;

export const getResourceLink = (resourceType, resourceId) => {
  switch (resourceType) {
    case 'VAN_BOOKING':
      return resourceId
        ? `/charger-on-wheels/roaming-bookings?booking_id=${resourceId}`
        : '/charger-on-wheels/roaming-bookings';
    case 'CHARGER':
      return resourceId ? `/charger-details/${resourceId}` : '/charger-session';
    case 'CHARGING_SESSION':
    case 'CHARGE':
      return '/sessions';
    case 'HUB':
      return resourceId ? `/hub-details/${resourceId}` : '/manage-hubs';
    case 'SUPPORT_TICKET':
      return '/support-ticket';
    case 'CUSTOMER':
      return '/customers';
    case 'VAN':
    case 'COW_UNIT':
      return '/charger-on-wheels/units';
    case 'DRIVER':
      return resourceId ? `/charger-on-wheels?driver_id=${resourceId}` : '/charger-on-wheels';
    default:
      return null;
  }
};

export const formatNotificationIstTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

export default function OfficeBellWidget({ variant = 'light' }) {
  const { authenticatedRequest, isAuthenticated } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);
  const wrapperRef = useRef(null);

  const loadBell = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await authenticatedRequest(OFFICE_MESSAGES_API, { method: 'GET' });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      setItems(Array.isArray(body?.items) ? body.items : []);
      setUnreadCount(Number(body?.unread_count ?? 0));
    } catch {
      // non-blocking bell poll
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, isAuthenticated]);

  // Refresh on route change and once a minute when visible
  useEffect(() => {
    loadBell();
    const timer = setInterval(() => {
      if (!document.hidden) loadBell();
    }, 60000);
    return () => clearInterval(timer);
  }, [loadBell, location.pathname]);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const markRead = async (msgId) => {
    try {
      const res = await authenticatedRequest(`${OFFICE_MESSAGES_API}/${encodeURIComponent(msgId)}/read`, {
        method: 'POST',
      });
      if (res.ok) {
        setItems((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, read_at: m.read_at || new Date().toISOString() } : m))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await authenticatedRequest(`${OFFICE_MESSAGES_API}/read-all`, { method: 'POST' });
      if (res.ok) {
        const nowIso = new Date().toISOString();
        setItems((prev) => prev.map((m) => ({ ...m, read_at: m.read_at || nowIso })));
        setUnreadCount(0);
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const isDark = variant === 'dark';

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadBell();
        }}
        className={`relative inline-flex h-11 w-11 items-center justify-center rounded-xl transition ${
          isDark
            ? 'bg-green-700/80 text-white hover:bg-green-600'
            : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800'
        }`}
        aria-label="Office notifications"
        title="Office Notifications"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute top-full z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl ${
            isDark ? 'left-0' : 'right-0'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-slate-900">Office Bell</p>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread message(s)` : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={markingAll}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-xs text-slate-500">
                <Loader2 size={15} className="mr-2 animate-spin text-emerald-600" /> Loading messages…
              </div>
            ) : items.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No office messages yet.</p>
            ) : (
              items.slice(0, 8).map((msg) => {
                const link = getResourceLink(msg.resource_type, msg.resource_id);
                const unread = !msg.read_at;
                return (
                  <div
                    key={msg.id}
                    className={`px-4 py-3 text-xs transition ${unread ? 'bg-emerald-50/40' : 'bg-white hover:bg-slate-50'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-900">{msg.title || msg.topic_name || 'Notification'}</p>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {formatNotificationIstTime(msg.created_at)}
                      </span>
                    </div>
                    {msg.line && <p className="mt-0.5 text-slate-600">{msg.line}</p>}
                    <div className="mt-2 flex items-center gap-3">
                      {link && (
                        <Link
                          to={link}
                          onClick={() => {
                            if (unread) markRead(msg.id);
                            setOpen(false);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                        >
                          Open <ExternalLink size={11} />
                        </Link>
                      )}
                      {unread && (
                        <button
                          type="button"
                          onClick={() => markRead(msg.id)}
                          className="font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              Open Notification Centre →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
