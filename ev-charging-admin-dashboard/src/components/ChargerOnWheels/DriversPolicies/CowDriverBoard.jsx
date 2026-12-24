import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  FileWarning,
  Phone,
  RefreshCw,
  Search,
  Truck,
  UsersRound,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  CowError,
  CowPageFrame,
  cowDriverTabs,
  responseItems,
  secondaryButtonClass,
} from '../CowShared';
import { humanizeCode, NOT_READY_REASONS } from '../FleetSetup/CowVanBoard';

const DRIVER_STATES = {
  ON_JOB: { label: 'On a booking', tone: 'bg-blue-100 text-blue-800 border-blue-200', dot: 'bg-blue-600' },
  CHARGING_AT_SPOT: { label: 'Charging at the spot', tone: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  OFFER_WAITING: { label: 'Offer waiting', tone: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  SUSPENDED: { label: 'Suspended', tone: 'bg-rose-100 text-rose-800 border-rose-200', dot: 'bg-rose-500' },
  OFF_DUTY: { label: 'Off duty', tone: 'bg-slate-200 text-slate-700 border-slate-300', dot: 'bg-slate-500' },
  ON_DUTY_NO_VAN: { label: 'On duty, no van', tone: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  FREE: { label: 'Free', tone: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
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

export default function CowDriverBoard() {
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
  const [docWarningsOnly, setDocWarningsOnly] = useState(false);
  const [zoneId, setZoneId] = useState('');
  const [onDuty, setOnDuty] = useState(''); // '' | 'true' | 'false'
  const [q, setQ] = useState('');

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
      if (onDuty === 'true' || onDuty === 'false') params.set('on_duty', onDuty);
      if (q.trim()) params.set('q', q.trim());

      const qs = params.toString();
      const res = await authenticatedRequest(`${COW_API}/driver-board${qs ? `?${qs}` : ''}`, {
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
        throw new Error(body?.error?.message || body?.message || 'Failed to load driver board.');
      }

      setForbidden(false);
      setError('');
      setStaleSince('');
      setBoard(body);
    } catch (err) {
      if (board) {
        setStaleSince(formatIstTime(board.as_of) || formatIstTime(new Date().toISOString()) || 'earlier');
      } else {
        setError(err.message || 'Could not load driver board.');
      }
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, selectedStates, zoneId, onDuty, q, board]);

  useEffect(() => {
    loadBoard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStates, zoneId, onDuty, q]);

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
    const items = Array.isArray(board?.items) ? board.items : Array.isArray(board?.drivers) ? board.drivers : [];
    if (docWarningsOnly) {
      return items.filter((d) => Array.isArray(d.document_warnings) && d.document_warnings.length > 0);
    }
    return items;
  }, [board, docWarningsOnly]);

  const toggleStateChip = (st) => {
    setDocWarningsOnly(false);
    setSelectedStates((prev) =>
      prev.includes(st) ? prev.filter((s) => s !== st) : [...prev, st]
    );
  };

  const summaryCards = [
    {
      key: 'all',
      label: 'All drivers',
      value: counts.drivers ?? 0,
      active: selectedStates.length === 0 && !docWarningsOnly && onDuty === '',
      onClick: () => { setSelectedStates([]); setDocWarningsOnly(false); setOnDuty(''); },
    },
    {
      key: 'on_duty',
      label: 'On duty',
      value: counts.on_duty ?? 0,
      active: onDuty === 'true' && selectedStates.length === 0 && !docWarningsOnly,
      onClick: () => { setSelectedStates([]); setDocWarningsOnly(false); setOnDuty((p) => (p === 'true' ? '' : 'true')); },
    },
    {
      key: 'FREE',
      label: 'Free',
      value: stateCounts.FREE ?? 0,
      active: selectedStates.length === 1 && selectedStates[0] === 'FREE',
      onClick: () => { setDocWarningsOnly(false); setOnDuty(''); setSelectedStates(['FREE']); },
    },
    {
      key: 'ON_JOB',
      label: 'On a booking',
      value: stateCounts.ON_JOB ?? 0,
      active: selectedStates.length === 1 && selectedStates[0] === 'ON_JOB',
      onClick: () => { setDocWarningsOnly(false); setOnDuty(''); setSelectedStates(['ON_JOB']); },
    },
    {
      key: 'doc_warnings',
      label: 'Document warnings',
      value: counts.with_document_warnings ?? 0,
      active: docWarningsOnly,
      onClick: () => { setSelectedStates([]); setDocWarningsOnly((p) => !p); },
    },
  ];

  const updatedText = staleSince
    ? `Not updated since ${staleSince}`
    : board?.as_of
      ? `Updated ${formatIstTime(board.as_of)}`
      : '';

  return (
    <CowPageFrame
      title="Driver Board"
      subtitle="Live shift status, assigned vans, and document expiry warnings for every CoW Driver."
      activeKey="driver-board"
      tabs={cowDriverTabs}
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
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {summaryCards.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={c.onClick}
                className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md ${
                  c.active ? 'border-emerald-500 ring-2 ring-emerald-600' : 'border-slate-200'
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</p>
                <p className="mt-1.5 text-2xl font-black text-slate-900">{loading && !board ? '—' : c.value}</p>
              </button>
            ))}
          </div>

          <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search Driver name, phone, or van code…"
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
                value={onDuty}
                onChange={(e) => setOnDuty(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="">Duty: All</option>
                <option value="true">On duty only</option>
                <option value="false">Off duty only</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">States:</span>
              {Object.keys(DRIVER_STATES).map((st) => {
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
                    {DRIVER_STATES[st].label} ({cnt})
                  </button>
                );
              })}
              {(selectedStates.length > 0 || zoneId || onDuty || q || docWarningsOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStates([]);
                    setDocWarningsOnly(false);
                    setZoneId('');
                    setOnDuty('');
                    setQ('');
                  }}
                  className="ml-auto text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            {filterError && <p className="text-xs font-medium text-red-600">{filterError}</p>}
          </div>

          <div className="space-y-3">
            {loading && !board ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading driver board…
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No drivers match the current filters.
              </div>
            ) : (
              rows.map((drv) => {
                const isFreeWithBadVan = drv.state === 'FREE' && drv.van && drv.van.state !== 'READY';
                const stMeta = isFreeWithBadVan
                  ? { label: 'Free', tone: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' }
                  : (DRIVER_STATES[drv.state] || {
                      label: humanizeCode(drv.state),
                      tone: 'bg-slate-100 text-slate-700 border-slate-200',
                      dot: 'bg-slate-400',
                    });

                const vanProblemLabel = isFreeWithBadVan
                  ? (drv.van.reason
                      ? (NOT_READY_REASONS[drv.van.reason]?.show || humanizeCode(drv.van.reason))
                      : humanizeCode(drv.van.state))
                  : null;

                const onJobShiftEnded = drv.state === 'ON_JOB' && drv.on_duty === false;
                const sinceStr = drv.state_since ? formatIstTime(drv.state_since) : null;
                const driverId = drv.driver_id || drv.id;

                return (
                  <div
                    key={driverId}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-200"
                  >
                    <div className="grid gap-4 md:grid-cols-12 md:items-center">
                      {/* Driver identity */}
                      <div className="md:col-span-3">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/charger-on-wheels?driver_id=${driverId}`}
                            className="inline-flex items-center gap-1.5 text-base font-bold text-slate-900 hover:text-emerald-700"
                          >
                            <UsersRound size={16} className="text-emerald-700" />
                            {drv.name || 'Driver'}
                          </Link>
                          {drv.phone && (
                            <a
                              href={`tel:${drv.phone}`}
                              title={`Call ${drv.phone}`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            >
                              <Phone size={12} />
                            </a>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {drv.auto_end_at ? `Shift ends ${formatIstTime(drv.auto_end_at)}` : (drv.on_duty ? 'On duty' : 'Off duty')}
                        </p>
                      </div>

                      {/* State */}
                      <div className="md:col-span-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${stMeta.tone}`}>
                            <span className={`h-2 w-2 rounded-full ${stMeta.dot}`} />
                            {stMeta.label}
                            {onJobShiftEnded && ' · shift ended'}
                          </span>
                          {sinceStr && <span className="text-xs text-slate-500">since {sinceStr}</span>}
                        </div>
                        {vanProblemLabel && (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                            <AlertTriangle size={12} /> van not ready: {vanProblemLabel}
                          </p>
                        )}
                        {drv.state === 'ON_DUTY_NO_VAN' && (
                          <Link
                            to="/charger-on-wheels/units"
                            className="mt-1 block text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            Assign a van →
                          </Link>
                        )}
                      </div>

                      {/* Van & Booking */}
                      <div className="md:col-span-2 text-xs">
                        {drv.van ? (
                          <div>
                            <Link
                              to="/charger-on-wheels/units"
                              className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-emerald-700"
                            >
                              <Truck size={13} /> {drv.van.code || 'Van'}
                            </Link>
                            <p className="text-slate-500">{drv.van.zone?.name || 'No zone'}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No van</span>
                        )}
                        {drv.booking?.id && (
                          <Link
                            to={`/charger-on-wheels/roaming-bookings?booking_id=${drv.booking.id}`}
                            className="mt-0.5 block font-semibold text-emerald-700 hover:underline"
                          >
                            Open booking →
                          </Link>
                        )}
                      </div>

                      {/* Document warnings & Offers link */}
                      <div className="md:col-span-3 flex flex-col items-start md:items-end gap-1.5">
                        {Array.isArray(drv.document_warnings) && drv.document_warnings.map((w) => {
                          const isExpired = w.expiry_status === 'EXPIRED';
                          const days = Math.abs(Number(w.days_left || 0));
                          const msg = isExpired
                            ? `${w.label} expired ${days} day${days === 1 ? '' : 's'} ago`
                            : Number(w.days_left) === 0
                              ? `${w.label} expires today`
                              : `${w.label} expires in ${days} day${days === 1 ? '' : 's'}`;
                          return (
                            <Link
                              key={w.id || w.label}
                              to={`/charger-on-wheels?driver_id=${driverId}`}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                isExpired ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              <FileWarning size={12} /> {msg}
                            </Link>
                          );
                        })}
                        <Link
                          to={`/charger-on-wheels?driver_id=${driverId}&tab=offers`}
                          className="text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          View offers →
                        </Link>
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
