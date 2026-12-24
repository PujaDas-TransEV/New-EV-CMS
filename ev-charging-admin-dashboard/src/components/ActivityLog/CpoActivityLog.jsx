import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  History,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import Sidebar from '../Sidebar/Sidebar';
import { useAuth } from '../Authentication/AuthContext';
import { humanizeCode } from '../ChargerOnWheels/FleetSetup/CowVanBoard';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';

const AREAS = [
  { value: 'HUBS_AND_CHARGERS', label: 'Hubs and chargers', vanOnly: false },
  { value: 'PRICES', label: 'Prices', vanOnly: false },
  { value: 'CUSTOMERS', label: 'Customers', vanOnly: false },
  { value: 'CHARGES', label: 'Charges', vanOnly: false },
  { value: 'VANS', label: 'Vans and Zones', vanOnly: true },
  { value: 'DRIVERS', label: 'Drivers', vanOnly: true },
  { value: 'VAN_BOOKINGS', label: 'Van bookings', vanOnly: true },
  { value: 'STAFF', label: 'Staff', vanOnly: false },
  { value: 'SUPPORT', label: 'Support', vanOnly: false },
  { value: 'SETTINGS', label: 'Settings', vanOnly: false },
  { value: 'REPORTS', label: 'Downloads', vanOnly: false },
  { value: 'SIGN_INS', label: 'Staff sign-ins', vanOnly: false },
  { value: 'PLATFORM', label: 'TransEV platform', vanOnly: false },
  { value: 'OTHER', label: 'Other', vanOnly: false },
];

