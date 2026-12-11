import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  COW_MULTI_DUTY_POLICIES_ENABLED,
  cowDriverTabs,
  CowError,
  CowPageFrame,
  inputClass,
  primaryButtonClass,
  responseJson,
  secondaryButtonClass,
} from '../CowShared';

const POLICY_API = `${COW_API}/duty-policies`;
const LEGACY_POLICY_API = `${COW_API}/duty-policy`;
const PAGE_LIMIT = 100;

const readItems = (body, keys) => {
  const payload = body?.data ?? body;
  for (const key of keys) {
    if (Array.isArray(payload?.[key])) return payload[key];
  }
  if (Array.isArray(payload)) return payload;
  throw new Error('The API response did not contain a valid list.');
};

const readPolicy = (body) => {
  const payload = body?.data ?? body;
  const policy = payload?.policy ?? body?.policy ?? (payload?.id ? payload : null);
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
    throw new Error('The API response did not contain the saved duty policy.');
  }
  return policy;
};

const normalizeLegacyPolicy = (body) => {
  const payload = body?.data ?? body;
  const policy = payload?.policy ?? payload?.duty_policy ?? body?.policy ?? body?.duty_policy ?? payload;
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
    throw new Error('The CPO duty-policy response has an unexpected format.');
  }
  return {
    ...policy,
    id: 'legacy-cpo-duty-policy',
    name: 'CPO-wide duty policy',
    version: Number(policy.version ?? policy.expected_version ?? 0),
    is_legacy: true,
  };
};

const driverId = (driver) =>
  driver?.driver?.id ?? driver?.driver_id ?? driver?.id ?? driver?.user_id ?? '';

const driverName = (driver) =>
  driver?.driver?.full_name ??
  driver?.full_name ??
  driver?.name ??
  ([driver?.first_name, driver?.last_name].filter(Boolean).join(' ') || 'Unnamed driver');

const driverIsSuspended = (driver) =>
  /suspend|inactive|blocked/i.test(
    `${driver?.status ?? ''} ${driver?.driver_status ?? ''} ${driver?.account_status ?? ''}`,
  );

const formatUpdatedAt = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('en-IN');
};

