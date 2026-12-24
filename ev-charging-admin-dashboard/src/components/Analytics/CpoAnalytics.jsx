import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  IndianRupee,
  Layers,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import Sidebar from '../Sidebar/Sidebar';
import { useAuth } from '../Authentication/AuthContext';
import {
  ANALYTICS_API,
  API_BASE_URL,
  DISPUTE_REASON_LABELS,
  ENDING_REASON_LABELS,
  FAILURE_REASON_LABELS,
  formatChangePercent,
  formatIndianMoney,
  formatIstDateTime,
  formatNullable,
  getAttentionRoute,
  SITE_LABELS,
} from './analyticsUtils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const KpiBox = ({ label, value, sub, accent = 'slate' }) => {
  const tones = {
    slate: 'border-slate-200 bg-white',
    emerald: 'border-emerald-200 bg-emerald-50/50',
    amber: 'border-amber-200 bg-amber-50/50',
    red: 'border-red-200 bg-red-50/50',
    violet: 'border-violet-200 bg-violet-50/50',
    blue: 'border-blue-200 bg-blue-50/50',
  };
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${tones[accent] || tones.slate}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
};

export default function CpoAnalytics({ mode = 'cms', embedded = false }) {
  const { authenticatedRequest } = useAuth();
  const isCow = mode === 'cow';

  const tabs = useMemo(() => {
    const base = [
      { key: 'overview', label: 'Overview', icon: BarChart3 },
      ...(isCow ? [{ key: 'vans', label: 'Vans & Drivers', icon: Truck }] : []),
      { key: 'trends', label: 'Trends', icon: TrendingUp },
      { key: 'chargers', label: isCow ? 'Van Chargers' : 'Chargers & Hubs', icon: Zap },
      { key: 'busiest', label: 'Busiest Hours', icon: Clock },
      { key: 'uptime', label: 'Uptime', icon: Activity },
      { key: 'customers', label: 'Customers', icon: Users },
      { key: 'money', label: 'Money & GST', icon: IndianRupee },
    ];
    return base;
  }, [isCow]);

  const [activeTab, setActiveTab] = useState(isCow ? 'overview' : 'overview');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [dateError, setDateError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [cowNotEnabled, setCowNotEnabled] = useState(false);

  // Hubs lookup for CMS filters
  const [hubsList, setHubsList] = useState([]);

  // Tab states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState(null);
  const [vans, setVans] = useState(null);

  // Trends filters & data
  const [trendBucket, setTrendBucket] = useState('');
  const [trendSite, setTrendSite] = useState(isCow ? 'COW_ROAMING' : 'HUB');
  const [trendHubId, setTrendHubId] = useState('');
  const [trends, setTrends] = useState(null);

  // Chargers & Hubs filters & data
  const [chargerHubId, setChargerHubId] = useState('');
  const [sortBy, setSortBy] = useState('money');
  const [offset, setOffset] = useState(0);
  const [chargersData, setChargersData] = useState(null);
  const [hubsData, setHubsData] = useState(null);

  // Busiest hours filters & data
  const [busiestSite, setBusiestSite] = useState(isCow ? 'COW_ROAMING' : 'HUB');
  const [busiestHubId, setBusiestHubId] = useState('');
  const [busiestData, setBusiestData] = useState(null);

  // Uptime, Customers, Money
  const [uptimeData, setUptimeData] = useState(null);
  const [customersData, setCustomersData] = useState(null);
  const [moneyData, setMoneyData] = useState(null);

  useEffect(() => {
    setTrendSite(isCow ? 'COW_ROAMING' : 'HUB');
    setBusiestSite(isCow ? 'COW_ROAMING' : 'HUB');
    setActiveTab('overview');
  }, [isCow]);

  useEffect(() => {
    if (isCow) return;
    authenticatedRequest(`${API_BASE_URL}/api/v1/cpo/hubs?limit=100`, { method: 'GET' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const list = body?.hubs || body?.items || body?.data || [];
        if (Array.isArray(list)) setHubsList(list);
      })
      .catch(() => {});
  }, [authenticatedRequest, isCow]);

  const buildDateParams = useCallback(() => {
    const params = new URLSearchParams();
    if (fromDate && toDate) {
      params.set('from', fromDate);
      params.set('to', toDate);
    }
    return params;
  }, [fromDate, toDate]);

  const handleApiResponse = useCallback(async (res, fallbackMsg) => {
    if (res.status === 403) {
      const body = await res.json().catch(() => ({}));
      const code = body?.error?.code || body?.code;
      if (code === 'cow_not_enabled') {
        setCowNotEnabled(true);
        return null;
      }
      setForbidden(true);
      return null;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errObj = body?.error || body;
      const code = errObj?.code;
      if (code === 'invalid_range' || code === 'range_too_long') {
        setDateError(errObj?.message || 'Invalid date range (max 366 days).');
        return null;
      }
      throw new Error(errObj?.message || fallbackMsg);
    }
    return body?.data ?? body;
  }, []);

  const loadActiveTab = useCallback(async () => {
    if ((fromDate && !toDate) || (!fromDate && toDate)) {
      setDateError('Select both From and To dates, or clear both.');
      return;
    }
    setDateError('');
    setError('');
    setLoading(true);
    try {
      const baseParams = buildDateParams();

      if (activeTab === 'overview') {
        const reqs = [authenticatedRequest(`${ANALYTICS_API}/overview?${baseParams}`, { method: 'GET' })];
        if (isCow) reqs.push(authenticatedRequest(`${ANALYTICS_API}/vans?${baseParams}`, { method: 'GET' }));
        const [ovRes, vRes] = await Promise.all(reqs);
        const ov = await handleApiResponse(ovRes, 'Could not load overview analytics.');
        if (ov) setOverview(ov);
        if (vRes) {
          const v = await handleApiResponse(vRes, 'Could not load van analytics.');
          if (v) setVans(v);
        }
      } else if (activeTab === 'vans') {
        const res = await authenticatedRequest(`${ANALYTICS_API}/vans?${baseParams}`, { method: 'GET' });
        const data = await handleApiResponse(res, 'Could not load van analytics.');
        if (data) setVans(data);
      } else if (activeTab === 'trends') {
        const p = new URLSearchParams(baseParams);
        if (trendBucket) p.set('bucket', trendBucket);
        if (!isCow && trendHubId) {
          p.set('hub_id', trendHubId);
        } else if (trendSite) {
          p.set('site', trendSite);
        }
        const res = await authenticatedRequest(`${ANALYTICS_API}/trends?${p}`, { method: 'GET' });
        const data = await handleApiResponse(res, 'Could not load trends.');
        if (data) setTrends(data);
      } else if (activeTab === 'chargers') {
        const p = new URLSearchParams(baseParams);
        if (!isCow && chargerHubId) p.set('hub_id', chargerHubId);
        p.set('sort', sortBy);
        p.set('limit', '50');
        p.set('offset', String(offset));

        const reqs = [authenticatedRequest(`${ANALYTICS_API}/chargers?${p}`, { method: 'GET' })];
        if (!isCow) {
          const hp = new URLSearchParams(baseParams);
          if (chargerHubId) hp.set('hub_id', chargerHubId);
          hp.set('sort', sortBy);
          hp.set('limit', '50');
          hp.set('offset', String(offset));
          reqs.push(authenticatedRequest(`${ANALYTICS_API}/hubs?${hp}`, { method: 'GET' }));
        }
        const [cRes, hRes] = await Promise.all(reqs);
        const cData = await handleApiResponse(cRes, 'Could not load charger analytics.');
        if (cData) setChargersData(cData);
        if (hRes) {
          const hData = await handleApiResponse(hRes, 'Could not load hub analytics.');
          if (hData) setHubsData(hData);
        }
      } else if (activeTab === 'busiest') {
        const p = new URLSearchParams(baseParams);
        if (!isCow && busiestHubId) {
          p.set('hub_id', busiestHubId);
        } else if (busiestSite) {
          p.set('site', busiestSite);
        }
        const res = await authenticatedRequest(`${ANALYTICS_API}/busiest-hours?${p}`, { method: 'GET' });
        const data = await handleApiResponse(res, 'Could not load busiest hours.');
        if (data) setBusiestData(data);
      } else if (activeTab === 'uptime') {
        const res = await authenticatedRequest(`${ANALYTICS_API}/uptime?${baseParams}`, { method: 'GET' });
        const data = await handleApiResponse(res, 'Could not load uptime analytics.');
        if (data) setUptimeData(data);
      } else if (activeTab === 'customers') {
        const res = await authenticatedRequest(`${ANALYTICS_API}/customers?${baseParams}`, { method: 'GET' });
        const data = await handleApiResponse(res, 'Could not load customer analytics.');
        if (data) setCustomersData(data);
      } else if (activeTab === 'money') {
        const res = await authenticatedRequest(`${ANALYTICS_API}/money?${baseParams}`, { method: 'GET' });
        const data = await handleApiResponse(res, 'Could not load money analytics.');
        if (data) setMoneyData(data);
      }
    } catch (err) {
      setError(err.message || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    authenticatedRequest,
    buildDateParams,
    busiestHubId,
    busiestSite,
    chargerHubId,
    fromDate,
    handleApiResponse,
    isCow,
    offset,
    sortBy,
    toDate,
    trendBucket,
    trendHubId,
    trendSite,
  ]);

  useEffect(() => {
    loadActiveTab();
  }, [loadActiveTab]);

  const chargerRows = useMemo(() => {
    const items = chargersData?.items || [];
    return isCow ? items.filter((c) => c.van) : items.filter((c) => !c.van);
  }, [chargersData, isCow]);

  const uptimeRows = useMemo(() => {
    if (!uptimeData) return [];
    return isCow ? uptimeData.vans || [] : uptimeData.chargers || [];
  }, [isCow, uptimeData]);

  const content = (
    <div className={embedded ? 'space-y-6' : 'flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6'}>
        {/* Header */}
        <header className="rounded-3xl bg-gradient-to-r from-slate-950 via-emerald-950 to-teal-800 p-6 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">
                {isCow ? 'Charger on Wheels' : 'CMS Operations'}
              </p>
              <h1 className="mt-1 text-2xl font-bold">
                {isCow ? 'CoW Analytics & Fleet Performance' : 'CPO Analytics & Performance'}
              </h1>
              <p className="mt-1 text-sm text-white/75">
                {isCow
                  ? 'Van bookings, driver trips, mobile spot revenue, uptime, and customer insights.'
                  : 'Hub revenue, charger utilization, uptime, busiest hours, customers, and GST.'}
              </p>
            </div>
            <button
              type="button"
              onClick={loadActiveTab}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 disabled:opacity-50"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>

          {/* Date range bar */}
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3 backdrop-blur-sm">
            <Calendar size={16} className="text-emerald-200" />
            <label className="flex items-center gap-2 text-xs">
              <span className="text-white/80">From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setOffset(0);
                  setFromDate(e.target.value);
                }}
                className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none"
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <span className="text-white/80">To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setOffset(0);
                  setToDate(e.target.value);
                }}
                className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none"
              />
            </label>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setDateError('');
                  setOffset(0);
                }}
                className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/30"
              >
                This month so far
              </button>
            )}
            {dateError && <span className="text-xs font-semibold text-amber-200">{dateError}</span>}
          </div>
        </header>

        {forbidden ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-800">
            You don&apos;t have access to analytics (`analytics.read`).
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <nav className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setOffset(0);
                      setActiveTab(tab.key);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                      active
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={15} />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
            )}

            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center text-sm text-slate-500">
                Loading analytics…
              </div>
            ) : (
              <>
                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && overview && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        Current period: <strong>{overview.current?.period?.from}</strong> to{' '}
                        <strong>{overview.current?.period?.to}</strong> ({overview.current?.period?.days} days, IST)
                      </span>
                      <span>
                        Previous period: <strong>{overview.previous?.period?.from}</strong> to{' '}
                        <strong>{overview.previous?.period?.to}</strong>
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <KpiBox
                        label="Money (incl. GST)"
                        value={formatIndianMoney(overview.current?.money?.total)}
                        sub={`Prev: ${formatIndianMoney(overview.previous?.money?.total)} (${formatChangePercent(overview.change_percent?.money)})`}
                        accent="emerald"
                      />
                      <KpiBox
                        label="Energy delivered"
                        value={formatNullable(overview.current?.kwh, ' kWh')}
                        sub={`Prev: ${formatNullable(overview.previous?.kwh, ' kWh')} (${formatChangePercent(overview.change_percent?.kwh)})`}
                      />
                      <KpiBox
                        label="Charges"
                        value={overview.current?.charges ?? 0}
                        sub={`Prev: ${overview.previous?.charges ?? 0} (${formatChangePercent(overview.change_percent?.charges)})`}
                      />
                      <KpiBox
                        label="Active customers"
                        value={overview.current?.customers ?? 0}
                        sub={`Prev: ${overview.previous?.customers ?? 0} (${formatChangePercent(overview.change_percent?.customers)})`}
                      />
                      <KpiBox
                        label="Average charge (excl. fees & GST)"
                        value={formatNullable(overview.current?.average_kwh, ' kWh')}
                        sub={`${formatNullable(overview.current?.average_minutes, ' min')} · ${formatIndianMoney(overview.current?.average_charging)}`}
                      />
                      <KpiBox
                        label="Starts that failed"
                        value={formatNullable(overview.current?.starts?.failed_percent, '%')}
                        sub={`${overview.current?.starts?.failed ?? 0} failed of ${overview.current?.starts?.accepted ?? 0} accepted`}
                        accent={Number(overview.current?.starts?.failed || 0) > 0 ? 'amber' : 'slate'}
                      />
                    </div>

                    {/* Right now row */}
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h3 className="text-sm font-bold text-slate-900">
                          {isCow ? 'Van chargers right now' : 'Chargers right now'}
                        </h3>
                        {(() => {
                          const cNow = isCow ? overview.van_chargers_now : overview.chargers_now;
                          return (
                            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                              <div className="rounded-xl bg-slate-50 p-3">
                                <p className="text-xs text-slate-500">In service</p>
                                <p className="mt-1 text-lg font-bold text-slate-900">{cNow?.in_service ?? 0}</p>
                              </div>
                              <div className="rounded-xl bg-emerald-50 p-3">
                                <p className="text-xs text-emerald-700">Online</p>
                                <p className="mt-1 text-lg font-bold text-emerald-800">{cNow?.online ?? 0}</p>
                              </div>
                              <div className="rounded-xl bg-red-50 p-3">
                                <p className="text-xs text-red-700">Offline</p>
                                <p className="mt-1 text-lg font-bold text-red-800">{cNow?.offline ?? 0}</p>
                              </div>
                              <div className="rounded-xl bg-slate-100 p-3">
                                <p className="text-xs text-slate-600">Not known</p>
                                <p className="mt-1 text-lg font-bold text-slate-800">{cNow?.not_known ?? 0}</p>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h3 className="text-sm font-bold text-slate-900">Open tickets &amp; disputes</h3>
                        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-xl bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Open tickets (now)</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">{overview.support?.open_tickets ?? 0}</p>
                          </div>
                          <div className="rounded-xl bg-rose-50 p-3">
                            <p className="text-xs text-rose-700">Open disputes (now)</p>
                            <p className="mt-1 text-lg font-bold text-rose-800">{overview.support?.open_disputes ?? 0}</p>
                          </div>
                          <div className="rounded-xl bg-blue-50 p-3">
                            <p className="text-xs text-blue-700">Avg 1st reply (range)</p>
                            <p className="mt-1 text-lg font-bold text-blue-900">
                              {formatNullable(overview.support?.average_first_reply_minutes, 'm')}
                            </p>
                          </div>
                        </div>
                        {overview.charges_waiting_for_bill > 0 && (
                          <p className="mt-3 text-xs font-medium text-amber-700">
                            {overview.charges_waiting_for_bill} ended charge(s) waiting for bill.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Needs attention */}
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-sm font-bold text-slate-900">Needs attention</h3>
                      {!overview.needs_attention?.length ? (
                        <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-emerald-700">
                          <CheckCircle2 size={16} /> All is well — no open attention items right now.
                        </p>
                      ) : (
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          {overview.needs_attention.map((att) => (
                            <article key={att.kind} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h4 className="font-bold text-slate-900">{att.title}</h4>
                                  <p className="mt-1 text-xs text-slate-600">
                                    <strong>Customer sees:</strong> {att.customer_sees}
                                  </p>
                                  <p className="mt-0.5 text-xs text-emerald-800">
                                    <strong>Next step:</strong> {att.next_step}
                                  </p>
                                </div>
                                <span className="rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950">
                                  {att.count}
                                </span>
                              </div>
                              {att.items?.length > 0 && (
                                <div className="mt-3 space-y-1.5 border-t border-amber-200/70 pt-2.5">
                                  {att.items.map((item, idx) => {
                                    const route = getAttentionRoute(item, mode);
                                    const displayName =
                                      att.kind === 'DISPUTE_WAITING'
                                        ? DISPUTE_REASON_LABELS[item.name] || item.name
                                        : item.name;
                                    return (
                                      <div
                                        key={`${item.id || idx}`}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="font-semibold text-slate-800 truncate">
                                            {displayName || 'Item'}
                                            {item.amount ? ` · ${formatIndianMoney(item.amount)}` : ''}
                                          </p>
                                          {item.detail && <p className="text-[11px] text-slate-500">{item.detail}</p>}
                                        </div>
                                        {route && (
                                          <Link to={route} className="font-semibold text-emerald-700 hover:underline">
                                            Open
                                          </Link>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* VANS TAB (CoW only) */}
                {activeTab === 'vans' && (
                  cowNotEnabled ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
                      CoW van module is not enabled for this CPO.
                    </div>
                  ) : vans && (
                    <div className="space-y-6">
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <KpiBox
                          label="Bookings asked"
                          value={vans.bookings?.asked ?? 0}
                          sub={`Prev: ${vans.bookings_before?.asked ?? 0} · Completed: ${vans.bookings?.completed ?? 0}`}
                          accent="emerald"
                        />
                        <KpiBox
                          label="Booking money"
                          value={formatIndianMoney(vans.booking_money?.total)}
                          sub={`Spot money: ${formatIndianMoney(vans.spot_money?.total)}`}
                        />
                        <KpiBox
                          label="Trips & distance"
                          value={`${vans.trips?.arrived ?? 0} / ${vans.trips?.trips ?? 0} arrived`}
                          sub={`${vans.trips?.km ?? '0'} km${
                            vans.trips?.km_trips !== vans.trips?.trips
                              ? ` (for ${vans.trips?.km_trips ?? 0} of ${vans.trips?.trips ?? 0} trips)`
                              : ''
                          }`}
                        />
                        <KpiBox
                          label="Avg arrival / drive"
                          value={formatNullable(vans.trips?.average_arrival_minutes, ' min')}
                          sub={`Drive: ${formatNullable(vans.trips?.average_drive_minutes, ' min')} · Duty: ${vans.duty_hours}h`}
                        />
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                          <h3 className="text-sm font-bold text-slate-900">Booking outcomes</h3>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                            {[
                              ['Completed', vans.bookings?.completed],
                              ['Open', vans.bookings?.open],
                              ['Cancelled (Customer)', vans.bookings?.cancelled_by_customer],
                              ['Cancelled (Office)', vans.bookings?.cancelled_by_office],
                              ['No show', vans.bookings?.no_show],
                              ['No van', vans.bookings?.no_van],
                              ['Could not charge', vans.bookings?.could_not_charge],
                            ].map(([lbl, val]) => (
                              <div key={lbl} className="rounded-xl bg-slate-50 p-2.5">
                                <p className="text-slate-500">{lbl}</p>
                                <p className="mt-1 text-base font-bold text-slate-900">{val ?? 0}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                          <h3 className="text-sm font-bold text-slate-900">Driver offers &amp; utilization</h3>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                            <div className="rounded-xl bg-emerald-50 p-2.5">
                              <p className="text-emerald-700">Accepted</p>
                              <p className="mt-1 text-base font-bold text-emerald-900">{vans.offers?.accepted ?? 0}</p>
                            </div>
                            <div className="rounded-xl bg-amber-50 p-2.5">
                              <p className="text-amber-700">Declined</p>
                              <p className="mt-1 text-base font-bold text-amber-900">{vans.offers?.declined ?? 0}</p>
                            </div>
                            <div className="rounded-xl bg-red-50 p-2.5">
                              <p className="text-red-700">Missed</p>
                              <p className="mt-1 text-base font-bold text-red-900">{vans.offers?.missed ?? 0}</p>
                            </div>
                            <div className="rounded-xl bg-slate-100 p-2.5">
                              <p className="text-slate-600">Withdrawn</p>
                              <p className="mt-1 text-base font-bold text-slate-800">{vans.offers?.withdrawn ?? 0}</p>
                            </div>
                          </div>
                          <p className="mt-3 text-xs text-slate-500">
                            Charging hours: <strong>{vans.charging_hours}h</strong> of <strong>{vans.duty_hours}h</strong> duty (
                            {formatNullable(vans.charging_percent, '%')})
                          </p>
                        </div>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="border-b border-slate-100 px-5 py-4">
                          <h3 className="text-sm font-bold text-slate-900">Per-Driver performance</h3>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="min-w-[720px] w-full divide-y divide-slate-100 text-left text-sm">
                            <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                              <tr>
                                <th className="px-5 py-3">Driver</th>
                                <th className="px-5 py-3 text-right">Duty hrs</th>
                                <th className="px-5 py-3 text-right">Charging hrs</th>
                                <th className="px-5 py-3 text-right">Charging %</th>
                                <th className="px-5 py-3 text-right">Accepted</th>
                                <th className="px-5 py-3 text-right">Declined</th>
                                <th className="px-5 py-3 text-right">Missed</th>
                                <th className="px-5 py-3 text-right">Withdrawn</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {(vans.drivers || []).map((drv, i) => (
                                <tr key={drv.driver_id || i} className="hover:bg-slate-50/70">
                                  <td className="px-5 py-3 font-semibold text-slate-900">{drv.name || 'Driver'}</td>
                                  <td className="px-5 py-3 text-right">{drv.duty_hours}</td>
                                  <td className="px-5 py-3 text-right">{drv.charging_hours}</td>
                                  <td className="px-5 py-3 text-right">{formatNullable(drv.charging_percent, '%')}</td>
                                  <td className="px-5 py-3 text-right text-emerald-700 font-semibold">{drv.offers?.accepted ?? 0}</td>
                                  <td className="px-5 py-3 text-right text-amber-700">{drv.offers?.declined ?? 0}</td>
                                  <td className="px-5 py-3 text-right text-red-700">{drv.offers?.missed ?? 0}</td>
                                  <td className="px-5 py-3 text-right text-slate-500">{drv.offers?.withdrawn ?? 0}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )
                )}

                {/* TRENDS TAB */}
                {activeTab === 'trends' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <select
                        value={trendBucket}
                        onChange={(e) => setTrendBucket(e.target.value)}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                      >
                        <option value="">Auto bucket</option>
                        <option value="day">Daily</option>
                        <option value="week">Weekly</option>
                        <option value="month">Monthly</option>
                      </select>

                      {!isCow && (
                        <select
                          value={trendHubId}
                          onChange={(e) => setTrendHubId(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                        >
                          <option value="">All hubs</option>
                          {hubsList.map((h) => (
                            <option key={h.id} value={h.id}>{h.hub_name || h.name}</option>
                          ))}
                        </select>
                      )}

                      {(isCow || !trendHubId) && (
                        <select
                          value={trendSite}
                          onChange={(e) => setTrendSite(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                        >
                          {isCow ? (
                            <>
                              <option value="COW_FIXED">Van at a spot</option>
                              <option value="COW_ROAMING">Van booking</option>
                            </>
                          ) : (
                            <>
                              <option value="HUB">Hub</option>
                              <option value="">All places</option>
                            </>
                          )}
                        </select>
                      )}
                    </div>

                    {trends && (
                      <>
                        <div className="grid gap-4 sm:grid-cols-4">
                          <KpiBox label="Total money" value={formatIndianMoney(trends.total?.money)} accent="emerald" />
                          <KpiBox label="Total GST" value={formatIndianMoney(trends.total?.gst)} />
                          <KpiBox label="Total energy" value={formatNullable(trends.total?.kwh, ' kWh')} />
                          <KpiBox label="Total charges" value={trends.total?.charges ?? 0} />
                        </div>

                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="overflow-x-auto">
                            <table className="min-w-[760px] w-full divide-y divide-slate-100 text-left text-sm">
                              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                                <tr>
                                  <th className="px-5 py-3">Range ({trends.bucket})</th>
                                  <th className="px-5 py-3 text-right">Money</th>
                                  <th className="px-5 py-3 text-right">GST</th>
                                  <th className="px-5 py-3 text-right">Energy</th>
                                  <th className="px-5 py-3 text-right">Charges</th>
                                  <th className="px-5 py-3">By place</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(trends.points || []).map((pt, idx) => (
                                  <tr key={`${pt.from}-${idx}`} className="hover:bg-slate-50/70">
                                    <td className="px-5 py-3 font-medium text-slate-800">
                                      {pt.from === pt.to ? pt.from : `${pt.from} → ${pt.to}`}
                                    </td>
                                    <td className="px-5 py-3 text-right font-semibold">{formatIndianMoney(pt.money)}</td>
                                    <td className="px-5 py-3 text-right text-slate-600">{formatIndianMoney(pt.gst)}</td>
                                    <td className="px-5 py-3 text-right">{pt.kwh} kWh</td>
                                    <td className="px-5 py-3 text-right">{pt.charges}</td>
                                    <td className="px-5 py-3">
                                      <div className="flex flex-wrap gap-1.5">
                                        {(pt.sites || []).map((s) => (
                                          <span key={s.site} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                                            {SITE_LABELS[s.site] || s.site}: {formatIndianMoney(s.money)}
                                          </span>
                                        ))}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* CHARGERS & HUBS TAB */}
                {activeTab === 'chargers' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      {!isCow && (
                        <select
                          value={chargerHubId}
                          onChange={(e) => {
                            setOffset(0);
                            setChargerHubId(e.target.value);
                          }}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                        >
                          <option value="">All hubs</option>
                          {hubsList.map((h) => (
                            <option key={h.id} value={h.id}>{h.hub_name || h.name}</option>
                          ))}
                        </select>
                      )}
                      <select
                        value={sortBy}
                        onChange={(e) => {
                          setOffset(0);
                          setSortBy(e.target.value);
                        }}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                      >
                        <option value="money">Sort by Money</option>
                        <option value="kwh">Sort by Energy (kWh)</option>
                        <option value="charges">Sort by Charges</option>
                        <option value="hours">Sort by Hours</option>
                        <option value="failed">Sort by Failed starts</option>
                      </select>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                        <h3 className="text-sm font-bold text-slate-900">
                          {isCow ? 'Van chargers' : 'Hub chargers'} ({chargerRows.length})
                        </h3>
                        <span
                          className="inline-flex items-center gap-1 text-xs text-slate-500"
                          title="Charging time out of all connectors, day and night (24h). A 2-connector charger busy on 1 connector all day shows 50%."
                        >
                          <HelpCircle size={13} /> Use % is across all connectors
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-[880px] w-full divide-y divide-slate-100 text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="px-5 py-3">Charger</th>
                              {!isCow && <th className="px-5 py-3">Hub</th>}
                              <th className="px-5 py-3 text-right">Money</th>
                              <th className="px-5 py-3 text-right">Energy</th>
                              <th className="px-5 py-3 text-right">Charges</th>
                              <th className="px-5 py-3 text-right">Use %</th>
                              <th className="px-5 py-3 text-right">Failed</th>
                              <th className="px-5 py-3 text-right">Rating</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {chargerRows.map((c) => (
                              <tr key={c.id} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900">{c.name || c.charger_id}</span>
                                    {c.van && (
                                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                                        Van
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-400">{c.charger_id}</p>
                                </td>
                                {!isCow && <td className="px-5 py-3 text-slate-600">{c.hub_name || '—'}</td>}
                                <td className="px-5 py-3 text-right font-semibold">{formatIndianMoney(c.money)}</td>
                                <td className="px-5 py-3 text-right">{c.kwh} kWh</td>
                                <td className="px-5 py-3 text-right">{c.charges}</td>
                                <td className="px-5 py-3 text-right">{formatNullable(c.use_percent, '%')}</td>
                                <td className="px-5 py-3 text-right text-amber-700">{c.starts?.failed ?? 0}</td>
                                <td className="px-5 py-3 text-right">{formatNullable(c.rating)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {!isCow && hubsData && (
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="border-b border-slate-100 px-5 py-4">
                          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                            <Layers size={15} /> Hubs ({hubsData.total ?? hubsData.items?.length ?? 0})
                          </h3>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="min-w-[820px] w-full divide-y divide-slate-100 text-left text-sm">
                            <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                              <tr>
                                <th className="px-5 py-3">Hub</th>
                                <th className="px-5 py-3 text-right">Chargers</th>
                                <th className="px-5 py-3 text-right">Money</th>
                                <th className="px-5 py-3 text-right">Energy</th>
                                <th className="px-5 py-3 text-right">Charges</th>
                                <th className="px-5 py-3 text-right">Use %</th>
                                <th className="px-5 py-3 text-right">Failed</th>
                                <th className="px-5 py-3 text-right">Rating</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {(hubsData.items || []).map((h) => (
                                <tr key={h.id} className="hover:bg-slate-50/70">
                                  <td className="px-5 py-3 font-semibold text-slate-900">{h.name}</td>
                                  <td className="px-5 py-3 text-right">{h.chargers}</td>
                                  <td className="px-5 py-3 text-right font-semibold">{formatIndianMoney(h.money)}</td>
                                  <td className="px-5 py-3 text-right">{h.kwh} kWh</td>
                                  <td className="px-5 py-3 text-right">{h.charges}</td>
                                  <td className="px-5 py-3 text-right">{formatNullable(h.use_percent, '%')}</td>
                                  <td className="px-5 py-3 text-right text-amber-700">{h.starts?.failed ?? 0}</td>
                                  <td className="px-5 py-3 text-right">{formatNullable(h.rating)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* BUSIEST HOURS TAB */}
                {activeTab === 'busiest' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      {!isCow && (
                        <select
                          value={busiestHubId}
                          onChange={(e) => setBusiestHubId(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                        >
                          <option value="">All hubs</option>
                          {hubsList.map((h) => (
                            <option key={h.id} value={h.id}>{h.hub_name || h.name}</option>
                          ))}
                        </select>
                      )}
                      {(isCow || !busiestHubId) && (
                        <select
                          value={busiestSite}
                          onChange={(e) => setBusiestSite(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                        >
                          {isCow ? (
                            <>
                              <option value="COW_FIXED">Van at a spot</option>
                              <option value="COW_ROAMING">Van booking</option>
                            </>
                          ) : (
                            <>
                              <option value="HUB">Hub</option>
                              <option value="">All places</option>
                            </>
                          )}
                        </select>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      {!busiestData?.busiest ? (
                        <p className="py-10 text-center text-sm text-slate-500">No charges in these dates.</p>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-slate-900">Weekly charging heatmap (IST)</h3>
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                              Busiest: {WEEKDAYS[(busiestData.busiest.weekday || 1) - 1]} {String(busiestData.busiest.hour).padStart(2, '0')}:00 · avg {busiestData.busiest.average_in_use} connectors
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <div className="min-w-[700px] space-y-1">
                              {WEEKDAYS.map((dayName, dayIdx) => {
                                const dayCells = (busiestData.cells || []).filter((c) => c.weekday === dayIdx + 1);
                                const maxAvg = Math.max(1, ...((busiestData.cells || []).map((c) => Number(c.average_in_use) || 0)));
                                return (
                                  <div key={dayName} className="flex items-center gap-1.5">
                                    <span className="w-9 text-xs font-semibold text-slate-500">{dayName}</span>
                                    <div
                                      className="grid flex-1 gap-1"
                                      style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
                                    >
                                      {Array.from({ length: 24 }, (_, hr) => {
                                        const cell = dayCells.find((c) => c.hour === hr);
                                        const val = Number(cell?.average_in_use || 0);
                                        const ratio = val / maxAvg;
                                        const bg =
                                          val === 0
                                            ? 'bg-slate-100'
                                            : ratio > 0.75
                                              ? 'bg-emerald-700 text-white'
                                              : ratio > 0.45
                                                ? 'bg-emerald-500 text-white'
                                                : ratio > 0.2
                                                  ? 'bg-emerald-300'
                                                  : 'bg-emerald-100';
                                        return (
                                          <div
                                            key={hr}
                                            title={`${dayName} ${String(hr).padStart(2, '0')}:00 — Avg in use: ${cell?.average_in_use ?? '0'} · Started: ${cell?.started ?? 0}`}
                                            className={`h-6 rounded text-[9px] flex items-center justify-center ${bg}`}
                                          >
                                            {hr}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* UPTIME TAB */}
                {activeTab === 'uptime' && uptimeData && (
                  <div className="space-y-4">
                    {uptimeData.recorded_from && (
                      <p className="text-xs text-slate-500">
                        Uptime recorded from: <strong>{formatIstDateTime(uptimeData.recorded_from)}</strong>
                      </p>
                    )}

                    {!isCow && uptimeData.overall && (
                      <div className="grid gap-4 sm:grid-cols-5">
                        <KpiBox label="Overall uptime" value={formatNullable(uptimeData.overall.uptime_percent, '%')} accent="emerald" />
                        <KpiBox label="Online hours" value={uptimeData.overall.online_hours} />
                        <KpiBox label="Offline hours" value={uptimeData.overall.offline_hours} accent="red" />
                        <KpiBox label="Not known hours" value={uptimeData.overall.not_known_hours} />
                        <KpiBox label="Faulted hours" value={uptimeData.overall.faulted_hours} accent="amber" />
                      </div>
                    )}

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <div className="border-b border-slate-100 px-5 py-4">
                        <h3 className="text-sm font-bold text-slate-900">
                          {isCow ? 'Van chargers uptime' : 'Hub chargers uptime'} ({uptimeRows.length})
                        </h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-[880px] w-full divide-y divide-slate-100 text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="px-5 py-3">Charger</th>
                              <th className="px-5 py-3 text-right">Uptime %</th>
                              <th className="px-5 py-3 text-right">Online hrs</th>
                              <th className="px-5 py-3 text-right">Offline hrs</th>
                              <th className="px-5 py-3 text-right">Not known hrs</th>
                              <th className="px-5 py-3 text-right">Outages</th>
                              <th className="px-5 py-3">Status / Longest outage</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {uptimeRows.map((row) => (
                              <tr key={row.id} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3">
                                  <p className="font-semibold text-slate-900">{row.name || row.charger_id}</p>
                                  <p className="text-xs text-slate-400">{row.hub_name || row.charger_id}</p>
                                </td>
                                <td className="px-5 py-3 text-right font-semibold">{formatNullable(row.uptime_percent, '%')}</td>
                                <td className="px-5 py-3 text-right text-emerald-700">{row.online_hours}</td>
                                <td className="px-5 py-3 text-right text-red-700">{row.offline_hours}</td>
                                <td className="px-5 py-3 text-right text-slate-500">{row.not_known_hours}</td>
                                <td className="px-5 py-3 text-right">{row.outages}</td>
                                <td className="px-5 py-3 text-xs">
                                  {row.offline_since && (
                                    <p className="font-semibold text-red-600">
                                      Offline since {formatIstDateTime(row.offline_since)}
                                    </p>
                                  )}
                                  {row.longest_outage && (
                                    <p className="text-slate-500">
                                      Longest: {row.longest_outage.hours}h{row.longest_outage.ongoing ? ' (ongoing)' : ''}
                                    </p>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* CUSTOMERS TAB */}
                {activeTab === 'customers' && customersData && (
                  <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <KpiBox
                        label="Signed up"
                        value={customersData.current?.signed_up ?? 0}
                        sub={`Prev: ${customersData.previous?.signed_up ?? 0}`}
                      />
                      <KpiBox
                        label="Active (charged)"
                        value={customersData.current?.active ?? 0}
                        sub={`New: ${customersData.current?.new ?? 0} · Returning: ${customersData.current?.returning ?? 0}`}
                        accent="emerald"
                      />
                      <KpiBox
                        label="Repeat customers"
                        value={customersData.current?.repeat ?? 0}
                        sub={`${formatNullable(customersData.current?.repeat_percent, '%')} · Avg ${formatNullable(customersData.current?.average_charges)} charges`}
                      />
                      <KpiBox
                        label="Right now: Owing / Blocked"
                        value={`${customersData.owing_now?.customers ?? 0} (${formatIndianMoney(customersData.owing_now?.amount)})`}
                        sub={`Blocked now: ${customersData.blocked_now ?? 0}`}
                        accent={Number(customersData.owing_now?.customers || 0) > 0 ? 'amber' : 'slate'}
                      />
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                      {[
                        ['Top customers by money', customersData.top_by_money || []],
                        ['Top customers by energy', customersData.top_by_kwh || []],
                      ].map(([title, list]) => (
                        <div key={title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="border-b border-slate-100 px-5 py-4">
                            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                          </div>
                          <table className="w-full divide-y divide-slate-100 text-left text-sm">
                            <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                              <tr>
                                <th className="px-4 py-2.5">#</th>
                                <th className="px-4 py-2.5">Customer</th>
                                <th className="px-4 py-2.5 text-right">Money</th>
                                <th className="px-4 py-2.5 text-right">Energy</th>
                                <th className="px-4 py-2.5 text-right">Charges</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {list.map((c) => (
                                <tr key={`${title}-${c.rank}`}>
                                  <td className="px-4 py-2.5 text-slate-500">{c.rank}</td>
                                  <td className="px-4 py-2.5 font-semibold text-slate-900">{c.name || 'Customer'}</td>
                                  <td className="px-4 py-2.5 text-right">{formatIndianMoney(c.money)}</td>
                                  <td className="px-4 py-2.5 text-right">{c.kwh} kWh</td>
                                  <td className="px-4 py-2.5 text-right">{c.charges}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* MONEY & GST TAB */}
                {activeTab === 'money' && moneyData && (
                  <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <KpiBox
                        label="Earned (incl. GST)"
                        value={formatIndianMoney(moneyData.earned?.total)}
                        sub={`Prev: ${formatIndianMoney(moneyData.earned_before?.total)}`}
                        accent="emerald"
                      />
                      <KpiBox
                        label="Top-ups"
                        value={formatIndianMoney(moneyData.top_ups?.amount)}
                        sub={`${moneyData.top_ups?.count ?? 0} top-ups (Prev: ${formatIndianMoney(moneyData.top_ups_before?.amount)})`}
                      />
                      <KpiBox
                        label="Wallets right now"
                        value={formatIndianMoney(moneyData.wallets_now?.in_wallets)}
                        sub={`Held: ${formatIndianMoney(moneyData.wallets_now?.held)} · Owing: ${formatIndianMoney(moneyData.wallets_now?.owing?.amount)}`}
                        accent="blue"
                      />
                      <KpiBox
                        label="Office credits / debits"
                        value={`+${formatIndianMoney(moneyData.office_given)}`}
                        sub={`Taken: ${formatIndianMoney(moneyData.office_taken)}`}
                      />
                    </div>

                    {moneyData.bills_without_invoice > 0 && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                        <ShieldAlert size={18} />
                        {moneyData.bills_without_invoice} bill(s) have no invoice yet.
                      </div>
                    )}

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                        <h3 className="text-sm font-bold text-slate-900">GST by month</h3>
                        <span className="text-xs text-slate-500">
                          GST invoiced: <strong>{formatIndianMoney(moneyData.gst_invoiced)}</strong> · Late extra GST:{' '}
                          <strong>{formatIndianMoney(moneyData.late_extra_gst)}</strong>
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-[820px] w-full divide-y divide-slate-100 text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="px-5 py-3">Month</th>
                              <th className="px-5 py-3 text-right">Invoices</th>
                              <th className="px-5 py-3 text-right">Invoice Total</th>
                              <th className="px-5 py-3 text-right">Invoice GST</th>
                              <th className="px-5 py-3 text-right">Debit Notes</th>
                              <th className="px-5 py-3 text-right">Debit Note GST</th>
                              <th className="px-5 py-3 text-right">Late Extra GST</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(moneyData.gst_by_month || []).map((m) => (
                              <tr key={m.month} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3 font-semibold text-slate-900">{m.month}</td>
                                <td className="px-5 py-3 text-right">{m.invoices}</td>
                                <td className="px-5 py-3 text-right font-semibold">{formatIndianMoney(m.total)}</td>
                                <td className="px-5 py-3 text-right">{formatIndianMoney(m.gst)}</td>
                                <td className="px-5 py-3 text-right">{m.debit_notes}</td>
                                <td className="px-5 py-3 text-right">{formatIndianMoney(m.debit_note_gst)}</td>
                                <td className="px-5 py-3 text-right">{formatIndianMoney(m.late_extra_gst)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
      </>
    )}
    </div>
  );

  if (embedded) return content;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar />
      <main className="flex-1 min-w-0">{content}</main>
    </div>
  );
}