const formatIstTime = (iso) => {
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

const getSubjectLink = (subject) => {
  if (!subject?.type || !subject?.id) return null;
  switch (subject.type) {
    case 'HUB':
      return { to: `/hub-details/${subject.id}`, label: 'Open hub ›' };
    case 'CHARGER':
      return { to: `/charger-details/${subject.id}`, label: 'Open charger ›' };
    case 'CUSTOMER':
      return { to: '/customers', label: 'Open customer ›' };
    case 'CUSTOMER_GROUP':
      return { to: `/customer-groups/${subject.id}`, label: 'Open group ›' };
    case 'GST_PROFILE':
      return { to: '/revenue/overview', label: 'Open GST profile ›' };
    case 'CHARGE':
      return { to: '/sessions', label: 'Open charge ›' };
    case 'VAN_BOOKING':
      return { to: `/charger-on-wheels/roaming-bookings?booking_id=${subject.id}`, label: 'Open booking ›' };
    case 'ZONE':
      return { to: '/charger-on-wheels/zones', label: 'Open zone ›' };
    case 'VAN':
      return { to: '/charger-on-wheels/units', label: 'Open van ›' };
    case 'VEHICLE':
      return { to: '/charger-on-wheels/vehicles', label: 'Open vehicle ›' };
    case 'DRIVER':
      return { to: `/charger-on-wheels?driver_id=${subject.id}`, label: 'Open driver ›' };
    case 'CUSTOMER_TICKET':
    case 'SUPPORT_TICKET':
      return { to: '/support-ticket', label: 'Open ticket ›' };
    case 'STAFF':
      return { to: '/user-access', label: 'Open staff ›' };
    default:
      return null;
  }
};

export default function CpoActivityLog({ embedded = false }) {
  const { authenticatedRequest } = useAuth();
  const [hasCow, setHasCow] = useState(false);
  const [staffList, setStaffList] = useState([]);

  // Filters
  const [selectedAreas, setSelectedAreas] = useState([]);
  const [staffId, setStaffId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // List state
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cowRes, staffRes] = await Promise.all([
          authenticatedRequest(`${API_BASE_URL}/api/v1/cpo/cow/access`, { method: 'GET' }),
          authenticatedRequest(`${API_BASE_URL}/api/v1/cpo/staff?limit=100`, { method: 'GET' }),
        ]);
        if (cowRes.ok && active) {
          const cowBody = await cowRes.json().catch(() => ({}));
          setHasCow(Boolean(cowBody?.enabled));
        }
        if (staffRes.ok && active) {
          const sBody = await staffRes.json().catch(() => ({}));
          const rows = Array.isArray(sBody?.items) ? sBody.items : Array.isArray(sBody?.staff) ? sBody.staff : [];
          setStaffList(rows);
        }
      } catch {
        // non-blocking lookups
      }
    })();
    return () => { active = false; };
  }, [authenticatedRequest]);

  const visibleAreas = useMemo(
    () => AREAS.filter((a) => hasCow || !a.vanOnly),
    [hasCow]
  );

  const loadLog = useCallback(async (append = false, cursor = null) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    setFilterError('');

    try {
      const params = new URLSearchParams({ limit: '25' });
      selectedAreas.forEach((a) => {
        if (a) params.append('area', a);
      });
      if (staffId) params.set('staff_id', staffId);
      if (fromDate) params.set('from', `${fromDate}T00:00:00+05:30`);
      if (toDate) params.set('to', `${toDate}T23:59:59+05:30`);
      if (append && cursor?.next_before && cursor?.next_before_id) {
        params.set('before', cursor.next_before);
        params.set('before_id', cursor.next_before_id);
      }

      const res = await authenticatedRequest(`${API_BASE_URL}/api/v1/cpo/activity-log?${params.toString()}`, {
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
        throw new Error(body?.error?.message || body?.message || 'Could not load activity log.');
      }

      const rows = Array.isArray(body?.items) ? body.items : [];
      if (append) {
        setItems((prev) => [...prev, ...rows]);
      } else {
        setItems(rows);
      }
      setData(body);
      setForbidden(false);
    } catch (err) {
      setError(err.message || 'Could not load activity log.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [authenticatedRequest, selectedAreas, staffId, fromDate, toDate]);

  useEffect(() => {
    loadLog(false, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAreas, staffId, fromDate, toDate]);

  const toggleArea = (area) => {
    setSelectedAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
  };

  const content = (
    <div className={embedded ? 'p-4 sm:p-6 max-w-6xl mx-auto space-y-5' : 'flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-5'}>
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <History size={20} />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Activity Log</h1>
              <p className="text-xs text-slate-500">
                Who did what, and when across your CPO portal (staff and TransEV platform actions).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadLog(false, null)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </header>

        {forbidden ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
            {error}
          </div>
        ) : (
          <>
            {/* Filters */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="grid gap-3 md:grid-cols-4">
                <select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="">All staff</option>
                  {staffList.map((s) => {
                    const uid = s.user?.id || s.user_id || s.id;
                    const name = s.user?.full_name || s.full_name || s.email || uid;
                    return (
                      <option key={uid} value={uid}>{name}</option>
                    );
                  })}
                </select>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  aria-label="From date"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  aria-label="To date"
                />
                {(selectedAreas.length > 0 || staffId || fromDate || toDate) && (
                  <button
                    type="button"
                    onClick={() => { setSelectedAreas([]); setStaffId(''); setFromDate(''); setToDate(''); }}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-slate-50"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Areas:</span>
                {visibleAreas.map((a) => {
                  const active = selectedAreas.includes(a.value);
                  return (
                    <button
                      key={a.value}
                      type="button"
                      onClick={() => toggleArea(a.value)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {a.label}
                    </button>
                  );
                })}
              </div>

              {!selectedAreas.includes('SIGN_INS') && (
                <p className="text-xs text-slate-500">
                  Staff sign-ins aren&apos;t shown here.{' '}
                  <button
                    type="button"
                    onClick={() => setSelectedAreas(['SIGN_INS'])}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    Show staff sign-ins
                  </button>
                </p>
              )}

              {filterError && <p className="text-xs font-medium text-red-600">{filterError}</p>}
            </div>

            {error && (
              <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <span>{error}</span>
                <button type="button" onClick={() => loadLog(false, null)} className="font-semibold underline">
                  Try again
                </button>
              </div>
            )}

            {/* Log rows */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {loading && items.length === 0 ? (
                <div className="flex items-center justify-center p-10 text-sm text-slate-500">
                  <Loader2 size={16} className="mr-2 animate-spin text-emerald-600" /> Loading activity log…
                </div>
              ) : items.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 space-y-1">
                  <p className="font-semibold text-slate-700">Nothing here for these filters.</p>
                  <p className="text-xs text-slate-400">
                    The log holds what staff and TransEV did. Actions customers and Drivers do for themselves aren&apos;t in it.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {items.map((row) => {
                    const subjectLink = getSubjectLink(row.subject);
                    const hasChanges = Array.isArray(row.changes) && row.changes.length > 0;
                    const isExpanded = expandedId === row.id;
                    const areaLabel = AREAS.find((a) => a.value === row.area)?.label || humanizeCode(row.area);

                    return (
                      <div key={row.id} className="px-5 py-4 hover:bg-slate-50/70">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-medium text-slate-600">{formatIstTime(row.at)}</span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {row.who?.type === 'PLATFORM' ? 'TransEV platform' : areaLabel}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-900">{row.text}</p>
                            {row.reason && (
                              <p className="text-xs text-slate-600">Reason: {row.reason}</p>
                            )}
                            {hasChanges && (
                              <div className="pt-1">
                                <button
                                  type="button"
                                  onClick={() => setExpandedId(isExpanded ? null : row.id)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                                >
                                  {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                  Details ({row.changes.length})
                                </button>
                                {isExpanded && (
                                  <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                                    {row.changes.map((c, idx) => (
                                      <div key={`${c.field}-${idx}`} className="text-slate-700">
                                        <span className="font-semibold">{c.label || c.field}:</span>{' '}
                                        {c.from == null ? `Changed to ${c.to}` : `${c.from} → ${c.to}`}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {subjectLink && (
                            <Link to={subjectLink.to} className="text-xs font-semibold text-emerald-700 hover:underline">
                              {subjectLink.label}
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {data?.has_more && (
                <div className="border-t border-slate-100 p-4 text-center">
                  <button
                    type="button"
                    onClick={() => loadLog(true, { next_before: data.next_before, next_before_id: data.next_before_id })}
                    disabled={loadingMore}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {loadingMore ? 'Loading more…' : 'Load more'}
                  </button>
                </div>
              )}
            </div>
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
