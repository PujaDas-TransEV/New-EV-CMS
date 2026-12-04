import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../Authentication/AuthContext';
import {
  COW_API,
  CowError,
  CowPageFrame,
  CowStatus,
  inputClass,
  responseItems,
  responseJson,
  secondaryButtonClass,
} from './CowShared';

export default function CowPairableChargers() {
  const { authenticatedRequest } = useAuth();
  const [chargers, setChargers] = useState([]);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadChargers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query.trim()) params.set('q', query.trim());
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/pairable-chargers?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load pairable chargers.');
      setChargers(responseItems(body));
      setNextCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load pairable chargers.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, cursor, query]);

  useEffect(() => {
    const timer = window.setTimeout(loadChargers, 250);
    return () => window.clearTimeout(timer);
  }, [loadChargers]);

  return (
    <CowPageFrame title="Pairable chargers" subtitle="Review chargers eligible to be paired into a Charger on Wheels unit." activeKey="chargers">
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-bold text-slate-900">Eligible chargers</h2><p className="mt-1 text-sm text-slate-500">Only chargers returned by the pairable-chargers endpoint can be selected for a unit.</p></div>
          <input value={query} onChange={(event) => { setQuery(event.target.value); setCursor(''); }} className={`${inputClass} sm:max-w-xs`} placeholder="Search chargers..." />
        </div>
        {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading pairable chargers…</div> : chargers.length === 0 ? (
          <div className="p-12 text-center"><h3 className="font-semibold text-slate-800">No pairable chargers found</h3><p className="mt-1 text-sm text-slate-500">Try another search or check charger deployment eligibility.</p></div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {chargers.map((charger) => (
              <article key={charger.id} className="rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-200 hover:shadow-sm">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-900">{charger.charger_name}</p><p className="mt-1 text-xs text-slate-500">{charger.charger_id}</p></div><CowStatus value={charger.status} /></div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Max power</p><p className="mt-1 font-semibold text-slate-800">{charger.max_power_kw} kW</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Deployment</p><p className="mt-1 font-semibold text-slate-800">{charger.deployment_mode}</p></div>
                </div>
                <p className="mt-3 truncate text-xs text-slate-500">OCPP identity: {charger.ocpp_identity}</p>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Connectors</p>
                  <div className="mt-2 flex flex-wrap gap-2">{(charger.connectors ?? []).map((connector) => <span key={connector.connector_number} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">#{connector.connector_number} · {connector.connector_type} · {connector.status}</span>)}</div>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3"><span className="text-xs text-slate-500">Showing {chargers.length} chargers</span>{nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Next page</button>}</div>
      </section>
    </CowPageFrame>
  );
}
