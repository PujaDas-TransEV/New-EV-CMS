import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  cowUnitTabs,
  CowError,
  CowModal,
  CowPageFrame,
  formatCowDate,
  inputClass,
  primaryButtonClass,
  responseItems,
  responseJson,
  secondaryButtonClass,
} from '../CowShared';

const getSpot = (unit) => unit?.fixed_spot ?? unit?.spot ?? unit?.current_spot ?? unit?.location;
const getUnitId = (unit) =>
  unit?.unit_id ?? unit?.unit?.unit_id ?? unit?.unit?.id ?? unit?.id;
const getUnitCode = (unit) => unit?.unit_code ?? unit?.unit?.code ?? unit?.code;

const getSpotLabel = (unit) => {
  const spot = getSpot(unit);
  if (!spot) return 'No spot set';
  if (typeof spot === 'string') return spot;

  const address = spot.address ?? spot.name ?? spot.label ?? spot.description;
  const latitude = spot.latitude ?? spot.lat;
  const longitude = spot.longitude ?? spot.lng ?? spot.lon;
  if (address && latitude != null && longitude != null) {
    return `${address} (${latitude}, ${longitude})`;
  }
  if (address) return address;
  if (latitude != null && longitude != null) return `${latitude}, ${longitude}`;
  return 'Spot details unavailable';
};

const getSpotInputLabel = (unit) => {
  const spot = getSpot(unit);
  if (typeof spot === 'string') return spot;
  return spot?.label ?? spot?.name ?? spot?.address ?? spot?.description ?? '';
};

const getStateLabel = (value) => {
  if (value == null || value === '') return '—';
  if (typeof value === 'string' || typeof value === 'number') return String(value).replaceAll('_', ' ');
  return String(value.state ?? value.status ?? value.name ?? '—').replaceAll('_', ' ');
};

const getStartGate = (unit) =>
  unit?.start_gate_state ?? unit?.start_gate?.state ?? unit?.start_gate?.status ?? unit?.start_gate_status;

const getLiveStatus = (unit) =>
  unit?.live_status ?? unit?.live?.status ?? unit?.live_state ?? unit?.status;

const getSpotSource = (unit) => {
  const spot = getSpot(unit);
  return spot && typeof spot === 'object'
    ? spot.source ?? spot.set_by ?? unit?.fixed_spot_source
    : unit?.fixed_spot_source;
};

const getSpotCoordinate = (unit, axis) => {
  const spot = getSpot(unit);
  if (!spot || typeof spot !== 'object') return '';
  return axis === 'latitude'
    ? spot.latitude ?? spot.lat ?? ''
    : spot.longitude ?? spot.lng ?? spot.lon ?? '';
};

const getUtf8ByteLength = (value) => new TextEncoder().encode(value).length;

const validateReason = (rawValue) => {
  const reason = String(rawValue ?? '').trim();
  const bytes = getUtf8ByteLength(reason);
  if (bytes < 3 || bytes > 1000) {
    return { reason, bytes, valid: false, error: 'Enter a reason between 3 and 1000 UTF-8 bytes.' };
  }
  return { reason, bytes, valid: true, error: '' };
};

const isNoDriverError = (message) =>
  /no driver assigned|no_driver_assigned/i.test(String(message ?? ''));

const renderSpotError = (message) => {
  if (!message) return null;
  if (!isNoDriverError(message)) return message;
  return (
    <span className="flex flex-wrap items-center justify-between gap-2">
      <span>{message} Assign an active driver to this unit first.</span>
      <Link
        to="/charger-on-wheels/units"
        className="inline-flex shrink-0 items-center font-semibold text-red-800 underline hover:text-red-950"
      >
        Open CoW units →
      </Link>
    </span>
  );
};

const getStatusTone = (value) => {
  const status = getStateLabel(value).toUpperCase();
  if (/(OPEN|READY|ACTIVE|ONLINE|CHARGING|ALLOWED|UNLOCKED)/.test(status)) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  }
  if (/(BLOCK|CLOSED|OFFLINE|FAULT|ERROR|INACTIVE|DENIED|LOCKED)/.test(status)) {
    return 'bg-rose-50 text-rose-700 ring-rose-200';
  }
  if (/(MAINT|PENDING|WAIT)/.test(status)) {
    return 'bg-amber-50 text-amber-700 ring-amber-200';
  }
  return 'bg-slate-100 text-slate-600 ring-slate-200';
};

