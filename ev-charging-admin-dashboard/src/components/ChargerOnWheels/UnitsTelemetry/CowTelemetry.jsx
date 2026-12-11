import React, { useCallback, useEffect, useState } from 'react';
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
  responsePayload,
  secondaryButtonClass,
} from '../CowShared';

const emptyReading = {
  battery_value: '',
  latitude: '',
  longitude: '',
  accuracy_meters: '',
  note: '',
};

const getUnitId = (reading) => reading?.unit_id ?? reading?.unit?.id ?? '';
const getUnitLabel = (reading, units) => {
  const id = getUnitId(reading);
  return reading?.unit?.code ?? reading?.unit_code ?? units.find((unit) => unit.id === id)?.code ?? id ?? 'Unknown unit';
};
const getBatteryPercent = (reading) =>
  reading?.battery?.percent ?? reading?.battery_soc_percent ?? reading?.battery_percent ?? reading?.battery_level_percent;
const getBatteryKwh = (reading) => reading?.battery?.kwh ?? reading?.battery_kwh;
const getLatitude = (reading) => reading?.position?.latitude ?? reading?.latitude;
const getLongitude = (reading) => reading?.position?.longitude ?? reading?.longitude;
const getReadingTime = (reading) =>
  reading?.recorded_at ??
  reading?.observed_at ??
  reading?.position?.observed_at ??
  reading?.battery?.observed_at ??
  reading?.created_at ??
  reading?.timestamp;

