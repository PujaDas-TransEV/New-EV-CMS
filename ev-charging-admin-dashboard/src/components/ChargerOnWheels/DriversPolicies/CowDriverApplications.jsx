import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
  cowDriverTabs,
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

const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'ACTION_REQUIRED',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
];

const APPLICATION_ACTIONS = {
  START_REVIEW: { path: 'start-review', label: 'Start review', reason: false },
  REQUEST_CHANGES: { path: 'request-changes', label: 'Request changes', reason: true },
  APPROVE: { path: 'approve', label: 'Approve application', reason: false },
  REJECT: { path: 'reject', label: 'Reject application', reason: true },
};

const DOCUMENT_LABELS = {
  DRIVING_LICENCE: 'Driving licence',
  EPIC: 'Voter ID (EPIC)',
  AADHAAR: 'Aadhaar',
  PAN: 'PAN card',
};

const utf8Length = (value) => new TextEncoder().encode(value).length;

const formatPersonName = (application) =>
  application?.legal_name || application?.driver?.full_name || 'Driver application';

function ApplicationStatus({ status }) {
  const styles = {
    SUBMITTED: 'bg-blue-50 text-blue-700 ring-blue-200',
    UNDER_REVIEW: 'bg-amber-50 text-amber-800 ring-amber-200',
    ACTION_REQUIRED: 'bg-orange-50 text-orange-800 ring-orange-200',
    APPROVED: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    REJECTED: 'bg-red-50 text-red-700 ring-red-200',
    WITHDRAWN: 'bg-slate-100 text-slate-600 ring-slate-200',
    DRAFT: 'bg-slate-100 text-slate-600 ring-slate-200',
  };
  const label = String(status || 'UNKNOWN').replaceAll('_', ' ');
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status] || 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
      {label}
    </span>
  );
}

function InfoItem({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-800">{value || '—'}</dd>
    </div>
  );
}

function DocumentStatus({ status }) {
  const style = status === 'VERIFIED'
    ? 'bg-emerald-50 text-emerald-700'
    : status === 'REJECTED'
      ? 'bg-red-50 text-red-700'
      : 'bg-amber-50 text-amber-800';
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{String(status || 'UNKNOWN').replaceAll('_', ' ')}</span>;
}

