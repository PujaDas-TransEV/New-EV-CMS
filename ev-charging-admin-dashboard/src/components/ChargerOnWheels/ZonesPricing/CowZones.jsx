import React, { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  CPO_API,
  COW_API,
  cowConfigurationTabs,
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
} from '../CowShared';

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
  const [savingStatus, setSavingStatus] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyZone);
  const [statusChange, setStatusChange] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusError, setStatusError] = useState('');
  const [versions, setVersions] = useState(null);
  const [details, setDetails] = useState(null);
  const [lookup, setLookup] = useState({ latitude: '', longitude: '' });
  const [lookupResult, setLookupResult] = useState(null);
  const [gstProfiles, setGstProfiles] = useState([]);
  const [gstLoading, setGstLoading] = useState(false);
  const [gstError, setGstError] = useState('');
  const [gstDetails, setGstDetails] = useState(null);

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

  const loadGstProfiles = async () => {
    setGstLoading(true);
    setGstError('');
    setGstProfiles([]);
    try {
      const profiles = [];
      const seenCursors = new Set();
      let cursor = null;
      do {
        const params = new URLSearchParams({ limit: '100' });
        if (cursor) {
          params.set('before', cursor.before);
          params.set('before_id', cursor.beforeId);
        }
        const response = await authenticatedRequest(`${CPO_API}/gsts?${params}`, { method: 'GET' });
        const body = await responseJson(response, 'Could not load GST profiles.');
        if (!Array.isArray(body?.gsts)) throw new Error('The GST profile response has an invalid format.');
        profiles.push(...body.gsts);

        if (!body.has_more) {
          cursor = null;
          continue;
        }
        if (!body.next_before || !body.next_before_id) {
          throw new Error('The GST profile response is missing its next-page cursor.');
        }
        const nextCursor = { before: body.next_before, beforeId: body.next_before_id };
        const cursorKey = `${nextCursor.before}|${nextCursor.beforeId}`;
        if (seenCursors.has(cursorKey)) throw new Error('The GST profile response returned a repeated page cursor.');
        seenCursors.add(cursorKey);
        cursor = nextCursor;
      } while (cursor);

      setGstProfiles(profiles);
    } catch (requestError) {
      setGstError(requestError.message || 'Could not load GST profiles.');
    } finally {
      setGstLoading(false);
    }
  };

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
    void loadGstProfiles();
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
    if (!payload.name || !payload.state || !Number.isFinite(payload.center_latitude) || !Number.isFinite(payload.center_longitude) || !Number.isFinite(payload.radius_km)) {
      setError('Complete all zone fields with valid coordinates and radius.');
      return;
    }
    if (payload.center_latitude < -90 || payload.center_latitude > 90 || payload.center_longitude < -180 || payload.center_longitude > 180) {
      setError('Latitude must be between -90 and 90, and longitude between -180 and 180.');
      return;
    }
    if (payload.radius_km < 0.1 || payload.radius_km > 200) {
      setError('Zone radius must be between 0.1 and 200 km.');
      return;
    }
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(payload.gst_id)) {
      setError('Enter the GST profile ID as a valid UUID.');
      return;
    }
    const selectedProfile = gstProfiles.find((profile) => profile.id === payload.gst_id);
    if (!selectedProfile?.is_active || selectedProfile.state !== payload.state) {
      setError('Choose an active GST profile that matches the selected state.');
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

  const openStatusChange = (zone) => {
    setStatusChange({
      zone,
      nextStatus: zone.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
    });
    setStatusReason('');
    setStatusError('');
  };

  const changeStatus = async (event) => {
    event.preventDefault();
    if (!statusChange) return;
    const reason = statusReason.trim();
    const reasonBytes = new TextEncoder().encode(reason).length;
    if (reasonBytes < 3 || reasonBytes > 1000) {
      setStatusError('Enter a reason between 3 and 1000 UTF-8 bytes.');
      return;
    }

    setSavingStatus(true);
    setStatusError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(statusChange.zone.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_version: Number(statusChange.zone.version),
          status: statusChange.nextStatus,
          reason,
        }),
      });
      await responseJson(response, 'Could not update zone status.');
      setStatusChange(null);
      await loadZones();
    } catch (requestError) {
      setStatusError(requestError.message || 'Could not update zone status.');
    } finally {
      setSavingStatus(false);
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

  const gstStates = Array.from(new Set([
    ...gstProfiles.filter((profile) => profile.is_active).map((profile) => profile.state),
    ...(editing?.state ? [editing.state] : []),
  ].filter(Boolean))).sort((left, right) => left.localeCompare(right));
  const matchingGstProfiles = gstProfiles.filter(
    (profile) => profile.is_active && profile.state === form.state,
  );
  const selectedGstProfile = gstProfiles.find((profile) => profile.id === form.gst_id);

  return (
    <CowPageFrame
      title="Charger on Wheels"
      subtitle="Define service coverage and manage your mobile charging fleet."
      activeKey="zones"
      tabs={cowConfigurationTabs}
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
                      <button type="button" onClick={() => openStatusChange(zone)} className="rounded-lg px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">{zone.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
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
              ['center_latitude', 'Center latitude', 'number'],
              ['center_longitude', 'Center longitude', 'number'],
              ['radius_km', 'Radius (km)', 'number'],
            ].map(([key, label, type]) => (
              <label key={key} className={`text-xs font-semibold text-slate-600 ${key === 'name' ? 'sm:col-span-2' : ''}`}>
                {label}<input
                  required
                  type={type}
                  step={type === 'number' ? 'any' : undefined}
                  min={key === 'center_latitude' ? -90 : key === 'center_longitude' ? -180 : key === 'radius_km' ? 0.1 : undefined}
                  max={key === 'center_latitude' ? 90 : key === 'center_longitude' ? 180 : key === 'radius_km' ? 200 : undefined}
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  className={`${inputClass} mt-1`}
                />
              </label>
            ))}
            <label className="text-xs font-semibold text-slate-600">
              State
              <select
                required
                value={form.state}
                onChange={(event) => setForm({ ...form, state: event.target.value, gst_id: '' })}
                className={`${inputClass} mt-1`}
              >
                <option value="">Select a state</option>
                {gstStates.map((stateName) => <option key={stateName} value={stateName}>{stateName}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
              GST profile
              <div className="mt-1 flex gap-2">
                <select
                  required
                  value={form.gst_id}
                  disabled={gstLoading || !form.state || matchingGstProfiles.length === 0}
                  onChange={(event) => setForm({ ...form, gst_id: event.target.value })}
                  className={inputClass}
                >
                  <option value="">
                    {gstLoading ? 'Loading GST profiles…' : !form.state ? 'Select a state first' : matchingGstProfiles.length ? 'Select a GST profile' : 'No active profiles for this state'}
                  </option>
                  {matchingGstProfiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name} · CGST {profile.cgst_rate ?? '—'}% · SGST {profile.sgst_rate ?? '—'}% · IGST {profile.igst_rate ?? '—'}%
                    </option>
                  ))}
                  {selectedGstProfile && !matchingGstProfiles.some((profile) => profile.id === selectedGstProfile.id) && (
                    <option value={selectedGstProfile.id} disabled>
                      {selectedGstProfile.name} · unavailable for new assignments
                    </option>
                  )}
                </select>
                <button
                  type="button"
                  disabled={!selectedGstProfile}
                  onClick={() => setGstDetails(selectedGstProfile)}
                  aria-label="View selected GST profile details"
                  title="View GST profile details"
                  className={`${secondaryButtonClass} shrink-0 px-3`}
                >
                  <Eye size={16} />
                </button>
              </div>
              {gstError && (
                <span className="mt-2 flex items-center justify-between gap-3 text-xs font-normal text-red-600">
                  <span>{gstError}</span>
                  <button type="button" className="font-semibold underline" onClick={() => void loadGstProfiles()}>Retry</button>
                </span>
              )}
              {selectedGstProfile && (
                <span className="mt-2 block text-xs font-normal text-slate-500">
                  {selectedGstProfile.name}: CGST {selectedGstProfile.cgst_rate ?? '—'}% · SGST {selectedGstProfile.sgst_rate ?? '—'}% · IGST {selectedGstProfile.igst_rate ?? '—'}%
                </span>
              )}
            </label>
            {gstLoading && <p className="text-xs text-slate-500 sm:col-span-2">Loading CPO GST profiles…</p>}
            <p className="text-xs leading-5 text-slate-500 sm:col-span-2">Choose a state first. Only active GST profiles for that state can be assigned to this zone. Zone edits are version-checked.</p>
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : editing?.id ? 'Save changes' : 'Create zone'}</button></div>
          </form>
        </CowModal>
      )}
      {statusChange && (
        <CowModal
          title={`${statusChange.nextStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'} service zone`}
          onClose={() => { if (!savingStatus) setStatusChange(null); }}
        >
          <form onSubmit={changeStatus} className="space-y-5">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-amber-950">{statusChange.zone.name}</p>
              <p className="mt-1 text-sm text-amber-900">
                Changing this zone to {statusChange.nextStatus.toLowerCase()} requires a reason.
              </p>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Reason <span className="text-red-600">*</span>
              <textarea
                required
                minLength={3}
                maxLength={1000}
                rows={4}
                value={statusReason}
                onChange={(event) => setStatusReason(event.target.value)}
                className={`${inputClass} mt-2 min-h-28 resize-y`}
                placeholder="Explain why this zone's status is changing"
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">Required: 3–1000 UTF-8 bytes.</span>
            </label>
            <CowError>{statusError}</CowError>
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button type="button" className={secondaryButtonClass} disabled={savingStatus} onClick={() => setStatusChange(null)}>Cancel</button>
              <button
                type="submit"
                disabled={savingStatus}
                className={statusChange.nextStatus === 'INACTIVE'
                  ? 'inline-flex items-center justify-center rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60'
                  : primaryButtonClass}
              >
                {savingStatus ? 'Saving…' : `Confirm ${statusChange.nextStatus === 'INACTIVE' ? 'deactivation' : 'activation'}`}
              </button>
            </div>
          </form>
        </CowModal>
      )}
      {gstDetails && (
        <CowModal title={`${gstDetails.name} — GST profile`} onClose={() => setGstDetails(null)}>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase text-slate-500">Profile ID</dt><dd className="mt-1 break-all text-slate-800">{gstDetails.id}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">Name</dt><dd className="mt-1 text-slate-800">{gstDetails.name}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">State</dt><dd className="mt-1 text-slate-800">{gstDetails.state}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">CGST</dt><dd className="mt-1 text-slate-800">{gstDetails.cgst_rate ?? '—'}%</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">SGST</dt><dd className="mt-1 text-slate-800">{gstDetails.sgst_rate ?? '—'}%</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">IGST</dt><dd className="mt-1 text-slate-800">{gstDetails.igst_rate ?? '—'}%</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">Status</dt><dd className="mt-1 text-slate-800">{gstDetails.is_active ? 'Active' : 'Inactive'}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">Created</dt><dd className="mt-1 text-slate-800">{formatCowDate(gstDetails.created_at)}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-slate-500">Updated</dt><dd className="mt-1 text-slate-800">{formatCowDate(gstDetails.updated_at)}</dd></div>
          </dl>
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
