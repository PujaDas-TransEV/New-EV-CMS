import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Battery,
  Clock,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Truck,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  CowError,
  CowPageFrame,
  cowFleetTabs,
  responseItems,
  secondaryButtonClass,
} from '../CowShared';

const VAN_STATES = {
  BOOKING_ACCEPTED: { label: 'Booking accepted', tone: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  ON_THE_WAY: { label: 'On the way', tone: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  AT_CUSTOMER: { label: 'At the customer', tone: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  CHARGING_AT_CUSTOMER: { label: 'Charging a customer', tone: 'bg-blue-100 text-blue-800 border-blue-200', dot: 'bg-blue-600' },
  PACKING_UP: { label: 'Packing up', tone: 'bg-indigo-100 text-indigo-800 border-indigo-200', dot: 'bg-indigo-500' },
  CHARGING_AT_SPOT: { label: 'Charging at its spot', tone: 'bg-blue-100 text-blue-800 border-blue-200', dot: 'bg-blue-600' },
  OFFER_WAITING: { label: 'Offer waiting', tone: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  IN_MAINTENANCE: { label: 'In maintenance', tone: 'bg-slate-200 text-slate-700 border-slate-300', dot: 'bg-slate-500' },
  INACTIVE: { label: 'Switched off', tone: 'bg-slate-200 text-slate-700 border-slate-300', dot: 'bg-slate-500' },
  NO_ZONE: { label: 'No Zone', tone: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  NO_DRIVER: { label: 'No Driver', tone: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  DRIVER_OFF_DUTY: { label: 'Driver off duty', tone: 'bg-slate-200 text-slate-700 border-slate-300', dot: 'bg-slate-500' },
  NOT_READY: { label: 'Not ready', tone: 'bg-rose-100 text-rose-800 border-rose-200', dot: 'bg-rose-500' },
  READY: { label: 'Ready', tone: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
};

export const NOT_READY_REASONS = {
  zone_not_active: { show: 'Its Zone is closed', fix: 'The office opens the Zone' },
  position_missing: { show: 'No location yet', fix: 'The Driver opens the app with location on, or the office types a reading on the van screen' },
  position_stale: { show: 'Location is too old', fix: 'The Driver opens the app with location on, or the office types a reading on the van screen' },
  outside_zone: { show: 'Outside its Zone', fix: 'The Driver brings the van back (FIXED vans only)' },
  battery_missing: { show: 'No battery reading in kWh', fix: 'The Driver or the office enters a new battery reading' },
  battery_stale: { show: 'Battery reading is over 30 minutes old', fix: 'The Driver or the office enters a new battery reading' },
  spare_below_floor: { show: 'Too little battery for a booking', fix: 'Charge the van. The limit is in the van booking settings' },
  connector_mismatch: { show: 'Its charger has no connector to offer', fix: 'The office checks the connectors on the charger' },
  unit_busy: { show: 'Busy with another charge', fix: 'Usually clears by itself. If it stays, look at the charges on its charger' },
  unit_not_active: { show: 'Unit is not active', fix: 'Activate the CoW unit' },
  no_driver_assigned: { show: 'No driver assigned', fix: 'Assign an active driver to the unit' },
  driver_not_on_shift: { show: 'Driver is not on duty', fix: 'Driver starts a shift in the app' },
  charger_offline: { show: 'Charger offline', fix: 'Offline for 5 minutes, or never connected. Comes back by itself when the charger reconnects' },
  charger_check_needed: { show: 'Waiting for the Driver to confirm the charger', fix: 'Offline, and the Driver has not confirmed the charger in time' },
  charger_not_working: { show: 'Driver says the charger does not work', fix: 'The Driver answered No in the Driver app' },
};

export const humanizeCode = (code) => {
  if (!code) return '—';
  return String(code)
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
};

const formatIstTime = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const formatAge = (seconds) => {
  if (seconds == null) return null;
  if (seconds < 60) return `${seconds}s ago`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
};

const formatCountdown = (iso, nowMs) => {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  const diff = Math.max(0, Math.floor((target - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

export default function CowVanBoard() {
  const { authenticatedRequest } = useAuth();
  const [board, setBoard] = useState(null);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [staleSince, setStaleSince] = useState('');

  // Filters
  const [selectedStates, setSelectedStates] = useState([]);
  const [specialFilter, setSpecialFilter] = useState(''); // '' | 'charger_offline' | 'low_battery'
  const [zoneId, setZoneId] = useState('');
  const [operatingMode, setOperatingMode] = useState('');
  const [q, setQ] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authenticatedRequest(`${COW_API}/zones?limit=100`, { method: 'GET' });
        if (res.ok && active) {
          const body = await res.json().catch(() => ({}));
          setZones(responseItems(body));
        }
      } catch {
        // optional lookup
      }
    })();
    return () => { active = false; };
  }, [authenticatedRequest]);

  const loadBoard = useCallback(async (isAuto = false) => {
    if (!isAuto) setLoading(true);
    setFilterError('');
    try {
      const params = new URLSearchParams();
      selectedStates.forEach((st) => {
        if (st) params.append('state', st);
      });
      if (zoneId) params.set('zone_id', zoneId);
      if (operatingMode) params.set('operating_mode', operatingMode);
      if (q.trim()) params.set('q', q.trim());

      const qs = params.toString();
      const res = await authenticatedRequest(`${COW_API}/van-board${qs ? `?${qs}` : ''}`, {
        method: 'GET',
      });

      if (res.status === 403) {
        setForbidden(true);
        setError("You don't have access to this. Ask your Owner.");
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (res.status === 400 && body?.error?.code === 'invalid_query') {
        setFilterError(body?.error?.message || 'Invalid filter selection.');
        return;
      }
      if (!res.ok) {
        throw new Error(body?.error?.message || body?.message || 'Failed to load van board.');
      }

      setForbidden(false);
      setError('');
      setStaleSince('');
      setBoard(body);
    } catch (err) {
      if (board) {
        setStaleSince(formatIstTime(board.as_of) || formatIstTime(new Date().toISOString()) || 'earlier');
      } else {
        setError(err.message || 'Could not load van board.');
      }
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, selectedStates, zoneId, operatingMode, q, board]);

  useEffect(() => {
    loadBoard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStates, zoneId, operatingMode, q]);

  // Auto-reload every reload_after_seconds, pausing when hidden
  useEffect(() => {
    if (forbidden) return undefined;
    const secs = Number(board?.reload_after_seconds) > 0 ? Number(board.reload_after_seconds) : 30;
    const interval = setInterval(() => {
      if (!document.hidden) {
        loadBoard(true);
      }
    }, secs * 1000);

    const onVis = () => {
      if (!document.hidden) {
        loadBoard(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [board?.reload_after_seconds, forbidden, loadBoard]);

  const counts = board?.counts || {};
  const stateCounts = counts.states || {};

  const rows = useMemo(() => {
    const items = Array.isArray(board?.items) ? board.items : Array.isArray(board?.vans) ? board.vans : [];
    if (specialFilter === 'charger_offline') {
      return items.filter((v) => v.charger?.connection_state === 'OFFLINE');
    }
    if (specialFilter === 'low_battery') {
      return items.filter((v) => v.battery?.low === true);
    }
    return items;
  }, [board, specialFilter]);

  const toggleStateChip = (st) => {
    setSpecialFilter('');
    setSelectedStates((prev) =>
      prev.includes(st) ? prev.filter((s) => s !== st) : [...prev, st]
    );
  };

  const summaryCards = [
    {
      key: 'all',
      label: 'All vans',
      value: counts.vans ?? 0,
      active: selectedStates.length === 0 && !specialFilter,
      onClick: () => { setSelectedStates([]); setSpecialFilter(''); },
      tone: 'border-slate-200 text-slate-900',
    },
    {
      key: 'READY',
      label: 'Ready',
      value: stateCounts.READY ?? 0,
      active: selectedStates.length === 1 && selectedStates[0] === 'READY',
      onClick: () => { setSpecialFilter(''); setSelectedStates(['READY']); },
      tone: 'border-emerald-200 text-emerald-800',
    },
    {
      key: 'NOT_READY',
      label: 'Not ready',
      value: stateCounts.NOT_READY ?? 0,
      active: selectedStates.length === 1 && selectedStates[0] === 'NOT_READY',
      onClick: () => { setSpecialFilter(''); setSelectedStates(['NOT_READY']); },
      tone: 'border-rose-200 text-rose-800',
    },
    {
      key: 'charger_offline',
      label: 'Charger offline',
      value: counts.charger_offline ?? 0,
      active: specialFilter === 'charger_offline',
      onClick: () => { setSelectedStates([]); setSpecialFilter((p) => (p === 'charger_offline' ? '' : 'charger_offline')); },
      tone: 'border-red-200 text-red-800',
    },
    {
      key: 'low_battery',
      label: 'Low battery',
      value: counts.low_battery ?? 0,
      active: specialFilter === 'low_battery',
      onClick: () => { setSelectedStates([]); setSpecialFilter((p) => (p === 'low_battery' ? '' : 'low_battery')); },
      tone: 'border-amber-200 text-amber-800',
    },
  ];

  const updatedText = staleSince
    ? `Not updated since ${staleSince}`
    : board?.as_of
      ? `Updated ${formatIstTime(board.as_of)}`
      : '';

  return (
    <CowPageFrame
      title="Van Board"
      subtitle="Live operational status of every Charger on Wheels van right now."
      activeKey="van-board"
      tabs={cowFleetTabs}
      action={(
        <div className="flex items-center gap-3">
          {updatedText && (
            <span className={`text-xs font-medium ${staleSince ? 'text-amber-700' : 'text-slate-500'}`}>
              {updatedText}
            </span>
          )}
          <button type="button" className={secondaryButtonClass} onClick={() => loadBoard(false)} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      )}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>

      {!forbidden && (
        <>
          {/* Summary cards (always reflect full fleet counts) */}
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {summaryCards.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={c.onClick}
                className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md ${
                  c.active ? 'ring-2 ring-emerald-600 border-emerald-500' : c.tone
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</p>
                <p className="mt-1.5 text-2xl font-black text-slate-900">{loading && !board ? '—' : c.value}</p>
              </button>
            ))}
          </div>

          {/* Filters */}
          <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search van code, registration number, or Driver…"
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="">All zones</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name}</option>
                ))}
              </select>
              <select
                value={operatingMode}
                onChange={(e) => setOperatingMode(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="">All modes</option>
                <option value="FIXED">FIXED</option>
                <option value="ROAMING">ROAMING</option>
              </select>
            </div>

            {/* Multi-state pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mr-1">States:</span>
              {Object.keys(VAN_STATES).map((st) => {
                const cnt = stateCounts[st] ?? 0;
                const active = selectedStates.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleStateChip(st)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-600 bg-emerald-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {VAN_STATES[st].label} ({cnt})
                  </button>
                );
              })}
              {(selectedStates.length > 0 || zoneId || operatingMode || q || specialFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStates([]);
                    setSpecialFilter('');
                    setZoneId('');
                    setOperatingMode('');
                    setQ('');
                  }}
                  className="ml-auto text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            {filterError && (
              <p className="text-xs font-medium text-red-600">{filterError}</p>
            )}
          </div>

          {/* Rows */}
          <div className="space-y-3">
            {loading && !board ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading van board…
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No vans match the current filters.
              </div>
            ) : (
              rows.map((van) => {
                const stMeta = VAN_STATES[van.state] || {
                  label: humanizeCode(van.state),
                  tone: 'bg-slate-100 text-slate-700 border-slate-200',
                  dot: 'bg-slate-400',
                };
                const reasonMeta = van.state === 'NOT_READY' && van.reason
                  ? (NOT_READY_REASONS[van.reason] || { show: 'Not ready', fix: '' })
                  : null;
                const offerCountdown = van.state === 'OFFER_WAITING' ? formatCountdown(van.offer_expires_at, nowMs) : null;
                const sinceStr = van.state_since ? formatIstTime(van.state_since) : null;

                return (
                  <div
                    key={van.unit_id || van.id || van.code}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-200"
                  >
                    <div className="grid gap-4 md:grid-cols-12 md:items-center">
                      {/* Van identity */}
                      <div className="md:col-span-3">
                        <div className="flex items-center gap-2">
                          <Link
                            to="/charger-on-wheels/units"
                            className="inline-flex items-center gap-1.5 text-base font-bold text-slate-900 hover:text-emerald-700"
                          >
                            <Truck size={16} className="text-emerald-700" />
                            {van.code || '—'}
                          </Link>
                          {van.operating_mode && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {van.operating_mode}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {van.registration_number || '—'} · {van.zone?.name || 'No zone'}
                        </p>
                      </div>

                      {/* State & links */}
                      <div className="md:col-span-3">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${stMeta.tone}`}>
                          <span className={`h-2 w-2 rounded-full ${stMeta.dot}`} />
                          {stMeta.label}
                        </span>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {sinceStr && <span>since {sinceStr}</span>}
                          {offerCountdown && (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <Clock size={12} /> {offerCountdown} left
                            </span>
                          )}
                          {van.booking?.id && (
                            <Link
                              to={`/charger-on-wheels/roaming-bookings?booking_id=${van.booking.id}`}
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              · booking
                            </Link>
                          )}
                          {van.charging_session_id && (
                            <Link
                              to="/charger-on-wheels/sessions"
                              className="font-semibold text-blue-700 hover:underline"
                            >
                              · charge
                            </Link>
                          )}
                        </div>
                        {(van.state === 'IN_MAINTENANCE' || van.state === 'INACTIVE') && van.status_reason && (
                          <p className="mt-1 text-xs text-slate-600">{van.status_reason}</p>
                        )}
                        {reasonMeta && (
                          <div className="mt-1 text-xs">
                            <p className="font-semibold text-rose-700">{reasonMeta.show}</p>
                            {reasonMeta.fix && <p className="text-slate-500">{reasonMeta.fix}</p>}
                          </div>
                        )}
                      </div>

                      {/* Driver */}
                      <div className="md:col-span-2">
                        {van.driver ? (
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-slate-900">{van.driver.name || 'Driver'}</p>
                              {van.driver.phone && (
                                <a
                                  href={`tel:${van.driver.phone}`}
                                  title={`Call ${van.driver.phone}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                >
                                  <Phone size={12} />
                                </a>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {van.driver.auto_end_at
                                ? `on duty till ${formatIstTime(van.driver.auto_end_at)}`
                                : '—'}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">No driver</p>
                        )}
                      </div>

                      {/* Battery & Position */}
                      <div className="md:col-span-2 space-y-1 text-xs">
                        <div className={`flex items-center gap-1.5 ${van.battery?.stale ? 'text-slate-400' : van.battery?.low ? 'font-bold text-red-600' : 'text-slate-700'}`}>
                          <Battery size={14} />
                          <span>
                            {van.battery?.percent != null ? `${van.battery.percent}%` : '—'}
                          </span>
                          {van.battery?.age_seconds != null && (
                            <span className="text-slate-400">· {formatAge(van.battery.age_seconds)}</span>
                          )}
                        </div>
                        <div className={`flex items-center gap-1.5 ${van.position?.stale ? 'text-slate-400' : 'text-slate-600'}`}>
                          <MapPin size={14} />
                          <span>
                            {van.position
                              ? (van.position.age_seconds != null ? formatAge(van.position.age_seconds) : 'Location ok')
                              : 'No location yet'}
                          </span>
                          {van.position?.inside_zone === false && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Outside its Zone
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Charger state (kept visible in every van state) */}
                      <div className="md:col-span-2 flex flex-col items-start md:items-end gap-1">
                        {van.charger?.connection_state === 'OFFLINE' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">
                            <WifiOff size={12} /> Charger offline
                          </span>
                        )}
                        {van.charger?.connection_state === 'UNKNOWN' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                            <AlertTriangle size={12} /> No word from charger yet
                          </span>
                        )}
                        {van.charger?.connection_state === 'ONLINE' && (
                          <span className="text-xs font-medium text-emerald-700">Charger online</span>
                        )}
                        {!van.charger?.connection_state && <span className="text-xs text-slate-400">—</span>}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </CowPageFrame>
  );
}
