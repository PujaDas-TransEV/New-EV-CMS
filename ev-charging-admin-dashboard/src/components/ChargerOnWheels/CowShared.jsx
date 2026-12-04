import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BatteryCharging,
  CarFront,
  MapPinned,
  Truck,
  UsersRound,
  Settings2,
  Activity,
} from 'lucide-react';
import Sidebar from '../Sidebar/Sidebar';

export const COW_API =
  `${process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site'}/api/v1/cpo/cow`;

export const cowTabs = [
  { key: 'drivers', label: 'Drivers', path: '/charger-on-wheels', icon: UsersRound },
  { key: 'units', label: 'CoW units', path: '/charger-on-wheels/units', icon: BatteryCharging },
  { key: 'telemetry', label: 'Telemetry', path: '/charger-on-wheels/telemetry', icon: Activity },
  { key: 'chargers', label: 'Pairable chargers', path: '/charger-on-wheels/pairable-chargers', icon: CarFront },
  { key: 'policy', label: 'Duty policy', path: '/charger-on-wheels/duty-policy', icon: Settings2 },
];

export const revenueCowTabs = [
  { key: 'zones', label: 'Service zones', path: '/revenue/charger-on-wheels/zones', icon: MapPinned },
  { key: 'fleet', label: 'Service fleet', path: '/revenue/charger-on-wheels/fleet', icon: Truck },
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

export function CowPageFrame({ title, subtitle, activeKey, revenue = false, action, children }) {
  const tabs = revenue ? revenueCowTabs : cowTabs;
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <header className="border-b border-slate-200 bg-white px-5 py-5 sm:px-8">
          <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
                {revenue ? 'Revenue management' : 'CoW operations'}
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">{title}</h1>
              <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
            </div>
            {action}
          </div>
        </header>
        <nav className="border-b border-slate-200 bg-white px-5 sm:px-8" aria-label={revenue ? 'Charger on Wheels revenue tabs' : 'Charger on Wheels tabs'}>
          <div className="mx-auto flex max-w-[1500px] gap-1 overflow-x-auto">
            {tabs.map(({ key, label, path, icon: Icon }) => (
              <NavLink
                key={key}
                to={path}
                end
                className={({ isActive }) => `inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
                  isActive || activeKey === key
                    ? 'border-emerald-600 bg-emerald-50/50 text-emerald-800'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <Icon size={16} />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
        <div className="mx-auto max-w-[1500px] p-5 sm:p-8">{children}</div>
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

export function CowModal({ title, onClose, children, wide = false }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6 ${wide ? 'max-w-3xl' : 'max-w-xl'}`} onMouseDown={(event) => event.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-xl leading-none text-slate-400 hover:bg-slate-100" aria-label="Close dialog">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60';
export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';
