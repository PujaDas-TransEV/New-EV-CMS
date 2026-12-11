import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileClock,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Truck,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../Authentication/AuthContext';
import { COW_MULTI_DUTY_POLICIES_ENABLED, cowDriverTabs, CowPageFrame } from '../CowShared';

const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';
const COW_API = `${API_BASE_URL}/api/v1/cpo/cow`;
const DRIVERS_API = `${COW_API}/drivers`;
const POLICY_API = `${COW_API}/duty-policy`;
const POLICIES_API = `${COW_API}/duty-policies`;
const DUTY_HISTORY_LIMIT = 50;

const getList = (body, keys) => {
  if (Array.isArray(body)) return body;
  for (const key of keys) {
    if (Array.isArray(body?.[key])) return body[key];
    if (Array.isArray(body?.data?.[key])) return body.data[key];
  }
  if (Array.isArray(body?.data)) return body.data;
  return [];
};

const getDriverId = (driver) =>
  driver?.driver?.id ?? driver?.driver_id ?? driver?.id ?? driver?.user_id ?? '';

const normalizeLegacyDutyPolicy = (body) => {
  const payload = body?.data ?? body;
  const policy = payload?.policy ?? payload?.duty_policy ?? body?.policy ?? body?.duty_policy ?? payload;
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
    throw new Error('The CPO duty-policy response has an unexpected format.');
  }
  return {
    ...policy,
    id: 'legacy-cpo-duty-policy',
    name: 'CPO-wide duty policy',
    is_cpo_wide: true,
  };
};

const getDriverDutyPolicy = (driver, policies) => {
  const driverId = String(getDriverId(driver));
  const embeddedPolicy = driver?.duty_policy ?? driver?.policy;
  const policyId = driver?.duty_policy_id ?? driver?.policy_id ??
    (typeof embeddedPolicy === 'string' ? embeddedPolicy : embeddedPolicy?.id);
  const policy = policies.find((item) => String(item.id) === String(policyId)) ??
    (driverId && policies.find((item) => (item.driver_ids ?? []).map(String).includes(driverId)));
  if (policy) return policy;
  if (policyId) {
    return {
      id: policyId,
      name: driver?.duty_policy_name ?? embeddedPolicy?.name ?? 'Assigned policy',
      max_continuous_duty_minutes: driver?.max_continuous_duty_minutes,
    };
  }
  if (embeddedPolicy && typeof embeddedPolicy === 'object') return embeddedPolicy;
  if (driver?.duty_policy_name) {
    return {
      name: driver.duty_policy_name,
      max_continuous_duty_minutes: driver.max_continuous_duty_minutes,
    };
  }
  return policies.find((item) => item.is_cpo_wide) ?? null;
};

const getDriverName = (driver) =>
  driver?.driver?.full_name ??
  driver?.full_name ??
  driver?.name ??
  [driver?.first_name, driver?.last_name].filter(Boolean).join(' ') ??
  'Unnamed driver';

const getDriverStatus = (driver) =>
  String(driver?.status ?? driver?.driver_status ?? driver?.account_status ?? 'UNKNOWN')
    .replaceAll('_', ' ')
    .toLowerCase();

const getPolicy = (body) => {
  const payload = body?.data ?? body;
  return payload?.policy ?? payload?.duty_policy ?? payload ?? {};
};

const getPolicyVersion = (body) => {
  const payload = body?.data ?? body;
  const policy = getPolicy(body);
  const version = payload?.expected_version ?? payload?.version ??
    policy?.expected_version ?? policy?.version;
  if (version === undefined || version === null) return null;
  const numericVersion = Number(version);
  return Number.isFinite(numericVersion) ? numericVersion : null;
};

const getEditablePolicy = (policy) => {
  const { expected_version, version, ...editablePolicy } = policy;
  return editablePolicy;
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const isSuspended = (driver) =>
  /suspend|inactive|blocked/i.test(
    `${driver?.status ?? ''} ${driver?.driver_status ?? ''} ${driver?.account_status ?? ''}`,
  );

const isActiveDuty = (duty) => {
  const status = String(duty?.status ?? duty?.duty_status ?? '').toLowerCase();
  if (/complete|ended|closed|cancelled|inactive/.test(status)) return false;
  return /active|ongoing|started|in.progress/.test(status) ||
    !(duty?.ended_at ?? duty?.end_time ?? duty?.ended_on);
};

const responseError = async (response, fallback) => {
  const body = await response.json().catch(() => ({}));
  return body?.message ?? body?.detail ?? body?.error ?? fallback;
};

function StatusBadge({ status }) {
  const suspended = /suspend|inactive|blocked/i.test(status);
  const active = /active|available|on duty/i.test(status) && !suspended;
  const style = suspended
    ? 'bg-red-50 text-red-700 ring-red-200'
    : active
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : 'bg-slate-100 text-slate-600 ring-slate-200';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${suspended ? 'bg-red-500' : active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {status}
    </span>
  );
}

function EmptyState({ icon: Icon, title, description }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon size={25} />
      </div>
      <h3 className="font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
    </div>
  );
}

