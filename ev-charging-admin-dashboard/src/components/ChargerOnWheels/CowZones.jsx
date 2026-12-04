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
  secondaryButtonClass,
} from './CowShared';

const emptyZone = {
  name: '',
  center_latitude: '',
  center_longitude: '',
  radius_km: '',
  state: '',
  gst_id: '',
};

export default function CowZones({ revenue = false }) {
  const { authenticatedRequest } = useAuth();
  const [zones, setZones] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyZone);
  const [versions, setVersions] = useState(null);
  const [details, setDetails] = useState(null);
  const [lookup, setLookup] = useState({ latitude: '', longitude: '' });
  const [lookupResult, setLookupResult] = useState(null);

  const loadZones = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query.trim()) params.set('q', query.trim());
      if (status !== 'all') params.append('status', status);
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/zones?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load service zones.');
      setZones(responseItems(body));
      setNextCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load service zones.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, cursor, query, status]);

  useEffect(() => {
    const timer = window.setTimeout(loadZones, 250);
    return () => window.clearTimeout(timer);
  }, [loadZones]);

  const openForm = (zone = null) => {
    setEditing(zone || {});
    setForm(zone ? {
      name: zone.name ?? '',
      center_latitude: String(zone.center_latitude ?? ''),
      center_longitude: String(zone.center_longitude ?? ''),
      radius_km: String(zone.radius_km ?? ''),
      state: zone.state ?? '',
      gst_id: zone.gst?.id ?? zone.gst_id ?? '',
    } : emptyZone);
    setError('');
  };

  const saveZone = async (event) => {
    event.preventDefault();
    const payload = {
      name: form.name.trim(),
      center_latitude: Number(form.center_latitude),
      center_longitude: Number(form.center_longitude),
      radius_km: Number(form.radius_km),
      state: form.state.trim(),
      gst_id: form.gst_id.trim(),
    };
    if (!payload.name || !payload.state || !payload.gst_id || !Number.isFinite(payload.center_latitude) || !Number.isFinite(payload.center_longitude) || !Number.isFinite(payload.radius_km)) {
      setError('Complete all zone fields with valid coordinates and radius.');
      return;
    }
    if (editing?.id) payload.expected_version = Number(editing.version);
    setSaving(true);
    setError('');
    try {
      const url = editing?.id ? `${COW_API}/zones/${encodeURIComponent(editing.id)}` : `${COW_API}/zones`;
      const response = await authenticatedRequest(url, {
        method: editing?.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await responseJson(response, 'Could not save service zone.');
      setEditing(null);
      await loadZones();
    } catch (requestError) {
      setError(requestError.message || 'Could not save service zone.');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (zone) => {
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zone.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_version: Number(zone.version),
          status: zone.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
        }),
      });
      await responseJson(response, 'Could not update zone status.');
      await loadZones();
    } catch (requestError) {
      setError(requestError.message || 'Could not update zone status.');
    }
  };

  const loadVersions = async (zone, cursor = '') => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zone.id)}/versions?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load zone version history.');
      setVersions((current) => ({
        zone,
        items: cursor && current?.zone.id === zone.id ? [...current.items, ...responseItems(body)] : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load zone version history.');
    }
  };

  const loadDetails = async (zone) => {
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zone.id)}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load zone details.');
      setDetails(body?.zone ?? body?.data?.zone ?? body?.data ?? body);
    } catch (requestError) {
      setError(requestError.message || 'Could not load zone details.');
    }
  };

  const runLookup = async (event) => {
    event.preventDefault();
    setError('');
    setLookupResult(null);
    const latitude = Number(lookup.latitude);
    const longitude = Number(lookup.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError('Enter valid latitude and longitude coordinates.');
      return;
    }
    try {
      const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) });
      const response = await authenticatedRequest(`${COW_API}/zone-lookup?${params}`, { method: 'GET' });
      setLookupResult(await responseJson(response, 'Could not check zone coverage.'));
    } catch (requestError) {
      setError(requestError.message || 'Could not check zone coverage.');
    }
  };

  return (
    <CowPageFrame
      title="Charger on Wheels"
      subtitle="Define service coverage and manage your mobile charging fleet."
      activeKey="zones"
      revenue={revenue}
      action={<button type="button" className={primaryButtonClass} onClick={() => openForm()}><span className="text-lg leading-none">+</span> Create zone</button>}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="font-bold text-slate-900">Coverage lookup</h2>
          <p className="mt-1 text-sm text-slate-500">Check whether a point is covered by an active service zone.</p>
        </div>
        <form onSubmit={runLookup} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs font-semibold text-slate-600">Latitude<input required type="number" step="any" value={lookup.latitude} onChange={(event) => setLookup({ ...lookup, latitude: event.target.value })} className={`${inputClass} mt-1`} placeholder="e.g. 19.0760" /></label>
          <label className="text-xs font-semibold text-slate-600">Longitude<input required type="number" step="any" value={lookup.longitude} onChange={(event) => setLookup({ ...lookup, longitude: event.target.value })} className={`${inputClass} mt-1`} placeholder="e.g. 72.8777" /></label>
          <button className={`${secondaryButtonClass} self-end`} type="submit">Check coverage</button>
        </form>
        {lookupResult && (
          <div className={`mt-4 rounded-xl p-4 text-sm ${lookupResult.covered ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
            <p className="font-bold">{lookupResult.covered ? 'Point is covered' : 'No active zone covers this point'}</p>
            {lookupResult.zone?.name && <p className="mt-1">Zone: {lookupResult.zone.name}</p>}
            {lookupResult.distance_km != null && <p className="mt-1">Distance from zone center: {lookupResult.distance_km} km</p>}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="font-bold text-slate-900">Service zones</h2><p className="mt-1 text-sm text-slate-500">Set location, operating radius, and tax profile for each service area.</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(event) => { setQuery(event.target.value); setCursor(''); }} className={inputClass} placeholder="Search zones..." />
            <select value={status} onChange={(event) => { setStatus(event.target.value); setCursor(''); }} className={inputClass}>
              <option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>
        {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading service zones…</div> : zones.length === 0 ? (
          <div className="p-12 text-center"><h3 className="font-semibold text-slate-800">No service zones found</h3><p className="mt-1 text-sm text-slate-500">Create a zone to define where CoW units can operate.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Zone</th><th className="px-5 py-3">Center / radius</th><th className="px-5 py-3">Tax profile</th><th className="px-5 py-3">Units</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {zones.map((zone) => (
                  <tr key={zone.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4"><p className="font-semibold text-slate-900">{zone.name}</p><p className="mt-1 text-xs text-slate-500">{zone.state}</p></td>
                    <td className="px-5 py-4 text-slate-600">{zone.center_latitude}, {zone.center_longitude}<p className="mt-1 text-xs text-slate-500">{zone.radius_km} km radius</p></td>
                    <td className="px-5 py-4 text-slate-600">{zone.gst?.name ?? 'GST profile'}<p className="mt-1 text-xs text-slate-500">{zone.gst?.state ?? ''}</p></td>
                    <td className="px-5 py-4 text-slate-700">{zone.unit_count ?? 0}</td>
                    <td className="px-5 py-4"><CowStatus value={zone.status} /></td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-2">
                      <button type="button" onClick={() => loadDetails(zone)} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Details</button>
                      <button type="button" onClick={() => openForm(zone)} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Edit</button>
                      <button type="button" onClick={() => loadVersions(zone)} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">History</button>
                      <button type="button" onClick={() => changeStatus(zone)} className="rounded-lg px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">{zone.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
          <span className="text-xs text-slate-500">Showing {zones.length} zones</span>
          {nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Next page</button>}
        </div>
      </section>

      {editing !== null && (
        <CowModal title={editing?.id ? 'Edit service zone' : 'Create service zone'} onClose={() => setEditing(null)}>
          <form onSubmit={saveZone} className="grid gap-4 sm:grid-cols-2">
            {[
              ['name', 'Zone name', 'text'],
              ['state', 'State', 'text'],
              ['center_latitude', 'Center latitude', 'number'],
              ['center_longitude', 'Center longitude', 'number'],
              ['radius_km', 'Radius (km)', 'number'],
              ['gst_id', 'GST profile ID', 'text'],
            ].map(([key, label, type]) => (
              <label key={key} className={`text-xs font-semibold text-slate-600 ${key === 'name' || key === 'gst_id' ? 'sm:col-span-2' : ''}`}>
                {label}<input required type={type} step={type === 'number' ? 'any' : undefined} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={`${inputClass} mt-1`} />
              </label>
            ))}
            <p className="text-xs leading-5 text-slate-500 sm:col-span-2">The GST profile ID is the UUID of an active CPO tax profile. Zone edits are version-checked.</p>
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : editing?.id ? 'Save changes' : 'Create zone'}</button></div>
          </form>
        </CowModal>
      )}

      {versions && (
        <CowModal title={`${versions.zone.name} — version history`} onClose={() => setVersions(null)} wide>
          <div className="space-y-3">
            {versions.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No version history available.</p> : versions.items.map((version) => (
              <article key={`${version.version}-${version.changed_at}`} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-slate-900">v{version.version} · {version.change?.replaceAll('_', ' ')}</strong><span className="text-xs text-slate-500">{formatCowDate(version.changed_at)}</span></div>
                <p className="mt-2 text-sm text-slate-600">{version.name} · {version.state} · {version.radius_km} km · {version.status}</p>
                {version.status_reason && <p className="mt-1 text-xs text-slate-500">{version.status_reason}</p>}
              </article>
            ))}
          </div>
          {versions.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadVersions(versions.zone, versions.nextCursor)}>Load older versions</button></div>}
        </CowModal>
      )}
      {details && (
        <CowModal title={`${details.name} — zone details`} onClose={() => setDetails(null)}>
          <div className="space-y-3 text-sm">
            <div><p className="text-xs font-semibold uppercase text-slate-500">Coverage</p><p className="mt-1 text-slate-800">{details.center_latitude}, {details.center_longitude} · {details.radius_km} km</p></div>
            <div><p className="text-xs font-semibold uppercase text-slate-500">State and tax profile</p><p className="mt-1 text-slate-800">{details.state} · {details.gst?.name ?? details.gst?.id ?? 'GST profile'}</p></div>
            <div className="flex items-center gap-2"><CowStatus value={details.status} /><span className="text-xs text-slate-500">Version {details.version} · {details.unit_count ?? 0} units</span></div>
            {details.status_reason && <p className="text-slate-600">{details.status_reason}</p>}
            <p className="text-xs text-slate-500">Created {formatCowDate(details.created_at)} · Updated {formatCowDate(details.updated_at)}</p>
          </div>
        </CowModal>
      )}
    </CowPageFrame>
  );
}
