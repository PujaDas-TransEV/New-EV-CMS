import React, { useCallback, useEffect, useState } from 'react';
import { BatteryCharging, Clock3, Loader2, MapPin, Truck, UserRound, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  cowUnitTabs,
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

const blankUnit = {
  code: '',
  vehicle_id: '',
  charger_id: '',
  battery_capacity_kwh: '',
  reason: '',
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
  const [statusChange, setStatusChange] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusError, setStatusError] = useState('');
  const [assigning, setAssigning] = useState(null);
  const [assignment, setAssignment] = useState({ zone_id: '', operating_mode: 'FIXED' });
  const [history, setHistory] = useState(null);
  const [details, setDetails] = useState(null);
  const [currentDriverAssignment, setCurrentDriverAssignment] = useState(null);
  const [assignDriverOpen, setAssignDriverOpen] = useState(false);
  const [unassignDriverOpen, setUnassignDriverOpen] = useState(false);
  const [unassignReason, setUnassignReason] = useState('');
  const [availableDrivers, setAvailableDrivers] = useState([]);
  const [driverCursor, setDriverCursor] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [assignmentNote, setAssignmentNote] = useState('');
  const [driversLoading, setDriversLoading] = useState(false);
  const [driverHistory, setDriverHistory] = useState(null);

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
      setChargers(responseItems(chargerBody).filter(
        (charger) => charger.usage_scope?.toUpperCase() !== 'HUB_ONLY',
      ));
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
      reason: '',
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
    if (editing?.id) {
      payload.expected_version = Number(editing.version);
    } else {
      const reason = form.reason.trim();
      const reasonBytes = new TextEncoder().encode(reason).length;
      if (reasonBytes < 3 || reasonBytes > 1000) {
        setError('Enter a reason between 3 and 1000 UTF-8 bytes to create the unit.');
        return;
      }
      payload.expected_version = 1;
      payload.reason = reason;
    }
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

  const openStatusChange = (unit) => {
    setStatusChange({ unit, nextStatus: unit.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE' });
    setStatusReason('');
    setStatusError('');
  };

  const updateStatus = async (event) => {
    event.preventDefault();
    if (!statusChange) return;
    const reason = statusReason.trim();
    const reasonBytes = new TextEncoder().encode(reason).length;
    if (reasonBytes < 3 || reasonBytes > 1000) {
      setStatusError('Enter a reason between 3 and 1000 UTF-8 bytes.');
      return;
    }

    setSaving(true);
    setStatusError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(statusChange.unit.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expected_version: Number(statusChange.unit.version),
          status: statusChange.nextStatus,
          reason,
        }),
      });
      await responseJson(response, 'Could not update unit status.');
      setStatusChange(null);
      await loadUnits();
    } catch (requestError) {
      setStatusError(requestError.message || 'Could not update unit status.');
    } finally {
      setSaving(false);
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
      const [unitResponse, driverResponse] = await Promise.all([
        authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/units/${encodeURIComponent(unit.id)}/driver`, { method: 'GET' }),
      ]);
      const unitBody = await responseJson(unitResponse, 'Could not load unit details.');
      const driverBody = await responseJson(driverResponse, 'Could not load the current unit driver.');
      const driverView = driverBody?.driver_assignment ?? driverBody?.data?.driver_assignment ?? driverBody?.data ?? driverBody;
      setDetails(responsePayload(unitBody, 'unit'));
      setCurrentDriverAssignment(driverView?.assignment ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load unit details.');
    }
  };

  const loadAvailableDrivers = async (cursor = null, append = false) => {
    setDriversLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ status: 'ACTIVE', limit: '100' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/drivers?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load active drivers.');
      const items = responseItems(body);
      setAvailableDrivers((current) => append ? [...current, ...items] : items);
      setDriverCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load active drivers.');
    } finally {
      setDriversLoading(false);
    }
  };

  const openAssignDriver = () => {
    setSelectedDriverId('');
    setAssignmentNote('');
    setAssignDriverOpen(true);
    loadAvailableDrivers();
  };

  const assignDriver = async (event) => {
    event.preventDefault();
    if (!details || !selectedDriverId) return;
    setSaving(true);
    setError('');
    try {
      const payload = { driver_id: selectedDriverId };
      if (assignmentNote.trim()) payload.note = assignmentNote.trim();
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(details.id)}/driver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await responseJson(response, 'Could not assign driver to unit.');
      setAssignDriverOpen(false);
      await loadDetails(details);
      await loadUnits();
    } catch (requestError) {
      setError(requestError.message || 'Could not assign driver to unit.');
    } finally {
      setSaving(false);
    }
  };

  const openUnassignDriverModal = () => {
    if (!details || !currentDriverAssignment?.id) return;
    setUnassignReason('');
    setError('');
    setUnassignDriverOpen(true);
  };

  const unassignDriver = async (event) => {
    event.preventDefault();
    if (!details || !currentDriverAssignment?.id) return;
    const trimmedReason = unassignReason.trim();
    const reasonBytes = new TextEncoder().encode(trimmedReason).length;
    if (reasonBytes < 3 || reasonBytes > 1000) {
      setError('Enter a reason between 3 and 1000 UTF-8 bytes.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/units/${encodeURIComponent(details.id)}/driver/unassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignment_id: currentDriverAssignment.id,
          reason: trimmedReason,
        }),
      });
      await responseJson(response, 'Could not unassign driver from unit.');
      setUnassignDriverOpen(false);
      setUnassignReason('');
      setCurrentDriverAssignment(null);
      await loadDetails(details);
      await loadUnits();
    } catch (requestError) {
      setError(requestError.message || 'Could not unassign driver from unit.');
    } finally {
      setSaving(false);
    }
  };

  const loadDriverHistory = async (unit, cursor = '') => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(
        `${COW_API}/units/${encodeURIComponent(unit.id)}/driver/history?${params}`,
        { method: 'GET' },
      );
      const body = await responseJson(response, 'Could not load driver assignment history.');
      setDriverHistory((current) => ({
        unit,
        items: cursor && current?.unit.id === unit.id
          ? [...current.items, ...responseItems(body)]
          : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load driver assignment history.');
    }
  };

  return (
    <CowPageFrame
      title="CoW units"
      subtitle="First pair a CoW charger with a service vehicle to create a unit. Then assign that unit to an active zone."
      activeKey="units"
      tabs={cowUnitTabs}
      action={<button type="button" className={primaryButtonClass} onClick={() => openForm()}><span className="text-lg leading-none">+</span> Create unit</button>}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      {!loading && zones.length === 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <span>Create and activate a service zone before assigning a unit to coverage.</span>
          <Link to="/charger-on-wheels/zones" className="font-semibold underline">Create a service zone</Link>
        </div>
      )}
      <section className="relative mb-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-700 p-6 text-white shadow-xl sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-20 h-72 w-72 rounded-full bg-emerald-300/10 blur-3xl" />
        <div className="relative grid gap-8 xl:grid-cols-[1.2fr_1fr] xl:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-100">
              <Zap size={14} /> Mobile fleet control
            </div>
            <h2 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Your charging units, ready to roll.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/80">
              Pair a CoW charger with a service vehicle, set up zone pricing, then assign the complete unit to an active service zone.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/charger-on-wheels/pricing" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50">
                <Zap size={16} /> Pricing & readiness
              </Link>
              <Link to="/charger-on-wheels/zones" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">
                <MapPin size={16} /> Manage zones
              </Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
            {[
              { step: '01', title: 'Pair', detail: 'Charger + vehicle', color: 'bg-cyan-300/15 text-cyan-100' },
              { step: '02', title: 'Prepare', detail: 'Pricing + readiness', color: 'bg-amber-300/15 text-amber-100' },
              { step: '03', title: 'Deploy', detail: 'Assign unit to zone', color: 'bg-lime-300/15 text-lime-100' },
            ].map((item) => (
              <div key={item.step} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-black ${item.color}`}>{item.step}</span>
                <div><p className="text-sm font-bold">{item.title}</p><p className="mt-0.5 text-xs text-white/65">{item.detail}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Units shown', value: units.length, color: 'from-indigo-500 to-blue-500', icon: BatteryCharging },
          { label: 'Active', value: units.filter((unit) => unit.status === 'ACTIVE').length, color: 'from-emerald-500 to-teal-500', icon: Zap },
          { label: 'In maintenance', value: units.filter((unit) => unit.status === 'MAINTENANCE').length, color: 'from-amber-500 to-orange-500', icon: Clock3 },
          { label: 'Zone assigned', value: units.filter((unit) => Boolean(unit.zone)).length, color: 'from-fuchsia-500 to-violet-500', icon: MapPin },
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <article key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{metric.label}</p><p className="mt-2 text-3xl font-black text-slate-900">{loading ? '—' : metric.value}</p></div>
                <span className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${metric.color} text-white shadow-md`}><Icon size={22} /></span>
              </div>
              <p className="mt-2 text-xs text-slate-400">Current results</p>
            </article>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 bg-gradient-to-r from-white via-emerald-50/50 to-cyan-50/60 p-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-emerald-700">Fleet overview</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">Mobile charging units</h2>
            <p className="mt-1 text-sm text-slate-500">Every unit combines one service vehicle and one pairable charger.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(event) => { setQuery(event.target.value); setCursor(''); }} className={`${inputClass} border-slate-200 bg-white`} placeholder="Search unit code..." />
            <select value={status} onChange={(event) => { setStatus(event.target.value); setCursor(''); }} className={`${inputClass} border-slate-200 bg-white`}><option value="all">All statuses</option><option value="ACTIVE">Active</option><option value="MAINTENANCE">Maintenance</option><option value="RETIRED">Retired</option></select>
          </div>
        </div>
        {loading ? (
          <div className="p-14 text-center"><Loader2 className="mx-auto animate-spin text-emerald-600" size={28} /><p className="mt-3 text-sm text-slate-500">Loading mobile fleet…</p></div>
        ) : units.length === 0 ? (
          <div className="p-12 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-emerald-100 to-cyan-100 text-emerald-700"><BatteryCharging size={30} /></span>
            <h3 className="mt-4 font-bold text-slate-900">No CoW units found</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Register a service vehicle and pairable charger, then create your first mobile charging unit.</p>
            <button type="button" className={`${primaryButtonClass} mt-5`} onClick={() => openForm()}>Create your first unit</button>
          </div>
        ) : (
          <div className="grid gap-4 bg-slate-50/60 p-4 sm:p-5 xl:grid-cols-2">
            {units.map((unit) => (
              <article key={unit.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg">
                <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-emerald-50/70 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md"><BatteryCharging size={23} /></span>
                    <div className="min-w-0">
                      <p className="truncate text-lg font-black tracking-tight text-slate-900">{unit.code}</p>
                      <p className="mt-0.5 text-xs text-slate-500">Unit version {unit.version}</p>
                    </div>
                  </div>
                  <CowStatus value={unit.status} />
                </div>

                <div className="grid gap-2 p-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3">
                    <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-sky-700"><Truck size={14} /> Service vehicle</p>
                    <p className="mt-2 truncate text-sm font-bold text-slate-900">{unit.vehicle?.registration_number ?? 'Vehicle not available'}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{[unit.vehicle?.make, unit.vehicle?.model].filter(Boolean).join(' ') || '—'}</p>
                  </div>
                  <div className="rounded-xl border border-violet-100 bg-violet-50/70 p-3">
                    <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-violet-700"><Zap size={14} /> Paired charger</p>
                    <p className="mt-2 truncate text-sm font-bold text-slate-900">{unit.charger?.charger_name ?? unit.charger?.charger_id ?? 'Charger not available'}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{unit.charger?.charger_id ?? '—'}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
                    <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-emerald-700"><MapPin size={14} /> Service zone</p>
                    <p className="mt-2 truncate text-sm font-bold text-slate-900">{unit.zone?.name ?? 'Not assigned'}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{unit.operating_mode ?? 'No operating mode'}</p>
                  </div>
                  <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3">
                    <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-amber-700"><BatteryCharging size={14} /> Battery capacity</p>
                    <p className="mt-2 text-sm font-bold text-slate-900">{unit.battery_capacity_kwh ?? '—'} kWh</p>
                    <p className="mt-0.5 text-xs text-slate-500">Configured unit capacity</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-slate-100 p-3">
                  <button type="button" onClick={() => loadDetails(unit)} className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100">Details</button>
                  <button type="button" onClick={() => loadHistory(unit)} className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100">History</button>
                  {unit.status !== 'RETIRED' && <>
                    <button type="button" onClick={() => openForm(unit)} className="rounded-lg bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-100">Edit</button>
                    <button type="button" disabled={!unit.zone && zones.length === 0} title={!unit.zone && zones.length === 0 ? 'Create an active zone first' : undefined} onClick={() => unit.zone ? unassignZone(unit) : (setAssigning(unit), setAssignment({ zone_id: '', operating_mode: 'FIXED' }))} className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50">{unit.zone ? 'Unassign zone' : 'Assign zone'}</button>
                    <button type="button" disabled={saving} onClick={() => openStatusChange(unit)} className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50">{unit.status === 'ACTIVE' ? 'Maintenance' : 'Activate'}</button>
                    <button type="button" disabled={saving} onClick={() => retireUnit(unit)} className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50">Retire</button>
                  </>}
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 bg-white px-5 py-3">
          <span className="text-xs font-medium text-slate-500">Showing {units.length} units in these results</span>
          {nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Next page</button>}
        </div>
      </section>

      {editing !== null && <CowModal title={editing?.id ? 'Update CoW unit' : 'Create CoW unit'} onClose={() => setEditing(null)}>
        <form onSubmit={saveUnit} className="grid gap-4">
          <label className="text-xs font-semibold text-slate-600">Unit code<input required value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} className={`${inputClass} mt-1`} /></label>
          <label className="text-xs font-semibold text-slate-600">Service vehicle<select required value={form.vehicle_id} onChange={(event) => setForm({ ...form, vehicle_id: event.target.value })} className={`${inputClass} mt-1`}><option value="">Select an active vehicle</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.registration_number} · {vehicle.make} {vehicle.model}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Pairable charger<select required value={form.charger_id} onChange={(event) => setForm({ ...form, charger_id: event.target.value })} className={`${inputClass} mt-1`}><option value="">Select a pairable charger</option>{chargers.map((charger) => <option key={charger.id} value={charger.id}>{charger.charger_name} · {charger.charger_id}</option>)}</select></label>
          <label className="text-xs font-semibold text-slate-600">Battery capacity (kWh)<input required type="number" min="0.01" max="2000" step="any" value={form.battery_capacity_kwh} onChange={(event) => setForm({ ...form, battery_capacity_kwh: event.target.value })} className={`${inputClass} mt-1`} /></label>
          {!editing?.id && <label className="text-xs font-semibold text-slate-600">Reason for creating unit *<textarea required rows={3} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} className={`${inputClass} mt-1`} placeholder="Explain why this vehicle and charger are being paired." /><span className="mt-1 block font-normal text-slate-500">Required by the API (3–1000 UTF-8 bytes).</span></label>}
          <p className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">A CoW unit is a service vehicle paired with a charger. After creating the unit, use <strong>Assign zone</strong> in the units list. Do not assign the charger directly to a zone.</p>
          <p className="text-xs text-slate-500">Existing unit updates include its current version to prevent overwriting concurrent changes.</p>
          <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setEditing(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : editing?.id ? 'Save changes' : 'Create unit'}</button></div>
        </form>
      </CowModal>}

      {statusChange && <CowModal title={`${statusChange.nextStatus === 'MAINTENANCE' ? 'Set maintenance' : 'Activate'} — ${statusChange.unit.code}`} onClose={() => setStatusChange(null)}>
        <form onSubmit={updateStatus} className="space-y-4">
          <p className="text-sm text-slate-600">A reason is required to change this unit’s status.</p>
          <label className="block text-xs font-semibold text-slate-600">
            Reason *
            <textarea required rows={4} value={statusReason} onChange={(event) => setStatusReason(event.target.value)} className={`${inputClass} mt-1`} placeholder="Explain why the unit status is changing" />
          </label>
          <p className="text-xs text-slate-500">{new TextEncoder().encode(statusReason.trim()).length}/1000 UTF-8 bytes (minimum 3).</p>
          {statusError && <CowError>{statusError}</CowError>}
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setStatusChange(null)}>Cancel</button>
            <button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Updating…' : `Set ${statusChange.nextStatus === 'MAINTENANCE' ? 'maintenance' : 'active'}`}</button>
          </div>
        </form>
      </CowModal>}

      {assigning && <CowModal title={`Assign ${assigning.code} to a zone`} onClose={() => setAssigning(null)}>
        <form onSubmit={submitAssignment} className="space-y-4">
          <p className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
            This assigns the whole CoW unit (vehicle + charger) to a service area. Recommended: configure this zone’s pricing and check readiness in <Link to="/charger-on-wheels/pricing" className="font-semibold underline">CoW Pricing</Link> before assigning.
          </p>
          <label className="block text-xs font-semibold text-slate-600">Active zone<select required value={assignment.zone_id} onChange={(event) => setAssignment({ ...assignment, zone_id: event.target.value })} className={`${inputClass} mt-1`}><option value="">Select a zone</option>{zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name} · {zone.state}</option>)}</select></label>
          <label className="block text-xs font-semibold text-slate-600">Operating mode<select value={assignment.operating_mode} onChange={(event) => setAssignment({ ...assignment, operating_mode: event.target.value })} className={`${inputClass} mt-1`}><option value="FIXED">Fixed</option><option value="ROAMING">Roaming</option></select></label>
          <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setAssigning(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Assigning…' : 'Assign zone'}</button></div>
        </form>
      </CowModal>}

      {history && <CowModal title={`${history.unit.code} — change history`} onClose={() => setHistory(null)} wide>
        <div className="space-y-3">{history.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No unit history available.</p> : history.items.map((item) => <article key={`${item.version}-${item.changed_at}`} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-slate-900">v{item.version} · {item.change?.replaceAll('_', ' ')}</strong><span className="text-xs text-slate-500">{formatCowDate(item.changed_at)}</span></div><p className="mt-2 text-sm text-slate-600">{item.code} · {item.status} · {item.battery_capacity_kwh} kWh</p>{item.reason && <p className="mt-1 text-xs text-slate-500">{item.reason}</p>}</article>)}</div>
        {history.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadHistory(history.unit, history.nextCursor)}>Load older changes</button></div>}
      </CowModal>}

      {details && <CowModal title={`${details.code} — unit details`} onClose={() => { setDetails(null); setCurrentDriverAssignment(null); }}>
        <div className="space-y-4 text-sm">
          <div><p className="text-xs font-semibold uppercase text-slate-500">Vehicle</p><p className="mt-1 text-slate-800">{details.vehicle?.registration_number} · {details.vehicle?.make} {details.vehicle?.model}</p></div>
          <div><p className="text-xs font-semibold uppercase text-slate-500">Charger</p><p className="mt-1 text-slate-800">{details.charger?.charger_name} · {details.charger?.charger_id}</p></div>
          <div><p className="text-xs font-semibold uppercase text-slate-500">Deployment</p><p className="mt-1 text-slate-800">{details.zone?.name ?? 'No zone assigned'} · {details.operating_mode ?? 'No operating mode'}</p></div>
          <div className="flex items-center gap-2"><CowStatus value={details.status} /><span className="text-xs text-slate-500">Version {details.version}</span></div>
          <section className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current driver</p>
                <p className="mt-1 font-semibold text-slate-900">{currentDriverAssignment?.driver?.full_name ?? 'No driver assigned'}</p>
                {currentDriverAssignment?.assigned_at && <p className="mt-1 text-xs text-slate-500">Assigned {formatCowDate(currentDriverAssignment.assigned_at)}</p>}
                {currentDriverAssignment?.note && <p className="mt-1 text-xs text-slate-500">{currentDriverAssignment.note}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => loadDriverHistory(details)} className={secondaryButtonClass}><Clock3 size={15} /> Assignment history</button>
                {currentDriverAssignment ? (
                  <>
                    <button type="button" onClick={openUnassignDriverModal} disabled={saving} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Unassign</button>
                  </>
                ) : (
                  <button type="button" onClick={openAssignDriver} disabled={saving || details.status !== 'ACTIVE'} className={primaryButtonClass}>
                    <UserRound size={15} /> Assign driver
                  </button>
                )}
              </div>
            </div>
            {details.status !== 'ACTIVE' && !currentDriverAssignment && <p className="mt-2 text-xs text-amber-700">Only active CoW units can receive a driver.</p>}
          </section>
          {error && <CowError>{error}</CowError>}
        </div>
      </CowModal>}

      {assignDriverOpen && <CowModal title={`Assign driver to ${details?.code ?? 'unit'}`} onClose={() => !saving && setAssignDriverOpen(false)}>
        <form onSubmit={assignDriver} className="space-y-4">
          {error && <CowError>{error}</CowError>}
          <label className="block text-xs font-semibold text-slate-600">
            Active driver
            <select required value={selectedDriverId} onChange={(event) => setSelectedDriverId(event.target.value)} className={`${inputClass} mt-1`} disabled={driversLoading}>
              <option value="">{driversLoading ? 'Loading drivers…' : 'Select a driver'}</option>
              {availableDrivers.map((driver) => {
                const id = driver?.driver?.id ?? driver?.driver_id ?? driver?.id ?? driver?.user_id;
                const name = driver?.driver?.full_name ?? driver?.full_name ?? driver?.name ?? 'Unnamed driver';
                return id ? <option key={id} value={id}>{name}</option> : null;
              })}
            </select>
          </label>
          {driverCursor && <button type="button" onClick={() => loadAvailableDrivers(driverCursor, true)} disabled={driversLoading} className={secondaryButtonClass}>{driversLoading ? 'Loading…' : 'Load more active drivers'}</button>}
          <label className="block text-xs font-semibold text-slate-600">
            Assignment note (optional)
            <textarea maxLength="500" rows={3} value={assignmentNote} onChange={(event) => setAssignmentNote(event.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setAssignDriverOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" className={primaryButtonClass} disabled={saving || driversLoading || !selectedDriverId}>
              {saving && <Loader2 size={15} className="animate-spin" />}{saving ? 'Assigning…' : 'Assign driver'}
            </button>
          </div>
        </form>
      </CowModal>}

      {unassignDriverOpen && details && currentDriverAssignment && (
        <CowModal
          title={`Unassign driver from ${details.code}`}
          subtitle={`Driver: ${currentDriverAssignment.driver?.full_name ?? 'Current driver'}`}
          onClose={() => !saving && setUnassignDriverOpen(false)}
        >
          <form onSubmit={unassignDriver} className="space-y-4">
            <label className="block text-xs font-semibold text-slate-600">
              Reason (3–1000 bytes, required)
              <textarea
                required
                minLength={3}
                maxLength={1000}
                rows={3}
                placeholder="e.g. Shift handover, vehicle maintenance, or driver reassignment"
                value={unassignReason}
                onChange={(event) => setUnassignReason(event.target.value)}
                className={`${inputClass} mt-1`}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => setUnassignDriverOpen(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || new TextEncoder().encode(unassignReason.trim()).length < 3}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {saving && <Loader2 size={15} className="animate-spin" />}
                {saving ? 'Unassigning…' : 'Confirm unassign'}
              </button>
            </div>
          </form>
        </CowModal>
      )}

      {driverHistory && <CowModal title={`${driverHistory.unit.code} — driver assignment history`} onClose={() => setDriverHistory(null)} wide>
        <div className="space-y-3">
          {driverHistory.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No driver assignment history for this unit.</p> : driverHistory.items.map((item) => (
            <article key={item.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-slate-900">{item.driver?.full_name ?? 'Driver'} · {item.ended_at ? 'Ended' : 'Current'}</strong>
                <span className="text-xs text-slate-500">{formatCowDate(item.assigned_at)}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600">Ended: {formatCowDate(item.ended_at)}{item.end_reason ? ` · ${item.end_reason.replaceAll('_', ' ')}` : ''}</p>
              {(item.note || item.end_note) && <p className="mt-1 text-xs text-slate-500">{item.end_note ?? item.note}</p>}
            </article>
          ))}
        </div>
        {driverHistory.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadDriverHistory(driverHistory.unit, driverHistory.nextCursor)}>Load older assignments</button></div>}
      </CowModal>}
    </CowPageFrame>
  );
}