function DriverDetails({
  driver,
  details,
  duties,
  loading,
  dutyPolicy,
  policiesLoading,
  policyError,
  onAction,
  onUnitHistory,
  onClose,
  actionLoading,
}) {
  const profile = details || driver;
  const activeDuty = duties.find(isActiveDuty);
  const suspended = isSuspended(profile);
  const phone = profile?.phone_number ?? profile?.phone ?? profile?.mobile_number;
  const email = profile?.email;

  return (
    <aside className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-sm" onMouseDown={onClose}>
      <section
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
        aria-label="Driver details"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close driver details">
              <ArrowLeft size={18} />
            </button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Driver profile</p>
              <h2 className="text-lg font-bold text-slate-900">Driver details</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X size={19} />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="animate-spin text-emerald-600" size={30} />
          </div>
        ) : (
          <div className="space-y-5 p-6">
            <div className="rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-5 text-white">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
                    <UserRound size={23} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold">{getDriverName(profile)}</h3>
                    <p className="mt-0.5 text-sm text-emerald-100">ID: {getDriverId(profile) || '—'}</p>
                  </div>
                </div>
                <StatusBadge status={getDriverStatus(profile)} />
              </div>
              <div className="mt-5 grid grid-cols-1 gap-2 text-sm text-emerald-50 sm:grid-cols-2">
                <p>{phone || 'Phone not provided'}</p>
                <p className="truncate">{email || 'Email not provided'}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current duty</p>
                <p className={`mt-2 text-sm font-semibold ${activeDuty ? 'text-emerald-700' : 'text-slate-600'}`}>
                  {activeDuty ? 'On duty' : 'Not on duty'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Duty records</p>
                <p className="mt-2 text-sm font-semibold text-slate-800">{duties.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Duty policy</p>
                <p className="mt-2 truncate text-sm font-semibold text-slate-800" title={dutyPolicy?.name}>
                  {policiesLoading ? 'Loading…' : dutyPolicy?.name ?? (policyError ? 'Unavailable' : 'Unassigned')}
                </p>
                {dutyPolicy?.max_continuous_duty_minutes && (
                  <p className="mt-1 text-xs text-slate-500">{dutyPolicy.max_continuous_duty_minutes} minutes max</p>
                )}
                <Link to="/charger-on-wheels/duty-policy" className="mt-2 inline-flex text-xs font-semibold text-emerald-700 hover:text-emerald-900">
                  Manage policies
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeDuty && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => onAction('end-duty', profile)}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"
                >
                  <Clock3 size={16} /> End duty
                </button>
              )}
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => onAction(suspended ? 'reinstate' : 'suspend', profile)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm disabled:opacity-60 ${
                  suspended
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
                }`}
              >
                {suspended ? <ShieldCheck size={16} /> : <AlertCircle size={16} />}
                {suspended ? 'Reinstate driver' : 'Suspend driver'}
              </button>
              <button
                type="button"
                onClick={() => onUnitHistory(profile)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Truck size={16} /> Unit history
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <FileClock size={17} className="text-emerald-700" /> Duty history
                </div>
                <span className="text-xs text-slate-400">{duties.length} records</span>
              </div>
              {duties.length === 0 ? (
                <p className="px-4 py-7 text-center text-sm text-slate-500">No duty records found for this driver.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {duties.map((duty, index) => {
                    const active = isActiveDuty(duty);
                    return (
                      <div key={duty?.duty_id ?? duty?.id ?? index} className="px-4 py-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-800">
                            {duty?.duty_id ? `Duty ${duty.duty_id}` : `Duty record ${index + 1}`}
                          </span>
                          <StatusBadge status={String(duty?.status ?? duty?.duty_status ?? (active ? 'Active' : 'Completed')).replaceAll('_', ' ').toLowerCase()} />
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-slate-500 sm:grid-cols-2">
                          <span>Started: {formatDate(duty?.started_at ?? duty?.start_time ?? duty?.started_on)}</span>
                          <span>Ended: {formatDate(duty?.ended_at ?? duty?.end_time ?? duty?.ended_on)}</span>
                        </div>
                        {(duty?.location || duty?.start_location) && (
                          <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin size={13} /> {duty.location ?? duty.start_location}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}

function DutyPolicy({ authenticatedRequest }) {
  const [policy, setPolicy] = useState({});
  const [policyVersion, setPolicyVersion] = useState(null);
  const [saveMethod, setSaveMethod] = useState('POST');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editedValues, setEditedValues] = useState({});
  const [isCreatingPolicy, setIsCreatingPolicy] = useState(false);
  const [createFields, setCreateFields] = useState([
    { id: 1, key: '', value: '', type: 'number' },
  ]);

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await authenticatedRequest(POLICY_API, { method: 'GET' });
      if (!response.ok) throw new Error(await responseError(response, 'Could not load duty policy.'));
      const body = await response.json();
      const nextPolicy = getPolicy(body);
      if (!nextPolicy || typeof nextPolicy !== 'object' || Array.isArray(nextPolicy)) {
        throw new Error('The duty policy response has an unexpected format.');
      }
      setPolicy(getEditablePolicy(nextPolicy));
      setPolicyVersion(getPolicyVersion(body));
      setEditedValues({});
    } catch (requestError) {
      setError(requestError.message || 'Could not load duty policy.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  const updateValue = (key, value, original) => {
    let nextValue = value;
    if (typeof original === 'number' && value !== '') {
      nextValue = Number(value);
      if (Number.isNaN(nextValue)) nextValue = value;
    }
    if (typeof original === 'boolean') nextValue = value === 'true';
    setEditedValues((current) => ({ ...current, [key]: nextValue }));
    setNotice('');
  };

  const savePolicy = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const updatedPolicy = { ...policy };
    try {
      Object.entries(editedValues).forEach(([key, value]) => {
        const original = policy[key];
        updatedPolicy[key] =
          original !== null && typeof original === 'object' && typeof value === 'string'
            ? JSON.parse(value)
            : value;
      });
    } catch {
      setError('Review the policy JSON values; one or more entries are not valid JSON.');
      setSaving(false);
      return;
    }
    try {
      const requestBody = saveMethod === 'POST'
        ? { ...updatedPolicy, expected_version: policyVersion ?? 0 }
        : updatedPolicy;
      const response = await authenticatedRequest(POLICY_API, {
        method: saveMethod,
        body: JSON.stringify(requestBody),
      });
      if (!response.ok) throw new Error(await responseError(response, 'Could not update duty policy.'));
      const body = await response.json().catch(() => null);
      const savedPolicy = body ? getPolicy(body) : null;
      if (savedPolicy && typeof savedPolicy === 'object' && Object.keys(savedPolicy).length > 0) {
        setPolicy(getEditablePolicy(savedPolicy));
      } else {
        setPolicy(updatedPolicy);
      }
      if (body && getPolicyVersion(body) !== null) {
        setPolicyVersion(getPolicyVersion(body));
      } else if (saveMethod === 'POST') {
        setPolicyVersion((currentVersion) => (currentVersion ?? 0) + 1);
      }
      setEditedValues({});
      setNotice(`Duty policy saved successfully via ${saveMethod}.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not update duty policy.');
    } finally {
      setSaving(false);
    }
  };

  const createPolicy = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const newPolicy = {};
    try {
      createFields.forEach((field) => {
        const key = field.key.trim();
        if (!key) throw new Error('Enter a name for every policy field.');
        if (Object.prototype.hasOwnProperty.call(newPolicy, key)) {
          throw new Error(`The policy field "${key}" is duplicated.`);
        }

        if (field.type === 'number') {
          if (field.value.trim() === '' || !Number.isFinite(Number(field.value))) {
            throw new Error(`Enter a valid number for "${key}".`);
          }
          newPolicy[key] = Number(field.value);
        } else if (field.type === 'boolean') {
          newPolicy[key] = field.value === 'true';
        } else if (field.type === 'json') {
          newPolicy[key] = JSON.parse(field.value);
        } else {
          newPolicy[key] = field.value;
        }
      });
    } catch (validationError) {
      setError(validationError.message || 'Check the policy values and try again.');
      return;
    }

    setSaving(true);
    try {
      const response = await authenticatedRequest(POLICY_API, {
        method: 'POST',
        body: JSON.stringify({ ...newPolicy, expected_version: 0 }),
      });
      if (!response.ok) throw new Error(await responseError(response, 'Could not create duty policy.'));
      const body = await response.json().catch(() => null);
      const responsePolicy =
        body?.policy ?? body?.duty_policy ?? body?.data?.policy;
      setPolicy(
        responsePolicy && typeof responsePolicy === 'object'
          ? getEditablePolicy(responsePolicy)
          : newPolicy,
      );
      setPolicyVersion(getPolicyVersion(body) ?? 1);
      setEditedValues({});
      setIsCreatingPolicy(false);
      setNotice('Duty policy created successfully.');
    } catch (requestError) {
      setError(requestError.message || 'Could not create duty policy.');
    } finally {
      setSaving(false);
    }
  };

  const addCreateField = () => {
    setCreateFields((currentFields) => [
      ...currentFields,
      {
        id: Math.max(0, ...currentFields.map((field) => field.id)) + 1,
        key: '',
        value: '',
        type: 'number',
      },
    ]);
  };

  const updateCreateField = (fieldId, property, value) => {
    setCreateFields((currentFields) =>
      currentFields.map((field) =>
        field.id === fieldId ? { ...field, [property]: value } : field,
      ),
    );
  };

  const hasChanges = Object.keys(editedValues).length > 0;
  const renderInput = (key, original) => {
    const value = Object.prototype.hasOwnProperty.call(editedValues, key)
      ? editedValues[key]
      : original;
    const label = key.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

    if (typeof original === 'boolean') {
      return (
        <label key={key} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
          <span>
            <span className="block text-sm font-semibold text-slate-800">{label}</span>
            <span className="mt-0.5 block text-xs text-slate-500">Enable or disable this policy option</span>
          </span>
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => updateValue(key, String(event.target.checked), original)}
            className="h-5 w-5 accent-emerald-700"
          />
        </label>
      );
    }

    if (original !== null && typeof original === 'object') {
      return (
        <label key={key} className="block rounded-xl border border-slate-200 p-4">
          <span className="mb-2 block text-sm font-semibold text-slate-800">{label}</span>
          <textarea
            rows={4}
            value={typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
            onChange={(event) => {
              const raw = event.target.value;
              try {
                updateValue(key, JSON.parse(raw), original);
              } catch {
                setEditedValues((current) => ({ ...current, [key]: raw }));
                setNotice('');
              }
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
      );
    }

    return (
      <label key={key} className="block rounded-xl border border-slate-200 p-4">
        <span className="mb-2 block text-sm font-semibold text-slate-800">{label}</span>
        <input
          type={typeof original === 'number' ? 'number' : 'text'}
          value={value ?? ''}
          onChange={(event) => updateValue(key, event.target.value, original)}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
        />
      </label>
    );
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-700 p-6 text-white shadow-lg shadow-emerald-900/10 sm:p-8">
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full border-[28px] border-white/5" />
        <div className="absolute -bottom-24 right-24 h-44 w-44 rounded-full bg-teal-400/10 blur-2xl" />
        <div className="relative flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-100 ring-1 ring-white/15">
            <Settings2 size={22} />
          </div>
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-200">CoW operations</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">Duty policy</h2>
            <p className="mt-2 text-sm leading-6 text-emerald-50/85">
              Set the rules that guide driver duty schedules and keep mobile charging operations consistent.
            </p>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</div>}
      {notice && <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Check size={17} />{notice}</div>}

      <form onSubmit={savePolicy} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-semibold text-slate-900">Policy parameters</h3>
            <p className="mt-1 text-xs text-slate-500">Edit the available settings and save your changes.</p>
          </div>
          <button type="button" onClick={loadPolicy} disabled={loading || saving} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-50" aria-label="Reload duty policy">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-slate-500"><Loader2 className="mr-2 animate-spin text-emerald-600" size={19} />Loading duty policy...</div>
        ) : Object.keys(policy).length === 0 ? (
          <div className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-6 py-10 sm:px-10 sm:py-12">
            <div className="absolute -right-12 -top-14 h-52 w-52 rounded-full bg-emerald-100/70" />
            <div className="relative mx-auto max-w-xl text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-md shadow-emerald-900/5 ring-1 ring-emerald-100">
                <Settings2 size={28} />
              </div>
              <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Policy setup</p>
              <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Create your duty policy</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                Define the duty rules for your Charger on Wheels drivers. Add the policy fields your CPO configuration requires.
              </p>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setCreateFields([{ id: 1, key: '', value: '', type: 'number' }]);
                  setIsCreatingPolicy(true);
                }}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-700/20 transition hover:-translate-y-0.5 hover:bg-emerald-800"
              >
                <Plus size={17} /> Create duty policy
              </button>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-600" /> Custom policy fields</span>
                <span className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-600" /> Version-aware creation</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(policy).map(([key, value]) => renderInput(key, value))}
          </div>
        )}

        {!loading && Object.keys(policy).length > 0 && (
          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button type="button" disabled={!hasChanges || saving} onClick={() => setEditedValues({})} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40">Discard</button>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
              Save via
              <select
                value={saveMethod}
                onChange={(event) => setSaveMethod(event.target.value)}
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-emerald-500"
              >
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
              </select>
            </label>
            <button type="submit" disabled={!hasChanges || saving} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {saving ? 'Saving...' : 'Save policy'}
            </button>
          </div>
        )}
      </form>

      {isCreatingPolicy && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={() => !saving && setIsCreatingPolicy(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-duty-policy-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-700 px-6 py-6 text-white sm:px-8">
              <div className="absolute -right-8 -top-16 h-44 w-44 rounded-full border-[24px] border-white/5" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-white/10 p-2.5 text-emerald-100 ring-1 ring-white/15">
                    <Settings2 size={21} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200">Policy setup</p>
                    <h3 id="create-duty-policy-title" className="mt-1 text-xl font-bold">Create duty policy</h3>
                    <p className="mt-1 text-sm text-emerald-50/80">Add the settings required by your CPO policy.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreatingPolicy(false)}
                  disabled={saving}
                  aria-label="Close create duty policy"
                  className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <form onSubmit={createPolicy} className="space-y-5 p-5 sm:p-8">
              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle size={17} className="mt-0.5 shrink-0" /> {error}
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-slate-900">Policy settings</h4>
                  <p className="mt-1 text-xs text-slate-500">Choose a field name, data type and value.</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Version 0</span>
              </div>

              <div className="space-y-3">
                {createFields.map((field, index) => (
                  <div key={field.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Setting {String(index + 1).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCreateFields((fields) => fields.filter((item) => item.id !== field.id))}
                        disabled={createFields.length === 1 || saving}
                        aria-label={`Remove setting ${index + 1}`}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">Field name</span>
                        <input
                          value={field.key}
                          onChange={(event) => updateCreateField(field.id, 'key', event.target.value)}
                          placeholder="Policy field key"
                          aria-label="Policy field name"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">Value type</span>
                        <select
                          value={field.type}
                          onChange={(event) => {
                            const nextType = event.target.value;
                            updateCreateField(field.id, 'type', nextType);
                            if (nextType === 'boolean') updateCreateField(field.id, 'value', 'true');
                          }}
                          aria-label="Policy field type"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        >
                          <option value="number">Number</option>
                          <option value="string">Text</option>
                          <option value="boolean">Boolean</option>
                          <option value="json">JSON</option>
                        </select>
                      </label>
                    </div>
                    <label className="mt-3 block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-600">Value</span>
                      {field.type === 'boolean' ? (
                        <select
                          value={field.value || 'true'}
                          onChange={(event) => updateCreateField(field.id, 'value', event.target.value)}
                          aria-label="Policy boolean value"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                        >
                          <option value="true">Enabled / true</option>
                          <option value="false">Disabled / false</option>
                        </select>
                      ) : field.type === 'json' ? (
                        <textarea
                          rows={3}
                          value={field.value}
                          onChange={(event) => updateCreateField(field.id, 'value', event.target.value)}
                          placeholder='Enter valid JSON, e.g. ["A", "B"]'
                          aria-label="Policy JSON value"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      ) : (
                        <input
                          type={field.type === 'number' ? 'number' : 'text'}
                          value={field.value}
                          onChange={(event) => updateCreateField(field.id, 'value', event.target.value)}
                          placeholder="Enter value"
                          aria-label="Policy field value"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      )}
                    </label>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addCreateField}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-emerald-300 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50 disabled:opacity-50"
              >
                <Plus size={16} /> Add Another Setting
              </button>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsCreatingPolicy(false)}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {saving ? 'Creating policy...' : 'Create duty policy'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default function ChargerOnWheels() {
  const { authenticatedRequest } = useAuth();
  const activeTab = 'drivers';
  const [drivers, setDrivers] = useState([]);
  const [dutyPolicies, setDutyPolicies] = useState([]);
  const [policiesLoading, setPoliciesLoading] = useState(true);
  const [policyError, setPolicyError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [driverDetails, setDriverDetails] = useState(null);
  const [duties, setDuties] = useState([]);
  const [unitHistory, setUnitHistory] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionMessage, setActionMessage] = useState('');

  const fetchDrivers = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const filters = new URLSearchParams();
      if (query.trim()) filters.set('q', query.trim());
      if (statusFilter !== 'all') filters.append('status', statusFilter === 'suspended' ? 'SUSPENDED' : 'ACTIVE');
      filters.set('limit', '100');
      if (cursor) filters.set('cursor', cursor);
      const queryString = filters.toString();
      const response = await authenticatedRequest(
        queryString ? `${DRIVERS_API}?${queryString}` : DRIVERS_API,
        { method: 'GET' },
      );
      if (!response.ok) throw new Error(await responseError(response, 'Could not load drivers.'));
      const body = await response.json();
      setDrivers(getList(body, ['drivers', 'items', 'results']));
      setNextCursor(body?.next_cursor ?? body?.data?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load drivers.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authenticatedRequest, cursor, query, statusFilter]);

  const fetchDutyPolicies = useCallback(async () => {
    setPoliciesLoading(true);
    setPolicyError('');
    try {
      const loadLegacyPolicy = async () => {
        const response = await authenticatedRequest(`${COW_API}/duty-policy`, { method: 'GET' });
        if (!response.ok) {
          throw new Error(await responseError(response, 'Could not load the CPO duty policy.'));
        }
        setDutyPolicies([normalizeLegacyDutyPolicy(await response.json())]);
      };

      if (!COW_MULTI_DUTY_POLICIES_ENABLED) {
        await loadLegacyPolicy();
        return;
      }

      const policies = [];
      const seenCursors = new Set();
      let cursor = null;
      let pageCount = 0;

      do {
        const params = new URLSearchParams({ limit: '100' });
        if (cursor) params.set('cursor', cursor);
        const response = await authenticatedRequest(`${POLICIES_API}?${params.toString()}`, { method: 'GET' });
        if (response.status === 404 && !cursor) {
          await loadLegacyPolicy();
          return;
        }
        if (!response.ok) throw new Error(await responseError(response, 'Could not load duty policies.'));
        const body = await response.json();
        const payload = body?.data ?? body;
        const items = Array.isArray(payload?.items)
          ? payload.items
          : Array.isArray(payload?.policies)
            ? payload.policies
            : Array.isArray(payload)
              ? payload
              : null;
        if (!items) throw new Error('The duty policy response has an unexpected format.');
        policies.push(...items);

        cursor = payload?.next_cursor ?? null;
        if (cursor && seenCursors.has(cursor)) {
          throw new Error('The duty policy API returned a repeated pagination cursor.');
        }
        if (cursor) seenCursors.add(cursor);
        pageCount += 1;
        if (cursor && pageCount >= 100) {
          throw new Error('Duty policy pagination exceeded the supported page limit.');
        }
      } while (cursor);

      setDutyPolicies(policies);
    } catch (requestError) {
      setDutyPolicies([]);
      setPolicyError(requestError.message || 'Could not load duty policies.');
    } finally {
      setPoliciesLoading(false);
    }
  }, [authenticatedRequest]);

  const fetchDriverDetails = useCallback(async (driver) => {
    const driverId = getDriverId(driver);
    if (!driverId) {
      setActionMessage('This driver record does not include a driver ID.');
      return;
    }
    setSelectedDriver(driver);
    setDriverDetails(null);
    setDuties([]);
    setDetailsLoading(true);
    setActionMessage('');
    try {
      const [profileResponse, dutyResponse] = await Promise.all([
        authenticatedRequest(`${DRIVERS_API}/${encodeURIComponent(driverId)}`, { method: 'GET' }),
        authenticatedRequest(
          `${DRIVERS_API}/${encodeURIComponent(driverId)}/duty?limit=${DUTY_HISTORY_LIMIT}`,
          { method: 'GET' },
        ),
      ]);
      if (!profileResponse.ok) throw new Error(await responseError(profileResponse, 'Could not load driver details.'));
      if (!dutyResponse.ok) throw new Error(await responseError(dutyResponse, 'Could not load driver duty history.'));
      const profileBody = await profileResponse.json();
      const dutyBody = await dutyResponse.json();
      setDriverDetails(profileBody?.driver ?? profileBody?.data?.driver ?? profileBody?.data ?? profileBody);
      setDuties(getList(dutyBody, ['duties', 'driver_duties', 'duty_records', 'items', 'records', 'history']));
    } catch (requestError) {
      setActionMessage(requestError.message || 'Could not load driver details.');
    } finally {
      setDetailsLoading(false);
    }
  }, [authenticatedRequest]);

  const fetchDriverUnitHistory = async (driver, cursor = '') => {
    const id = getDriverId(driver);
    if (!id) {
      setActionMessage('This driver record does not include a driver ID.');
      return;
    }
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(
        `${DRIVERS_API}/${encodeURIComponent(id)}/units/history?${params}`,
        { method: 'GET' },
      );
      if (!response.ok) throw new Error(await responseError(response, 'Could not load driver unit history.'));
      const body = await response.json();
      const items = getList(body, ['items', 'assignments', 'history']);
      setUnitHistory((current) => ({
        driver,
        items: cursor && current?.driver && getDriverId(current.driver) === id
          ? [...current.items, ...items]
          : items,
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
      setActionMessage('');
    } catch (requestError) {
      setActionMessage(requestError.message || 'Could not load driver unit history.');
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => fetchDrivers(), 300);
    return () => window.clearTimeout(timer);
  }, [fetchDrivers]);

  useEffect(() => {
    fetchDutyPolicies();
  }, [fetchDutyPolicies]);

  const filteredDrivers = useMemo(() => drivers.filter((driver) => {
    const matchesStatus = statusFilter === 'all' ||
      (statusFilter === 'suspended' ? isSuspended(driver) : !isSuspended(driver));
    const haystack = [
      getDriverName(driver),
      getDriverId(driver),
      driver?.email,
      driver?.phone,
      driver?.phone_number,
      driver?.vehicle_number,
      driver?.status,
    ].filter(Boolean).join(' ').toLowerCase();
    return matchesStatus && haystack.includes(query.trim().toLowerCase());
  }), [drivers, query, statusFilter]);

  const suspendedCount = drivers.filter(isSuspended).length;
  const activeCount = drivers.filter((driver) =>
    /active|available|on duty/i.test(getDriverStatus(driver)) && !isSuspended(driver),
  ).length;

  const performAction = async () => {
    if (!confirmAction) return;
    const driverId = getDriverId(confirmAction.driver);
    if (!driverId) return;
    const expectedVersion = Number(confirmAction.driver?.version);
    if (!Number.isInteger(expectedVersion)) {
      setActionMessage('This driver record is missing the version required to perform this action. Refresh the roster and try again.');
      return;
    }
    const actionUrl = `${DRIVERS_API}/${encodeURIComponent(driverId)}/${confirmAction.type}`;
    setActionLoading(true);
    setActionMessage('');
    try {
      const response = await authenticatedRequest(actionUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_version: expectedVersion }),
      });
      if (!response.ok) throw new Error(await responseError(response, `Could not ${confirmAction.type.replace('-', ' ')}.`));
      setConfirmAction(null);
      await fetchDrivers(true);
      if (selectedDriver) await fetchDriverDetails(selectedDriver);
    } catch (requestError) {
      setActionMessage(requestError.message || 'The driver action could not be completed.');
    } finally {
      setActionLoading(false);
    }
  };

  const activeActionName = confirmAction?.type.replace('-', ' ');

  return (
    <CowPageFrame
      title="Charger on Wheels"
      subtitle="Manage CoW drivers, review duty activity, and configure driver operations."
      activeKey="drivers"
      tabs={cowDriverTabs}
      action={
        <div className="flex shrink-0 items-center gap-2">
          <Link to="/charger-on-wheels/duty-policy" className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100">
            <Settings2 size={16} /> <span className="hidden sm:inline">Duty policies</span>
          </Link>
          <button type="button" onClick={() => { fetchDrivers(true); fetchDutyPolicies(); }} disabled={refreshing || policiesLoading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw size={16} className={refreshing || policiesLoading ? 'animate-spin' : ''} /><span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      }
    >
      <div className="mb-6">
        <h2 className="text-lg font-bold text-slate-900">Mobile charging operations</h2>
        <p className="mt-1 text-sm text-slate-500">Manage CoW drivers and review their duty activity.</p>
      </div>

          {actionMessage && !selectedDriver && (
            <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} />{actionMessage}<button onClick={() => setActionMessage('')} className="ml-auto" aria-label="Dismiss"><X size={16} /></button></div>
          )}

          {activeTab === 'policy' ? (
            <DutyPolicy authenticatedRequest={authenticatedRequest} />
          ) : (
            <>
              <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { label: 'Total drivers', value: drivers.length, icon: UsersRound, color: 'bg-emerald-50 text-emerald-700' },
                  { label: 'Active / available', value: activeCount, icon: Activity, color: 'bg-blue-50 text-blue-700' },
                  { label: 'Suspended', value: suspendedCount, icon: ShieldCheck, color: 'bg-rose-50 text-rose-700' },
                ].map((stat) => (
                  <div key={stat.label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.color}`}><stat.icon size={20} /></div>
                    <div><p className="text-sm text-slate-500">{stat.label}</p><p className="mt-0.5 text-2xl font-bold text-slate-900">{loading ? '—' : stat.value}</p></div>
                  </div>
                ))}
              </div>

              {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}<button onClick={() => setError('')} className="ml-auto" aria-label="Dismiss"><X size={16} /></button></div>}
              {policyError && (
                <div role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <AlertCircle size={17} className="shrink-0" />
                  <span className="flex-1">Duty policy assignments could not be loaded: {policyError}</span>
                  <Link to="/charger-on-wheels/duty-policy" className="font-semibold underline underline-offset-2">Open duty policies</Link>
                </div>
              )}

              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div>
                    <h3 className="font-bold text-slate-900">Driver directory</h3>
                    <p className="mt-1 text-xs text-slate-500">{filteredDrivers.length} {filteredDrivers.length === 1 ? 'driver' : 'drivers'} shown</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label className="relative">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input value={query} onChange={(event) => { setQuery(event.target.value); setCursor(''); }} placeholder="Search drivers..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 sm:w-64" />
                    </label>
                    <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCursor(''); }} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">
                      <option value="all">All statuses</option>
                      <option value="active">Active / available</option>
                      <option value="suspended">Suspended</option>
                    </select>
                    <Link to="/charger-on-wheels/duty-policy" className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 sm:hidden">
                      <Settings2 size={16} /> Policies
                    </Link>
                  </div>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center py-20 text-sm text-slate-500"><Loader2 size={21} className="mr-2 animate-spin text-emerald-600" />Loading drivers...</div>
                ) : filteredDrivers.length === 0 ? (
                  <EmptyState icon={UsersRound} title={drivers.length ? 'No matching drivers' : 'No drivers found'} description={drivers.length ? 'Try another search term or status filter.' : 'Drivers returned by the CoW API will appear here.'} />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[920px] text-left">
                        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-5 py-3.5">Driver</th>
                            <th className="px-5 py-3.5">Contact</th>
                            <th className="px-5 py-3.5">Status</th>
                            <th className="px-5 py-3.5">Duty policy</th>
                            <th className="px-5 py-3.5">Vehicle</th>
                            <th className="px-5 py-3.5 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredDrivers.map((driver, index) => {
                            const driverId = getDriverId(driver);
                            const dutyPolicy = getDriverDutyPolicy(driver, dutyPolicies);
                            return (
                              <tr key={driverId || index} className="transition hover:bg-emerald-50/40">
                                <td className="px-5 py-4">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><UserRound size={18} /></div>
                                    <div><p className="font-semibold text-slate-900">{getDriverName(driver)}</p><p className="mt-0.5 text-xs text-slate-500">ID: {driverId || '—'}</p></div>
                                  </div>
                                </td>
                                <td className="px-5 py-4">
                                  <p className="max-w-[210px] truncate text-sm text-slate-700">{driver?.driver?.email ?? driver?.email ?? '—'}</p>
                                  <p className="mt-1 text-xs text-slate-500">{driver?.phone_number ?? driver?.phone ?? driver?.mobile_number ?? 'No phone'}</p>
                                </td>
                                <td className="px-5 py-4"><StatusBadge status={getDriverStatus(driver)} /></td>
                                <td className="px-5 py-4">
                                  <p className="max-w-[180px] truncate text-sm font-medium text-slate-700" title={dutyPolicy?.name}>
                                    {policiesLoading ? 'Loading…' : dutyPolicy?.name ?? (policyError ? 'Unavailable' : 'Unassigned')}
                                  </p>
                                  {dutyPolicy?.max_continuous_duty_minutes && <p className="mt-1 text-xs text-slate-500">{dutyPolicy.max_continuous_duty_minutes} min limit</p>}
                                </td>
                                <td className="px-5 py-4 text-sm text-slate-600">{driver?.vehicle_number ?? driver?.vehicle?.registration_number ?? driver?.vehicle_id ?? '—'}</td>
                                <td className="px-5 py-4 text-right">
                                  <button type="button" onClick={() => fetchDriverDetails(driver)} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100">
                                    View <ChevronRight size={16} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                      <span>Showing {filteredDrivers.length} of {drivers.length}</span>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Synced with CoW API</span>
                        {nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50">Next page</button>}
                      </div>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
      {selectedDriver && (
        <DriverDetails
          driver={selectedDriver}
          details={driverDetails}
          duties={duties}
          loading={detailsLoading}
          dutyPolicy={getDriverDutyPolicy(driverDetails || selectedDriver, dutyPolicies)}
          policiesLoading={policiesLoading}
          policyError={policyError}
          onClose={() => {
            setSelectedDriver(null);
            setDriverDetails(null);
            setUnitHistory(null);
            setActionMessage('');
          }}
          onAction={(type, driver) => setConfirmAction({ type, driver })}
          onUnitHistory={fetchDriverUnitHistory}
          actionLoading={actionLoading}
        />
      )}

      {unitHistory && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md" onMouseDown={() => setUnitHistory(null)}>
          <section role="dialog" aria-modal="true" aria-label="Driver unit assignment history" className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.35)] ring-1 ring-black/5" onMouseDown={(event) => event.stopPropagation()}>
            <div className="h-1 w-full shrink-0 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-emerald-50/50 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">Unit assignment history</h2>
                <p className="mt-0.5 text-sm text-slate-500">{getDriverName(unitHistory.driver)}</p>
              </div>
              <button type="button" onClick={() => setUnitHistory(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200/80 bg-white text-slate-500 shadow-sm transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800" aria-label="Close unit history"><X size={18} /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <div className="space-y-3">
              {unitHistory.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No unit assignment history found.</p> : unitHistory.items.map((item, index) => (
                <article key={item.id ?? `${item.unit_id}-${item.assigned_at}-${index}`} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-slate-900">{item.unit_code ?? item.unit?.code ?? item.unit_id ?? 'CoW unit'}</strong>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.ended_at ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'}`}>{item.ended_at ? 'Ended' : 'Current'}</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Assigned {formatDate(item.assigned_at)}{item.ended_at ? ` · Ended ${formatDate(item.ended_at)}` : ''}</p>
                  {(item.note || item.end_note) && <p className="mt-1 text-xs text-slate-600">{item.end_note ?? item.note}</p>}
                </article>
              ))}
            </div>
            {unitHistory.nextCursor && <div className="mt-4 flex justify-end"><button type="button" onClick={() => fetchDriverUnitHistory(unitHistory.driver, unitHistory.nextCursor)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Load older assignments</button></div>}
            </div>
          </section>
        </div>
      )}

      {selectedDriver && actionMessage && (
        <div role="alert" className="fixed bottom-5 right-5 z-[60] flex max-w-sm items-start gap-2 rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700 shadow-xl">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />{actionMessage}
          <button onClick={() => setActionMessage('')} className="ml-1 text-red-500" aria-label="Dismiss"><X size={16} /></button>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md" onMouseDown={() => !actionLoading && setConfirmAction(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="cow-confirm-title" className="w-full max-w-md overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.35)] ring-1 ring-black/5" onMouseDown={(event) => event.stopPropagation()}>
            <div className={`h-1 w-full ${confirmAction.type === 'suspend' ? 'bg-gradient-to-r from-red-500 to-rose-500' : 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500'}`} />
            <div className="p-6">
            <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${confirmAction.type === 'reinstate' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {confirmAction.type === 'reinstate' ? <ShieldCheck size={21} /> : <AlertCircle size={21} />}
            </div>
            <h2 id="cow-confirm-title" className="text-lg font-bold capitalize text-slate-900">Confirm {activeActionName}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {confirmAction.type === 'end-duty'
                ? `End the current duty for ${getDriverName(confirmAction.driver)}?`
                : `Are you sure you want to ${activeActionName} ${getDriverName(confirmAction.driver)}?`}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={actionLoading} onClick={() => setConfirmAction(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={actionLoading} onClick={performAction} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${confirmAction.type === 'suspend' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-700 hover:bg-emerald-800'}`}>
                {actionLoading && <Loader2 size={15} className="animate-spin" />}
                {actionLoading ? 'Working...' : `Confirm ${activeActionName}`}
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </CowPageFrame>
  );
}
