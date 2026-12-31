import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Building,
  Link2,
  LogOut,
  MapPinned,
  Plus,
  Settings,
  Ticket,
  Truck,
  Settings2,
  User,
  UsersRound,
  X,
  Zap,
} from 'lucide-react';
import Sidebar from '../Sidebar/Sidebar';
import { useAuth } from '../Authentication/AuthContext';
import OfficeBellWidget from '../Notifications/OfficeBellWidget';

export const CPO_API =
  `${process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site'}/api/v1/cpo`;
export const COW_API = `${CPO_API}/cow`;
export const COW_MULTI_DUTY_POLICIES_ENABLED =
  process.env.REACT_APP_COW_MULTI_DUTY_POLICIES === 'true';

export const revenueCowTabs = [
  { key: 'zones', label: 'Service zones', path: '/revenue/charger-on-wheels/zones', icon: MapPinned },
  { key: 'pricing', label: 'CoW pricing', path: '/revenue/charger-on-wheels/pricing', icon: Settings2 },
  { key: 'fleet', label: 'Service fleet', path: '/revenue/charger-on-wheels/fleet', icon: Truck },
];

export const cowConfigurationTabs = [
  { key: 'zones', label: 'Service zones', path: '/charger-on-wheels/zones', icon: MapPinned },
  { key: 'pricing', label: 'CoW pricing', path: '/charger-on-wheels/pricing', icon: Settings2 },
];

export const cowFleetTabs = [
  { key: 'van-board', label: 'Van board', path: '/charger-on-wheels/van-board', icon: Truck },
  { key: 'zones', label: 'Service zones', path: '/charger-on-wheels/zones', icon: MapPinned },
  { key: 'fleet', label: 'Service vehicles', path: '/charger-on-wheels/vehicles', icon: Truck },
  { key: 'chargers', label: 'CoW chargers', path: '/charger-on-wheels/pairable-chargers', icon: Zap },
];

export const cowUnitTabs = [
  { key: 'units', label: 'CoW units', path: '/charger-on-wheels/units', icon: BatteryCharging },
  { key: 'fixed-spots', label: 'Fixed spots', path: '/charger-on-wheels/fixed-spots', icon: MapPinned },
  { key: 'telemetry', label: 'Telemetry', path: '/charger-on-wheels/telemetry', icon: Activity },
];

export const cowDriverTabs = [
  { key: 'driver-board', label: 'Driver board', path: '/charger-on-wheels/driver-board', icon: UsersRound },
  { key: 'drivers', label: 'Drivers', path: '/charger-on-wheels', icon: UsersRound },
  { key: 'policy', label: 'Duty policies', path: '/charger-on-wheels/duty-policy', icon: Settings2 },
];

export const responseJson = async (response, fallback) => {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body?.error?.message ?? body?.message ?? body?.detail ?? body?.error ?? fallback);
  }
  return body;
};

export const responseItems = (body) => {
  if (Array.isArray(body?.items)) return body.items;
  if (Array.isArray(body?.data?.items)) return body.data.items;
  return [];
};

export const responsePayload = (body, key) => body?.[key] ?? body?.data?.[key] ?? body?.data ?? body;

export const formatCowDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

export const formatBookingChargerOfflineAlert = (event) => {
  const data = event?.data || event || {};
  const rawSince = data.offline_since || event?.occurred_at;
  let istTime = '';
  if (rawSince) {
    const d = new Date(rawSince);
    if (!Number.isNaN(d.getTime())) {
      istTime = d.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    }
  }
  const sincePart = istTime ? ` since ${istTime}` : '';
  if (data.reason === 'DRIVER_SAYS_NOT_WORKING') {
    return `The Driver says the van charger does not work${istTime ? ` (since ${istTime})` : ''}. Call the Driver, give the booking to another van, or cancel it free.`;
  }
  return `Van charger offline${sincePart}. Call the Driver, give the booking to another van, or cancel it free.`;
};