function PolicyForm({ policy, legacy, saving, error, onClose, onSubmit }) {
  const [name, setName] = useState(policy?.name ?? '');
  const [minutes, setMinutes] = useState(
    String(policy?.max_continuous_duty_minutes ?? 480),
  );
  const [formError, setFormError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const maxMinutes = Number(minutes);
    if (!legacy && !name.trim()) {
      setFormError('Enter a name for this policy.');
      return;
    }
    if (!Number.isInteger(maxMinutes) || maxMinutes < 60 || maxMinutes > 1440) {
      setFormError('Maximum continuous duty must be a whole number between 60 and 1440 minutes.');
      return;
    }
    setFormError('');
    onSubmit({ name: name.trim(), max_continuous_duty_minutes: maxMinutes });
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      onMouseDown={() => !saving && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="duty-policy-form-title"
        className="w-full max-w-lg overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.35)] ring-1 ring-black/5"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-emerald-50/50 p-5 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Driver safety</p>
            <h2 id="duty-policy-form-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              {policy ? 'Edit duty policy' : 'Create duty policy'}
            </h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200/80 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-5 p-5">
          {(error || formError) && <CowError>{error || formError}</CowError>}
          {!legacy && (
          <label className="block text-sm font-semibold text-slate-700">
            Policy name
            <input autoFocus maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Day shift drivers" className={`${inputClass} mt-2`} />
          </label>
          )}
          <label className="block text-sm font-semibold text-slate-700">
            Maximum continuous duty (minutes)
            <input type="number" min="60" max="1440" step="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} className={`${inputClass} mt-2`} />
            <span className="mt-1.5 block text-xs font-normal text-slate-500">Allowed range: 60–1440 minutes (1–24 hours).</span>
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={onClose} disabled={saving} className={secondaryButtonClass}>Cancel</button>
            <button type="submit" disabled={saving} className={primaryButtonClass}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              {saving ? 'Saving…' : policy ? 'Save changes' : 'Create policy'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function DriverAssignment({
  policy,
  drivers,
  error,
  loading,
  loadingMore,
  nextCursor,
  saving,
  search,
  selectedIds,
  onSearchChange,
  onToggle,
  onLoadMore,
  onClose,
  onSave,
}) {
  const visibleDrivers = useMemo(() => {
    const normalizedQuery = search.trim().toLowerCase();
    if (!normalizedQuery) return drivers;
    return drivers.filter((driver) =>
      `${driverName(driver)} ${driverId(driver)} ${driver?.email ?? ''} ${driver?.phone ?? driver?.phone_number ?? ''}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [drivers, search]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      onMouseDown={() => !saving && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="driver-assignment-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.35)] ring-1 ring-black/5"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="h-1 w-full shrink-0 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-emerald-50/50 p-5 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Driver roster</p>
            <h2 id="driver-assignment-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900">Assign drivers</h2>
            <p className="mt-1 text-sm text-slate-500">Choose drivers for <span className="font-semibold text-slate-700">{policy.name}</span>.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-50">
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-slate-100 p-4">
          <label className="relative block">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search name, ID, email or phone" className={`${inputClass} pl-9`} />
          </label>
          <p className="mt-2 text-xs text-slate-500">{selectedIds.length} selected · a driver can belong to one policy at a time.</p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && <div className="p-4 pb-0"><CowError>{error}</CowError></div>}
          {loading ? (
            <div className="flex items-center justify-center py-14 text-sm text-slate-500"><Loader2 size={19} className="mr-2 animate-spin text-emerald-600" />Loading drivers…</div>
          ) : visibleDrivers.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">{drivers.length ? 'No drivers match your search.' : 'No drivers are available in the roster.'}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleDrivers.map((driver, index) => {
                const id = String(driverId(driver));
                const checked = selectedIds.includes(id);
                const suspended = driverIsSuspended(driver);
                    const assignedElsewhere = driver.alreadyAssigned;
                return (
                      <label key={id || index} className={`flex items-center gap-3 px-5 py-3.5 ${assignedElsewhere && !checked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-emerald-50/50'}`}>
                        <input type="checkbox" checked={checked} disabled={saving || (!checked && assignedElsewhere)} onChange={() => onToggle(id)} className="h-4 w-4 rounded border-slate-300 accent-emerald-700" />
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><UsersRound size={17} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-800">{driverName(driver)}</span>
                      <span className="block truncate text-xs text-slate-500">ID: {id || '—'}{driver?.email ? ` · ${driver.email}` : ''}</span>
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${assignedElsewhere ? 'bg-amber-50 text-amber-700' : suspended ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>{assignedElsewhere ? 'Assigned elsewhere' : suspended ? 'Suspended' : 'Active'}</span>
                  </label>
                );
              })}
            </div>
          )}
          {nextCursor && (
            <div className="border-t border-slate-100 p-3 text-center">
              <button type="button" onClick={onLoadMore} disabled={loadingMore || loading} className={secondaryButtonClass}>
                {loadingMore && <Loader2 size={15} className="animate-spin" />}
                {loadingMore ? 'Loading…' : 'Load more drivers'}
              </button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={saving} className={secondaryButtonClass}>Cancel</button>
          <button type="button" onClick={onSave} disabled={saving || loading} className={primaryButtonClass}>
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving ? 'Saving…' : 'Save assignments'}
          </button>
        </div>
      </section>
    </div>
  );
}

export default function CowDutyPolicyPage() {
  const { authenticatedRequest } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [policyMode, setPolicyMode] = useState(
    COW_MULTI_DUTY_POLICIES_ENABLED ? 'multi' : 'legacy',
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [policySearch, setPolicySearch] = useState('');
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [assignmentPolicy, setAssignmentPolicy] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [driverCursor, setDriverCursor] = useState(null);
  const [driverSearch, setDriverSearch] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState([]);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [loadingMoreDrivers, setLoadingMoreDrivers] = useState(false);

  const loadPolicies = useCallback(async (cursor = null, append = false) => {
    if (append) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      if (!COW_MULTI_DUTY_POLICIES_ENABLED) {
        const legacyResponse = await authenticatedRequest(LEGACY_POLICY_API, { method: 'GET' });
        const legacyBody = await responseJson(legacyResponse, 'Could not load the CPO duty policy.');
        setPolicies([normalizeLegacyPolicy(legacyBody)]);
        setPolicyMode('legacy');
        setNextCursor(null);
        return;
      }

      const params = new URLSearchParams({ limit: String(PAGE_LIMIT) });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${POLICY_API}?${params.toString()}`, { method: 'GET' });
      if (response.status === 404 && !cursor) {
        const legacyResponse = await authenticatedRequest(LEGACY_POLICY_API, { method: 'GET' });
        const legacyBody = await responseJson(legacyResponse, 'Could not load the CPO duty policy.');
        setPolicies([normalizeLegacyPolicy(legacyBody)]);
        setPolicyMode('legacy');
        setNextCursor(null);
        return;
      }
      const body = await responseJson(response, 'Could not load duty policies.');
      const items = readItems(body, ['items', 'policies']);
      if (items.some((policy) => !policy?.id || !Number.isInteger(Number(policy?.version)))) {
        throw new Error('The duty policy list contains an invalid policy record.');
      }
      setPolicies((current) => append ? [...current, ...items] : items);
      setPolicyMode('multi');
      const payload = body?.data ?? body;
      setNextCursor(payload?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load duty policies.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

  const visiblePolicies = useMemo(() => {
    const query = policySearch.trim().toLowerCase();
    if (!query) return policies;
    return policies.filter((policy) => `${policy.name ?? ''} ${policy.id}`.toLowerCase().includes(query));
  }, [policies, policySearch]);

  const savePolicy = async (values) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (policyMode === 'legacy') {
        const response = await authenticatedRequest(LEGACY_POLICY_API, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expected_version: Number(editingPolicy.version),
            max_continuous_duty_minutes: values.max_continuous_duty_minutes,
          }),
        });
        const body = await responseJson(response, 'Could not update the CPO duty policy.');
        const savedPolicy = normalizeLegacyPolicy(body);
        setPolicies([savedPolicy]);
        setEditingPolicy(null);
        setNotice('CPO-wide duty policy updated successfully.');
        return;
      }

      const creating = !editingPolicy?.id;
      const endpoint = creating
        ? POLICY_API
        : `${POLICY_API}/${encodeURIComponent(editingPolicy.id)}`;
      const response = await authenticatedRequest(endpoint, {
        method: creating ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          expected_version: creating ? 0 : Number(editingPolicy.version),
        }),
      });
      const saved = readPolicy(await responseJson(response, 'Could not save duty policy.'));
      if (!saved.id || !Number.isInteger(Number(saved.version))) {
        throw new Error('The API response is missing the saved policy ID or version.');
      }
      setPolicies((current) => creating
        ? [saved, ...current]
        : current.map((policy) => policy.id === saved.id ? saved : policy));
      setEditingPolicy(null);
      setNotice(creating ? 'Duty policy created successfully.' : 'Duty policy updated successfully.');
    } catch (requestError) {
      setError(requestError.message || 'Could not save duty policy.');
    } finally {
      setSaving(false);
    }
  };

  const fetchDrivers = useCallback(async (cursor = null, append = false) => {
    if (append) setLoadingMoreDrivers(true);
    else setLoadingDrivers(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: String(PAGE_LIMIT) });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/drivers?${params.toString()}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load the driver roster.');
      const items = readItems(body, ['drivers', 'items']);
      const payload = body?.data ?? body;
      setDrivers((current) => {
        const existing = new Set(append ? current.map((driver) => String(driverId(driver))) : []);
        const additions = items.filter((driver) => {
          const id = String(driverId(driver));
          if (!id || existing.has(id)) return false;
          existing.add(id);
          return true;
        });
        return append ? [...current, ...additions] : additions;
      });
      setDriverCursor(payload?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load the driver roster.');
    } finally {
      setLoadingDrivers(false);
      setLoadingMoreDrivers(false);
    }
  }, [authenticatedRequest]);

  const openAssignments = (policy) => {
    setAssignmentPolicy(policy);
    setDrivers([]);
    setDriverCursor(null);
    setDriverSearch('');
    setSelectedDriverIds((policy.driver_ids ?? []).map(String));
    fetchDrivers();
  };

  const saveAssignments = async () => {
    if (!assignmentPolicy) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await authenticatedRequest(
        `${POLICY_API}/${encodeURIComponent(assignmentPolicy.id)}/drivers`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            driver_ids: selectedDriverIds,
            expected_version: Number(assignmentPolicy.version),
          }),
        },
      );
      const saved = readPolicy(await responseJson(response, 'Could not save driver assignments.'));
      if (!saved.id || !Number.isInteger(Number(saved.version))) {
        throw new Error('The API response is missing the updated policy ID or version.');
      }
      setPolicies((current) => current.map((policy) => policy.id === saved.id ? saved : policy));
      setAssignmentPolicy(null);
      setNotice('Driver assignments saved successfully.');
    } catch (requestError) {
      setError(requestError.message || 'Could not save driver assignments.');
    } finally {
      setSaving(false);
    }
  };

  const assignedElsewhere = (driver) => policies.some((policy) =>
    policy.id !== assignmentPolicy?.id && (policy.driver_ids ?? []).map(String).includes(String(driverId(driver))),
  );

  return (
    <CowPageFrame
      title="Duty policies"
      subtitle={policyMode === 'legacy' ? 'Manage the current CPO-wide continuous-duty limit.' : 'Create shift limits and assign drivers to the policy that applies to them.'}
      activeKey="policy"
      tabs={cowDriverTabs}
      action={(
        policyMode !== 'legacy' && (
          <button type="button" onClick={() => { setError(''); setEditingPolicy({}); }} className={primaryButtonClass}>
            <Plus size={16} /> Create policy
          </button>
        )
      )}
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{notice}</div>}

      <section className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-700 p-6 text-white shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-100 ring-1 ring-white/15"><Settings2 size={22} /></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200">CoW operations</p>
            <h2 className="mt-1 text-2xl font-bold">Driver duty policies</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/85">
              {policyMode === 'legacy'
                ? 'Review and update the continuous-duty limit applied across the CPO driver roster.'
                : 'Create different continuous-duty limits for your teams. Assign each driver to one policy; the system applies that limit to their shifts.'}
            </p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h3 className="font-bold text-slate-900">{policyMode === 'legacy' ? 'CPO duty policy' : 'Policy roster'}</h3>
            <p className="mt-1 text-xs text-slate-500">{policies.length} {policies.length === 1 ? 'policy' : 'policies'} loaded</p>
          </div>
          <div className="flex gap-2">
            <label className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={policySearch} onChange={(event) => setPolicySearch(event.target.value)} placeholder="Search policies…" className={`${inputClass} pl-9 sm:w-64`} />
            </label>
            <button type="button" onClick={() => loadPolicies()} disabled={loading || refreshing} className={`${secondaryButtonClass} px-3`} aria-label="Refresh policies">
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 size={21} className="mr-2 animate-spin text-emerald-600" />Loading policies…</div>
        ) : visiblePolicies.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Clock3 size={25} /></span>
            <h3 className="mt-4 font-semibold text-slate-900">{policies.length ? 'No matching policies' : policyMode === 'legacy' ? 'CPO duty policy unavailable' : 'No duty policies yet'}</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              {policies.length
                ? 'Try another policy name or ID.'
                : policyMode === 'legacy'
                  ? 'The CPO-wide duty policy could not be loaded.'
                  : 'Create a duty policy to set shift limits and assign drivers.'}
            </p>
            {!policies.length && policyMode !== 'legacy' && <button type="button" onClick={() => setEditingPolicy({})} className={`${primaryButtonClass} mt-5`}><Plus size={16} /> Create first policy</button>}
          </div>
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5">
            {visiblePolicies.map((policy) => {
              const assignedCount = Number(policy.driver_count ?? policy.driver_ids?.length ?? 0);
              return (
                <article key={policy.id} className="flex flex-col rounded-2xl border border-slate-200 p-5 transition hover:border-emerald-200 hover:shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Clock3 size={19} /></div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">v{policy.version}</span>
                  </div>
                  <h4 className="mt-4 truncate text-lg font-bold text-slate-900" title={policy.name}>{policy.name || 'Unnamed policy'}</h4>
                  <p className="mt-1 text-sm text-slate-500">Maximum continuous duty</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-800">{policy.max_continuous_duty_minutes ?? '—'} <span className="text-sm font-semibold text-slate-500">minutes</span></p>
                  {policyMode === 'legacy' ? (
                    <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">CPO-wide limit · applies to the CPO roster</p>
                  ) : (
                    <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
                      <UsersRound size={16} className="text-emerald-700" />
                      <span><strong className="text-slate-900">{assignedCount}</strong> {assignedCount === 1 ? 'driver' : 'drivers'} assigned</span>
                    </div>
                  )}
                  {policy.updated_at && <p className="mt-3 text-xs text-slate-400">Updated {formatUpdatedAt(policy.updated_at)}</p>}
                  <div className="mt-auto flex flex-wrap gap-2 pt-5">
                    {policyMode !== 'legacy' && <button type="button" onClick={() => openAssignments(policy)} className={`${primaryButtonClass} flex-1`}><UsersRound size={15} /> Assign drivers</button>}
                    <button type="button" onClick={() => { setError(''); setEditingPolicy(policy); }} className={secondaryButtonClass}>Edit</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {nextCursor && !loading && (
          <div className="border-t border-slate-100 p-4 text-center">
            <button type="button" onClick={() => loadPolicies(nextCursor, true)} disabled={refreshing} className={secondaryButtonClass}>
              {refreshing && <Loader2 size={15} className="animate-spin" />}
              {refreshing ? 'Loading…' : 'Load more policies'}
            </button>
          </div>
        )}
      </section>

      {editingPolicy && (
        <PolicyForm
          key={editingPolicy.id ?? 'new'}
          policy={editingPolicy.id ? editingPolicy : null}
          legacy={policyMode === 'legacy'}
          saving={saving}
          error={error}
          onClose={() => !saving && setEditingPolicy(null)}
          onSubmit={savePolicy}
        />
      )}
      {assignmentPolicy && (
        <DriverAssignment
          policy={assignmentPolicy}
          drivers={drivers.map((driver) => ({
            ...driver,
            alreadyAssigned: assignedElsewhere(driver),
          }))}
          loading={loadingDrivers}
          error={error}
          loadingMore={loadingMoreDrivers}
          nextCursor={driverCursor}
          saving={saving}
          search={driverSearch}
          selectedIds={selectedDriverIds}
          onSearchChange={setDriverSearch}
          onToggle={(id) => {
            if (!id) return;
            setSelectedDriverIds((current) => current.includes(id)
              ? current.filter((selectedId) => selectedId !== id)
              : [...current, id]);
          }}
          onLoadMore={() => fetchDrivers(driverCursor, true)}
          onClose={() => !saving && setAssignmentPolicy(null)}
          onSave={saveAssignments}
        />
      )}
    </CowPageFrame>
  );
}