export default function CowTelemetry() {
  const { authenticatedRequest } = useAuth();
  const [readings, setReadings] = useState([]);
  const [units, setUnits] = useState([]);
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [batteryType, setBatteryType] = useState('percent');
  const [reading, setReading] = useState(emptyReading);
  const [history, setHistory] = useState(null);
  const [telemetryCursor, setTelemetryCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async (cursor = null, append = false) => {
    setLoading(true);
    setError('');
    try {
      const telemetryParams = new URLSearchParams({ limit: '25' });
      if (cursor) telemetryParams.set('cursor', cursor);
      const [telemetryResponse, unitsResponse] = await Promise.all([
        authenticatedRequest(`${COW_API}/telemetry?${telemetryParams}`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/units?status=ACTIVE&limit=100`, { method: 'GET' }),
      ]);
      const [telemetryBody, unitsBody] = await Promise.all([
        responseJson(telemetryResponse, 'Could not load fleet telemetry.'),
        responseJson(unitsResponse, 'Could not load active CoW units.'),
      ]);
      setReadings((current) => append
        ? [...current, ...responseItems(telemetryBody)]
        : responseItems(telemetryBody));
      setTelemetryCursor(telemetryBody?.next_cursor ?? telemetryBody?.data?.next_cursor ?? null);
      const activeUnits = responseItems(unitsBody);
      setUnits(activeUnits);
      setSelectedUnitId((current) => current || activeUnits[0]?.id || '');
    } catch (requestError) {
      setError(requestError.message || 'Could not load fleet telemetry.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const recordTelemetry = async (event) => {
    event.preventDefault();
    const hasBattery = reading.battery_value !== '';
    const hasLatitude = reading.latitude !== '';
    const hasLongitude = reading.longitude !== '';
    const batteryValue = Number(reading.battery_value);
    const latitude = Number(reading.latitude);
    const longitude = Number(reading.longitude);
    const hasPosition = hasLatitude && hasLongitude;
    if (!selectedUnitId) {
      setError('Select a unit before recording a reading.');
      return;
    }
    if (!hasBattery && !hasPosition) {
      setError('Enter a battery reading, a complete latitude/longitude pair, or both.');
      return;
    }
    if (hasBattery && (!Number.isFinite(batteryValue) || batteryValue < 0 ||
      (batteryType === 'percent' && batteryValue > 100))) {
      setError(batteryType === 'percent'
        ? 'Battery level must be between 0 and 100%.'
        : 'Battery energy must be 0 or greater.');
      return;
    }
    if (hasLatitude !== hasLongitude) {
      setError('Enter both latitude and longitude to record a location.');
      return;
    }
    if (hasPosition && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      setError('Enter a valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    if (hasPosition && reading.accuracy_meters !== '' &&
      (!Number.isFinite(Number(reading.accuracy_meters)) ||
        Number(reading.accuracy_meters) < 0 || Number(reading.accuracy_meters) > 100000)) {
      setError('GPS accuracy must be between 0 and 100,000 meters.');
      return;
    }

    const payload = {};
    if (hasBattery) {
      payload[batteryType === 'percent' ? 'battery_percent' : 'battery_kwh'] = batteryValue;
    }
    if (hasPosition) {
      payload.latitude = latitude;
      payload.longitude = longitude;
      if (reading.accuracy_meters !== '') payload.accuracy_meters = Number(reading.accuracy_meters);
    }
    if (reading.note.trim()) payload.note = reading.note.trim();

    setSaving(true);
    setError('');
    try {
      const response = await authenticatedRequest(
        `${COW_API}/units/${encodeURIComponent(selectedUnitId)}/telemetry`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      await responseJson(response, 'Could not record unit telemetry.');
      setReading(emptyReading);
      await loadData();
    } catch (requestError) {
      setError(requestError.message || 'Could not record unit telemetry.');
    } finally {
      setSaving(false);
    }
  };

  const loadUnitTelemetry = async (unit) => {
    setError('');
    try {
      const response = await authenticatedRequest(
        `${COW_API}/units/${encodeURIComponent(unit.id)}/telemetry`,
        { method: 'GET' },
      );
      const body = await responseJson(response, 'Could not load unit telemetry.');
      const payload = responsePayload(body, 'telemetry');
      setHistory({ unit, items: Array.isArray(payload) ? payload : payload ? [payload] : [], nextCursor: null, current: true });
    } catch (requestError) {
      setError(requestError.message || 'Could not load unit telemetry.');
    }
  };

  const loadHistory = async (unit, cursor = '') => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(
        `${COW_API}/units/${encodeURIComponent(unit.id)}/telemetry/history?${params}`,
        { method: 'GET' },
      );
      const body = await responseJson(response, 'Could not load unit telemetry history.');
      setHistory((current) => ({
        unit,
        items: cursor && current?.unit.id === unit.id
          ? [...current.items, ...responseItems(body)]
          : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
        current: false,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load unit telemetry history.');
    }
  };

  return (
    <CowPageFrame
      title="Unit position & battery"
      subtitle="Review fleet telemetry and record a unit's battery level and location before or after a charge."
      activeKey="telemetry"
      tabs={cowUnitTabs}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="font-bold text-slate-900">Record a unit reading</h2>
          <p className="mt-1 text-sm text-slate-500">A new submission records a timestamped snapshot; it does not overwrite previous readings.</p>
        </div>
        <form onSubmit={recordTelemetry} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-semibold text-slate-600">
            Unit
            <select required value={selectedUnitId} onChange={(event) => setSelectedUnitId(event.target.value)} className={`${inputClass} mt-1`}>
              <option value="">Select an active unit</option>
              {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.code}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Battery measurement
            <select
              value={batteryType}
              onChange={(event) => {
                setBatteryType(event.target.value);
                setReading((current) => ({ ...current, battery_value: '' }));
              }}
              className={`${inputClass} mt-1`}
            >
              <option value="percent">Battery level (%)</option>
              <option value="kwh">Battery energy (kWh)</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            {batteryType === 'percent' ? 'Battery level (%)' : 'Battery energy (kWh)'}
            <input
              type="number"
              min="0"
              max={batteryType === 'percent' ? '100' : undefined}
              step={batteryType === 'percent' ? '0.1' : 'any'}
              value={reading.battery_value}
              onChange={(event) => setReading((current) => ({ ...current, battery_value: event.target.value }))}
              className={`${inputClass} mt-1`}
              placeholder={batteryType === 'percent' ? 'Optional, e.g. 45' : 'Optional, e.g. 24'}
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Latitude
            <input type="number" min="-90" max="90" step="any" value={reading.latitude} onChange={(event) => setReading({ ...reading, latitude: event.target.value })} className={`${inputClass} mt-1`} placeholder="Optional, e.g. 19.0760" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Longitude
            <input type="number" min="-180" max="180" step="any" value={reading.longitude} onChange={(event) => setReading({ ...reading, longitude: event.target.value })} className={`${inputClass} mt-1`} placeholder="Optional, e.g. 72.8777" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            GPS accuracy (meters)
            <input type="number" min="0" max="100000" step="any" value={reading.accuracy_meters} onChange={(event) => setReading({ ...reading, accuracy_meters: event.target.value })} className={`${inputClass} mt-1`} placeholder="Optional" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Note
            <input maxLength="500" value={reading.note} onChange={(event) => setReading({ ...reading, note: event.target.value })} className={`${inputClass} mt-1`} placeholder="Optional" />
          </label>
          <div className="flex flex-col justify-end gap-2 sm:col-span-2 lg:col-span-4 sm:flex-row">
            <p className="self-center text-xs text-slate-500">Choose one battery measurement; a complete location pair is optional.</p>
            <button type="submit" className={primaryButtonClass} disabled={saving || !selectedUnitId}>{saving ? 'Saving…' : 'Record reading'}</button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-bold text-slate-900">Fleet telemetry</h2>
          <p className="mt-1 text-sm text-slate-500">Latest position and battery readings reported by Charger on Wheels units.</p>
        </div>
        {loading ? <div className="p-12 text-center text-sm text-slate-500">Loading fleet telemetry…</div> : readings.length === 0 ? (
          <div className="p-12 text-center"><h3 className="font-semibold text-slate-800">No telemetry readings</h3><p className="mt-1 text-sm text-slate-500">Record a unit reading to start tracking battery and position.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3">Unit</th><th className="px-5 py-3">Battery</th><th className="px-5 py-3">Position</th><th className="px-5 py-3">Recorded</th><th className="px-5 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {readings.map((item, index) => {
                  const unit = units.find((candidate) => candidate.id === getUnitId(item));
                  return (
                    <tr key={item.id ?? `${getUnitId(item)}-${item.recorded_at ?? item.created_at ?? index}`} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 font-semibold text-slate-900">{getUnitLabel(item, units)}</td>
                      <td className="px-5 py-4 text-slate-700">{getBatteryPercent(item) ?? '—'}{getBatteryPercent(item) != null ? '%' : ''}{getBatteryKwh(item) != null && <p className="mt-1 text-xs text-slate-500">{getBatteryKwh(item)} kWh</p>}</td>
                      <td className="px-5 py-4 text-slate-600">{getLatitude(item) ?? '—'}, {getLongitude(item) ?? '—'}</td>
                      <td className="px-5 py-4 text-slate-600">{formatCowDate(getReadingTime(item))}</td>
                      <td className="px-5 py-4">
                        {unit && <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => loadUnitTelemetry(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">Latest</button>
                          <button type="button" onClick={() => loadHistory(unit)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">History</button>
                        </div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
          <span className="text-xs text-slate-500">Showing {readings.length} readings</span>
          {telemetryCursor && <button type="button" onClick={() => loadData(telemetryCursor, true)} disabled={loading} className={secondaryButtonClass}>{loading ? 'Loading…' : 'Load more readings'}</button>}
        </div>
      </section>

      {history && (
        <CowModal title={`${history.unit.code} — ${history.current ? 'latest telemetry' : 'telemetry history'}`} onClose={() => setHistory(null)} wide>
          <div className="space-y-3">
            {history.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No telemetry is available for this unit.</p> : history.items.map((item, index) => (
              <article key={item.id ?? `${item.recorded_at ?? item.created_at ?? index}`} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm text-slate-900">Battery: {getBatteryPercent(item) ?? '—'}{getBatteryPercent(item) != null ? '%' : ''}{getBatteryKwh(item) != null ? ` · ${getBatteryKwh(item)} kWh` : ''}</strong>
                  <span className="text-xs text-slate-500">{formatCowDate(getReadingTime(item))}</span>
                </div>
                <p className="mt-2 text-sm text-slate-600">Position: {getLatitude(item) ?? '—'}, {getLongitude(item) ?? '—'}</p>
              </article>
            ))}
          </div>
          {history.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadHistory(history.unit, history.nextCursor)}>Load older readings</button></div>}
        </CowModal>
      )}
    </CowPageFrame>
  );
}
