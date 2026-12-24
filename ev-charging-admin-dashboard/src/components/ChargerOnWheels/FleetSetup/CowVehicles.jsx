import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  cowFleetTabs,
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
} from '../CowShared';

const blankVehicle = {
  registration_number: '',
  make: '',
  model: '',
  insurance_valid_until: '',
  fitness_valid_until: '',
};

const getUtf8ByteLength = (value) => new TextEncoder().encode(value).length;

export default function CowVehicles({ revenue = false }) {
  const { authenticatedRequest } = useAuth();
  const [vehicles, setVehicles] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankVehicle);
  const [details, setDetails] = useState(null);
  const [statusChange, setStatusChange] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusError, setStatusError] = useState('');

  const loadVehicles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query.trim()) params.set('q', query.trim());
      if (status !== 'all') params.set('status', status);
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/vehicles?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load service vehicles.');
      setVehicles(responseItems(body));
      setNextCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load service vehicles.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, cursor, query, status]);

  useEffect(() => {
    const timer = window.setTimeout(loadVehicles, 250);
    return () => window.clearTimeout(timer);
  }, [loadVehicles]);

  const openForm = (vehicle = null) => {
    setEditing(vehicle || {});
    setForm(vehicle ? {
      registration_number: vehicle.registration_number ?? '',
      make: vehicle.make ?? '',
      model: vehicle.model ?? '',
      insurance_valid_until: vehicle.insurance_valid_until ?? '',
      fitness_valid_until: vehicle.fitness_valid_until ?? '',
    } : blankVehicle);
    setError('');
  };

  const saveVehicle = async (event) => {
    event.preventDefault();
    const payload = {
      registration_number: form.registration_number.trim(),
      make: form.make.trim(),
      model: form.model.trim(),
      insurance_valid_until: form.insurance_valid_until || null,
      fitness_valid_until: form.fitness_valid_until || null,
    };
    if (!payload.registration_number || !payload.make || !payload.model) {
      setError('Registration number, make, and model are required.');
      return;
    }
    if (editing?.id) payload.expected_version = Number(editing.version);
    setSaving(true);
    setError('');
    try {
      const response = await authenticatedRequest(
        editing?.id ? `${COW_API}/vehicles/${encodeURIComponent(editing.id)}` : `${COW_API}/vehicles`,
        {
          method: editing?.id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      await responseJson(response, 'Could not save service vehicle.');
      setEditing(null);
      await loadVehicles();
    } catch (requestError) {
      setError(requestError.message || 'Could not save service vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const openStatusChange = (vehicle) => {
    setStatusChange({
      vehicle,
      nextStatus: vehicle.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE',
    });
    setStatusReason('');
    setStatusError('');
  };

  const updateStatus = async (event) => {
    event.preventDefault();
    const reason = statusReason.trim();
    const reasonBytes = getUtf8ByteLength(reason);
    if (reasonBytes < 3 || reasonBytes > 1000) {
      setStatusError('Enter a reason between 3 and 1,000 bytes.');
      return;
    }

    setSaving(true);
    setStatusError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/vehicles/${encodeURIComponent(statusChange.vehicle.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_version: Number(statusChange.vehicle.version),
          status: statusChange.nextStatus,
          reason,
        }),
      });
      await responseJson(response, 'Could not update vehicle status.');
      setStatusChange(null);
      await loadVehicles();
    } catch (requestError) {
      setStatusError(requestError.message || 'Could not update vehicle status.');
    } finally {
      setSaving(false);
    }
  };

  const retireVehicle = async (vehicle) => {
    if (!window.confirm(`Permanently retire ${vehicle.registration_number}? This action cannot be undone.`)) return;
    setSaving(true);
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/vehicles/${encodeURIComponent(vehicle.id)}/retire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_version: Number(vehicle.version) }),
      });
      await responseJson(response, 'Could not retire vehicle.');
      await loadVehicles();
    } catch (requestError) {
      setError(requestError.message || 'Could not retire vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const loadDetails = async (vehicle) => {
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/vehicles/${encodeURIComponent(vehicle.id)}`, { method: 'GET' });
      setDetails(responsePayload(await responseJson(response, 'Could not load vehicle details.'), 'vehicle'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load vehicle details.');
    }
  };

  return (
    <CowPageFrame
      title="CoW service vehicles"
      subtitle="Register and manage the vans used to build Charger on Wheels units."
      activeKey="fleet"
      tabs={cowFleetTabs}
      revenue={revenue}
      action={<button type="button" className={primaryButtonClass} onClick={() => openForm()}><span className="text-lg leading-none">+</span> Register CoW vehicle</button>}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          ['Total vehicles', vehicles.length],
          ['Active', vehicles.filter((vehicle) => vehicle.status === 'ACTIVE').length],
          ['Maintenance', vehicles.filter((vehicle) => vehicle.status === 'MAINTENANCE').length],
        ].map(([label, count]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{loading ? '—' : count}</p></div>)}
      </div>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="font-bold text-slate-900">Registered CoW vehicles</h2><p className="mt-1 text-sm text-slate-500">Manage vehicle records, compliance dates, maintenance status, and linked units.</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(event) => { setQuery(event.target.value); setCursor(''); }} className={inputClass} placeholder="Search registration..." />
            <select value={status} onChange={(event) => { setStatus(event.target.value); setCursor(''); }} className={inputClass}><option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="MAINTENANCE">Maintenance</option><option value="RETIRED">Retired</option></select>
          </div>
        </div>
        {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading service fleet…</div> : vehicles.length === 0 ? (
          <div className="p-12 text-center"><h3 className="font-semibold text-slate-800">No CoW vehicles registered</h3><p className="mt-1 text-sm text-slate-500">Register a service van, then pair it with an eligible CoW charger to create a unit.</p><button type="button" className={`${primaryButtonClass} mt-4`} onClick={() => openForm()}>Register first CoW vehicle</button></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Vehicle</th><th className="px-5 py-3">Compliance</th><th className="px-5 py-3">Unit</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Updated</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((vehicle) => (
                  <tr key={vehicle.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4"><p className="font-semibold text-slate-900">{vehicle.registration_number}</p><p className="mt-1 text-xs text-slate-500">{vehicle.make} {vehicle.model}</p></td>
                    <td className="px-5 py-4 text-xs text-slate-600"><p>Insurance: {vehicle.insurance_valid_until ?? 'Not set'} {vehicle.insurance_expired && <span className="font-semibold text-red-600">· Expired</span>}</p><p className="mt-1">Fitness: {vehicle.fitness_valid_until ?? 'Not set'} {vehicle.fitness_expired && <span className="font-semibold text-red-600">· Expired</span>}</p></td>
                    <td className="px-5 py-4 text-slate-600">{vehicle.unit?.code ?? 'Unassigned'}</td>
                    <td className="px-5 py-4"><CowStatus value={vehicle.status} /></td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatCowDate(vehicle.updated_at)}</td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-1">
                      <button type="button" onClick={() => loadDetails(vehicle)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Details</button>
                      {vehicle.status !== 'RETIRED' && <>
                        <button type="button" onClick={() => openForm(vehicle)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Edit</button>
                        <button type="button" disabled={saving} onClick={() => openStatusChange(vehicle)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50">{vehicle.status === 'ACTIVE' ? 'Maintenance' : 'Activate'}</button>
                        <button type="button" disabled={saving} onClick={() => retireVehicle(vehicle)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Retire</button>
                      </>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3"><span className="text-xs text-slate-500">Showing {vehicles.length} vehicles</span>{nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Next page</button>}</div>
      </section>

      {editing !== null && <CowModal title={editing?.id ? 'Edit service vehicle' : 'Register service vehicle'} onClose={() => setEditing(null)}>
        <form onSubmit={saveVehicle} className="grid gap-4 sm:grid-cols-2">
          {[
            ['registration_number', 'Registration number', 'text'],
            ['make', 'Make', 'text'],
            ['model', 'Model', 'text'],
            ['insurance_valid_until', 'Insurance valid until', 'date'],
            ['fitness_valid_until', 'Fitness valid until', 'date'],
          ].map(([key, label, type]) => <label key={key} className={`text-xs font-semibold text-slate-600 ${key === 'registration_number' ? 'sm:col-span-2' : ''}`}>{label}<input required={type === 'text'} type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={`${inputClass} mt-1`} /></label>)}
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : editing?.id ? 'Save changes' : 'Register vehicle'}</button></div>
        </form>
      </CowModal>}

      {statusChange && <CowModal
        title={`${statusChange.nextStatus === 'MAINTENANCE' ? 'Set maintenance' : 'Activate'} — ${statusChange.vehicle.registration_number}`}
        onClose={() => !saving && setStatusChange(null)}
      >
        <form onSubmit={updateStatus} className="space-y-4">
          <CowError>{statusError}</CowError>
          <label className="block text-xs font-semibold text-slate-600">
            Reason
            <textarea
              required
              rows={4}
              maxLength={1000}
              value={statusReason}
              onChange={(event) => setStatusReason(event.target.value)}
              className={`${inputClass} mt-1`}
              placeholder={statusChange.nextStatus === 'MAINTENANCE'
                ? 'Describe why this vehicle is being sent for maintenance.'
                : 'Describe why this vehicle is being activated.'}
            />
            <span className="mt-1 block font-normal text-slate-500">
              Enter 3 to 1,000 bytes. {getUtf8ByteLength(statusReason.trim())}/1,000 bytes
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} disabled={saving} onClick={() => setStatusChange(null)}>Cancel</button>
            <button type="submit" className={primaryButtonClass} disabled={saving}>
              {saving ? 'Saving…' : statusChange.nextStatus === 'MAINTENANCE' ? 'Set maintenance' : 'Activate vehicle'}
            </button>
          </div>
        </form>
      </CowModal>}

      {details && <CowModal title="Vehicle details" onClose={() => setDetails(null)}>
        <div className="space-y-3 text-sm">
          <div><p className="text-xs font-semibold uppercase text-slate-500">Registration</p><p className="mt-1 font-semibold text-slate-900">{details.registration_number}</p></div>
          <div><p className="text-xs font-semibold uppercase text-slate-500">Vehicle</p><p className="mt-1 text-slate-700">{details.make} {details.model}</p></div>
          <div><p className="text-xs font-semibold uppercase text-slate-500">Compliance</p><p className="mt-1 text-slate-700">Insurance: {details.insurance_valid_until ?? 'Not set'} · Fitness: {details.fitness_valid_until ?? 'Not set'}</p></div>
          <div className="flex items-center gap-2"><CowStatus value={details.status} /><span className="text-xs text-slate-500">Version {details.version}</span></div>
          {details.status_reason && <p className="text-slate-600">{details.status_reason}</p>}
        </div>
      </CowModal>}
    </CowPageFrame>
  );
}
