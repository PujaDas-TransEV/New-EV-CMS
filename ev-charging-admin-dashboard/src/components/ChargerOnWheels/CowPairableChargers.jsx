import React, { useCallback, useEffect, useState } from 'react';
import { Link2, RefreshCw, Truck, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../Authentication/AuthContext';
import {
  COW_API,
  cowFleetTabs,
  CowError,
  CowModal,
  CowPageFrame,
  CowStatus,
  inputClass,
  primaryButtonClass,
  responseItems,
  responsePayload,
  responseJson,
  secondaryButtonClass,
} from './CowShared';

const blankPairForm = {
  code: '',
  vehicle_id: '',
  battery_capacity_kwh: '',
  reason: '',
};

const chargerKeys = (charger) => [charger?.id, charger?.charger_id]
  .filter(Boolean)
  .map(String);

const unitChargerKeys = (unit) => [
  unit?.charger?.id,
  unit?.charger_id,
  unit?.charger?.charger_id,
].filter(Boolean).map(String);

export default function CowPairableChargers() {
  const { authenticatedRequest } = useAuth();
  const [chargers, setChargers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [unitByChargerKey, setUnitByChargerKey] = useState(() => new Map());
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [vehicleError, setVehicleError] = useState('');
  const [unitsError, setUnitsError] = useState('');
  const [pairError, setPairError] = useState('');
  const [notice, setNotice] = useState('');
  const [pairingCharger, setPairingCharger] = useState(null);
  const [pairForm, setPairForm] = useState(blankPairForm);

  const loadChargers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query.trim()) params.set('q', query.trim());
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/pairable-chargers?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load pairable chargers.');
      setChargers(responseItems(body).filter(
        (charger) => charger.usage_scope?.toUpperCase() !== 'HUB_ONLY',
      ));
      setNextCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load pairable chargers.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, cursor, query]);

  const loadVehicles = useCallback(async () => {
    setVehiclesLoading(true);
    setVehicleError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/vehicles?status=ACTIVE&limit=100`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load active CoW vehicles.');
      setVehicles(responseItems(body).filter((vehicle) => vehicle.status === 'ACTIVE'));
    } catch (requestError) {
      setVehicleError(requestError.message || 'Could not load active CoW vehicles.');
    } finally {
      setVehiclesLoading(false);
    }
  }, [authenticatedRequest]);

  const loadUnitPairs = useCallback(async () => {
    setUnitsLoading(true);
    setUnitsError('');
    try {
      const units = [];
      let cursorValue = '';
      const visitedCursors = new Set();
      while (true) {
        const params = new URLSearchParams({ limit: '100' });
        if (cursorValue) params.set('cursor', cursorValue);
        const response = await authenticatedRequest(`${COW_API}/units?${params}`, { method: 'GET' });
        const body = await responseJson(response, 'Could not verify existing CoW charger pairings.');
        units.push(...responseItems(body));
        const nextCursor = body?.next_cursor ?? body?.data?.next_cursor ?? null;
        if (!nextCursor) break;
        if (visitedCursors.has(nextCursor)) throw new Error('The CoW unit list returned a repeated cursor.');
        visitedCursors.add(nextCursor);
        cursorValue = nextCursor;
      }

      const pairings = new Map();
      units.filter((unit) => String(unit.status ?? '').toUpperCase() !== 'RETIRED').forEach((unit) => {
        unitChargerKeys(unit).forEach((key) => pairings.set(key, unit));
      });
      setUnitByChargerKey(pairings);
    } catch (requestError) {
      setUnitsError(requestError.message || 'Could not verify existing CoW charger pairings.');
    } finally {
      setUnitsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    const timer = window.setTimeout(loadChargers, 250);
    return () => window.clearTimeout(timer);
  }, [loadChargers]);

  useEffect(() => {
    loadVehicles();
  }, [loadVehicles]);

  useEffect(() => {
    loadUnitPairs();
  }, [loadUnitPairs]);

  const openPairForm = (charger) => {
    setError('');
    setPairError('');
    setNotice('');
    setPairForm(blankPairForm);
    setPairingCharger(charger);
  };

  const createUnit = async (event) => {
    event.preventDefault();
    if (!pairingCharger) return;
    const code = pairForm.code.trim();
    const reason = pairForm.reason.trim();
    const batteryCapacity = Number(pairForm.battery_capacity_kwh);
    const reasonBytes = new TextEncoder().encode(reason).length;
    if (!code || !pairForm.vehicle_id || !Number.isFinite(batteryCapacity) || batteryCapacity <= 0 || batteryCapacity > 2000) {
      setPairError('Enter a unit code, select an active service vehicle, and provide battery capacity above 0 and at most 2000 kWh.');
      return;
    }
    if (reasonBytes < 3 || reasonBytes > 1000) {
      setPairError('Enter a reason between 3 and 1000 UTF-8 bytes.');
      return;
    }

    setSaving(true);
    setPairError('');
    setNotice('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_version: 1,
          code,
          vehicle_id: pairForm.vehicle_id,
          charger_id: pairingCharger.id,
          battery_capacity_kwh: batteryCapacity,
          reason,
        }),
      });
      const body = await responseJson(response, 'Could not create CoW unit from this charger.');
      const returnedUnit = responsePayload(body, 'unit');
      const selectedVehicle = vehicles.find((vehicle) => vehicle.id === pairForm.vehicle_id);
      const createdUnit = {
        ...returnedUnit,
        code: returnedUnit?.code ?? code,
        status: returnedUnit?.status ?? 'ACTIVE',
        vehicle: returnedUnit?.vehicle ?? selectedVehicle,
        charger: returnedUnit?.charger ?? pairingCharger,
      };
      setUnitByChargerKey((current) => {
        const next = new Map(current);
        chargerKeys(pairingCharger).forEach((key) => next.set(key, createdUnit));
        return next;
      });
      const createdCode = code;
      setPairingCharger(null);
      setPairForm(blankPairForm);
      setNotice(`CoW unit ${createdCode} created. Assign it to an active zone from the CoW units page.`);
      await Promise.all([loadChargers(), loadUnitPairs()]);
    } catch (requestError) {
      setPairError(requestError.message || 'Could not create CoW unit from this charger.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <CowPageFrame
      title="Pairable chargers"
      subtitle="Choose an eligible charger, pair it with an active service vehicle, and create a CoW unit."
      activeKey="chargers"
      tabs={cowFleetTabs}
      action={(
        <div className="flex items-center gap-2">
          <Link to="/add-charger" state={{ fromCow: true }} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700">
            <Zap size={16} /> Add charger
          </Link>
          <button type="button" className={secondaryButtonClass} onClick={() => { loadChargers(); loadVehicles(); loadUnitPairs(); }}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      )}
    >
      <CowError onDismiss={() => { setError(''); setVehicleError(''); setUnitsError(''); }}>{error || vehicleError || unitsError}</CowError>
      {notice && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span>{notice}</span><button type="button" className="font-bold" onClick={() => setNotice('')}>Dismiss</button></div>}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-cyan-100 bg-gradient-to-br from-white to-cyan-50 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-cyan-800"><Zap size={15} /> 1. Select charger</p>
          <p className="mt-2 text-sm text-slate-600">Only chargers eligible for CoW pairing are listed below.</p>
        </div>
        <div className="rounded-2xl border border-violet-100 bg-gradient-to-br from-white to-violet-50 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-violet-800"><Truck size={15} /> 2. Choose vehicle</p>
          <p className="mt-2 text-sm text-slate-600">Pair it with an active service vehicle and set unit details.</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-white to-emerald-50 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-800"><Link2 size={15} /> 3. Create and assign</p>
          <p className="mt-2 text-sm text-slate-600">Create the unit here, then assign it to an active zone.</p>
        </div>
      </div>
      {!vehiclesLoading && vehicles.length === 0 && !vehicleError && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No active service vehicles are available. Register or activate a vehicle in the CoW Vehicles tab before pairing a charger.</p>
      )}
      {unitsError && <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Existing charger pairings could not be verified, so pairing actions are disabled. Refresh or resolve this request error before continuing.</p>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Eligible chargers</h2>
            <p className="mt-1 text-sm text-slate-500">Pair a charger directly from its row to create a CoW unit.</p>
          </div>
          <input
            value={query}
            onChange={(event) => { setQuery(event.target.value); setCursor(''); }}
            className={`${inputClass} sm:max-w-xs`}
            placeholder="Search chargers..."
            aria-label="Search pairable chargers"
          />
        </div>
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading pairable chargers…</div>
        ) : chargers.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-semibold text-slate-800">No pairable chargers found</h3>
            <p className="mt-1 text-sm text-slate-500">Try another search or check charger deployment eligibility.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[900px] w-full divide-y divide-slate-100 text-left">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Charger</th>
                  <th className="px-5 py-3">Power / connectors</th>
                  <th className="px-5 py-3">Scope / deployment</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {chargers.map((charger) => {
                  const pairedUnit = chargerKeys(charger)
                    .map((key) => unitByChargerKey.get(key))
                    .find(Boolean);
                  return (
                  <tr key={charger.id} className="transition hover:bg-emerald-50/40">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{charger.charger_name || 'Unnamed charger'}</p>
                      <p className="mt-1 text-xs text-slate-500">Charger ID: {charger.charger_id || charger.id}</p>
                      <p className="mt-0.5 text-xs text-slate-500">OCPP: {charger.ocpp_identity || '—'}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">{charger.max_power_kw ?? '—'} kW</p>
                      <p className="mt-1 text-xs text-slate-500">{charger.connectors?.length ?? 0} connector{charger.connectors?.length === 1 ? '' : 's'}{charger.connectors?.length ? ` · ${charger.connectors.map((connector) => connector.connector_type).filter(Boolean).join(', ')}` : ''}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm font-semibold text-slate-800">{charger.usage_scope || '—'}</p>
                      <p className="mt-1 text-xs text-slate-500">Deployment: {charger.deployment_mode || '—'}</p>
                    </td>
                    <td className="px-5 py-4"><CowStatus value={charger.status} /></td>
                    <td className="px-5 py-4 text-right">
                      {pairedUnit ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-xs font-bold text-violet-800">
                            <Link2 size={14} /> Already paired
                          </span>
                          <span className="text-xs font-semibold text-slate-700">{pairedUnit.code || 'CoW unit'}</span>
                          {pairedUnit.vehicle?.registration_number && <span className="text-xs text-slate-500">Vehicle: {pairedUnit.vehicle.registration_number}</span>}
                        </div>
                      ) : unitsLoading ? (
                        <span className="text-xs font-semibold text-slate-500">Checking pair status…</span>
                      ) : unitsError ? (
                        <span className="text-xs font-semibold text-amber-700">Pairing status unavailable</span>
                      ) : (
                        <button
                          type="button"
                          disabled={vehiclesLoading || vehicles.length === 0}
                          title={vehicles.length === 0 && !vehiclesLoading ? 'Register an active service vehicle first' : undefined}
                          onClick={() => openPairForm(charger)}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Link2 size={15} /> Pair as CoW unit
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
          <span className="text-xs text-slate-500">Showing {chargers.length} chargers</span>
          {nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Next page</button>}
        </div>
      </section>

      {pairingCharger && (
        <CowModal title={`Pair ${pairingCharger.charger_name || pairingCharger.charger_id}`} onClose={() => !saving && setPairingCharger(null)}>
          <form onSubmit={createUnit} className="space-y-4">
            <CowError onDismiss={() => setPairError('')}>{pairError}</CowError>
            <div className="rounded-xl border border-cyan-100 bg-cyan-50 p-3">
              <p className="text-sm font-bold text-slate-900">{pairingCharger.charger_name || 'Charger'}</p>
              <p className="mt-1 text-xs text-slate-600">Charger ID: {pairingCharger.charger_id || pairingCharger.id} · {pairingCharger.max_power_kw ?? '—'} kW</p>
            </div>
            <label className="block text-xs font-semibold text-slate-600">
              Unit code *
              <input required value={pairForm.code} onChange={(event) => setPairForm({ ...pairForm, code: event.target.value })} className={`${inputClass} mt-1`} placeholder="e.g. COW-UNIT-001" />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Active service vehicle *
              <select required value={pairForm.vehicle_id} onChange={(event) => setPairForm({ ...pairForm, vehicle_id: event.target.value })} className={`${inputClass} mt-1`}>
                <option value="">Select a vehicle</option>
                {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.registration_number} · {vehicle.make} {vehicle.model}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Battery capacity (kWh) *
              <input required type="number" min="0.01" max="2000" step="any" value={pairForm.battery_capacity_kwh} onChange={(event) => setPairForm({ ...pairForm, battery_capacity_kwh: event.target.value })} className={`${inputClass} mt-1`} placeholder="e.g. 200" />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Reason for creating unit *
              <textarea required rows={3} value={pairForm.reason} onChange={(event) => setPairForm({ ...pairForm, reason: event.target.value })} className={`${inputClass} mt-1`} placeholder="Explain why this vehicle and charger are being paired." />
              <span className="mt-1 block font-normal text-slate-500">Required by the API (3–1000 UTF-8 bytes).</span>
            </label>
            <div className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
              After creating the unit, assign it to an active zone from the CoW units page.
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButtonClass} disabled={saving} onClick={() => setPairingCharger(null)}>Cancel</button>
              <button type="submit" className={primaryButtonClass} disabled={saving || vehicles.length === 0}>
                {saving ? 'Creating unit…' : 'Create CoW unit'}
              </button>
            </div>
          </form>
        </CowModal>
      )}
    </CowPageFrame>
  );
}
