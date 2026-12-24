import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import { COW_API } from '../CowShared';
import { humanizeCode } from '../FleetSetup/CowVanBoard';

const OUTCOMES = [
  { value: '', label: 'All outcomes' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'DECLINED', label: 'Declined' },
  { value: 'MISSED', label: 'Missed' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'WAITING', label: 'Waiting' },
];

const OUTCOME_BADGE = {
  ACCEPTED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  DECLINED: 'bg-amber-100 text-amber-800 border-amber-200',
  MISSED: 'bg-rose-100 text-rose-800 border-rose-200',
  WITHDRAWN: 'bg-slate-100 text-slate-700 border-slate-200',
  WAITING: 'bg-sky-100 text-sky-800 border-sky-200',
};

const END_REASON_LABELS = {
  CABLE_STOWED: 'Finished, cable stowed',
  STOW_TIMEOUT: 'Finished, but “cable stowed” was never tapped',
  DECLINED: 'Declined',
  OFFER_EXPIRED: 'No answer in time',
  OTHER_VAN_ACCEPTED: 'Another van accepted first',
  DRIVER_RELEASED: 'The Driver gave the booking back',
  DRIVER_OFF_SHIFT: "The Driver's shift ended",
  OFFICE_REASSIGNED: 'The office moved it to another van',
  OFFICE_CANCELLED: 'The office cancelled the booking',
  CUSTOMER_CANCELLED: 'The customer cancelled',
  NO_SHOW: "The customer didn't show up",
  CANNOT_CHARGE: "The car couldn't be charged",
};

const formatIstDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const addOneDayIsoDate = (yyyyMmDd) => {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
};