export function CowPageFrame({ title, subtitle, activeKey, revenue = false, tabs: pageTabs = [], action, children }) {
  const tabs = revenue ? revenueCowTabs : pageTabs;
  const navigate = useNavigate();
  const { authenticatedRequest, user, logout } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const settingsRef = useRef(null);
  const addMenuRef = useRef(null);
  const [offlineAlert, setOfflineAlert] = useState(null);
  const dismissedAlertIdsRef = useRef(new Set());

  useEffect(() => {
    const handleOutside = (event) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target)) {
        setSettingsOpen(false);
      }
      if (addMenuRef.current && !addMenuRef.current.contains(event.target)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (revenue || !authenticatedRequest) return undefined;
    let active = true;
    const pollOfflineEvents = async () => {
      if (document.hidden) return;
      try {
        const res = await authenticatedRequest(`${CPO_API}/operations/events?limit=15`, { method: 'GET' });
        if (!res.ok || !active) return;
        const body = await res.json().catch(() => ({}));
        const events = Array.isArray(body?.events) ? body.events : Array.isArray(body?.items) ? body.items : Array.isArray(body?.data) ? body.data : [];
        const match = events.find(
          (ev) => ev?.type === 'cow.booking_charger_offline' && ev?.id && !dismissedAlertIdsRef.current.has(ev.id)
        );
        if (active && match) {
          setOfflineAlert(match);
        }
      } catch {
        // non-blocking live alert poll
      }
    };
    pollOfflineEvents();
    const timer = setInterval(pollOfflineEvents, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [authenticatedRequest, revenue]);

  return (
    <div className="flex min-h-screen bg-gradient-to-b from-slate-50 via-slate-50 to-emerald-50/25">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="h-1 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500" />
        <header className="border-b border-emerald-100 bg-gradient-to-r from-white via-emerald-50/40 to-teal-50/40 px-5 py-6 sm:px-8">
          <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
                {revenue ? 'Revenue management' : 'CoW operations'}
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
              <p className="mt-1.5 text-sm sm:text-[15px] leading-relaxed text-slate-600">{subtitle}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              {action}
              <OfficeBellWidget />
              <div className="relative" ref={settingsRef}>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen((prev) => !prev);
                    setAddMenuOpen(false);
                  }}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800"
                  aria-label="Settings menu"
                  title="Settings"
                >
                  <Settings size={21} />
                </button>
                {settingsOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-2xl">
                    <div className="border-b border-slate-800 bg-slate-900 px-4 py-3.5">
                      <p className="truncate text-sm font-semibold">{user?.name || user?.full_name || 'CPO User'}</p>
                      <p className="truncate text-xs text-slate-400">{user?.email || ''}</p>
                    </div>
                    <div className="p-1.5 text-sm">
                      <button
                        type="button"
                        onClick={() => { setSettingsOpen(false); navigate('/profile', { state: { fromCow: true } }); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-slate-200 hover:bg-slate-800"
                      >
                        <User size={16} className="text-emerald-400" /> Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => { setSettingsOpen(false); navigate('/organization', { state: { fromCow: true } }); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-slate-200 hover:bg-slate-800"
                      >
                        <Building size={16} className="text-emerald-400" /> Organization
                      </button>
                      <button
                        type="button"
                        onClick={() => { setSettingsOpen(false); navigate('/support-ticket', { state: { fromCow: true } }); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-slate-200 hover:bg-slate-800"
                      >
                        <Ticket size={16} className="text-emerald-400" /> Support Tickets
                      </button>
                      <button
                        type="button"
                        onClick={async () => { setSettingsOpen(false); await logout(); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-rose-400 hover:bg-slate-800"
                      >
                        <LogOut size={16} /> Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="relative" ref={addMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen((prev) => !prev);
                    setSettingsOpen(false);
                  }}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-700"
                  aria-label="Quick add CoW resource"
                  title="Quick Add"
                >
                  <Plus size={20} />
                </button>
                {addMenuOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 text-sm shadow-2xl">
                    <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      CoW Quick Add
                    </p>
                    <button
                      type="button"
                      onClick={() => { setAddMenuOpen(false); navigate('/add-charger', { state: { fromCow: true } }); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <Zap size={16} className="text-emerald-600" /> Add CoW Charger
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAddMenuOpen(false); navigate('/charger-on-wheels/zones'); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <MapPinned size={16} className="text-emerald-600" /> Service Zones
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAddMenuOpen(false); navigate('/charger-on-wheels/vehicles'); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <Truck size={16} className="text-emerald-600" /> Service Vehicles
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAddMenuOpen(false); navigate('/charger-on-wheels/units'); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <BatteryCharging size={16} className="text-emerald-600" /> CoW Units
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAddMenuOpen(false); navigate('/charger-on-wheels'); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <UsersRound size={16} className="text-emerald-600" /> CoW Drivers
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        {tabs.length > 0 && (
          <nav
            className="border-b border-slate-200 bg-white/90 backdrop-blur px-5 sm:px-8"
            aria-label={revenue ? 'Charger on Wheels revenue tabs' : `${title} tabs`}
          >
            <div className="mx-auto flex max-w-[1500px] gap-1 overflow-x-auto">
              {tabs.map(({ key, label, path, icon: Icon }) => (
                <NavLink
                  key={key}
                  to={path}
                  end
                  className={({ isActive }) => `inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3.5 text-sm sm:text-[15px] font-semibold transition ${
                    isActive || activeKey === key
                      ? 'border-emerald-600 bg-emerald-50/80 text-emerald-800'
                      : 'border-transparent text-slate-600 hover:border-emerald-200 hover:text-slate-900'
                  }`}
                >
                  <Icon size={17} />
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
        <div className="mx-auto max-w-[1500px] p-5 sm:p-8">
          {offlineAlert && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 shadow-sm">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">{formatBookingChargerOfflineAlert(offlineAlert)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {(offlineAlert.data?.booking_id || offlineAlert.booking_id) && (
                  <Link
                    to={`/charger-on-wheels/roaming-bookings?booking_id=${offlineAlert.data?.booking_id || offlineAlert.booking_id}`}
                    className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    Open booking →
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (offlineAlert.id) dismissedAlertIdsRef.current.add(offlineAlert.id);
                    setOfflineAlert(null);
                  }}
                  className="text-xs font-semibold text-rose-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}

export function CowStatus({ value }) {
  const status = String(value ?? 'UNKNOWN').toUpperCase();
  const classes = status === 'ACTIVE'
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : status === 'INACTIVE' || status === 'RETIRED'
      ? 'bg-slate-100 text-slate-600 ring-slate-200'
      : status === 'MAINTENANCE'
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-blue-50 text-blue-700 ring-blue-200';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${classes}`}>{status.replaceAll('_', ' ')}</span>;
}

export function CowError({ children, onDismiss }) {
  if (!children) return null;
  return (
    <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <span className="min-w-0 flex-1">{children}</span>
      {onDismiss && <button type="button" onClick={onDismiss} className="font-semibold" aria-label="Dismiss error">×</button>}
    </div>
  );
}

export function CowModal({ title, subtitle, onClose, children, wide = false }) {
  useEffect(() => {
    if (!onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-md sm:p-6"
      onMouseDown={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.35)] ring-1 ring-black/5 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="h-1 w-full shrink-0 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-emerald-50/50 px-5 py-4 sm:px-7">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200/80 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">{children}</div>
      </section>
    </div>
  );
}

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi (National Capital Territory of Delhi)',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[15px] text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 px-4.5 py-2.5 text-[15px] font-semibold text-white shadow-sm transition hover:from-emerald-800 hover:to-teal-800 disabled:cursor-not-allowed disabled:opacity-60';
export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[15px] font-semibold text-slate-700 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50/40 disabled:cursor-not-allowed disabled:opacity-60';
