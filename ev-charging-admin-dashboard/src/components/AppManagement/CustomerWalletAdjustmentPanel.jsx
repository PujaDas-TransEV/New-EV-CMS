import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, IndianRupee, Loader2, ShieldAlert, ShieldCheck, Wallet } from 'lucide-react';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';

export const WALLET_REASON_CATEGORIES = [
  { value: 'GOODWILL', label: 'Goodwill' },
  { value: 'CHARGE_REFUND', label: 'Charge refund' },
  { value: 'BILLING_MISTAKE', label: 'Billing mistake' },
  { value: 'PAID_NOT_CREDITED', label: 'Paid not credited' },
  { value: 'RETURNED_OUTSIDE_APP', label: 'Returned outside app' },
  { value: 'WRITE_OFF', label: 'Write off' },
  { value: 'OTHER', label: 'Other' },
];

export const generateIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wadj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

export function CustomerWalletAdjustmentForm({ customer, authenticatedRequest, onSuccess, onCancel }) {
  const [action, setAction] = useState('CREDIT_OFFICE');
  const [direction, setDirection] = useState('CREDIT');
  const [amount, setAmount] = useState('');
  const [reasonCategory, setReasonCategory] = useState('GOODWILL');
  const [note, setNote] = useState('');
  const [supportTicketId, setSupportTicketId] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    setIdempotencyKey(generateIdempotencyKey());
    setError('');
    setResult(null);
  }, [customer?.id]);

  const handleActionChange = (nextAction) => {
    setAction(nextAction);
    if (nextAction === 'CREDIT_OFFICE') {
      setDirection('CREDIT');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!customer?.id) return;
    const trimmedAmount = amount.trim();
    if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(trimmedAmount) || Number(trimmedAmount) <= 0) {
      setError('Enter a positive INR amount with at most 2 decimal places.');
      return;
    }
    const trimmedNote = note.trim();
    if (trimmedNote.length < 5 || trimmedNote.length > 500) {
      setError('Internal staff note must be between 5 and 500 characters.');
      return;
    }

    setSubmitting(true);
    setError('');
    setResult(null);
    try {
      const payload = {
        action,
        direction: action === 'CREDIT_OFFICE' ? 'CREDIT' : direction,
        amount: trimmedAmount,
        reason_category: reasonCategory,
        note: trimmedNote,
      };
      if (supportTicketId.trim()) {
        payload.support_ticket_id = supportTicketId.trim();
      }

      const response = await authenticatedRequest(
        `${API_BASE_URL}/api/v1/cpo/customers/${encodeURIComponent(customer.id)}/wallet-adjustments`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(payload),
        },
      );

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errObj = body?.error || body;
        setError(errObj?.message || body?.detail || `Wallet adjustment failed (${response.status}).`);
        return;
      }

      setResult(body);
      setAmount('');
      setNote('');
      setSupportTicketId('');
      setIdempotencyKey(generateIdempotencyKey());
      if (onSuccess) onSuccess(body);
    } catch (err) {
      setError(err.message || 'Could not reach the server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">
              {result.replayed ? 'Idempotent replay — existing adjustment returned.' : 'Wallet adjustment applied successfully.'}
            </p>
            <p className="mt-0.5 text-xs">
              New balance: <strong>{result.wallet_currency || 'INR'} {result.wallet_balance}</strong>
              {result.adjustment?.id ? ` · Adjustment ID: ${result.adjustment.id}` : ''}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-700">
          Adjustment action *
          <select
            value={action}
            onChange={(e) => handleActionChange(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            <option value="CREDIT_OFFICE">Office credit (CREDIT_OFFICE)</option>
            <option value="CORRECTION">Balance correction (CORRECTION)</option>
          </select>
        </label>

        <label className="text-xs font-semibold text-gray-700">
          Direction *
          <select
            value={action === 'CREDIT_OFFICE' ? 'CREDIT' : direction}
            disabled={action === 'CREDIT_OFFICE'}
            onChange={(e) => setDirection(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
          >
            <option value="CREDIT">Credit (+)</option>
            <option value="DEBIT">Debit (-)</option>
          </select>
        </label>

        <label className="text-xs font-semibold text-gray-700">
          Amount (INR) *
          <div className="relative mt-1.5">
            <IndianRupee size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              required
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 150.00"
              className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-8 pr-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </label>

        <label className="text-xs font-semibold text-gray-700">
          Reason category *
          <select
            value={reasonCategory}
            onChange={(e) => setReasonCategory(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            {WALLET_REASON_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>{cat.label}</option>
            ))}
          </select>
        </label>

        <label className="text-xs font-semibold text-gray-700 sm:col-span-2">
          Support ticket ID (optional dispute UUID)
          <input
            type="text"
            value={supportTicketId}
            onChange={(e) => setSupportTicketId(e.target.value)}
            placeholder="Optional dispute ticket UUID for this customer"
            className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <label className="text-xs font-semibold text-gray-700 sm:col-span-2">
          Internal staff note (5–500 chars, never shown to customer) *
          <textarea
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Explain why this wallet adjustment is being issued..."
            className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
        <span className="font-mono text-[11px] text-gray-400" title={idempotencyKey}>
          Idempotency-Key: {idempotencyKey.slice(0, 18)}…
        </span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Wallet size={15} />}
            {submitting ? 'Applying…' : 'Apply adjustment'}
          </button>
        </div>
      </div>
    </form>
  );
}

export function CustomerBlockControls({ customer, authenticatedRequest, onStatusUpdated }) {
  const [blockOpen, setBlockOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [openReasons, setOpenReasons] = useState([]);

  const isBlocked = String(customer?.status || '').toUpperCase() === 'BLOCKED';

  const handleBlock = async (event) => {
    event.preventDefault();
    if (!customer?.id) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      setError('Block reason must be between 5 and 500 characters.');
      return;
    }

    setLoading(true);
    setError('');
    setOpenReasons([]);
    try {
      const response = await authenticatedRequest(
        `${API_BASE_URL}/api/v1/cpo/customers/${encodeURIComponent(customer.id)}/block`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: trimmed }),
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errObj = body?.error || body;
        setError(errObj?.message || `Could not block customer (${response.status}).`);
        if (Array.isArray(errObj?.reasons)) {
          setOpenReasons(errObj.reasons);
        }
        return;
      }
      setBlockOpen(false);
      setReason('');
      if (onStatusUpdated) onStatusUpdated(body);
    } catch (err) {
      setError(err.message || 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleUnblock = async () => {
    if (!customer?.id) return;
    setLoading(true);
    setError('');
    setOpenReasons([]);
    try {
      const response = await authenticatedRequest(
        `${API_BASE_URL}/api/v1/cpo/customers/${encodeURIComponent(customer.id)}/unblock`,
        { method: 'POST' },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errObj = body?.error || body;
        setError(errObj?.message || `Could not unblock customer (${response.status}).`);
        return;
      }
      if (onStatusUpdated) onStatusUpdated(body);
    } catch (err) {
      setError(err.message || 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <p className="font-semibold">{error}</p>
          {openReasons.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {openReasons.map((r) => (
                <span key={r} className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200">
                  {r.replaceAll('_', ' ')}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {isBlocked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
          <div>
            <p className="text-xs font-bold uppercase text-red-800">Account Blocked</p>
            {customer?.blocked_reason && (
              <p className="mt-0.5 text-xs text-red-700">Reason: {customer.blocked_reason}</p>
            )}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleUnblock}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            Unblock Customer
          </button>
        </div>
      ) : (
        <>
          {!blockOpen ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setOpenReasons([]);
                setBlockOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <ShieldAlert size={14} />
              Block Customer
            </button>
          ) : (
            <form onSubmit={handleBlock} className="space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-4">
              <label className="block text-xs font-semibold text-red-900">
                Internal block reason (5–500 chars) *
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why this customer is being blocked..."
                  className="mt-1.5 w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-red-500"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBlockOpen(false)}
                  disabled={loading}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {loading && <Loader2 size={13} className="animate-spin" />}
                  Confirm Block
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