export default function CowDriverOffersPanel({ driverId }) {
  const { authenticatedRequest } = useAuth();
  const [outcome, setOutcome] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [cursorWindow, setCursorWindow] = useState(null); // { from, to } from first page when no dates picked
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const fetchOffers = useCallback(async (append = false, cursor = null) => {
    if (!driverId) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    setFilterError('');
    setNotFound(false);

    try {
      const params = new URLSearchParams({
        driver_id: driverId,
        limit: '25',
      });
      if (outcome) params.set('outcome', outcome);

      if (fromDate && toDate) {
        params.set('from', `${fromDate}T00:00:00+05:30`);
        params.set('to', `${addOneDayIsoDate(toDate)}T00:00:00+05:30`);
      } else if (append && cursorWindow?.from && cursorWindow?.to) {
        params.set('from', cursorWindow.from);
        params.set('to', cursorWindow.to);
      }

      if (append && cursor?.next_before && cursor?.next_before_id) {
        params.set('before', cursor.next_before);
        params.set('before_id', cursor.next_before_id);
      }

      const res = await authenticatedRequest(`${COW_API}/roaming/driver-offers?${params.toString()}`, {
        method: 'GET',
      });

      if (res.status === 403) {
        setForbidden(true);
        setError("You don't have access to this. Ask your Owner.");
        return;
      }
      if (res.status === 404) {
        setNotFound(true);
        return;
      }

      const body = await res.json().catch(() => ({}));
      if (res.status === 400 && body?.error?.code === 'invalid_query') {
        setFilterError(body?.error?.message || 'Invalid filter range.');
        return;
      }
      if (!res.ok) {
        throw new Error(body?.error?.message || body?.message || 'Could not load driver offers.');
      }

      const rows = Array.isArray(body?.items) ? body.items : [];
      if (append) {
        setItems((prev) => [...prev, ...rows]);
      } else {
        setItems(rows);
        setCursorWindow(body?.from && body?.to ? { from: body.from, to: body.to } : null);
      }
      setData(body);
    } catch (err) {
      setError(err.message || 'Could not load driver offers.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [authenticatedRequest, driverId, outcome, fromDate, toDate, cursorWindow]);

  useEffect(() => {
    setCursorWindow(null);
    fetchOffers(false, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverId, outcome, fromDate, toDate]);

  if (forbidden) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">This Driver isn&apos;t on your list.</p>
        <Link to="/charger-on-wheels/driver-board" className="mt-2 inline-block text-xs font-semibold text-emerald-700 hover:underline">
          ← Back to Driver board
        </Link>
      </div>
    );
  }

  const totals = data?.totals || {};
  const offersCount = Number(totals.offers ?? 0);
  const acceptedCount = Number(totals.accepted ?? 0);
  const acceptPct = offersCount > 0 ? `${Math.round((acceptedCount / offersCount) * 100)}%` : '—';

  return (
    <div className="space-y-4">
      {/* Totals */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Offers</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{offersCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-[11px] font-semibold uppercase text-emerald-700">Accepted</p>
          <p className="mt-1 text-lg font-bold text-emerald-900">
            {acceptedCount} <span className="text-xs font-medium">({acceptPct})</span>
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-[11px] font-semibold uppercase text-amber-700">Declined</p>
          <p className="mt-1 text-lg font-bold text-amber-900">{totals.declined ?? 0}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
          <p className="text-[11px] font-semibold uppercase text-rose-700">Missed</p>
          <p className="mt-1 text-lg font-bold text-rose-900">{totals.missed ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-100 p-3">
          <p className="text-[11px] font-semibold uppercase text-slate-600">Withdrawn</p>
          <p className="mt-1 text-lg font-bold text-slate-800">{totals.withdrawn ?? 0}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
          <p className="text-[11px] font-semibold uppercase text-sky-700">Waiting</p>
          <p className="mt-1 text-lg font-bold text-sky-900">{totals.waiting ?? 0}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <select
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium outline-none focus:border-emerald-500"
        >
          {OUTCOMES.map((o) => (
            <option key={o.value || 'all'} value={o.value}>{o.label}</option>
          ))}
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
          aria-label="From date"
        />
        <span className="text-xs text-slate-400">to</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
          aria-label="To date"
        />
        {(outcome || fromDate || toDate) && (
          <button
            type="button"
            onClick={() => { setOutcome(''); setFromDate(''); setToDate(''); }}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Clear
          </button>
        )}
        <button
          type="button"
          onClick={() => fetchOffers(false, null)}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {filterError && <p className="text-xs font-medium text-red-600">{filterError}</p>}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => fetchOffers(false, null)} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500">
          <Loader2 size={15} className="mr-2 animate-spin text-emerald-600" /> Loading driver offers…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          {outcome ? (
            <>
              <p>None with this answer.</p>
              <button
                type="button"
                onClick={() => setOutcome('')}
                className="mt-2 font-semibold text-emerald-700 hover:underline"
              >
                Clear outcome filter
              </button>
            </>
          ) : (
            <p>No booking offers in these dates.</p>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((row) => {
            const outcomeTone = OUTCOME_BADGE[row.outcome] || 'bg-slate-100 text-slate-700 border-slate-200';
            const endReasonLabel = row.end_reason
              ? (END_REASON_LABELS[row.end_reason] || humanizeCode(row.end_reason))
              : null;
            const givenByText = row.given_by === 'CUSTOMER'
              ? 'Picked by the customer'
              : row.given_by === 'OFFICE'
                ? 'Given by the office'
                : humanizeCode(row.given_by);

            return (
              <div key={row.offer_id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${outcomeTone}`}>
                        {humanizeCode(row.outcome)}
                      </span>
                      {endReasonLabel && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {endReasonLabel}
                        </span>
                      )}
                      <span className="text-slate-500">{givenByText}</span>
                    </div>
                    <p className="text-slate-700">
                      <strong>{row.customer?.name || 'Customer'}</strong>
                      {row.area ? ` · ${row.area}` : ''}
                      {row.zone?.name ? ` (${row.zone.name})` : ''}
                      {row.van?.name ? ` · Van ${row.van.name}` : ''}
                    </p>
                    <p className="text-slate-500">
                      Offered {formatIstDateTime(row.offered_at)}
                      {row.response_seconds != null ? ` · Answered in ${row.response_seconds} s` : ''}
                      {row.booking_close_reason ? ` · Booking: ${humanizeCode(row.booking_close_reason)}` : ''}
                    </p>
                    {row.outcome === 'DECLINED' && (
                      <p className="text-amber-800">
                        Reason: {row.decline_reason || 'No reason given'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {row.booking_id && (
                      <Link
                        to={`/charger-on-wheels/roaming-bookings?booking_id=${row.booking_id}`}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        Booking detail →
                      </Link>
                    )}
                    {row.customer?.id && (
                      <Link to="/customers" className="text-slate-600 hover:underline">
                        Customer detail →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {data?.has_more && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => fetchOffers(true, { next_before: data.next_before, next_before_id: data.next_before_id })}
                disabled={loadingMore}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {loadingMore ? 'Loading more…' : 'Load more'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
