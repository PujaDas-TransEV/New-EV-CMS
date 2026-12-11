import React, { useCallback, useEffect, useState } from 'react';
import { Link2, RefreshCw, Truck, Zap } from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  cowFleetTabs,
  CowError,
  CowPageFrame,
  CowStatus,
  responseItems,
  responseJson,
  secondaryButtonClass,
} from '../CowShared';

const getPairedItems = (body) => {
  const items = responseItems(body);
  if (items.length > 0) return items;
  if (Array.isArray(body?.chargers)) return body.chargers;
  if (Array.isArray(body?.data?.chargers)) return body.data.chargers;
  return [];
};

export default function CowPairedChargers() {
  const { authenticatedRequest } = useAuth();
  const [pairedUnits, setPairedUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPairedUnits = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const items = [];
      let cursor = '';
      const visitedCursors = new Set();
      while (true) {
        const params = new URLSearchParams({ limit: '100' });
        if (cursor) params.set('cursor', cursor);
        const response = await authenticatedRequest(`${COW_API}/paired-chargers?${params}`, { method: 'GET' });
        const body = await responseJson(response, 'Could not load paired chargers.');
        items.push(...getPairedItems(body));

        const nextCursor = body?.next_cursor ?? body?.data?.next_cursor ?? null;
        if (!nextCursor) break;
        if (visitedCursors.has(nextCursor)) {
          throw new Error('The paired chargers list returned a repeated cursor.');
        }
        visitedCursors.add(nextCursor);
        cursor = nextCursor;
      }

      setPairedUnits(items);
    } catch (requestError) {
      setPairedUnits([]);
      setError(requestError.message || 'Could not load paired chargers.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadPairedUnits();
  }, [loadPairedUnits]);

  return (
    <CowPageFrame
      title="Paired chargers"
      subtitle="See which service vehicle is paired with each CoW charger."
      activeKey="paired-chargers"
      tabs={cowFleetTabs}
      action={(
        <button type="button" className={secondaryButtonClass} onClick={loadPairedUnits} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      )}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="font-bold text-slate-900">Charger and vehicle pairings</h2>
            <p className="mt-1 text-sm text-slate-500">All pairing records are loaded across the available pages.</p>
          </div>
          {!loading && !error && (
            <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800">
              {pairedUnits.length} pairing{pairedUnits.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading paired chargers…</div>
        ) : error ? (
          <div className="p-12 text-center text-sm text-red-700">Could not load pairing information. Use Refresh to try again.</div>
        ) : pairedUnits.length === 0 ? (
          <div className="p-12 text-center">
            <Link2 size={28} className="mx-auto text-slate-400" />
            <h3 className="mt-3 font-semibold text-slate-800">No paired chargers found</h3>
            <p className="mt-1 text-sm text-slate-500">Pair a charger with a service vehicle from the Pairable chargers tab.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[900px] w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">CoW unit</th>
                  <th className="px-5 py-3">Paired charger</th>
                  <th className="px-5 py-3">Service vehicle</th>
                  <th className="px-5 py-3">Service zone</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pairedUnits.map((item) => {
                  const unitId = item.unit?.id ?? item.unit_id ?? item.id;
                  const unitCode = item.unit?.code ?? item.unit_code ?? item.code;
                  const chargerName =
                    item.charger?.charger_name ??
                    item.charger?.name ??
                    item.charger_name ??
                    item.name;
                  const chargerId =
                    item.charger?.charger_id ??
                    item.charger_id ??
                    item.charger?.id ??
                    item.id;
                  const vehicleRegistration =
                    item.vehicle?.registration_number ??
                    item.vehicle_registration_number ??
                    item.vehicle_number;
                  const vehicleId = item.vehicle?.id ?? item.vehicle_id;
                  const vehicleDescription = [item.vehicle?.make, item.vehicle?.model]
                    .filter(Boolean)
                    .join(' ');
                  const zoneName = item.zone?.name ?? item.zone_name;
                  const status = item.unit?.status ?? item.unit_status ?? item.status;
                  return (
                    <tr key={`${unitId ?? unitCode ?? 'unit'}-${chargerId ?? 'charger'}`} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">{unitCode || 'CoW unit'}</p>
                        <p className="mt-1 text-xs text-slate-500">{unitId || '—'}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="inline-flex items-center gap-2 font-semibold text-slate-900">
                          <Zap size={15} className="text-violet-600" />
                          {chargerName ?? 'Charger details unavailable'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">{chargerId || 'Charger ID unavailable'}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="inline-flex items-center gap-2 font-semibold text-slate-900">
                          <Truck size={15} className="text-emerald-600" />
                          {vehicleRegistration ?? 'Vehicle details unavailable'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">{vehicleDescription || vehicleId || '—'}</p>
                      </td>
                      <td className="px-5 py-4 text-slate-700">{zoneName ?? 'Not assigned'}</td>
                      <td className="px-5 py-4"><CowStatus value={status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </CowPageFrame>
  );
}