function StatusBadge({ label, value }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${getStatusTone(value)}`}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export default function CowFixedUnits() {
  const { authenticatedRequest } = useAuth();
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingUnitId, setSavingUnitId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [spotForms, setSpotForms] = useState({});
  const [clearTarget, setClearTarget] = useState(null);
  const [clearReason, setClearReason] = useState('');
  const [clearError, setClearError] = useState('');

  const loadFixedUnits = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await authenticatedRequest(`${COW_API}/fixed-units`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load fixed units.');
      setUnits(responseItems(body));
    } catch (requestError) {
      setUnits([]);
      setError(requestError.message || 'Could not load fixed units.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadFixedUnits();
  }, [loadFixedUnits]);

  const spotCount = units.filter((unit) => Boolean(getSpot(unit))).length;
  const activeCount = units.filter((unit) =>
    getStateLabel(getLiveStatus(unit)).toUpperCase() === 'ACTIVE').length;

  const setSpotForm = (unitId, field, value) => {
    setSpotForms((current) => ({
      ...current,
      [unitId]: { ...current[unitId], [field]: value },
    }));
  };

  const setFixedSpot = async (event, unit) => {
    event.preventDefault();
    const unitId = getUnitId(unit);
    if (unitId == null || unitId === '') {
      setError(`Cannot update ${getUnitCode(unit) || 'this unit'} because the fixed-unit response has no unit ID.`);
      return;
    }

    const unitKey = String(unitId);
    const form = spotForms[unitKey] ?? {};
    const label = String(form.label ?? getSpotInputLabel(unit)).trim();
    const latitudeValue = form.latitude ?? getSpotCoordinate(unit, 'latitude');
    const longitudeValue = form.longitude ?? getSpotCoordinate(unit, 'longitude');
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    const reasonCheck = validateReason(form.reason);
    if (label.length < 3 || label.length > 80) {
      setError('Spot label must contain 3 to 80 characters.');
      return;
    }
    if (latitudeValue === '' || longitudeValue === '' ||
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setError('Enter a valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    if (!reasonCheck.valid) {
      setError(reasonCheck.error);
      return;
    }

    setSavingUnitId(unitKey);
    setError('');
    setNotice('');
    try {
      const response = await authenticatedRequest(
        `${COW_API}/units/${encodeURIComponent(unitKey)}/fixed-spot`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label, latitude, longitude, reason: reasonCheck.reason }),
        },
      );
      await responseJson(response, 'Could not set the fixed unit spot.');
      setSpotForms((current) => ({
        ...current,
        [unitKey]: { ...current[unitKey], reason: '' },
      }));
      await loadFixedUnits();
      setNotice(`Spot updated for ${getUnitCode(unit) || 'unit'}. Office-set spot replaces any Driver-set spot.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not set the fixed unit spot.');
    } finally {
      setSavingUnitId('');
    }
  };

  const openClearSpotModal = (unit) => {
    const unitId = getUnitId(unit);
    if (unitId == null || unitId === '') {
      setError(`Cannot clear the spot for ${getUnitCode(unit) || 'this unit'} because the fixed-unit response has no unit ID.`);
      return;
    }
    setClearTarget({ unit, unitKey: String(unitId), unitCode: getUnitCode(unit) });
    setClearReason('');
    setClearError('');
  };

  const clearFixedSpot = async (event) => {
    event.preventDefault();
    if (!clearTarget) return;

    const reasonCheck = validateReason(clearReason);
    if (!reasonCheck.valid) {
      setClearError(reasonCheck.error);
      return;
    }

    const { unit, unitKey, unitCode } = clearTarget;
    setSavingUnitId(unitKey);
    setClearError('');
    setError('');
    setNotice('');
    try {
      const response = await authenticatedRequest(
        `${COW_API}/units/${encodeURIComponent(unitKey)}/fixed-spot/clear`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: reasonCheck.reason }),
        },
      );
      await responseJson(response, 'Could not clear the fixed unit spot.');
      setClearTarget(null);
      setClearReason('');
      await loadFixedUnits();
      setNotice(`Spot cleared for ${unitCode || getUnitCode(unit) || 'unit'}.`);
    } catch (requestError) {
      setClearError(requestError.message || 'Could not clear the fixed unit spot.');
    } finally {
      setSavingUnitId('');
    }
  };

  return (
    <CowPageFrame
      title="Fixed unit spots"
      subtitle="Review non-retired units in FIXED mode, their start-gate state and live status, and manage their current spot."
      activeKey="fixed-spots"
      tabs={cowUnitTabs}
      action={(
        <button type="button" className={secondaryButtonClass} onClick={loadFixedUnits} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      )}
    >
      <CowError onDismiss={() => setError('')}>{renderSpotError(error)}</CowError>
      {notice && (
        <div role="status" className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 shadow-sm">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <p className="flex-1">{notice}</p>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss success message" className="rounded-lg p-1 transition hover:bg-emerald-100">
            <X size={16} />
          </button>
        </div>
      )}

      <section className="relative mb-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-700 p-6 text-white shadow-xl sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-20 h-72 w-72 rounded-full bg-emerald-300/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-cyan-300/10 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-100">
              <ShieldCheck size={14} /> Fixed fleet control
            </span>
            <h2 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
              Every fixed unit, in the right spot.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/80">
              Monitor start-gate and live status, set a location from the office, or clear a spot shared by a driver.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-4 backdrop-blur-sm">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-300/15 text-emerald-100">
                <Navigation size={19} />
              </span>
              <div>
                <p className="text-sm font-bold text-white">Office spot takes priority</p>
                <p className="mt-1 text-xs leading-5 text-white/65">
                  Setting a spot here replaces a Driver-set spot. Clearing removes the current spot.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Fixed units', value: units.length, icon: ShieldCheck, color: 'bg-emerald-50 text-emerald-700' },
          { label: 'Spots assigned', value: spotCount, icon: MapPin, color: 'bg-sky-50 text-sky-700' },
          { label: 'Live active', value: activeCount, icon: Activity, color: 'bg-violet-50 text-violet-700' },
        ].map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-2 text-3xl font-black tracking-tight text-slate-900">{loading ? '—' : value}</p>
            </div>
            <span className={`grid h-12 w-12 place-items-center rounded-2xl ${color}`}>
              <Icon size={22} />
            </span>
          </article>
        ))}
      </div>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-white via-emerald-50/40 to-cyan-50/50 p-5 sm:p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">Fleet overview</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">Fixed-mode units</h2>
            <p className="mt-1 text-sm text-slate-500">Non-retired units configured for FIXED operation.</p>
          </div>
          {!loading && !error && (
            <span className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm">
              {units.length} unit{units.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid gap-4 bg-slate-50/60 p-4 sm:p-5 xl:grid-cols-2">
            {[0, 1].map((item) => (
              <div key={item} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
                <div className="h-5 w-2/5 rounded bg-slate-100" />
                <div className="mt-5 h-16 rounded-xl bg-slate-100" />
                <div className="mt-4 h-24 rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error && units.length === 0 ? (
          <div className="p-12 text-center text-sm text-red-700">Could not load fixed units. Use Refresh to try again.</div>
        ) : units.length === 0 ? (
          <div className="p-12 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-emerald-50 text-emerald-700">
              <MapPin size={28} />
            </span>
            <h3 className="mt-4 font-bold text-slate-900">No fixed units found</h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500">
              Units assigned to a zone with FIXED operating mode will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 bg-slate-50/60 p-4 sm:p-5 xl:grid-cols-2">
            {units.map((unit, index) => {
              const unitId = getUnitId(unit);
              const unitKey = unitId == null || unitId === '' ? '' : String(unitId);
              const unitCode = getUnitCode(unit);
              const form = spotForms[unitKey] ?? {};
              const saving = savingUnitId === unitKey;
              const spot = getSpot(unit);
              const source = getSpotSource(unit);
              return (
                <article key={unitKey || unitCode || index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg">
                  <header className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-white to-emerald-50/70 p-4 sm:p-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                        <MapPin size={21} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-bold text-slate-900">{unitCode || 'CoW unit'}</h3>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{unitKey || 'Unit ID unavailable'}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                      {unit.operating_mode || 'Fixed'}
                    </span>
                  </header>

                  <div className="grid gap-4 p-4 sm:p-5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-sky-700">Start gate</p>
                        <div className="mt-2">
                          <StatusBadge label={getStateLabel(getStartGate(unit))} value={getStartGate(unit)} />
                        </div>
                      </div>
                      <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-violet-700">Live status</p>
                        <div className="mt-2">
                          <StatusBadge label={getStateLabel(getLiveStatus(unit))} value={getLiveStatus(unit)} />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex items-start gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200">
                          <Navigation size={17} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Current spot</p>
                            {source && (
                              <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold capitalize text-slate-600 ring-1 ring-slate-200">
                                {String(source).toLowerCase().includes('driver') ? 'Driver-set' : String(source).toLowerCase().includes('office') ? 'Office-set' : String(source)}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 break-words text-sm font-semibold text-slate-900">{getSpotLabel(unit)}</p>
                          {spot && typeof spot === 'object' && (spot.updated_at || spot.set_at) && (
                            <p className="mt-1 text-xs text-slate-500">Updated {formatCowDate(spot.updated_at ?? spot.set_at)}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <form onSubmit={(event) => setFixedSpot(event, unit)} className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
                      <div className="mb-3">
                        <p className="text-sm font-bold text-slate-900">{spot ? 'Update fixed spot' : 'Set an office spot'}</p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">Add a label and coordinates to set or override this unit’s current spot.</p>
                      </div>
                      <label className="mb-3 block text-xs font-semibold text-slate-600">
                        Spot label
                        <input
                          required
                          type="text"
                          minLength={3}
                          maxLength={80}
                          value={form.label ?? getSpotInputLabel(unit)}
                          onChange={(event) => setSpotForm(unitKey, 'label', event.target.value)}
                          className={`${inputClass} mt-1.5 border-slate-200 bg-white`}
                          placeholder="e.g. Downtown service point"
                        />
                        <span className="mt-1 block font-normal text-slate-500">3–80 characters</span>
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-semibold text-slate-600">
                          Latitude
                          <input
                            required
                            type="number"
                            min="-90"
                            max="90"
                            step="any"
                            value={form.latitude ?? getSpotCoordinate(unit, 'latitude')}
                            onChange={(event) => setSpotForm(unitKey, 'latitude', event.target.value)}
                            className={`${inputClass} mt-1.5 border-slate-200 bg-white`}
                            placeholder="e.g. 19.0760"
                          />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          Longitude
                          <input
                            required
                            type="number"
                            min="-180"
                            max="180"
                            step="any"
                            value={form.longitude ?? getSpotCoordinate(unit, 'longitude')}
                            onChange={(event) => setSpotForm(unitKey, 'longitude', event.target.value)}
                            className={`${inputClass} mt-1.5 border-slate-200 bg-white`}
                            placeholder="e.g. 72.8777"
                          />
                        </label>
                      </div>
                      <label className="mt-3 block text-xs font-semibold text-slate-600">
                        Reason <span className="text-red-600">*</span>
                        <input
                          required
                          type="text"
                          minLength={3}
                          maxLength={1000}
                          value={form.reason ?? ''}
                          onChange={(event) => setSpotForm(unitKey, 'reason', event.target.value)}
                          className={`${inputClass} mt-1.5 border-slate-200 bg-white`}
                          placeholder="e.g. Assigned from office for morning shift"
                        />
                        <span className="mt-1 block font-normal text-slate-500">
                          {getUtf8ByteLength(String(form.reason ?? '').trim())}/1000 UTF-8 bytes (minimum 3)
                        </span>
                      </label>
                      <p className="mt-2 text-[11px] leading-5 text-slate-500">Office-set spots replace Driver-set spots.</p>
                      <button type="submit" className={`${primaryButtonClass} mt-3 w-full`} disabled={saving || !unitKey}>
                        {saving ? 'Saving spot…' : 'Set office spot'}
                      </button>
                    </form>

                    <button
                      type="button"
                      onClick={() => openClearSpotModal(unit)}
                      disabled={saving || !spot || !unitKey}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X size={16} />
                      {saving ? 'Working…' : 'Clear current spot'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {clearTarget && (
        <CowModal
          title="Clear fixed unit spot"
          onClose={() => { if (!savingUnitId) setClearTarget(null); }}
        >
          <form onSubmit={clearFixedSpot} className="space-y-5">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-amber-950">{clearTarget.unitCode || clearTarget.unitKey}</p>
              <p className="mt-1 text-sm text-amber-900">
                Clearing the current fixed spot requires a reason (3 to 1000 UTF-8 bytes).
              </p>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Reason <span className="text-red-600">*</span>
              <textarea
                required
                minLength={3}
                maxLength={1000}
                rows={4}
                value={clearReason}
                onChange={(event) => setClearReason(event.target.value)}
                className={`${inputClass} mt-2 min-h-28 resize-y`}
                placeholder="Explain why the fixed spot is being cleared"
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                {getUtf8ByteLength(clearReason.trim())}/1000 UTF-8 bytes (minimum 3).
              </span>
            </label>
            <CowError onDismiss={() => setClearError('')}>{renderSpotError(clearError)}</CowError>
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={Boolean(savingUnitId)}
                onClick={() => setClearTarget(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(savingUnitId)}
                className="inline-flex items-center justify-center rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingUnitId ? 'Clearing…' : 'Clear spot'}
              </button>
            </div>
          </form>
        </CowModal>
      )}
    </CowPageFrame>
  );
}
