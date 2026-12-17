import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, RefreshCw, Search, Truck, Zap } from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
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
  responseJson,
  responsePayload,
  secondaryButtonClass,
} from '../CowShared';

const blankPairForm = {
  code: '',
  vehicle_id: '',
  battery_capacity_kwh: '',
  reason: 'Initial pairing',
};

const getPairedItems = (body) => {
  const items = responseItems(body);
  if (items.length > 0) return items;
  if (Array.isArray(body?.chargers)) return body.chargers;
  if (Array.isArray(body?.data?.chargers)) return body.data.chargers;
  return [];
};

export default function CowPairableChargers({ initialView = 'pairable' }) {
  const { authenticatedRequest } = useAuth();
  const [activeView, setActiveView] = useState(initialView);

  // Pairable chargers state
  const [chargers, setChargers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [q, setQ] = useState('');
  const [includePaired, setIncludePaired] = useState(true);
  const [nextCursor, setNextCursor] = useState(null);

  // Paired chargers state
  const [pairedUnits, setPairedUnits] = useState([]);
  const [pairedLoading, setPairedLoading] = useState(false);
  const [pairedError, setPairedError] = useState('');
  const [pairedLoaded, setPairedLoaded] = useState(false);

  // Active vehicles for pairing modal
  const [vehicles, setVehicles] = useState([]);
  const [vehiclesLoading, setVehiclesLoading] = useState(false);
  const [pairingCharger, setPairingCharger] = useState(null);
  const [pairForm, setPairForm] = useState(blankPairForm);
  const [pairError, setPairError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setActiveView(initialView);
  }, [initialView]);

  const loadChargers = useCallback(async (cursor = '', append = false) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        limit: '25',
        include_paired: includePaired ? 'true' : 'false',
      });
      if (q.trim()) params.set('q', q.trim());
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/pairable-chargers?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load pairable chargers.');
      const items = responseItems(body);
      setChargers((current) => (append ? [...current, ...items] : items));
      setNextCursor(body?.next_cursor ?? null);
    } catch (requestError) {
      if (!append) setChargers([]);
      setError(requestError.message || 'Could not load pairable chargers.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, includePaired, q]);

  const loadPairedUnits = useCallback(async () => {
    setPairedLoading(true);
    setPairedError('');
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

        const next = body?.next_cursor ?? body?.data?.next_cursor ?? null;
        if (!next) break;
        if (visitedCursors.has(next)) {
          throw new Error('The paired chargers list returned a repeated cursor.');
        }
        visitedCursors.add(next);
        cursor = next;
      }
      setPairedUnits(items);
      setPairedLoaded(true);
    } catch (requestError) {
      setPairedUnits([]);
      setPairedError(requestError.message || 'Could not load paired chargers.');
    } finally {
      setPairedLoading(false);
    }
  }, [authenticatedRequest]);

  const loadVehicles = useCallback(async () => {
    setVehiclesLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100', status: 'ACTIVE', in_unit: 'false' });
      const response = await authenticatedRequest(`${COW_API}/vehicles?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load available vehicles.');
      setVehicles(responseItems(body));
    } catch {
      setVehicles([]);
    } finally {
      setVehiclesLoading(false);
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
    if (activeView === 'paired' && !pairedLoaded && !pairedLoading) {
      loadPairedUnits();
    }
  }, [activeView, pairedLoaded, pairedLoading, loadPairedUnits]);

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
      const createdCode = returnedUnit?.code ?? code;
      setPairingCharger(null);
      setPairForm(blankPairForm);
      setNotice(`CoW unit ${createdCode} created and paired with ${pairingCharger.charger_name || pairingCharger.charger_id}.`);
      await Promise.all([loadChargers(), loadVehicles(), loadPairedUnits()]);
    } catch (requestError) {
      setPairError(requestError.message || 'Could not create CoW unit from this charger.');
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = () => {
    if (activeView === 'paired') {
      loadPairedUnits();
    } else {
      loadChargers();
      loadVehicles();
    }
  };

  return (
    <CowPageFrame
      title="CoW chargers"
      subtitle="Browse chargers eligible for CoW pairing, create new CoW units, and inspect active charger-vehicle pairings."
      activeKey="chargers"
      tabs={cowFleetTabs}
      action={(
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={handleRefresh}
          disabled={activeView === 'paired' ? pairedLoading : loading}
        >
          <RefreshCw size={16} className={(activeView === 'paired' ? pairedLoading : loading) ? 'animate-spin' : ''} />
          Refresh
        </button>
      )}
    >
      {notice && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs font-semibold text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      {activeView === 'paired' && (
        <CowError onDismiss={() => setPairedError('')}>{pairedError}</CowError>
      )}

      {/* Segmented switcher between Pairable and Paired chargers */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveView('pairable')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeView === 'pairable'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap size={15} className={activeView === 'pairable' ? 'text-violet-600' : 'text-slate-400'} />
            Pairable chargers
          </button>
          <button
            type="button"
            onClick={() => setActiveView('paired')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeView === 'paired'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 size={15} className={activeView === 'paired' ? 'text-violet-600' : 'text-slate-400'} />
            Paired chargers
            {pairedLoaded && (
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-700">
                {pairedUnits.length}
              </span>
            )}
          </button>
        </div>

        {activeView === 'pairable' && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={includePaired}
                onChange={(e) => setIncludePaired(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              />
              Include already paired
            </label>
            <label className="relative min-w-[240px]">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Search charger name, ID, serial..."
                className={`${inputClass} pl-10`}
              />
            </label>
          </div>
        )}
      </div>

      {activeView === 'pairable' ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading pairable chargers…</div>
          ) : chargers.length === 0 ? (
            <div className="p-12 text-center">
              <Zap size={28} className="mx-auto text-slate-400" />
              <h3 className="mt-3 font-semibold text-slate-800">No pairable chargers found</h3>
              <p className="mt-1 text-sm text-slate-500">
                Only active chargers with usage scope CoW Only or Any that are not in a live unit are pairable.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[820px] w-full divide-y divide-slate-100 text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Charger</th>
                    <th className="px-5 py-3">Usage scope</th>
                    <th className="px-5 py-3">Max power</th>
                    <th className="px-5 py-3">Pairing status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chargers.map((charger) => {
                    const pairedUnit = charger.unit ?? null;
                    const isPaired = Boolean(charger.in_unit || pairedUnit);
                    const pairedUnitCode = pairedUnit?.code;
                    return (
                      <tr key={charger.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">{charger.charger_name || charger.charger_id}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            ID: {charger.charger_id} • OCPP: {charger.ocpp_identity || '—'} • SN: {charger.serial_number || '—'}
                          </p>
                        </td>
                        <td className="px-5 py-4"><CowStatus value={charger.usage_scope} /></td>
                        <td className="px-5 py-4 text-slate-700">{charger.max_power_kw ?? '—'} kW</td>
                        <td className="px-5 py-4">
                          {isPaired ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-800">
                              <Link2 size={12} />
                              {pairedUnitCode ? `Paired (${pairedUnitCode})` : 'Paired in unit'}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              Available to pair
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {isPaired ? (
                            <Link to="/charger-on-wheels/units" className={secondaryButtonClass}>
                              View in CoW Units
                            </Link>
                          ) : (
                            <button type="button" className={primaryButtonClass} onClick={() => openPairForm(charger)}>
                              <Link2 size={15} />
                              Pair into CoW unit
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

          {nextCursor && (
            <div className="border-t border-slate-100 p-4 text-center">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => loadChargers(nextCursor, true)}
                disabled={loading}
              >
                Load more chargers
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h2 className="font-bold text-slate-900">Charger and vehicle pairings</h2>
              <p className="mt-1 text-sm text-slate-500">All active charger-vehicle pairings across your CoW units.</p>
            </div>
            {!pairedLoading && !pairedError && (
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800">
                {pairedUnits.length} pairing{pairedUnits.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {pairedLoading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading paired chargers…</div>
          ) : pairedError ? (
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
                    const unit = item.unit ?? {};
                    const unitId = unit.id ?? item.unit_id ?? item.id;
                    const unitCode = unit.code ?? item.unit_code ?? item.code;
                    const operatingMode = unit.operating_mode ?? item.operating_mode;
                    const charger = item.charger ?? item;
                    const chargerName = charger?.charger_name ?? charger?.name ?? item.charger_name;
                    const chargerId = charger?.charger_id ?? charger?.ocpp_identity ?? item.charger_id ?? charger?.id;
                    const maxPower = charger?.max_power_kw ?? item.max_power_kw;
                    const vehicle = unit.vehicle ?? item.vehicle;
                    const vehicleRegistration =
                      vehicle?.registration_number ??
                      item.vehicle_registration_number ??
                      item.vehicle_number;
                    const vehicleId = vehicle?.id ?? item.vehicle_id;
                    const vehicleDescription = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ');
                    const zone = unit.zone ?? item.zone;
                    const zoneName = zone?.name ?? item.zone_name;
                    const status = unit.status ?? item.unit_status ?? item.status;
                    return (
                      <tr key={`${unitId ?? unitCode ?? 'unit'}-${chargerId ?? 'charger'}`} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">{unitCode || 'CoW unit'}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {operatingMode ? `${operatingMode} mode` : unitId || '—'}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="inline-flex items-center gap-2 font-semibold text-slate-900">
                            <Zap size={15} className="text-violet-600" />
                            {chargerName ?? 'Charger details unavailable'}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {chargerId || 'Charger ID unavailable'}
                            {maxPower != null ? ` • ${maxPower} kW` : ''}
                          </p>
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
      )}

      {pairingCharger && (
        <CowModal
          title="Pair charger into CoW unit"
          subtitle={`Charger: ${pairingCharger.charger_name || pairingCharger.charger_id}`}
          onClose={() => setPairingCharger(null)}
          footer={(
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className={secondaryButtonClass} onClick={() => setPairingCharger(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" form="cow-pair-charger-form" className={primaryButtonClass} disabled={saving || vehiclesLoading}>
                {saving ? 'Creating unit…' : 'Create CoW unit'}
              </button>
            </div>
          )}
        >
          <form id="cow-pair-charger-form" onSubmit={createUnit} className="space-y-4">
            <CowError onDismiss={() => setPairError('')}>{pairError}</CowError>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Unit code
                <input
                  required
                  value={pairForm.code}
                  onChange={(event) => setPairForm((c) => ({ ...c, code: event.target.value }))}
                  placeholder="COW-001"
                  className={`${inputClass} mt-1.5`}
                />
              </label>

              <label className="text-sm font-medium text-slate-700">
                Service vehicle
                <select
                  required
                  value={pairForm.vehicle_id}
                  onChange={(event) => setPairForm((c) => ({ ...c, vehicle_id: event.target.value }))}
                  className={`${inputClass} mt-1.5`}
                >
                  <option value="">{vehiclesLoading ? 'Loading vehicles…' : 'Select available vehicle'}</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.registration_number} ({vehicle.make} {vehicle.model})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium text-slate-700">
                Battery capacity (kWh)
                <input
                  required
                  type="number"
                  min="1"
                  max="2000"
                  step="any"
                  value={pairForm.battery_capacity_kwh}
                  onChange={(event) => setPairForm((c) => ({ ...c, battery_capacity_kwh: event.target.value }))}
                  placeholder="120"
                  className={`${inputClass} mt-1.5`}
                />
              </label>

              <label className="text-sm font-medium text-slate-700">
                Reason
                <input
                  required
                  minLength={3}
                  value={pairForm.reason}
                  onChange={(event) => setPairForm((c) => ({ ...c, reason: event.target.value }))}
                  placeholder="Initial pairing"
                  className={`${inputClass} mt-1.5`}
                />
              </label>
            </div>
          </form>
        </CowModal>
      )}
    </CowPageFrame>
  );
}
