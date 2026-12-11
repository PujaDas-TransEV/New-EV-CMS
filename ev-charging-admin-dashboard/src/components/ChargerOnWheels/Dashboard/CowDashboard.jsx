import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BatteryCharging,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Truck,
  UsersRound,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  CowError,
  CowPageFrame,
  CowStatus,
  responseItems,
  responseJson,
  secondaryButtonClass,
} from '../CowShared';

export default function CowDashboard() {
  const { authenticatedRequest } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [units, setUnits] = useState([]);
  const [zones, setZones] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [telemetry, setTelemetry] = useState([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [uRes, zRes, vRes, dRes, tRes] = await Promise.all([
        authenticatedRequest(`${COW_API}/units?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/zones?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/vehicles?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/drivers?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/telemetry?limit=50`, { method: 'GET' }),
      ]);

      const [uBody, zBody, vBody, dBody, tBody] = await Promise.all([
        responseJson(uRes, 'Could not load CoW units.'),
        responseJson(zRes, 'Could not load service zones.'),
        responseJson(vRes, 'Could not load service vehicles.'),
        responseJson(dRes, 'Could not load CoW drivers.'),
        responseJson(tRes, 'Could not load fleet telemetry.'),
      ]);

      setUnits(responseItems(uBody));
      setZones(responseItems(zBody));
      setVehicles(responseItems(vBody));
      setDrivers(responseItems(dBody));
      setTelemetry(responseItems(tBody));
    } catch (requestError) {
      setError(requestError.message || 'Could not load Charger on Wheels dashboard.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeUnits = units.filter((u) => String(u.status).toUpperCase() === 'ACTIVE').length;
  const activeZones = zones.filter((z) => String(z.status).toUpperCase() === 'ACTIVE').length;
  const activeVehicles = vehicles.filter((v) => String(v.status).toUpperCase() === 'ACTIVE').length;
  const activeDrivers = drivers.filter((d) => String(d.status ?? d.driver?.status).toUpperCase() === 'ACTIVE').length;

  const cards = [
    {
      label: 'CoW Units',
      value: units.length,
      sub: `${activeUnits} active`,
      icon: BatteryCharging,
      tone: 'bg-emerald-50 text-emerald-700',
      to: '/charger-on-wheels/units',
    },
    {
      label: 'Service Zones',
      value: zones.length,
      sub: `${activeZones} active`,
      icon: MapPin,
      tone: 'bg-sky-50 text-sky-700',
      to: '/charger-on-wheels/zones',
    },
    {
      label: 'Service Vehicles',
      value: vehicles.length,
      sub: `${activeVehicles} active`,
      icon: Truck,
      tone: 'bg-amber-50 text-amber-700',
      to: '/charger-on-wheels/vehicles',
    },
    {
      label: 'CoW Drivers',
      value: drivers.length,
      sub: `${activeDrivers} active`,
      icon: UsersRound,
      tone: 'bg-violet-50 text-violet-700',
      to: '/charger-on-wheels',
    },
  ];

  const quickLinks = [
    { title: 'Chargers & Sessions', desc: 'Manage CoW chargers and view live sessions', to: '/charger-on-wheels/chargers-sessions', icon: Zap },
    { title: 'Zones & Pricing', desc: 'Configure service zones, price sheets, and roaming', to: '/charger-on-wheels/pricing', icon: ShieldCheck },
    { title: 'Fixed Spots', desc: 'Manage office-set spots for FIXED-mode units', to: '/charger-on-wheels/fixed-spots', icon: MapPin },
    { title: 'Live Telemetry', desc: `${telemetry.length} fleet telemetry records`, to: '/charger-on-wheels/telemetry', icon: Activity },
  ];

  return (
    <CowPageFrame
      title="Charger on Wheels Dashboard"
      subtitle="Overview of your mobile charging fleet, service zones, units, and active drivers."
      activeKey="dashboard"
      action={(
        <button type="button" className={secondaryButtonClass} onClick={loadDashboard} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      )}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, sub, icon: Icon, tone, to }) => (
          <Link
            key={label}
            to={to}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-2 text-3xl font-black tracking-tight text-slate-900">{loading ? '—' : value}</p>
              <p className="mt-1 text-xs font-medium text-emerald-700">{loading ? 'Loading…' : sub}</p>
            </div>
            <span className={`grid h-12 w-12 place-items-center rounded-2xl ${tone}`}>
              <Icon size={22} />
            </span>
          </Link>
        ))}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quickLinks.map(({ title, desc, to, icon: Icon }) => (
          <Link
            key={title}
            to={to}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/30"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
                <Icon size={18} />
              </span>
              <h2 className="text-sm font-bold text-slate-900">{title}</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">{desc}</p>
          </Link>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent CoW Units</h2>
            <p className="text-xs text-slate-500">Live status of paired Charger on Wheels units.</p>
          </div>
          <Link to="/charger-on-wheels/units" className="text-sm font-semibold text-emerald-700 hover:underline">
            View all units →
          </Link>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading CoW dashboard…</div>
        ) : units.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No CoW units found yet. Use the Setup guide above to create your first unit.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[700px] w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Unit Code</th>
                  <th className="px-5 py-3">Charger</th>
                  <th className="px-5 py-3">Vehicle</th>
                  <th className="px-5 py-3">Service Zone</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {units.slice(0, 8).map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">{unit.code || '—'}</td>
                    <td className="px-5 py-3.5 text-slate-700">{unit.charger?.charger_name ?? unit.charger?.charger_id ?? '—'}</td>
                    <td className="px-5 py-3.5 text-slate-700">{unit.vehicle?.registration_number ?? '—'}</td>
                    <td className="px-5 py-3.5 text-slate-700">{unit.zone?.name ?? 'Unassigned'}</td>
                    <td className="px-5 py-3.5"><CowStatus value={unit.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </CowPageFrame>
  );
}
