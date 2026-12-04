import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../Authentication/AuthContext';
import {
  COW_API,
  CowError,
  CowPageFrame,
  inputClass,
  primaryButtonClass,
  responseJson,
  secondaryButtonClass,
} from './CowShared';

export default function CowDutyPolicyPage() {
  const { authenticatedRequest } = useAuth();
  const [policy, setPolicy] = useState(null);
  const [minutes, setMinutes] = useState('480');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/duty-policy`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load duty policy.');
      const data = body?.policy ?? body?.duty_policy ?? body?.data?.policy ?? body?.data?.duty_policy ?? body?.data ?? body;
      setPolicy(data);
      setMinutes(String(data?.max_continuous_duty_minutes ?? 480));
    } catch (requestError) {
      setError(requestError.message || 'Could not load duty policy.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  const needsCreate = !policy || policy.version === 0 || policy.is_default;

  const savePolicy = async () => {
    const value = Number(minutes);
    if (!Number.isInteger(value) || value < 60 || value > 1440) {
      setError('Maximum continuous duty must be a whole number between 60 and 1440 minutes.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const body = {
        expected_version: Number(policy?.version ?? 0),
        max_continuous_duty_minutes: value,
      };
      const response = await authenticatedRequest(`${COW_API}/duty-policy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await responseJson(response, 'Could not save duty policy.');
      const saved = result?.policy ?? result?.duty_policy ?? result?.data?.policy ?? result?.data?.duty_policy ?? result?.data ?? null;
      setPolicy(saved && typeof saved === 'object' ? saved : { ...policy, ...body, version: (policy?.version ?? 0) + 1, is_default: false });
      setNotice(needsCreate ? 'Duty policy created successfully.' : 'Duty policy updated successfully.');
    } catch (requestError) {
      setError(requestError.message || 'Could not save duty policy.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <CowPageFrame title="Duty policy" subtitle="Set the maximum continuous shift duration for CoW drivers." activeKey="policy">
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{notice}</div>}
      <section className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-emerald-800 to-teal-700 p-6 text-white sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-100">Driver safety</p>
          <h2 className="mt-2 text-2xl font-bold">Continuous duty limit</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/90">The system automatically ends a driver’s duty when this limit is reached.</p>
        </div>
        <div className="p-6 sm:p-8">
          {loading ? <div className="py-8 text-center text-sm text-slate-500">Loading duty policy…</div> : (
            <>
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${policy?.is_default ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{policy?.is_default ? 'Default policy' : 'CPO policy'}</span>
                <span className="text-xs text-slate-500">Version {policy?.version ?? 0}</span>
              </div>
              <label className="block text-sm font-semibold text-slate-700">Maximum continuous duty (minutes)
                <input type="number" min="60" max="1440" step="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} className={`${inputClass} mt-2 text-base`} />
              </label>
              <p className="mt-2 text-xs text-slate-500">Allowed range: 60–1440 minutes (1–24 hours).</p>
              {policy?.updated_at && <p className="mt-3 text-xs text-slate-500">Last updated: {new Date(policy.updated_at).toLocaleString('en-IN')}</p>}
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={loadPolicy} disabled={saving} className={secondaryButtonClass}>Reload</button>
                {needsCreate
                  ? <button type="button" onClick={savePolicy} disabled={saving} className={primaryButtonClass}>{saving ? 'Creating…' : 'Create duty policy'}</button>
                  : <button type="button" onClick={savePolicy} disabled={saving} className={primaryButtonClass}>{saving ? 'Saving…' : 'Save changes'}</button>}
              </div>
            </>
          )}
        </div>
      </section>
    </CowPageFrame>
  );
}