export default function CowDriverApplications() {
  const { authenticatedRequest } = useAuth();
  const [applications, setApplications] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cursor, setCursor] = useState('');
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [pendingAction, setPendingAction] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [pendingDocumentAction, setPendingDocumentAction] = useState(null);
  const [documentReason, setDocumentReason] = useState('');
  const [documentActionError, setDocumentActionError] = useState('');
  const [documentActionLoading, setDocumentActionLoading] = useState(false);
  const [fileLoading, setFileLoading] = useState('');
  const [fileError, setFileError] = useState('');
  const [filePreview, setFilePreview] = useState(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/driver-applications?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load driver applications.');
      setApplications(responseItems(body));
      setNextCursor(body?.next_cursor ?? null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load driver applications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authenticatedRequest, cursor, query, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(loadApplications, 250);
    return () => window.clearTimeout(timer);
  }, [loadApplications]);

  useEffect(() => () => {
    if (filePreview?.url) URL.revokeObjectURL(filePreview.url);
  }, [filePreview]);

  const loadDetails = useCallback(async (applicationId) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const response = await authenticatedRequest(
        `${COW_API}/driver-applications/${encodeURIComponent(applicationId)}`,
        { method: 'GET' },
      );
      const body = await responseJson(response, 'Could not load this driver application.');
      const payload = body?.data ?? body;
      if (!payload?.application) throw new Error('The application detail response has an invalid format.');
      setDetail(payload);
    } catch (requestError) {
      setDetailError(requestError.message || 'Could not load this driver application.');
    } finally {
      setDetailLoading(false);
    }
  }, [authenticatedRequest]);

  const openDetails = (applicationId) => {
    setSelectedId(applicationId);
    setDetail(null);
    void loadDetails(applicationId);
  };

  const refresh = () => {
    setRefreshing(true);
    void loadApplications();
    if (selectedId) void loadDetails(selectedId);
  };

  const openApplicationAction = (action) => {
    setPendingAction(action);
    setActionReason('');
    setActionError('');
  };

  const submitApplicationAction = async (event) => {
    event.preventDefault();
    if (!detail?.application || !pendingAction) return;
    const action = APPLICATION_ACTIONS[pendingAction];
    const reason = actionReason.trim();
    const reasonBytes = utf8Length(reason);
    if (action.reason && (reasonBytes < 3 || reasonBytes > 1000)) {
      setActionError('Enter a reason between 3 and 1000 UTF-8 bytes.');
      return;
    }
    if (reason && (reasonBytes < 3 || reasonBytes > 1000)) {
      setActionError('If provided, a reason must be between 3 and 1000 UTF-8 bytes.');
      return;
    }

    setActionLoading(true);
    setActionError('');
    try {
      const body = { expected_version: detail.application.version };
      if (reason) body.reason = reason;
      const response = await authenticatedRequest(
        `${COW_API}/driver-applications/${encodeURIComponent(detail.application.id)}/${action.path}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      await responseJson(response, `Could not ${action.label.toLowerCase()}.`);
      setPendingAction('');
      await Promise.all([loadApplications(), loadDetails(detail.application.id)]);
    } catch (requestError) {
      setActionError(requestError.message || `Could not ${action.label.toLowerCase()}.`);
    } finally {
      setActionLoading(false);
    }
  };

  const openDocumentAction = (document, action) => {
    setPendingDocumentAction({ document, action });
    setDocumentReason('');
    setDocumentActionError('');
  };

  const submitDocumentAction = async (event) => {
    event.preventDefault();
    if (!detail?.application || !pendingDocumentAction) return;
    const { document, action } = pendingDocumentAction;
    const reason = documentReason.trim();
    const reasonBytes = utf8Length(reason);
    if (action === 'reject' && (reasonBytes < 3 || reasonBytes > 1000)) {
      setDocumentActionError('Enter a reason between 3 and 1000 UTF-8 bytes.');
      return;
    }
    setDocumentActionLoading(true);
    setDocumentActionError('');
    try {
      const body = { expected_version: detail.application.version };
      if (reason) body.reason = reason;
      const response = await authenticatedRequest(
        `${COW_API}/driver-applications/${encodeURIComponent(detail.application.id)}/documents/${encodeURIComponent(document.doc_type)}/${action}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      await responseJson(response, `Could not ${action} this document.`);
      setPendingDocumentAction(null);
      await Promise.all([loadApplications(), loadDetails(detail.application.id)]);
    } catch (requestError) {
      setDocumentActionError(requestError.message || `Could not ${action} this document.`);
    } finally {
      setDocumentActionLoading(false);
    }
  };

  const accessDocumentFile = async (document, side, download = false) => {
    if (!detail?.application) return;
    const key = `${document.doc_type}:${side}`;
    setFileLoading(key);
    setFileError('');
    try {
      const response = await authenticatedRequest(
        `${COW_API}/driver-applications/${encodeURIComponent(detail.application.id)}/documents/${encodeURIComponent(document.doc_type)}/files/${side}`,
        { method: 'GET' },
      );
      if (!response.ok) {
        await responseJson(response, 'Could not retrieve this document file.');
      }
      const blob = await response.blob();
      const contentType = (response.headers.get('content-type') || blob.type || '').split(';')[0].trim();
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(contentType)) {
        throw new Error(`Unsupported document file type: ${contentType || 'unknown'}.`);
      }
      const url = URL.createObjectURL(blob);
      const extension = contentType === 'image/jpeg' ? 'jpg' : contentType === 'image/png' ? 'png' : 'pdf';
      const filename = `${document.doc_type.toLowerCase()}-${side}.${extension}`;
      if (download) {
        const anchor = window.document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        window.document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        setFilePreview({ url, contentType, filename });
      }
    } catch (requestError) {
      setFileError(requestError.message || 'Could not retrieve this document file.');
    } finally {
      setFileLoading('');
    }
  };

  const counts = useMemo(() => ({
    submitted: applications.filter((item) => item.status === 'SUBMITTED').length,
    reviewing: applications.filter((item) => item.status === 'UNDER_REVIEW').length,
    actionRequired: applications.filter((item) => item.status === 'ACTION_REQUIRED').length,
  }), [applications]);

  const application = detail?.application;
  const documentsVerified = Boolean(
    detail?.documents?.length &&
    detail.missing_documents?.length === 0 &&
    detail.documents.every((document) => document.status === 'VERIFIED'),
  );
  const selectedAction = APPLICATION_ACTIONS[pendingAction];

  return (
    <CowPageFrame
      title="Driver applications"
      subtitle="Review CoW driver applications, verify documents, and record decisions."
      activeKey="applications"
      tabs={cowDriverTabs}
      action={(
        <button type="button" onClick={refresh} disabled={loading || refreshing} className={secondaryButtonClass}>
          <RefreshCw size={16} className={loading || refreshing ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      )}
    >
      <div className="mb-6 rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">CPO review workspace</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Driver applications</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">Review submitted information, inspect decrypted documents securely, and keep every decision in the application history.</p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3">
            <ClipboardCheck className="text-emerald-300" size={22} />
            <div><p className="text-xs text-slate-300">Applications on this page</p><p className="text-xl font-bold">{loading ? '—' : applications.length}</p></div>
          </div>
        </div>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Submitted', value: counts.submitted, icon: FileText, color: 'bg-blue-50 text-blue-700' },
          { label: 'Under review', value: counts.reviewing, icon: Eye, color: 'bg-amber-50 text-amber-700' },
          { label: 'Action required', value: counts.actionRequired, icon: ShieldAlert, color: 'bg-orange-50 text-orange-700' },
        ].map((stat) => (
          <div key={stat.label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className={`grid h-11 w-11 place-items-center rounded-xl ${stat.color}`}><stat.icon size={20} /></div>
            <div><p className="text-sm text-slate-500">{stat.label}</p><p className="mt-0.5 text-2xl font-bold text-slate-900">{loading ? '—' : stat.value}</p></div>
          </div>
        ))}
      </div>

      {error && <CowError onDismiss={() => setError('')}>{error}</CowError>}

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Application queue</h3>
            <p className="mt-1 text-sm text-slate-500">Search by driver name, email, or application details.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                maxLength={200}
                onChange={(event) => { setQuery(event.target.value); setCursor(''); }}
                placeholder="Search applications..."
                className={`${inputClass} pl-9 sm:w-72`}
              />
            </label>
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCursor(''); }} className={inputClass}>
              <option value="all">All statuses</option>
              {APPLICATION_STATUSES.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" />Loading applications…</div>
        ) : applications.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><ClipboardCheck size={25} /></div>
            <h3 className="font-semibold text-slate-800">No applications found</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">Try another status or search term. New submissions will appear here.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {applications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openDetails(item.id)}
                className="group flex w-full flex-col gap-4 px-5 py-4 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-50 text-emerald-800"><UserRound size={21} /></div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold text-slate-900">{formatPersonName(item)}</p>
                      <ApplicationStatus status={item.status} />
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-500">{item.driver?.email || 'No email'} · Attempt {item.attempt_no}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-400">Submitted</p>
                    <p className="mt-1 text-sm font-medium text-slate-700">{formatCowDate(item.submitted_at)}</p>
                  </div>
                  <ChevronRight size={18} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                </div>
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
          <span className="text-xs text-slate-500">Showing {applications.length} applications</span>
          {nextCursor && <button type="button" onClick={() => setCursor(nextCursor)} className={secondaryButtonClass}>Load more</button>}
        </div>
      </section>

      {selectedId && (
        <CowModal
          title={application ? `Application · ${formatPersonName(application)}` : 'Driver application'}
          onClose={() => { if (!actionLoading && !documentActionLoading && !fileLoading) { setSelectedId(''); setDetail(null); } }}
          wide
        >
          {detailLoading ? (
            <div className="flex items-center justify-center gap-3 py-20 text-sm text-slate-500"><Loader2 size={19} className="animate-spin" />Loading application details…</div>
          ) : detailError ? (
            <div><CowError>{detailError}</CowError><button type="button" className={secondaryButtonClass} onClick={() => void loadDetails(selectedId)}>Try again</button></div>
          ) : application ? (
            <div className="space-y-6">
              <section className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-4">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-800"><UserRound size={25} /></div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-bold text-slate-900">{formatPersonName(application)}</h3><ApplicationStatus status={application.status} /></div>
                    <p className="mt-1 text-sm text-slate-500">{application.driver?.email} · Attempt {application.attempt_no} · Version {application.version}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(application.allowed_actions || []).map((action) => {
                    const config = APPLICATION_ACTIONS[action];
                    if (!config) return null;
                    const approveBlocked = action === 'APPROVE' && !documentsVerified;
                    return (
                      <button
                        key={action}
                        type="button"
                        disabled={approveBlocked}
                        title={approveBlocked ? 'Verify all required documents before approval.' : undefined}
                        onClick={() => openApplicationAction(action)}
                        className={action === 'REJECT'
                          ? 'inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50'
                          : action === 'APPROVE'
                            ? `${primaryButtonClass} disabled:cursor-not-allowed`
                            : secondaryButtonClass}
                      >
                        {action === 'APPROVE' && <Check size={15} />}
                        {config.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {application.allowed_actions?.includes('APPROVE') && !documentsVerified && (
                <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <ShieldAlert size={18} className="mt-0.5 shrink-0" />
                  <p>Approval is unavailable until all required documents are present and verified.</p>
                </div>
              )}

              <section>
                <div className="mb-3 flex items-center gap-2"><UserRound size={17} className="text-emerald-700" /><h3 className="font-bold text-slate-900">Applicant information</h3></div>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <InfoItem label="Legal name" value={application.legal_name} />
                  <InfoItem label="Date of birth" value={application.date_of_birth} />
                  <InfoItem label="Phone" value={application.phone} />
                  <InfoItem label="Address" value={[application.address?.line1, application.address?.line2, application.address?.city, application.address?.state, application.address?.pincode].filter(Boolean).join(', ')} />
                  <InfoItem label="Emergency contact" value={[application.emergency_contact?.name, application.emergency_contact?.phone].filter(Boolean).join(' · ')} />
                  <InfoItem label="Driving experience" value={application.driving_experience_years == null ? '—' : `${application.driving_experience_years} years`} />
                  <InfoItem label="Submitted" value={formatCowDate(application.submitted_at)} />
                  <InfoItem label="Review started" value={formatCowDate(application.review_started_at)} />
                  <InfoItem label="Decision" value={application.decision_reason || formatCowDate(application.decided_at)} />
                </dl>
                {application.missing_fields?.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50 p-4">
                    <p className="text-sm font-semibold text-orange-900">Missing application fields</p>
                    <div className="mt-2 flex flex-wrap gap-2">{application.missing_fields.map((field) => <span key={field} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-orange-800 ring-1 ring-orange-200">{field.replaceAll('_', ' ')}</span>)}</div>
                  </div>
                )}
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2"><FileCheck2 size={17} className="text-emerald-700" /><h3 className="font-bold text-slate-900">Documents</h3></div>
                  <span className="text-xs text-slate-500">{detail.documents?.length || 0} uploaded</span>
                </div>
                {detail.missing_documents?.length > 0 && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><ShieldAlert size={17} className="mt-0.5 shrink-0" /><span>Missing: {detail.missing_documents.map((docType) => DOCUMENT_LABELS[docType] || docType.replaceAll('_', ' ')).join(', ')}</span></div>
                )}
                {fileError && <CowError onDismiss={() => setFileError('')}>{fileError}</CowError>}
                {detail.documents?.length ? (
                  <div className="grid gap-4 xl:grid-cols-2">
                    {detail.documents.map((document) => (
                      <article key={document.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div><h4 className="font-semibold text-slate-900">{DOCUMENT_LABELS[document.doc_type] || document.doc_type.replaceAll('_', ' ')}</h4><p className="mt-1 text-xs text-slate-500">Uploaded {formatCowDate(document.uploaded_at)}</p></div>
                          <DocumentStatus status={document.status} />
                        </div>
                        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                          <InfoItem label="Document number" value={document.document_number || (document.aadhaar_last4 ? `•••• ${document.aadhaar_last4}` : '—')} />
                          <InfoItem label="Expiry date" value={document.expiry_date || '—'} />
                        </dl>
                        {document.rejection_reason && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">Rejection: {document.rejection_reason}</p>}
                        <div className="mt-4 flex flex-wrap gap-2">
                          {['front', 'back'].map((side) => {
                            const file = document[side];
                            if (!file) return null;
                            const key = `${document.doc_type}:${side}`;
                            return (
                              <div key={side} className="flex items-center gap-1 rounded-xl border border-slate-200 p-1">
                                <button type="button" disabled={fileLoading === key} onClick={() => void accessDocumentFile(document, side)} className="inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                                  {fileLoading === key ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                                  View {side}
                                </button>
                                <button type="button" disabled={fileLoading === key} onClick={() => void accessDocumentFile(document, side, true)} aria-label={`Download ${side} of ${document.doc_type}`} title={`Download ${side}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"><ArrowDownToLine size={15} /></button>
                              </div>
                            );
                          })}
                        </div>
                        {application.status === 'UNDER_REVIEW' && document.status === 'UPLOADED' && (
                          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                            <button type="button" onClick={() => openDocumentAction(document, 'reject')} className="rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Reject document</button>
                            <button type="button" onClick={() => openDocumentAction(document, 'verify')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"><Check size={14} />Verify document</button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No documents have been uploaded.</div>
                )}
              </section>

              <section>
                <div className="mb-3 flex items-center gap-2"><Clock3 size={17} className="text-emerald-700" /><h3 className="font-bold text-slate-900">Application history</h3></div>
                {detail.history?.length ? (
                  <ol className="space-y-3">
                    {detail.history.map((event) => (
                      <li key={`${event.version}-${event.occurred_at}`} className="flex gap-3">
                        <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500"><Clock3 size={15} /></div>
                        <div className="min-w-0 flex-1 rounded-xl border border-slate-100 bg-slate-50 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-800">{event.from_status ? `${event.from_status.replaceAll('_', ' ')} → ` : ''}{event.to_status.replaceAll('_', ' ')}</p><time className="text-xs text-slate-500">{formatCowDate(event.occurred_at)}</time></div>
                          <p className="mt-1 text-xs text-slate-500">{event.actor_type === 'CPO_STAFF' ? 'CPO staff' : 'Driver'} · v{event.version}</p>
                          {event.reason && <p className="mt-2 text-sm text-slate-700">{event.reason}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No application history is available.</p>}
              </section>
            </div>
          ) : null}
        </CowModal>
      )}

      {pendingAction && selectedAction && (
        <CowModal
          title={selectedAction.label}
          onClose={() => { if (!actionLoading) setPendingAction(''); }}
        >
          <form onSubmit={submitApplicationAction} className="space-y-5">
            <p className="text-sm leading-6 text-slate-600">
              {pendingAction === 'START_REVIEW' && 'Move this submitted application into the review queue.'}
              {pendingAction === 'REQUEST_CHANGES' && 'Tell the driver what must be corrected. This reason will be shown in the driver app.'}
              {pendingAction === 'APPROVE' && 'Approve this application after confirming the submitted details and verified documents.'}
              {pendingAction === 'REJECT' && 'Reject this application and provide the reason that will be shown to the driver.'}
            </p>
            {(selectedAction.reason || pendingAction === 'APPROVE') && (
              <label className="block text-sm font-semibold text-slate-700">
                Reason{selectedAction.reason && <span className="text-red-600"> *</span>}
                <textarea
                  required={selectedAction.reason}
                  rows={4}
                  maxLength={1000}
                  value={actionReason}
                  onChange={(event) => setActionReason(event.target.value)}
                  className={`${inputClass} mt-2 min-h-28 resize-y`}
                  placeholder={selectedAction.reason ? 'Enter a clear reason for the driver' : 'Optional decision note'}
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">{selectedAction.reason ? 'Required: 3–1000 UTF-8 bytes.' : 'Optional: up to 1000 UTF-8 bytes.'}</span>
              </label>
            )}
            <CowError>{actionError}</CowError>
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button type="button" className={secondaryButtonClass} disabled={actionLoading} onClick={() => setPendingAction('')}>Cancel</button>
              <button type="submit" disabled={actionLoading} className={pendingAction === 'REJECT' ? 'rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50' : primaryButtonClass}>
                {actionLoading ? 'Saving…' : selectedAction.label}
              </button>
            </div>
          </form>
        </CowModal>
      )}

      {pendingDocumentAction && (
        <CowModal
          title={`${pendingDocumentAction.action === 'verify' ? 'Verify' : 'Reject'} ${DOCUMENT_LABELS[pendingDocumentAction.document.doc_type] || 'document'}`}
          onClose={() => { if (!documentActionLoading) setPendingDocumentAction(null); }}
        >
          <form onSubmit={submitDocumentAction} className="space-y-5">
            <p className="text-sm leading-6 text-slate-600">
              {pendingDocumentAction.action === 'verify'
                ? 'Confirm that this document is valid and legible.'
                : 'Provide a reason explaining why this document cannot be accepted.'}
            </p>
            {pendingDocumentAction.action === 'reject' && (
              <label className="block text-sm font-semibold text-slate-700">
                Rejection reason <span className="text-red-600">*</span>
                <textarea required minLength={3} maxLength={1000} rows={4} value={documentReason} onChange={(event) => setDocumentReason(event.target.value)} className={`${inputClass} mt-2 min-h-28 resize-y`} placeholder="Explain what needs to be corrected" />
                <span className="mt-1 block text-xs font-normal text-slate-500">Required: 3–1000 UTF-8 bytes.</span>
              </label>
            )}
            <CowError>{documentActionError}</CowError>
            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button type="button" className={secondaryButtonClass} disabled={documentActionLoading} onClick={() => setPendingDocumentAction(null)}>Cancel</button>
              <button type="submit" disabled={documentActionLoading} className={pendingDocumentAction.action === 'reject' ? 'rounded-xl bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50' : primaryButtonClass}>
                {documentActionLoading ? 'Saving…' : pendingDocumentAction.action === 'verify' ? 'Verify document' : 'Reject document'}
              </button>
            </div>
          </form>
        </CowModal>
      )}

      {filePreview && (
        <CowModal title={filePreview.filename} onClose={() => setFilePreview(null)} wide>
          {filePreview.contentType === 'application/pdf'
            ? <iframe title={filePreview.filename} src={filePreview.url} className="h-[75vh] w-full rounded-xl border border-slate-200" />
            : <img src={filePreview.url} alt={filePreview.filename} className="mx-auto max-h-[75vh] max-w-full rounded-xl object-contain" />}
        </CowModal>
      )}
    </CowPageFrame>
  );
}
