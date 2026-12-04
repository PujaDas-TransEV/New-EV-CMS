import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../Authentication/AuthContext';
import {
  COW_API,
  CowError,
  CowModal,
  CowPageFrame,
  CowStatus,
  formatCowDate,
  inputClass,
  primaryButtonClass,
  responseItems,
  responseJson,
  responsePayload,
  secondaryButtonClass,
} from './CowShared';

const blankUnit = {
  code: '',
  vehicle_id: '',
  charger_id: '',
  battery_capacity_kwh: '',
};

export default function CowUnits() {
  const { authenticatedRequest } = useAuth();
  const [units, setUnits] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [chargers, setChargers] = useState([]);
  const [zones, setZones] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankUnit);
  const [assigning, setAssigning] = useState(null);
  const [assignment, setAssignment] = useState({ zone_id: '', operating_mode: 'FIXED' });
  const [history, setHistory] = useState(null);
  const [details, setDetails] = useState(null);

  const loadUnits = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query.trim()) params.set('q', query.trim());
      if (status !== 'all') params.set('status', status);
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/units?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load CoW units.');
      setUnits(responseItems(body));
      setNextCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load CoW units.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, cursor, query, status]);

  const loadOptions = useCallback(async () => {
    try {
      const [vehicleResponse, chargerResponse, zoneResponse] = await Promise.all([
        authenticatedRequest(`${COW_API}/vehicles?status=ACTIVE&limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/pairable-chargers?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/zones?status=ACTIVE&limit=100`, { method: 'GET' }),
      ]);
      const [vehicleBody, chargerBody, zoneBody] = await Promise.all([
        responseJson(vehicleResponse, 'Could not load active vehicles for unit configuration.'),
        responseJson(chargerResponse, 'Could not load pairable chargers for unit configuration.'),
        responseJson(zoneResponse, 'Could not load active zones for unit configuration.'),
      ]);
      setVehicles(responseItems(vehicleBody));
      setChargers(responseItems(chargerBody));
      setZones(responseItems(zoneBody));
    } catch (requestError) {
      setError(requestError.message || 'Could not load configuration options.');
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    const timer = window.setTimeout(loadUnits, 250);
    return () => window.clearTimeout(timer);
  }, [loadUnits]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const openForm = (unit = null) => {
    setEditing(unit || {});
    setForm(unit ? {
      code: unit.code ?? '',
      vehicle_id: unit.vehicle?.id ?? unit.vehicle_id ?? '',
      charger_id: unit.charger?.id ?? unit.charger_id ?? '',
      battery_capacity_kwh: String(unit.battery_capacity_kwh ?? ''),
    } : blankUnit);
    setError('');
  };

  const saveUnit = async (event) => {
    event.preventDefault();
    const payload = {
      code: form.code.trim(),
      vehicle_id: form.vehicle_id,
      charger_id: form.charger_id,
      battery_capacity_kwh: Number(form.battery_capacity_kwh),
    };
    if (!payload.code || !payload.vehicle_id || !payload.charger_id || !Number.isFinite(payload.battery_capacity_kwh) || payload.battery_capacity_kwh <= 0 || payload.battery_capacity_kwh > 2000) {
      setError('Enter a unit code, select an active vehicle and pairable charger, and provide battery capacity above 0 and at most 2000 kWh.');
      return;
    }
    if (editing?.id) payload.expected_version = Number(editing.version);
    setSaving(true);
    setError('');
    try {
      const response = await authenticatedRequest(
        editing?.id ? `${COW_API}/units/${encodeURIComponent(editing.id)}` : `${COW_API}/units`,
        {
          method: editing?.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      await responseJson(response, 'Could not save CoW unit.');
      setEditing(null);
      await loadUnits();
      await loadOptions();
    } catch (requestError) {
      setError(requestError.message || 'Could not save CoW unit.');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (unit) => {
    const newStatus = unit.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE';
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_version: Number(unit.version), status: newStatus }),
      });
      await responseJson(response, 'Could not update unit status.');
      await loadUnits();
    } catch (requestError) {
      setError(requestError.message || 'Could not update unit status.');
    }
  };

  const retireUnit = async (unit) => {
    if (!window.confirm(`Permanently retire unit ${unit.code}? This action cannot be undone.`)) return;
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}/retire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_version: Number(unit.version) }),
      });
      await responseJson(response, 'Could not retire CoW unit.');
      await loadUnits();
    } catch (requestError) {
      setError(requestError.message || 'Could not retire CoW unit.');
    }
  };

  const submitAssignment = async (event) => {
    event.preventDefault();
    if (!assigning || !assignment.zone_id) return;
    setSaving(true);
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(assigning.id)}/assign-zone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_version: Number(assigning.version),
          zone_id: assignment.zone_id,
          operating_mode: assignment.operating_mode,
        }),
      });
      await responseJson(response, 'Could not assign unit to zone.');
      setAssigning(null);
      await loadUnits();
    } catch (requestError) {
      setError(requestError.message || 'Could not assign unit to zone.');
    } finally {
      setSaving(false);
    }
  };

  const unassignZone = async (unit) => {
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}/unassign-zone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_version: Number(unit.version) }),
      });
      await responseJson(response, 'Could not unassign unit from zone.');
      await loadUnits();
    } catch (requestError) {
      setError(requestError.message || 'Could not unassign unit from zone.');
    }
  };

  const loadHistory = async (unit, cursor = '') => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}/history?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load unit history.');
      setHistory((current) => ({
        unit,
        items: cursor && current?.unit.id === unit.id ? [...current.items, ...responseItems(body)] : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load unit history.');
    }
  };

  const loadDetails = async (unit) => {
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}`, { method: 'GET' });
      setDetails(responsePayload(await responseJson(response, 'Could not load unit details.'), 'unit'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load unit details.');
    }
  };

  return (
    <CowPageFrame
      title="CoW units"
      subtitle="Pair a service vehicle with an eligible charger, assign coverage, and manage unit operations."
      activeKey="units"
      action={<button type="button" className={primaryButtonClass} onClick={() => openForm()}><span className="text-lg leading-none">+</span> Create unit</button>}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="font-bold text-slate-900">Mobile charging units</h2><p className="mt-1 text-sm text-slate-500">Each unit combines an active service vehicle and a pairable charger.</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(event) => { setQuery(event.target.value); setCursor(''); }} className={inputClass} placeholder="Search unit code..." />
            <select value={status} onChange={(event) => { setStatus(event.target.value); setCursor(''); }} className={inputClass}><option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="MAINTENANCE">Maintenance</option><option value="RETIRED">Retired</option></select>
          </div>
        </div>
        {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading CoW units…</div> : units.length === 0 ? (
          <div className="p-12 text-center"><h3 className="font-semibold text-slate-800">No CoW units found</h3><p className="mt-1 text-sm text-slate-500">Register a vehicle and pairable charger before creating a unit.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Unit</th><th className="px-5 py-3">Vehicle / charger</th><th className="px-5 py-3">Zone</th><th className="px-5 py-3">Battery / mode</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {units.map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4"><p className="font-semibold text-slate-900">{unit.code}</p><p className="mt-1 text-xs text-slate-500">v{unit.version}</p></td>
                    <td className="px-5 py-4"><p className="font-medium text-slate-800">{unit.vehicle?.registration_number ?? 'Vehicle'}</p><p className="mt-1 text-xs text-slate-500">{unit.charger?.charger_name ?? unit.charger?.charger_id}</p></td>
                    <td className="px-5 py-4 text-slate-600">{unit.zone?.name ?? 'Unassigned'}</td>
                    <td className="px-5 py-4 text-slate-600">{unit.battery_capacity_kwh} kWh<p className="mt-1 text-xs text-slate-500">{unit.operating_mode ?? '—'}</p></td>
                    <td className="px-5 py-4"><CowStatus value={unit.status} /></td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-1">
                      <button type="button" onClick={() => loadDetails(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Details</button>
                      <button type="button" onClick={() => loadHistory(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">History</button>
                      {unit.status !== 'RETIRED' && <>
                        <button type="button" onClick={() => openForm(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Edit</button>
                        <button type="button" onClick={() => unit.zone ? unassignZone(unit) : (setAssigning(unit), setAssignment({ zone_id: '', operating_mode: 'FIXED' }))} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">{unit.zone ? 'Unassign zone' : 'Assign zone'}</button>
                        <button type="button" onClick={() => updateStatus(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50">{unit.status === 'ACTIVE' ? 'Maintenance' : 'Activate'}</button>
                        <button type="button" onClick={() => retireUnit(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Retire</button>
                      </>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3"><span className="text-xs text-slate-500">Showing {units.length} units</span>{nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Next page</button>}</div>
      </section>

      {editing !== null && <CowModal title={editing?.id ? 'Update CoW unit' : 'Create CoW unit'} onClose={() => setEditing(null)}>
        <form onSubmit={saveUnit} className="grid gap-4">
          <label className="text-xs font-semibold text-slate-600">Unit code<input required value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} className={`${inputClass} mt-1`} /></label>
          <label className="text-xs font-semibold text-slate-600">Service vehicle<select required value={form.vehicle_id} onChange={(event) => setForm({ ...form, vehicle_id: event.target.value })} className={`${inputClass} mt-1`}><option value="">Select an active vehicle</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.registration_number} · {vehicle.make} {vehicle.model}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Pairable charger<select required value={form.charger_id} onChange={(event) => setForm({ ...form, charger_id: event.target.value })} className={`${inputClass} mt-1`}><option value="">Select a pairable charger</option>{chargers.map((charger) => <option key={charger.id} value={charger.id}>{charger.charger_name} · {charger.charger_id}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Battery capacity (kWh)<input required type="number" min="0.01" max="2000" step="any" value={form.battery_capacity_kwh} onChange={(event) => setForm({ ...form, battery_capacity_kwh: event.target.value })} className={`${inputClass} mt-1`} /></label>
          <p className="text-xs text-slate-500">Existing unit updates include its current version to prevent overwriting concurrent changes.</p>
          <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : editing?.id ? 'Save changes' : 'Create unit'}</button></div>
        </form>
      </CowModal>}

      {assigning && <CowModal title={`Assign ${assigning.code} to a zone`} onClose={() => setAssigning(null)}>
        <form onSubmit={submitAssignment} className="space-y-4">
          <label className="block text-xs font-semibold text-slate-600">Active zone<select required value={assignment.zone_id} onChange={(event) => setAssignment({ ...assignment, zone_id: event.target.value })} className={`${inputClass} mt-1`}><option value="">Select a zone</option>{zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name} · {zone.state}</option>)}</select></label>
          <label className="block text-xs font-semibold text-slate-600">Operating mode<select value={assignment.operating_mode} onChange={(event) => setAssignment({ ...assignment, operating_mode: event.target.value })} className={`${inputClass} mt-1`}><option value="FIXED">Fixed</option><option value="ROAMING">Roaming</option></select></label>
          <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setAssigning(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Assigning…' : 'Assign zone'}</button></div>
        </form>
      </CowModal>}

      {history && <CowModal title={`${history.unit.code} — change history`} onClose={() => setHistory(null)} wide>
        <div className="space-y-3">{history.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No unit history available.</p> : history.items.map((item) => <article key={`${item.version}-${item.changed_at}`} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-slate-900">v{item.version} · {item.change?.replaceAll('_', ' ')}</strong><span className="text-xs text-slate-500">{formatCowDate(item.changed_at)}</span></div><p className="mt-2 text-sm text-slate-600">{item.code} · {item.status} · {item.battery_capacity_kwh} kWh</p>{item.reason && <p className="mt-1 text-xs text-slate-500">{item.reason}</p>}</article>)}</div>
        {history.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadHistory(history.unit, history.nextCursor)}>Load older changes</button></div>}
      </CowModal>}

      {details && <CowModal title={`${details.code} — unit details`} onClose={() => setDetails(null)}>
        <div className="space-y-3 text-sm"><div><p className="text-xs font-semibold uppercase text-slate-500">Vehicle</p><p className="mt-1 text-slate-800">{details.vehicle?.registration_number} · {details.vehicle?.make} {details.vehicle?.model}</p></div><div><p className="text-xs font-semibold uppercase text-slate-500">Charger</p><p className="mt-1 text-slate-800">{details.charger?.charger_name} · {details.charger?.charger_id}</p></div><div><p className="text-xs font-semibold uppercase text-slate-500">Deployment</p><p className="mt-1 text-slate-800">{details.zone?.name ?? 'No zone assigned'} · {details.operating_mode ?? 'No operating mode'}</p></div><div className="flex items-center gap-2"><CowStatus value={details.status} /><span className="text-xs text-slate-500">Version {details.version}</span></div></div>
      </CowModal>}
    </CowPageFrame>
  );
}
