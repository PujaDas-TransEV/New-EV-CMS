import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BatteryCharging,
  Inbox,
  IndianRupee,
  MapPin,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Truck,
  UsersRound,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useAuth } from '../../Authentication/AuthContext';
import CpoAnalyticsOverviewCard from '../../Analytics/CpoAnalyticsOverviewCard';
import { ANALYTICS_API, formatIndianMoney } from '../../Analytics/analyticsUtils';
import {
  COW_API,
  CowError,
  CowPageFrame,
  CowStatus,
  responseItems,
  responseJson,
  secondaryButtonClass,
} from '../CowShared';

function CowKpiTrendCard({
  id,
  title,
  value,
  subValue,
  icon: Icon,
  iconTone,
  accentColor = '#059669',
  secondaryColor = '#CBD5E1',
  series,
  primaryKey = 'primary',
  secondaryKey = 'secondary',
  primaryLabel = 'Current',
  secondaryLabel = 'Comparison',
  isLoading,
  valueFormatter,
  onClick,
}) {
  const [showSecondary, setShowSecondary] = useState(true);
  const [showPrimary, setShowPrimary] = useState(true);
  const formatter = valueFormatter || ((v) => v);

  return (
    <div
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all group ${
        onClick
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400'
          : 'hover:shadow-md'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-500">{title}</p>
          {isLoading ? (
            <div className="mt-1 h-7 w-28 animate-pulse rounded bg-slate-200" />
          ) : (
            <p className="mt-1 text-xl font-bold text-slate-900">{value ?? '—'}</p>
          )}
          {subValue && !isLoading && (
            <p className="mt-0.5 truncate text-xs text-slate-500">{subValue}</p>
          )}
        </div>
        <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition group-hover:scale-110 ${iconTone}`}>
          <Icon size={17} />
        </div>
      </div>

      {isLoading ? (
        <div className="mt-3 flex h-[135px] items-center justify-center">
          <RefreshCw size={18} className="animate-spin text-slate-300" />
        </div>
      ) : !series || series.length === 0 ? (
        <div className="mt-3 flex h-[135px] flex-col items-center justify-center text-slate-300">
          <Inbox size={22} />
          <span className="mt-1.5 text-xs font-medium text-slate-400">No trend data yet</span>
        </div>
      ) : (
        <div className="-ml-2 mt-2">
          <ResponsiveContainer width="100%" height={140}>
            <ComposedChart data={series} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={`cowFill-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentColor} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={accentColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF0F4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 9, fill: '#94A3B8' }}
                tickLine={false}
                axisLine={{ stroke: '#E2E8F0' }}
                interval={Math.max(0, Math.floor(series.length / 5))}
              />
              <YAxis
                tick={{ fontSize: 9, fill: '#94A3B8' }}
                tickLine={false}
                axisLine={false}
                width={38}
                tickFormatter={formatter}
              />
              <Tooltip
                contentStyle={{ borderRadius: 10, fontSize: 12, border: '1px solid #E2E8F0' }}
                labelStyle={{ fontWeight: 600, color: '#1E293B' }}
                formatter={(val, name) => [formatter(val), name]}
              />
              {showSecondary && secondaryKey && (
                <Bar
                  dataKey={secondaryKey}
                  name={secondaryLabel}
                  fill={secondaryColor}
                  radius={[3, 3, 0, 0]}
                  barSize={7}
                />
              )}
              {showPrimary && (
                <Area
                  type="monotone"
                  dataKey={primaryKey}
                  name={primaryLabel}
                  stroke={accentColor}
                  strokeWidth={2}
                  fill={`url(#cowFill-${id})`}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-1 flex items-center justify-center gap-4">
        {secondaryKey && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setShowSecondary((v) => !v); }}
            className={`flex items-center gap-1.5 text-[11px] font-medium transition ${showSecondary ? 'text-slate-600' : 'text-slate-300'}`}
          >
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: secondaryColor }} />
            {secondaryLabel}
          </button>
        )}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setShowPrimary((v) => !v); }}
          className={`flex items-center gap-1.5 text-[11px] font-medium transition ${showPrimary ? 'text-slate-600' : 'text-slate-300'}`}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accentColor }} />
          {primaryLabel}
        </button>
      </div>
    </div>
  );
}

