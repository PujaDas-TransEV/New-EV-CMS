import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  BatteryCharging,
  ClipboardCheck,
  CircleHelp,
  Link2,
  MapPinned,
  Truck,
  Settings2,
  UsersRound,
  X,
  Zap,
} from 'lucide-react';
import Sidebar from '../Sidebar/Sidebar';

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
  { key: 'fleet', label: 'Service vehicles', path: '/charger-on-wheels/vehicles', icon: Truck },
  { key: 'chargers', label: 'Pairable chargers', path: '/charger-on-wheels/pairable-chargers', icon: Zap },
  { key: 'paired-chargers', label: 'Paired chargers', path: '/charger-on-wheels/paired-chargers', icon: Link2 },
];

export const cowUnitTabs = [
  { key: 'units', label: 'CoW units', path: '/charger-on-wheels/units', icon: BatteryCharging },
  { key: 'fixed-spots', label: 'Fixed spots', path: '/charger-on-wheels/fixed-spots', icon: MapPinned },
  { key: 'telemetry', label: 'Telemetry', path: '/charger-on-wheels/telemetry', icon: Activity },
];

export const cowDriverTabs = [
  { key: 'drivers', label: 'Drivers', path: '/charger-on-wheels', icon: UsersRound },
  { key: 'applications', label: 'Driver applications', path: '/charger-on-wheels/driver-applications', icon: ClipboardCheck },
  { key: 'policy', label: 'Duty policies', path: '/charger-on-wheels/duty-policy', icon: Settings2 },
];

const cowSetupSteps = [
  {
    title: 'Create a service zone',
    description: 'Set the operating area and GST profile where CoW units can work.',
    path: '/charger-on-wheels/zones',
    action: 'Open zones',
  },
  {
    title: 'Register a CoW charger',
    description: 'In charger registration, set Usage Scope to CoW Only (or Any).',
    path: '/add-charger',
    action: 'Register charger',
  },
  {
    title: 'Register a service vehicle',
    description: 'Add the van that will carry and operate the mobile charger.',
    path: '/charger-on-wheels/vehicles',
    action: 'Add vehicle',
  },
  {
    title: 'Create a CoW unit',
    description: 'Pair one eligible charger with one active service vehicle.',
    path: '/charger-on-wheels/units',
    action: 'Create unit',
  },
  {
    title: 'Set zone pricing and check readiness',
    description: 'Create each channel’s zone-default sheet first; only then add customer-group overrides. Configure roaming policy and check readiness.',
    path: '/charger-on-wheels/pricing',
    action: 'Configure pricing',
  },
  {
    title: 'Assign the unit to a zone',
    description: 'After pricing is ready, choose Assign zone on the CoW unit and select an active zone.',
    path: '/charger-on-wheels/units',
    action: 'Assign unit',
  },
  {
    title: 'Assign a driver (optional)',
    description: 'Once the unit is active, open its details and assign an active CoW driver.',
    path: '/charger-on-wheels/units',
    action: 'Open CoW units',
  },
];

function CowSetupGuideContent() {
  return (
    <div>
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
        <p className="text-sm leading-6 text-emerald-950">
          Recommended setup: create the zone, register an eligible charger and service vehicle, pair them as a CoW unit, configure pricing and confirm readiness, then assign the unit to the active zone. A charger is never assigned directly to a zone.
        </p>
      </div>
      <ol className="mt-5 space-y-3">
        {cowSetupSteps.map((step, index) => {
          return (
            <li key={step.title} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900">{step.title}</h3>
                <p className="mt-1 text-sm leading-5 text-slate-500">{step.description}</p>
                <Link to={step.path} className="mt-2 inline-flex text-sm font-semibold text-emerald-800 hover:underline">
                  {step.action} →
                </Link>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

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

export function CowPageFrame({ title, subtitle, activeKey, revenue = false, tabs: pageTabs = [], action, children }) {
  const tabs = revenue ? revenueCowTabs : pageTabs;
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);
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
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setSetupGuideOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={setupGuideOpen}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <CircleHelp size={16} />
                <span className="hidden sm:inline">Setup guide</span>
              </button>
              {action}
            </div>
          </div>
        </header>
        {tabs.length > 0 && (
          <nav
            className="border-b border-slate-200 bg-white px-5 sm:px-8"
            aria-label={revenue ? 'Charger on Wheels revenue tabs' : `${title} tabs`}
          >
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
        )}
        <div className="mx-auto max-w-[1500px] p-5 sm:p-8">{children}</div>
        {setupGuideOpen && (
          <CowModal
            title="How to set up Charger on Wheels"
            onClose={() => setSetupGuideOpen(false)}
            wide
          >
            <CowSetupGuideContent />
          </CowModal>
        )}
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

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
export const primaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60';
export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';
