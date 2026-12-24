import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Truck,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  CPO_API,
  formatBookingChargerOfflineAlert,
  responseItems,
  responseJson,
} from '../CowShared';
import { NOT_READY_REASONS } from '../FleetSetup/CowVanBoard';

const ALL_SETTING_KEYS = [
  'loss_percent',
  'spare_floor_wh',
  'minimum_charge_check',
  'minimum_charge_margin_percent',
  'offer_seconds',
  'gps_interval_seconds',
  'gps_stale_seconds',
  'shift_start_battery_percent',
  'same_answer_seconds',
  'customer_lookups',
  'customer_lookup_window_minutes',
  'multi_offer_max_vans',
  'chargers_can_go_offline',
  'charger_check_minutes',
];

const buildFullRowPayload = (row, overrides) => {
  const payload = {};
  if (row?.version != null) {
    payload.expected_version = Number(row.version);
  }
  ALL_SETTING_KEYS.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(overrides, key)) {
      payload[key] = overrides[key];
    } else if (row && row[key] !== undefined) {
      payload[key] = row[key];
    } else {
      payload[key] = null;
    }
  });
  return payload;
};

export default function CowOfflineChargersPanel() {
  const { authenticatedRequest } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // CPO & Zone settings
  const [cpoView, setCpoView] = useState(null);
  const [zones, setZones] = useState([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [zoneView, setZoneView] = useState(null);

  // Editable form state
  const [cpoEnabled, setCpoEnabled] = useState('false'); // 'true' | 'false'
  const [cpoMinutes, setCpoMinutes] = useState('30');
  const [savingCpo, setSavingCpo] = useState(false);

  const [zoneEnabled, setZoneEnabled] = useState(''); // '' (inherit) | 'true' | 'false'
  const [zoneMinutes, setZoneMinutes] = useState('');
  const [savingZone, setSavingZone] = useState(false);

  // Live alerts & Van board snapshot
  const [offlineEvents, setOfflineEvents] = useState([]);
  const [offlineVans, setOfflineVans] = useState([]);

  const syncCpoInputs = (view) => {
    const row = view?.cpo_default;
    const eff = view?.effective;
    const val = row?.chargers_can_go_offline ?? eff?.chargers_can_go_offline?.value ?? false;
    const mins = row?.charger_check_minutes ?? eff?.charger_check_minutes?.value ?? 30;
    setCpoEnabled(val === true ? 'true' : 'false');
    setCpoMinutes(mins != null ? String(mins) : '30');
  };

  const syncZoneInputs = (view) => {
    const row = view?.override;
    if (!row) {
      setZoneEnabled('');
      setZoneMinutes('');
      return;
    }
    setZoneEnabled(
      row.chargers_can_go_offline === true
        ? 'true'
        : row.chargers_can_go_offline === false
          ? 'false'
          : ''
    );
    setZoneMinutes(row.charger_check_minutes != null ? String(row.charger_check_minutes) : '');
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cpoRes, zonesRes, eventsRes, vanBoardRes] = await Promise.all([
        authenticatedRequest(`${COW_API}/roaming-settings`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/zones?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${CPO_API}/operations/events?limit=25`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/van-board?state=NOT_READY`, { method: 'GET' }),
      ]);

      if (cpoRes.ok) {
        const cpoBody = await responseJson(cpoRes, 'Could not load CPO roaming settings.');
        const view = cpoBody?.data ?? cpoBody;
        setCpoView(view);
        syncCpoInputs(view);
      }

      if (zonesRes.ok) {
        const zBody = await zonesRes.json().catch(() => ({}));
        const list = responseItems(zBody);
        setZones(list);
        if (list.length > 0 && !selectedZoneId) {
          setSelectedZoneId(list[0].id);
        }
      }

      if (eventsRes.ok) {
        const evBody = await eventsRes.json().catch(() => ({}));
        const events = Array.isArray(evBody?.events)
          ? evBody.events
          : Array.isArray(evBody?.items)
            ? evBody.items
            : Array.isArray(evBody?.data)
              ? evBody.data
              : [];
        setOfflineEvents(events.filter((e) => e?.type === 'cow.booking_charger_offline'));
      }

      if (vanBoardRes.ok) {
        const vbBody = await vanBoardRes.json().catch(() => ({}));
        const items = Array.isArray(vbBody?.items) ? vbBody.items : Array.isArray(vbBody?.vans) ? vbBody.vans : [];
        setOfflineVans(
          items.filter((v) =>
            ['charger_offline', 'charger_check_needed', 'charger_not_working'].includes(v.reason)
          )
        );
      }
    } catch (err) {
      setError(err.message || 'Could not load offline van charger settings.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, selectedZoneId]);

  const loadZoneSettings = useCallback(async (zoneId) => {
    if (!zoneId) {
      setZoneView(null);
      return;
    }
    try {
      const res = await authenticatedRequest(
        `${COW_API}/zones/${encodeURIComponent(zoneId)}/roaming-settings`,
        { method: 'GET' }
      );
      if (res.ok) {
        const body = await res.json().catch(() => ({}));
        const view = body?.data ?? body;
        setZoneView(view);
        syncZoneInputs(view);
      }
    } catch {
      // non-blocking
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (selectedZoneId) {
      loadZoneSettings(selectedZoneId);
    }
  }, [selectedZoneId, loadZoneSettings]);

  const saveCpoSettings = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const isOn = cpoEnabled === 'true';
    let parsedMinutes = cpoView?.cpo_default?.charger_check_minutes ?? null;
    if (isOn) {
      const mins = Number(cpoMinutes);
      if (!Number.isInteger(mins) || mins < 5 || mins > 30) {
        setError('Ask the Driver again after (minutes) must be a whole number between 5 and 30.');
        return;
      }
      parsedMinutes = mins;
    }

    setSavingCpo(true);
    try {
      const payload = buildFullRowPayload(cpoView?.cpo_default, {
        chargers_can_go_offline: isOn,
        charger_check_minutes: parsedMinutes,
      });
      const res = await authenticatedRequest(`${COW_API}/roaming-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await responseJson(res, 'Could not save CPO offline charger settings.');
      const saved = body?.data ?? body;
      setCpoView(saved);
      syncCpoInputs(saved);
      if (selectedZoneId) await loadZoneSettings(selectedZoneId);
      setNotice('CPO-wide offline van charger settings saved.');
    } catch (err) {
      setError(err.message || 'Could not save CPO settings.');
    } finally {
      setSavingCpo(false);
    }
  };

  const saveZoneSettings = async (event) => {
    event.preventDefault();
    if (!selectedZoneId) return;
    setError('');
    setNotice('');

    const effParent = zoneView?.effective?.chargers_can_go_offline?.value === true;
    const isOn = zoneEnabled === 'true' || (zoneEnabled === '' && effParent);
    let parsedMinutes = null;
    if (isOn && zoneMinutes !== '') {
      const mins = Number(zoneMinutes);
      if (!Number.isInteger(mins) || mins < 5 || mins > 30) {
        setError('Zone "Ask the Driver again after (minutes)" must be a whole number between 5 and 30.');
        return;
      }
      parsedMinutes = mins;
    }

    setSavingZone(true);
    try {
      const payload = buildFullRowPayload(zoneView?.override, {
        chargers_can_go_offline: zoneEnabled === '' ? null : zoneEnabled === 'true',
        charger_check_minutes: parsedMinutes,
      });
      const res = await authenticatedRequest(
        `${COW_API}/zones/${encodeURIComponent(selectedZoneId)}/roaming-settings`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const body = await responseJson(res, 'Could not save Zone offline charger override.');
      const saved = body?.data ?? body;
      setZoneView(saved);
      syncZoneInputs(saved);
      setNotice('Zone offline van charger override saved.');
    } catch (err) {
      setError(err.message || 'Could not save Zone override.');
    } finally {
      setSavingZone(false);
    }
  };

  const zoneEffectiveOn = zoneEnabled === 'true'
    || (zoneEnabled === '' && zoneView?.effective?.chargers_can_go_offline?.value === true);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Hero Banner */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-emerald-950 to-teal-800 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-emerald-200">
              <WifiOff size={24} />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">
                Charger on Wheels · System Management
              </p>
              <h2 className="mt-1 text-2xl font-bold">Offline Van Chargers &amp; Live Alerts</h2>
              <p className="mt-1 text-sm text-white/75">
                Control whether vans with offline chargers stay bookable while Drivers confirm in the app, and monitor live offline alerts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25 disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </section>

      {error && (
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-semibold underline">Dismiss</button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="inline-flex items-center gap-2"><CheckCircle2 size={16} /> {notice}</span>
          <button type="button" onClick={() => setNotice('')} className="font-semibold underline">Dismiss</button>
        </div>
      )}

      {/* Settings Grid: CPO-wide + Zone Override */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* CPO-wide card */}
        <form onSubmit={saveCpoSettings} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-6 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Company-wide default</p>
              <h3 className="text-base font-bold text-slate-900">CPO Offline Charger Policy</h3>
            </div>
            {cpoView?.cpo_default?.version != null && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                v{cpoView.cpo_default.version}
              </span>
            )}
          </div>
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div>
                <p className="text-sm font-bold text-slate-900">Van chargers can go offline</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Off: offline vans are hidden after 5 min. On: vans stay bookable while the Driver confirms the charger works.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cpoEnabled === 'true'}
                onClick={() => setCpoEnabled((p) => (p === 'true' ? 'false' : 'true'))}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  cpoEnabled === 'true' ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                    cpoEnabled === 'true' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {cpoEnabled === 'true' && (
              <label className="block rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs font-semibold text-slate-700">
                <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Clock size={15} className="text-emerald-700" />
                  Ask the Driver again after (minutes)
                </span>
                <input
                  type="number"
                  min={5}
                  max={30}
                  step={1}
                  value={cpoMinutes}
                  onChange={(e) => setCpoMinutes(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-600"
                />
                <span className="mt-1.5 block text-[11px] font-normal text-slate-500">
                  Allowed range: 5 to 30 minutes (default 30).
                </span>
              </label>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">
                Switch on only once the Driver app supports the confirmation prompt.
              </span>
              <button
                type="submit"
                disabled={savingCpo || loading}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
              >
                {savingCpo && <Loader2 size={15} className="animate-spin" />}
                Save CPO Policy
              </button>
            </div>
          </div>
        </form>

        {/* Zone Override card */}
        <form onSubmit={saveZoneSettings} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-6 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Per-zone override</p>
              <h3 className="text-base font-bold text-slate-900">Zone Offline Charger Override</h3>
            </div>
            {zoneView?.override?.version != null && (
              <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-800">
                v{zoneView.override.version}
              </span>
            )}
          </div>
          <div className="p-6 space-y-5">
            <label className="block text-xs font-semibold text-slate-600">
              Select Service Zone
              <select
                value={selectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-600"
              >
                {zones.length === 0 ? (
                  <option value="">No zones available</option>
                ) : (
                  zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)
                )}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-600">
              Van chargers can go offline (Zone override)
              <select
                value={zoneEnabled}
                onChange={(e) => setZoneEnabled(e.target.value)}
                disabled={!selectedZoneId}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-indigo-600"
              >
                <option value="">
                  Inherit CPO default ({zoneView?.effective?.chargers_can_go_offline?.value ? 'Enabled' : 'Disabled'})
                </option>
                <option value="true">Enabled (true)</option>
                <option value="false">Disabled (false)</option>
              </select>
            </label>

            {zoneEffectiveOn && (
              <label className="block rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs font-semibold text-slate-700">
                <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Clock size={15} className="text-indigo-700" />
                  Ask the Driver again after (minutes)
                </span>
                <input
                  type="number"
                  min={5}
                  max={30}
                  step={1}
                  value={zoneMinutes}
                  placeholder={`Inherit (${zoneView?.effective?.charger_check_minutes?.value ?? 30})`}
                  onChange={(e) => setZoneMinutes(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-600"
                />
                <span className="mt-1.5 block text-[11px] font-normal text-slate-500">
                  Leave blank to inherit, or enter 5 to 30 minutes.
                </span>
              </label>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck size={14} className="text-indigo-600" />
                Effective: <strong>{zoneEffectiveOn ? 'On' : 'Off'}</strong>
              </span>
              <button
                type="submit"
                disabled={savingZone || !selectedZoneId || loading}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-50"
              >
                {savingZone && <Loader2 size={15} className="animate-spin" />}
                Save Zone Override
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Live Alerts & Offline Vans */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Live cow.booking_charger_offline alerts */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Live Booked Van Charger Alerts</h3>
              <p className="text-xs text-slate-500">Recent <code className="text-rose-700">cow.booking_charger_offline</code> events (IST).</p>
            </div>
            <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800">
              {offlineEvents.length}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {offlineEvents.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No booked van charger offline alerts right now.</p>
            ) : (
              offlineEvents.map((ev, idx) => {
                const bookingId = ev.data?.booking_id || ev.resource_id;
                return (
                  <div key={ev.id || idx} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                      <div>
                        <p className="text-sm font-medium text-slate-900">{formatBookingChargerOfflineAlert(ev)}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Status: {ev.data?.status || '—'} · Reason: {ev.data?.reason || 'NO_CONNECTION'}
                        </p>
                      </div>
                    </div>
                    {bookingId && (
                      <Link
                        to={`/charger-on-wheels/roaming-bookings?booking_id=${bookingId}`}
                        className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                      >
                        Open booking →
                      </Link>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Van Board Offline Snapshot */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Vans Currently Not Ready (Charger)</h3>
              <p className="text-xs text-slate-500">Vans with <code className="text-slate-700">charger_offline</code>, <code className="text-slate-700">charger_check_needed</code>, or <code className="text-slate-700">charger_not_working</code>.</p>
            </div>
            <Link to="/charger-on-wheels/van-board" className="text-xs font-semibold text-emerald-700 hover:underline">
              Open Van Board →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {offlineVans.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No vans are blocked by charger offline reasons right now.</p>
            ) : (
              offlineVans.map((v) => {
                const reasonMeta = NOT_READY_REASONS[v.reason] || { show: 'Not ready', fix: '' };
                return (
                  <div key={v.unit_id || v.code} className="flex items-center justify-between gap-3 px-6 py-4">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-700">
                        <Truck size={17} />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{v.code} · {v.zone?.name || 'No zone'}</p>
                        <p className="text-xs font-semibold text-rose-700">{reasonMeta.show}</p>
                        {reasonMeta.fix && <p className="text-[11px] text-slate-500">{reasonMeta.fix}</p>}
                      </div>
                    </div>
                    <Link
                      to="/charger-on-wheels/van-board"
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Inspect →
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