export default function CowDashboard() {
  const navigate = useNavigate();
  const { authenticatedRequest } = useAuth();
  const [loading, setLoading] = useState(true);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [error, setError] = useState('');
  const [units, setUnits] = useState([]);
  const [zones, setZones] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [telemetry, setTelemetry] = useState([]);
  const [fixedTrends, setFixedTrends] = useState([]);
  const [roamingTrends, setRoamingTrends] = useState([]);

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

    setTrendsLoading(true);
    try {
      const [fRes, rRes] = await Promise.all([
        authenticatedRequest(`${ANALYTICS_API.TRENDS}?site=COW_FIXED`, { method: 'GET' }),
        authenticatedRequest(`${ANALYTICS_API.TRENDS}?site=COW_ROAMING`, { method: 'GET' }),
      ]);
      if (fRes.ok) {
        const fJson = await fRes.json().catch(() => ({}));
        setFixedTrends(Array.isArray(fJson.points) ? fJson.points : []);
      }
      if (rRes.ok) {
        const rJson = await rRes.json().catch(() => ({}));
        setRoamingTrends(Array.isArray(rJson.points) ? rJson.points : []);
      }
    } catch {
      // Optional analytics permission may be restricted; cards handle empty state cleanly.
    } finally {
      setTrendsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeUnits = units.filter((u) => String(u.status).toUpperCase() === 'ACTIVE').length;
  const activeZones = zones.filter((z) => String(z.status).toUpperCase() === 'ACTIVE').length;
  const activeVehicles = vehicles.filter((v) => String(v.status).toUpperCase() === 'ACTIVE').length;
  const activeDrivers = drivers.filter((d) => String(d.status ?? d.driver?.status).toUpperCase() === 'ACTIVE').length;

  const {
    revenueSeries,
    sessionsSeries,
    energySeries,
    splitSeries,
    totals,
  } = useMemo(() => {
    const byDate = new Map();
    const ensure = (d) => {
      if (!byDate.has(d)) {
        byDate.set(d, {
          date: d,
          label: d.slice(5),
          fixedRevenue: 0,
          roamingRevenue: 0,
          fixedSessions: 0,
          roamingSessions: 0,
          fixedEnergy: 0,
          roamingEnergy: 0,
        });
      }
      return byDate.get(d);
    };

    fixedTrends.forEach((p) => {
      const row = ensure(p.date);
      row.fixedRevenue += Number(p.revenue || 0);
      row.fixedSessions += Number(p.sessions || 0);
      row.fixedEnergy += Number(p.energy_kwh || 0);
    });
    roamingTrends.forEach((p) => {
      const row = ensure(p.date);
      row.roamingRevenue += Number(p.revenue || 0);
      row.roamingSessions += Number(p.sessions || 0);
      row.roamingEnergy += Number(p.energy_kwh || 0);
    });

    const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    let totalRev = 0;
    let totalFixedRev = 0;
    let totalRoamingRev = 0;
    let totalSess = 0;
    let totalEnergy = 0;

    const revS = [];
    const sessS = [];
    const energyS = [];
    const splitS = [];

    sorted.forEach((r) => {
      const combinedRev = r.fixedRevenue + r.roamingRevenue;
      const combinedSess = r.fixedSessions + r.roamingSessions;
      const combinedEnergy = r.fixedEnergy + r.roamingEnergy;
      totalRev += combinedRev;
      totalFixedRev += r.fixedRevenue;
      totalRoamingRev += r.roamingRevenue;
      totalSess += combinedSess;
      totalEnergy += combinedEnergy;

      revS.push({ label: r.label, primary: Number(combinedRev.toFixed(2)), secondary: Number(r.roamingRevenue.toFixed(2)) });
      sessS.push({ label: r.label, primary: combinedSess, secondary: r.roamingSessions });
      energyS.push({ label: r.label, primary: Number(combinedEnergy.toFixed(2)), secondary: Number(r.fixedEnergy.toFixed(2)) });
      splitS.push({ label: r.label, primary: Number(r.roamingRevenue.toFixed(2)), secondary: Number(r.fixedRevenue.toFixed(2)) });
    });

    return {
      revenueSeries: revS,
      sessionsSeries: sessS,
      energySeries: energyS,
      splitSeries: splitS,
      totals: {
        revenue: totalRev,
        fixedRevenue: totalFixedRev,
        roamingRevenue: totalRoamingRev,
        sessions: totalSess,
        energy: totalEnergy,
      },
    };
  }, [fixedTrends, roamingTrends]);

  const openCowAnalytics = () => {
    navigate('/reports', { state: { fromCow: true, reportType: 'analytics' } });
  };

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

      <div className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">CoW Performance Trends</h2>
            <p className="text-xs text-slate-500">Daily revenue, sessions, energy, and Fixed vs Roaming comparison.</p>
          </div>
          <button
            type="button"
            onClick={openCowAnalytics}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Open full CoW Analytics →
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CowKpiTrendCard
            id="cow-revenue"
            title="CoW Revenue"
            value={formatIndianMoney(totals.revenue.toFixed(2))}
            subValue={`Fixed ${formatIndianMoney(totals.fixedRevenue.toFixed(2))} · Roaming ${formatIndianMoney(totals.roamingRevenue.toFixed(2))}`}
            icon={IndianRupee}
            iconTone="bg-emerald-50 text-emerald-700"
            accentColor="#059669"
            secondaryColor="#A7F3D0"
            series={revenueSeries}
            primaryLabel="Total (₹)"
            secondaryLabel="Roaming (₹)"
            isLoading={trendsLoading}
            valueFormatter={(v) => `₹${Math.round(Number(v || 0))}`}
            onClick={openCowAnalytics}
          />
          <CowKpiTrendCard
            id="cow-sessions"
            title="Charging Sessions"
            value={totals.sessions.toLocaleString('en-IN')}
            subValue="Fixed + Roaming sessions"
            icon={Zap}
            iconTone="bg-sky-50 text-sky-700"
            accentColor="#0284C7"
            secondaryColor="#BAE6FD"
            series={sessionsSeries}
            primaryLabel="Total Sessions"
            secondaryLabel="Roaming"
            isLoading={trendsLoading}
            valueFormatter={(v) => `${Math.round(Number(v || 0))}`}
            onClick={openCowAnalytics}
          />
          <CowKpiTrendCard
            id="cow-energy"
            title="Energy Delivered"
            value={`${totals.energy.toFixed(1)} kWh`}
            subValue="Total mobile energy dispensed"
            icon={BatteryCharging}
            iconTone="bg-violet-50 text-violet-700"
            accentColor="#7C3AED"
            secondaryColor="#DDD6FE"
            series={energySeries}
            primaryLabel="Total kWh"
            secondaryLabel="Fixed kWh"
            isLoading={trendsLoading}
            valueFormatter={(v) => `${Number(v || 0).toFixed(0)}`}
            onClick={openCowAnalytics}
          />
          <CowKpiTrendCard
            id="cow-split"
            title="Roaming vs Fixed"
            value={formatIndianMoney(totals.roamingRevenue.toFixed(2))}
            subValue={`Fixed Spot: ${formatIndianMoney(totals.fixedRevenue.toFixed(2))}`}
            icon={TrendingUp}
            iconTone="bg-amber-50 text-amber-700"
            accentColor="#D97706"
            secondaryColor="#CBD5E1"
            series={splitSeries}
            primaryLabel="Roaming (₹)"
            secondaryLabel="Fixed (₹)"
            isLoading={trendsLoading}
            valueFormatter={(v) => `₹${Math.round(Number(v || 0))}`}
            onClick={openCowAnalytics}
          />
        </div>
      </div>

      <div className="mb-6">
        <CpoAnalyticsOverviewCard mode="cow" />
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
