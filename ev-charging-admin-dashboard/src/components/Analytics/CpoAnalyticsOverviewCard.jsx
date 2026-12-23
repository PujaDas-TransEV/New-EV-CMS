import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  IndianRupee,
  RefreshCw,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '../Authentication/AuthContext';
import {
  ANALYTICS_API,
  DISPUTE_REASON_LABELS,
  formatChangePercent,
  formatIndianMoney,
  formatNullable,
  getAttentionRoute,
} from './analyticsUtils';

export default function CpoAnalyticsOverviewCard({ mode = 'cms' }) {
  const { authenticatedRequest } = useAuth();
  const [overview, setOverview] = useState(null);
  const [vans, setVans] = useState(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const requests = [authenticatedRequest(`${ANALYTICS_API}/overview`, { method: 'GET' })];
      if (mode === 'cow') {
        requests.push(authenticatedRequest(`${ANALYTICS_API}/vans`, { method: 'GET' }));
      }
      const [overviewRes, vansRes] = await Promise.all(requests);
      if (overviewRes.status === 403) {
        setForbidden(true);
        return;
      }
      if (overviewRes.ok) {
        const body = await overviewRes.json();
        setOverview(body?.data ?? body);
      }
      if (vansRes && vansRes.ok) {
        const vBody = await vansRes.json();
        setVans(vBody?.data ?? vBody);
      }
    } catch {
      // Non-blocking on main dashboard
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, mode]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (forbidden) return null;

  const cur = overview?.current;
  const chg = overview?.change_percent;
  const chargersState = mode === 'cow' ? overview?.van_chargers_now : overview?.chargers_now;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
            <BarChart3 size={20} />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {mode === 'cow' ? 'CoW Analytics Overview' : 'CPO Analytics Overview'}
            </h2>
            <p className="text-xs text-slate-500">
              {cur?.period ? `${cur.period.from} to ${cur.period.to} (IST)` : 'This month so far'}
              {overview?.previous?.period ? ` vs ${overview.previous.period.from} to ${overview.previous.period.to}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadSummary}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <Link
            to="/reports"
            state={{ fromCow: mode === 'cow', reportType: 'analytics' }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800"
          >
            See more
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {loading && !overview ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading analytics overview…</div>
      ) : !overview ? (
        <div className="py-8 text-center text-sm text-slate-500">Analytics overview unavailable right now.</div>
      ) : (
        <div className="mt-4 space-y-4">
          {mode === 'cow' && vans ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Truck size={13} className="text-emerald-600" /> Van bookings
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">{vans.bookings?.asked ?? 0}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Completed: {vans.bookings?.completed ?? 0} · Open: {vans.bookings?.open ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <IndianRupee size={13} className="text-emerald-600" /> Booking + Spot money
                </p>
                <p className="mt-1.5 text-xl font-bold text-slate-900">
                  {formatIndianMoney(vans.booking_money?.total)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Fixed spot: {formatIndianMoney(vans.spot_money?.total)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Zap size={13} className="text-violet-600" /> Van chargers now
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {chargersState?.online ?? 0} <span className="text-xs font-normal text-slate-500">online</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Offline: {chargersState?.offline ?? 0} · Not known: {chargersState?.not_known ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Users size={13} className="text-blue-600" /> Driver acceptance
                </p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {formatNullable(vans.bookings?.accepted_percent, '%')}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Avg arrival: {formatNullable(vans.trips?.average_arrival_minutes, ' min')}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <IndianRupee size={13} className="text-emerald-600" /> Money (incl. GST)
                </p>
                <p className="mt-1.5 text-xl font-bold text-slate-900">{formatIndianMoney(cur?.money?.total)}</p>
                <p className="mt-0.5 text-xs text-slate-500">vs prev: {formatChangePercent(chg?.money)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Zap size={13} className="text-amber-600" /> Energy & Charges
                </p>
                <p className="mt-1.5 text-xl font-bold text-slate-900">{formatNullable(cur?.kwh, ' kWh')}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {cur?.charges ?? 0} charges ({formatChangePercent(chg?.charges)})
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Users size={13} className="text-blue-600" /> Active Customers
                </p>
                <p className="mt-1.5 text-xl font-bold text-slate-900">{cur?.customers ?? 0}</p>
                <p className="mt-0.5 text-xs text-slate-500">vs prev: {formatChangePercent(chg?.customers)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-xs font-semibold text-slate-500">Chargers online now</p>
                <p className="mt-1.5 text-xl font-bold text-slate-900">
                  {chargersState?.online ?? 0} <span className="text-xs font-normal text-slate-500">/ {chargersState?.in_service ?? 0}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Offline: {chargersState?.offline ?? 0} · Not known: {chargersState?.not_known ?? 0}
                </p>
              </div>
            </div>
          )}

          {/* Needs attention summary */}
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Needs attention right now
              </span>
              {overview.charges_waiting_for_bill > 0 && (
                <span className="text-xs font-medium text-amber-700">
                  {overview.charges_waiting_for_bill} ended charge(s) waiting for bill
                </span>
              )}
            </div>
            {overview.needs_attention?.length ? (
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {overview.needs_attention.slice(0, 3).map((att) => {
                  const firstItem = att.items?.[0];
                  const route = getAttentionRoute(firstItem, mode);
                  return (
                    <div key={att.kind} className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-amber-900">
                          <AlertTriangle size={13} />
                          {att.title}
                        </span>
                        <span className="rounded-full bg-amber-200/80 px-2 py-0.5 font-bold text-amber-950">
                          {att.count}
                        </span>
                      </div>
                      <p className="mt-1 text-amber-800">{att.next_step}</p>
                      {firstItem && (
                        <p className="mt-1 truncate text-[11px] text-amber-700">
                          {att.kind === 'DISPUTE_WAITING'
                            ? DISPUTE_REASON_LABELS[firstItem.name] || firstItem.name
                            : firstItem.name}
                          {route && (
                            <Link to={route} className="ml-1.5 font-semibold underline">
                              Open
                            </Link>
                          )}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={14} /> All is well — no open items needing attention.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
