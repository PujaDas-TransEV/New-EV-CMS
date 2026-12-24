import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardList,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  Repeat,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  COW_API,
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
import CowDriverOffersPanel from '../DriversPolicies/CowDriverOffersPanel';

const ROAMING_API = `${COW_API}/roaming`;

const BOOKING_STATUSES = [
  'OPEN',
  'CLOSED',
  'PICKING',
  'OFFERED',
  'ACCEPTED',
  'EN_ROUTE',
  'ARRIVED',
  'CHARGING',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'ABANDONED',
  'FAILED',
];

const PROBLEM_KINDS = [
  'STUCK_AFTER_WAIT',
  'VAN_NOT_STOWED',
  'VAN_MOVED_EARLY',
  'FEE_WITHOUT_MAPS',
  'FAILED_STARTS',
  'CPO_SIDE_CANNOT_CHARGE',
  'FAULT_CLOSED',
  'ENERGY_CAPPED',
  'LATE_EXTRA_BILLED',
];

const formatMoney = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  return Number.isFinite(num)
    ? num.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
    : String(value);
};

const formatWhToKwh = (wh) => {
  if (wh === null || wh === undefined || !Number.isFinite(Number(wh))) return '—';
  return `${(Number(wh) / 1000).toFixed(2)} kWh`;
};

const formatPlaceAddress = (place) => {
  if (!place) return '—';
  if (place.address) return place.address;
  const parts = [place.line1, place.line2, place.locality, place.landmark, place.city, place.postal_code]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Coordinates provided';
};

const getBillTotal = (bill) => bill?.amount?.total ?? bill?.total ?? null;

const toDateInputValue = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const defaultRange = () => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 7);
  return { from: toDateInputValue(start), to: toDateInputValue(end) };
};

export default function CowRoamingBookings() {
  const { authenticatedRequest } = useAuth();
  const [activeTab, setActiveTab] = useState('board'); // 'board' | 'problems' | 'offers'

  // Shared lookup options
  const [zones, setZones] = useState([]);
  const [drivers, setDrivers] = useState([]);

  // Board tab state
  const [boardItems, setBoardItems] = useState([]);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState('');
  const [boardZoneId, setBoardZoneId] = useState('');
  const [boardDriverId, setBoardDriverId] = useState('');
  const [boardStatus, setBoardStatus] = useState('');
  const [boardFrom, setBoardFrom] = useState('');
  const [boardTo, setBoardTo] = useState('');
  const [boardCursor, setBoardCursor] = useState({ next_before: null, next_before_id: null, has_more: false });

  // Problems tab state
  const [problemItems, setProblemItems] = useState([]);
  const [problemsLoading, setProblemsLoading] = useState(false);
  const [problemsError, setProblemsError] = useState('');
  const [problemZoneId, setProblemZoneId] = useState('');
  const [problemKind, setProblemKind] = useState('');
  const [problemCursor, setProblemCursor] = useState({ next_before: null, next_before_id: null, has_more: false });

  // Driver offer counts tab state
  const initialDates = useMemo(() => defaultRange(), []);
  const [offerFrom, setOfferFrom] = useState(initialDates.from);
  const [offerTo, setOfferTo] = useState(initialDates.to);
  const [offerZoneId, setOfferZoneId] = useState('');
  const [offerDriverId, setOfferDriverId] = useState('');
  const [offerCounts, setOfferCounts] = useState([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState('');

  // Booking detail & office actions state
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [notice, setNotice] = useState('');

  // Assign / Reassign modal
  const [vanActionModal, setVanActionModal] = useState(null); // { mode: 'assign' | 'reassign', booking }
  const [vanChoices, setVanChoices] = useState([]);
  const [vanChoicesLoading, setVanChoicesLoading] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [actionSaving, setActionSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [noteDownloadingId, setNoteDownloadingId] = useState(null);
  const [offersModalDriver, setOffersModalDriver] = useState(null);

  const handleDownloadBookingNote = async (bookingId, kind, note) => {
    if (!bookingId || !note?.id) return;
    setNoteDownloadingId(note.id);
    setActionError('');
    try {
      const endpoint = kind === 'credit'
        ? `${ROAMING_API}/bookings/${bookingId}/credit-notes/${note.id}`
        : `${ROAMING_API}/bookings/${bookingId}/debit-notes/${note.id}`;
      const res = await authenticatedRequest(endpoint, { method: 'GET' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const code = body?.error?.code;
        if (res.status === 404) {
          throw new Error(kind === 'credit' ? 'Credit note not found.' : 'Debit note not found.');
        }
        if (res.status === 409) {
          throw new Error(
            code?.includes('pending')
              ? 'Still being prepared. Try again in a minute.'
              : 'Not available. Contact platform support.'
          );
        }
        if (res.status === 503) {
          throw new Error('Could not get the file just now. Try again.');
        }
        throw new Error(body?.error?.message || body?.message || 'Could not download note.');
      }
      const blob = await res.blob();
      const objUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `${(note.number || `${kind}-note-${note.id}`).replace(/[^\w.-]+/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(objUrl);
    } catch (err) {
      setActionError(err.message || 'Could not download note.');
    } finally {
      setNoteDownloadingId(null);
    }
  };

  // Cancel modal
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadLookups = useCallback(async () => {
    try {
      const [zonesRes, driversRes] = await Promise.all([
        authenticatedRequest(`${COW_API}/zones?limit=100`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/drivers?limit=100`, { method: 'GET' }),
      ]);
      if (zonesRes.ok) {
        const zBody = await zonesRes.json();
        setZones(responseItems(zBody));
      }
      if (driversRes.ok) {
        const dBody = await driversRes.json();
        setDrivers(responseItems(dBody));
      }
    } catch {
      // Non-blocking lookup failure
    }
  }, [authenticatedRequest]);

  const loadBoard = useCallback(async (append = false, cursorOverride = null) => {
    setBoardLoading(true);
    setBoardError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (boardZoneId) params.set('zone_id', boardZoneId);
      if (boardDriverId) params.set('driver_id', boardDriverId);
      if (boardStatus) params.set('status', boardStatus);
      if (boardFrom) params.set('from', new Date(`${boardFrom}T00:00:00`).toISOString());
      if (boardTo) params.set('to', new Date(`${boardTo}T23:59:59`).toISOString());
      if (append && cursorOverride?.next_before && cursorOverride?.next_before_id) {
        params.set('before', cursorOverride.next_before);
        params.set('before_id', cursorOverride.next_before_id);
      }

      const response = await authenticatedRequest(`${ROAMING_API}/bookings?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load CoW roaming bookings.');
      const items = responseItems(body);
      setBoardItems((prev) => (append ? [...prev, ...items] : items));
      setBoardCursor({
        next_before: body?.next_before ?? null,
        next_before_id: body?.next_before_id ?? null,
        has_more: Boolean(body?.has_more),
      });
    } catch (err) {
      if (!append) setBoardItems([]);
      setBoardError(err.message || 'Could not load CoW roaming bookings.');
    } finally {
      setBoardLoading(false);
    }
  }, [authenticatedRequest, boardDriverId, boardFrom, boardStatus, boardTo, boardZoneId]);

  const loadProblems = useCallback(async (append = false, cursorOverride = null) => {
    setProblemsLoading(true);
    setProblemsError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (problemZoneId) params.set('zone_id', problemZoneId);
      if (problemKind) params.set('kind', problemKind);
      if (append && cursorOverride?.next_before && cursorOverride?.next_before_id) {
        params.set('before', cursorOverride.next_before);
        params.set('before_id', cursorOverride.next_before_id);
      }

      const response = await authenticatedRequest(`${ROAMING_API}/problems?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load roaming problem bookings.');
      const items = responseItems(body);
      setProblemItems((prev) => (append ? [...prev, ...items] : items));
      setProblemCursor({
        next_before: body?.next_before ?? null,
        next_before_id: body?.next_before_id ?? null,
        has_more: Boolean(body?.has_more),
      });
    } catch (err) {
      if (!append) setProblemItems([]);
      setProblemsError(err.message || 'Could not load roaming problem bookings.');
    } finally {
      setProblemsLoading(false);
    }
  }, [authenticatedRequest, problemKind, problemZoneId]);

  const loadOfferCounts = useCallback(async () => {
    if (!offerFrom || !offerTo) {
      setOffersError('Select both From and To dates.');
      return;
    }
    setOffersLoading(true);
    setOffersError('');
    try {
      const params = new URLSearchParams({
        from: new Date(`${offerFrom}T00:00:00`).toISOString(),
        to: new Date(`${offerTo}T23:59:59`).toISOString(),
      });
      if (offerZoneId) params.set('zone_id', offerZoneId);
      if (offerDriverId) params.set('driver_id', offerDriverId);

      const response = await authenticatedRequest(`${ROAMING_API}/driver-offer-counts?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load driver offer counts.');
      setOfferCounts(responseItems(body));
    } catch (err) {
      setOfferCounts([]);
      setOffersError(err.message || 'Could not load driver offer counts.');
    } finally {
      setOffersLoading(false);
    }
  }, [authenticatedRequest, offerDriverId, offerFrom, offerTo, offerZoneId]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    if (activeTab === 'board') loadBoard(false);
  }, [activeTab, loadBoard]);

  useEffect(() => {
    if (activeTab === 'problems') loadProblems(false);
  }, [activeTab, loadProblems]);

  useEffect(() => {
    if (activeTab === 'offers') loadOfferCounts();
  }, [activeTab, loadOfferCounts]);

  const [searchParams] = useSearchParams();
  const openBookingDetail = useCallback(async (bookingId) => {
    setDetailLoading(true);
    setDetailError('');
    setNotice('');
    try {
      const response = await authenticatedRequest(`${ROAMING_API}/bookings/${encodeURIComponent(bookingId)}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load booking details.');
      setSelectedBooking(body?.data ?? body);
    } catch (err) {
      setDetailError(err.message || 'Could not load booking details.');
    } finally {
      setDetailLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    const requestedBookingId = searchParams.get('booking_id');
    if (requestedBookingId && selectedBooking?.id !== requestedBookingId) {
      openBookingDetail(requestedBookingId);
    }
  }, [searchParams, openBookingDetail, selectedBooking?.id]);

  const openVanChoicesModal = async (mode, booking) => {
    setVanActionModal({ mode, booking });
    setVanChoices([]);
    setSelectedUnitId('');
    setReassignReason('');
    setActionError('');
    setVanChoicesLoading(true);
    try {
      const response = await authenticatedRequest(
        `${ROAMING_API}/bookings/${encodeURIComponent(booking.id)}/van-choices`,
        { method: 'GET' },
      );
      const body = await responseJson(response, 'Could not load candidate vans.');
      const vans = Array.isArray(body?.vans) ? body.vans : responseItems(body);
      setVanChoices(vans);
      const firstEligible = vans.find((v) => v.eligible);
      if (firstEligible) setSelectedUnitId(firstEligible.unit_id);
    } catch (err) {
      setActionError(err.message || 'Could not load candidate vans.');
    } finally {
      setVanChoicesLoading(false);
    }
  };

  const submitVanAction = async (event) => {
    event.preventDefault();
    if (!vanActionModal || !selectedUnitId) return;
    const { mode, booking } = vanActionModal;
    setActionSaving(true);
    setActionError('');
    try {
      const payload = {
        version: Number(booking.version),
        unit_id: selectedUnitId,
      };
      if (mode === 'reassign' && reassignReason.trim()) {
        payload.reason = reassignReason.trim();
      }
      const response = await authenticatedRequest(
        `${ROAMING_API}/bookings/${encodeURIComponent(booking.id)}/${mode}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const updated = await responseJson(response, `Could not ${mode} booking.`);
      setSelectedBooking(updated?.data ?? updated);
      setVanActionModal(null);
      setNotice(mode === 'assign' ? 'Offer sent to selected van.' : 'Booking reassigned to selected van.');
      loadBoard(false);
      if (activeTab === 'problems') loadProblems(false);
    } catch (err) {
      setActionError(err.message || `Could not ${mode} booking.`);
    } finally {
      setActionSaving(false);
    }
  };

  const submitCancel = async (event) => {
    event.preventDefault();
    if (!cancelModal) return;
    const reason = cancelReason.trim();
    if (!reason) {
      setActionError('Enter a cancellation reason (1–500 characters).');
      return;
    }
    setActionSaving(true);
    setActionError('');
    try {
      const response = await authenticatedRequest(
        `${ROAMING_API}/bookings/${encodeURIComponent(cancelModal.id)}/cancel`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            version: Number(cancelModal.version),
            reason,
          }),
        },
      );
      const updated = await responseJson(response, 'Could not cancel booking.');
      setSelectedBooking(updated?.data ?? updated);
      setCancelModal(null);
      setCancelReason('');
      setNotice('Booking cancelled from office.');
      loadBoard(false);
      if (activeTab === 'problems') loadProblems(false);
    } catch (err) {
      setActionError(err.message || 'Could not cancel booking.');
    } finally {
      setActionSaving(false);
    }
  };

  const refreshActiveTab = () => {
    if (activeTab === 'board') loadBoard(false);
    else if (activeTab === 'problems') loadProblems(false);
    else loadOfferCounts();
  };

  const renderBookingTable = (items, loading, emptyTitle, emptySubtitle, cursorState, onLoadMore) => {
    if (loading) {
      return <div className="p-12 text-center text-sm text-slate-500">Loading roaming bookings…</div>;
    }
    if (items.length === 0) {
      return (
        <div className="p-12 text-center">
          <ClipboardList size={28} className="mx-auto text-slate-400" />
          <h3 className="mt-3 font-semibold text-slate-800">{emptyTitle}</h3>
          <p className="mt-1 text-sm text-slate-500">{emptySubtitle}</p>
        </div>
      );
    }
    return (
      <>
        <div className="overflow-x-auto">
          <table className="min-w-[960px] w-full divide-y divide-slate-100 text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Booking</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Zone & Status</th>
                <th className="px-5 py-3">Assigned Van / Driver</th>
                <th className="px-5 py-3">Problems</th>
                <th className="px-5 py-3">Bill</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <p className="font-mono text-xs font-semibold text-slate-900" title={item.id}>
                      {item.id.slice(0, 8)}…
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{formatCowDate(item.created_at)}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-slate-900">{item.customer?.name || 'Customer'}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.customer?.phone || '—'}</p>
                  </td>
                  <td className="px-5 py-4">
                    <p className="mb-1 text-xs font-medium text-slate-600">{item.zone?.name || '—'}</p>
                    <CowStatus value={item.status} />
                  </td>
                  <td className="px-5 py-4">
                    {item.van ? (
                      <>
                        <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                          <Truck size={14} className="text-emerald-600" />
                          {item.van.unit_code}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.van.driver?.name || 'No driver'} · {item.van.state}
                        </p>
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Unassigned{item.open_offers > 0 ? ` (${item.open_offers} open offer)` : ''}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    {item.problems?.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {item.problems.map((prob, idx) => (
                          <span
                            key={`${prob.kind}-${idx}`}
                            title={prob.detail || prob.kind}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                          >
                            <AlertTriangle size={11} />
                            {prob.kind.replaceAll('_', ' ')}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">None</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-xs">
                    {item.bill ? (
                      <div>
                        <p className="font-semibold text-slate-800">{formatMoney(getBillTotal(item.bill))}</p>
                        <p className="text-slate-500">{item.bill.status}</p>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={() => openBookingDetail(item.id)}
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {cursorState.has_more && (
          <div className="border-t border-slate-100 p-4 text-center">
            <button type="button" className={secondaryButtonClass} onClick={onLoadMore} disabled={loading}>
              Load older bookings
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <CowPageFrame
      title="Roaming dispatch & bookings"
      subtitle="Monitor live CoW van bookings, resolve attention flags, assign or reassign vans, and audit driver offer counts."
      action={(
        <button type="button" className={secondaryButtonClass} onClick={refreshActiveTab}>
          <RefreshCw size={16} />
          Refresh
        </button>
      )}
    >
      {notice && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}
      <CowError onDismiss={() => setDetailError('')}>{detailError}</CowError>

      {/* Sub-navigation tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('board')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'board' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList size={15} className={activeTab === 'board' ? 'text-emerald-600' : 'text-slate-400'} />
            Office board
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('problems')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'problems' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle size={15} className={activeTab === 'problems' ? 'text-amber-600' : 'text-slate-400'} />
            Needs attention
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('offers')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'offers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 size={15} className={activeTab === 'offers' ? 'text-violet-600' : 'text-slate-400'} />
            Driver offer counts
          </button>
        </div>
      </div>

      {activeTab === 'board' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <CowError onDismiss={() => setBoardError('')}>{boardError}</CowError>
          <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <select value={boardZoneId} onChange={(e) => setBoardZoneId(e.target.value)} className={inputClass}>
              <option value="">All service zones</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>
            <select value={boardDriverId} onChange={(e) => setBoardDriverId(e.target.value)} className={inputClass}>
              <option value="">All drivers (offered)</option>
              {drivers.map((item) => {
                const d = item.driver ?? item;
                return (
                  <option key={d.id} value={d.id}>{d.full_name || d.email}</option>
                );
              })}
            </select>
            <select value={boardStatus} onChange={(e) => setBoardStatus(e.target.value)} className={inputClass}>
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((st) => (
                <option key={st} value={st}>{st.replaceAll('_', ' ')}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-500">
              <span>From</span>
              <input type="date" value={boardFrom} onChange={(e) => setBoardFrom(e.target.value)} className="w-full py-2 text-sm text-slate-800 outline-none" />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-500">
              <span>To</span>
              <input type="date" value={boardTo} onChange={(e) => setBoardTo(e.target.value)} className="w-full py-2 text-sm text-slate-800 outline-none" />
            </label>
          </div>
          {renderBookingTable(
            boardItems,
            boardLoading,
            'No roaming bookings found',
            'Bookings matching your selected zone, status, or date filters will appear here.',
            boardCursor,
            () => loadBoard(true, boardCursor),
          )}
        </section>
      )}

      {activeTab === 'problems' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <CowError onDismiss={() => setProblemsError('')}>{problemsError}</CowError>
          <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2">
            <select value={problemZoneId} onChange={(e) => setProblemZoneId(e.target.value)} className={inputClass}>
              <option value="">All service zones</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>
            <select value={problemKind} onChange={(e) => setProblemKind(e.target.value)} className={inputClass}>
              <option value="">All problem kinds</option>
              {PROBLEM_KINDS.map((kind) => (
                <option key={kind} value={kind}>{kind.replaceAll('_', ' ')}</option>
              ))}
            </select>
          </div>
          {renderBookingTable(
            problemItems,
            problemsLoading,
            'No problem bookings found',
            'No CoW roaming bookings currently require office attention for these filters.',
            problemCursor,
            () => loadProblems(true, problemCursor),
          )}
        </section>
      )}

      {activeTab === 'offers' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <CowError onDismiss={() => setOffersError('')}>{offersError}</CowError>
          <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-500">
              <Calendar size={14} />
              <span>From</span>
              <input type="date" value={offerFrom} onChange={(e) => setOfferFrom(e.target.value)} className="w-full py-2 text-sm text-slate-800 outline-none" />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-500">
              <Calendar size={14} />
              <span>To</span>
              <input type="date" value={offerTo} onChange={(e) => setOfferTo(e.target.value)} className="w-full py-2 text-sm text-slate-800 outline-none" />
            </label>
            <select value={offerZoneId} onChange={(e) => setOfferZoneId(e.target.value)} className={inputClass}>
              <option value="">All service zones</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>
            <select value={offerDriverId} onChange={(e) => setOfferDriverId(e.target.value)} className={inputClass}>
              <option value="">All drivers</option>
              {drivers.map((item) => {
                const d = item.driver ?? item;
                return (
                  <option key={d.id} value={d.id}>{d.full_name || d.email}</option>
                );
              })}
            </select>
          </div>
          {offersLoading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading driver offer counts…</div>
          ) : offerCounts.length === 0 ? (
            <div className="p-12 text-center">
              <UserCheck size={28} className="mx-auto text-slate-400" />
              <h3 className="mt-3 font-semibold text-slate-800">No offer activity in this range</h3>
              <p className="mt-1 text-sm text-slate-500">Try widening the date range (up to 92 days).</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[760px] w-full divide-y divide-slate-100 text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Driver</th>
                    <th className="px-5 py-3 text-right">Total Offers</th>
                    <th className="px-5 py-3 text-right">Accepted</th>
                    <th className="px-5 py-3 text-right">Declined</th>
                    <th className="px-5 py-3 text-right">Missed</th>
                    <th className="px-5 py-3 text-right">Withdrawn (excluded)</th>
                    <th className="px-5 py-3 text-right">Bookings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {offerCounts.map((row) => (
                    <tr key={row.driver?.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">{row.driver?.name || 'Driver'}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{row.driver?.phone || '—'}</p>
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-slate-900">{row.offers}</td>
                      <td className="px-5 py-4 text-right font-semibold text-emerald-700">{row.accepted}</td>
                      <td className="px-5 py-4 text-right font-semibold text-amber-700">{row.declined}</td>
                      <td className="px-5 py-4 text-right font-semibold text-red-700">{row.missed}</td>
                      <td className="px-5 py-4 text-right text-slate-500">{row.withdrawn}</td>
                      <td className="px-5 py-4 text-right">
                        {row.driver?.id && (
                          <button
                            type="button"
                            className={secondaryButtonClass}
                            onClick={() => setOffersModalDriver({
                              id: row.driver.id,
                              name: row.driver.name || 'Driver',
                              phone: row.driver.phone || '',
                            })}
                          >
                            View offered
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Driver Roaming Offers Modal */}
      {offersModalDriver && (
        <CowModal
          title={`${offersModalDriver.name} — Roaming Offers`}
          subtitle={offersModalDriver.phone || 'Offer history & outcomes'}
          onClose={() => setOffersModalDriver(null)}
          wide
        >
          <CowDriverOffersPanel driverId={offersModalDriver.id} />
        </CowModal>
      )}

      {/* Booking detail modal */}
      {(selectedBooking || detailLoading) && (
        <CowModal
          title={selectedBooking ? `Booking ${selectedBooking.id.slice(0, 8)}…` : 'Loading booking…'}
          subtitle={selectedBooking ? `${selectedBooking.zone?.name || 'Zone'} · Version ${selectedBooking.version}` : ''}
          onClose={() => !actionSaving && setSelectedBooking(null)}
          wide
        >
          {detailLoading ? (
            <div className="flex items-center justify-center py-12 text-slate-500">
              <Loader2 size={24} className="animate-spin text-emerald-600" />
            </div>
          ) : selectedBooking && (
            <div className="space-y-5">
              {/* Top summary & allowed_actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <CowStatus value={selectedBooking.status} />
                  {selectedBooking.close_reason && (
                    <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200">
                      Close reason: {selectedBooking.close_reason.replaceAll('_', ' ')}
                    </span>
                  )}
                  {selectedBooking.last_outcome && (
                    <span className="rounded-full bg-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      Last outcome: {selectedBooking.last_outcome}
                    </span>
                  )}
                  {selectedBooking.van?.given_by && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                      Booking by: {selectedBooking.van.given_by}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedBooking.allowed_actions?.includes('assign') && (
                    <button type="button" className={primaryButtonClass} onClick={() => openVanChoicesModal('assign', selectedBooking)}>
                      <Truck size={15} /> Assign van
                    </button>
                  )}
                  {selectedBooking.allowed_actions?.includes('reassign') && (
                    <button type="button" className={primaryButtonClass} onClick={() => openVanChoicesModal('reassign', selectedBooking)}>
                      <Repeat size={15} /> Reassign van
                    </button>
                  )}
                  {selectedBooking.allowed_actions?.includes('cancel') && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                      onClick={() => {
                        setCancelReason('');
                        setActionError('');
                        setCancelModal(selectedBooking);
                      }}
                    >
                      <XCircle size={15} /> Cancel booking
                    </button>
                  )}
                </div>
              </div>

              {/* Problems / Failure Alert */}
              {(selectedBooking.problems?.length > 0 || selectedBooking.cannot_charge_reason || selectedBooking.stop_reason) && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                    <AlertTriangle size={14} /> Attention & Problem Details
                  </p>
                  <div className="mt-2 space-y-1.5 text-xs text-amber-900">
                    {selectedBooking.cannot_charge_reason && (
                      <p><strong>Cannot charge reason:</strong> {selectedBooking.cannot_charge_reason.replaceAll('_', ' ')}</p>
                    )}
                    {selectedBooking.stop_reason && (
                      <p>
                        <strong>Stopped by {selectedBooking.stopped_by || 'staff'}:</strong> {selectedBooking.stop_reason.replaceAll('_', ' ')}
                        {selectedBooking.stop_note ? ` — ${selectedBooking.stop_note}` : ''}
                      </p>
                    )}
                    {selectedBooking.problems?.map((prob, idx) => (
                      <div key={`${prob.kind}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 border border-amber-200/70">
                        <span>
                          <strong>{prob.kind.replaceAll('_', ' ')}</strong>
                          {prob.detail ? ` · ${prob.detail.replaceAll('_', ' ')}` : ''}
                        </span>
                        {prob.at && <span className="text-amber-700">{formatCowDate(prob.at)}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Assigned Van & Driver, Customer, Car, Location */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-emerald-50/30 p-4 text-sm">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700">
                    <Truck size={13} /> Van & Driver
                  </p>
                  {selectedBooking.van ? (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900">Unit {selectedBooking.van.unit_code}</p>
                        <CowStatus value={selectedBooking.van.state} />
                      </div>
                      <p className="text-xs text-slate-700">
                        Driver: <strong>{selectedBooking.van.driver?.name || 'Unassigned'}</strong>
                        {selectedBooking.van.driver?.phone ? ` (${selectedBooking.van.driver.phone})` : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        Offer by: <strong>{selectedBooking.van.given_by}</strong>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      No van assigned{selectedBooking.open_offers > 0 ? ` (${selectedBooking.open_offers} open offer)` : ''}.
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Customer</p>
                  <p className="mt-2 font-semibold text-slate-900">{selectedBooking.customer?.name || '—'}</p>
                  <p className="text-xs text-slate-500">{selectedBooking.customer?.phone || '—'}</p>
                  <p className="mt-2 text-xs text-slate-600">Wallet balance: <strong>{formatMoney(selectedBooking.customer_wallet_balance)}</strong></p>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <Car size={13} /> Customer Vehicle
                  </p>
                  <p className="mt-2 font-semibold text-slate-900">{selectedBooking.car?.vehicle_number || '—'}</p>
                  <p className="text-xs text-slate-500">
                    Battery: {formatWhToKwh(selectedBooking.car?.battery_capacity_wh)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Connectors: {(selectedBooking.car?.connector_types || []).join(', ') || '—'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <MapPin size={13} /> Pickup / Location
                  </p>
                  {selectedBooking.place?.label && (
                    <p className="mt-2 font-semibold text-slate-900">{selectedBooking.place.label}</p>
                  )}
                  <p className={`${selectedBooking.place?.label ? 'mt-0.5' : 'mt-2'} text-xs text-slate-700`}>
                    {formatPlaceAddress(selectedBooking.place)}
                  </p>
                  {selectedBooking.place?.latitude != null && (
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {selectedBooking.place.latitude}, {selectedBooking.place.longitude}
                    </p>
                  )}
                </div>
              </div>

              {/* Hold & Bill */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Wallet hold & changes</p>
                  <p className="mt-2 font-semibold text-slate-900">
                    {formatMoney(selectedBooking.hold?.amount)} · {selectedBooking.hold?.status || '—'}
                  </p>
                  {selectedBooking.hold_changes?.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                      {selectedBooking.hold_changes.map((hc, idx) => (
                        <div key={`${hc.change}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                          <span>
                            <strong className="text-slate-800">{hc.change}</strong>: {formatMoney(hc.old_amount)} → {formatMoney(hc.new_amount)}
                            {hc.reason ? ` (${hc.reason})` : ''}
                          </span>
                          <span className="text-[11px] text-slate-400">{formatCowDate(hc.at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Billing</p>
                  {selectedBooking.bill ? (
                    <div className="mt-2 space-y-1">
                      <p className="font-semibold text-slate-900">
                        {formatMoney(getBillTotal(selectedBooking.bill))} · {selectedBooking.bill.status}
                        {selectedBooking.bill.reason ? ` (${selectedBooking.bill.reason})` : ''}
                      </p>
                      {selectedBooking.bill.amount && (
                        <p className="text-xs text-slate-500">
                          Base: {formatMoney(selectedBooking.bill.amount.base)} · GST ({selectedBooking.bill.amount.gst_percent}%): {formatMoney(selectedBooking.bill.amount.gst)}
                        </p>
                      )}
                      {selectedBooking.bill.billed_at && (
                        <p className="text-[11px] text-slate-400">Billed: {formatCowDate(selectedBooking.bill.billed_at)}</p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">Not billed yet</p>
                  )}
                  {selectedBooking.late_debits?.length > 0 && (
                    <p className="mt-2 text-xs text-amber-700">{selectedBooking.late_debits.length} late debit(s)</p>
                  )}
                  {(selectedBooking.bill?.debit_notes?.length > 0 || selectedBooking.bill?.credit_notes?.length > 0) && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                      {[
                        ...(selectedBooking.bill?.debit_notes || []).map((n) => ({ kind: 'debit', label: 'Debit note', note: n })),
                        ...(selectedBooking.bill?.credit_notes || []).map((n) => ({ kind: 'credit', label: 'Credit note', note: n })),
                      ].map(({ kind, label, note }) => (
                        <div key={`${kind}-${note.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
                          <div>
                            <p className="font-semibold text-slate-800">
                              {label} {note.number || ''} · {formatMoney(note.total)}
                            </p>
                            {note.status !== 'READY' && (
                              <p className="text-[11px] text-slate-500">
                                {note.status === 'PREPARING'
                                  ? `${label} is being prepared`
                                  : `${label} not available. Contact platform support.`}
                              </p>
                            )}
                          </div>
                          {note.status === 'READY' && (
                            <button
                              type="button"
                              onClick={() => handleDownloadBookingNote(selectedBooking.id, kind, note)}
                              disabled={noteDownloadingId === note.id}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              <Download size={12} />
                              {noteDownloadingId === note.id ? 'Downloading…' : 'Download'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Vans tried */}
              <div className="rounded-xl border border-slate-200">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">Van offers & dispatch history ({selectedBooking.vans?.length ?? 0})</h3>
                </div>
                {selectedBooking.vans?.length ? (
                  <div className="divide-y divide-slate-100">
                    {selectedBooking.vans.map((van) => (
                      <div key={van.offer_id} className="space-y-2 px-4 py-3.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-slate-900">
                              Unit {van.unit_code} · {van.driver?.name || 'No driver'}
                              {van.driver?.phone ? ` (${van.driver.phone})` : ''} · Booked/Offered by {van.given_by}
                            </p>
                            <p className="mt-0.5 text-slate-500">
                              Offered: {formatCowDate(van.offered_at)}
                              {van.road_km != null ? ` · ${van.road_km} km` : ''}
                              {van.spare_wh != null ? ` · Spare ${formatWhToKwh(van.spare_wh)}` : ''}
                            </p>
                          </div>
                          <CowStatus value={van.state} />
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          {van.responded_at && <span>Responded: {formatCowDate(van.responded_at)}</span>}
                          {van.dispatched_at && <span>Dispatched: {formatCowDate(van.dispatched_at)}</span>}
                          {van.arrived_at && <span>Arrived: {formatCowDate(van.arrived_at)}</span>}
                          {van.ended_at && <span>Ended: {formatCowDate(van.ended_at)}</span>}
                          {van.end_reason && <span>End reason: <strong>{van.end_reason.replaceAll('_', ' ')}</strong></span>}
                        </div>
                        {van.quote && (
                          <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                            Customer quote: {formatMoney(van.quote.price_per_kwh)}/kWh · Visit {formatMoney(van.quote.visit_fees)} · Min {formatMoney(van.quote.minimum_charge)}
                            {van.quote.minimum_total?.total ? ` (Min total incl. ${van.quote.gst_percent || '18'}% GST: ${formatMoney(van.quote.minimum_total.total)})` : ''}
                            {van.quote.hold_amount ? ` · Hold ${formatMoney(van.quote.hold_amount)}` : ''}
                          </div>
                        )}
                        {van.decline_reason && <p className="text-red-600">Decline: {van.decline_reason}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="p-4 text-xs text-slate-500">No van offers sent yet.</p>
                )}
              </div>

              {/* Charges */}
              {selectedBooking.charges?.length > 0 && (
                <div className="rounded-xl border border-slate-200">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <h3 className="text-sm font-bold text-slate-900">Charging sessions ({selectedBooking.charges.length})</h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {selectedBooking.charges.map((ch) => (
                      <div key={ch.session_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-slate-800">{ch.session_id}</p>
                          <p className="mt-0.5 text-slate-500">
                            Energy: {formatWhToKwh(ch.energy_wh)} · Started: {formatCowDate(ch.started_at)}
                          </p>
                        </div>
                        <CowStatus value={ch.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CowModal>
      )}

      {/* Assign / Reassign van modal */}
      {vanActionModal && (
        <CowModal
          title={vanActionModal.mode === 'assign' ? 'Assign booking to van' : 'Reassign booking to another van'}
          subtitle={`Booking ${vanActionModal.booking.id.slice(0, 8)}… · Version ${vanActionModal.booking.version}`}
          onClose={() => !actionSaving && setVanActionModal(null)}
          wide
        >
          <form onSubmit={submitVanAction} className="space-y-4">
            <CowError onDismiss={() => setActionError('')}>{actionError}</CowError>
            {vanChoicesLoading ? (
              <div className="py-8 text-center text-sm text-slate-500">Loading candidate vans…</div>
            ) : vanChoices.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">No candidate vans found for this booking.</div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {vanChoices.map((van) => (
                  <label
                    key={van.unit_id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                      selectedUnitId === van.unit_id
                        ? 'border-emerald-600 bg-emerald-50/60'
                        : van.eligible
                          ? 'border-slate-200 hover:bg-slate-50'
                          : 'cursor-not-allowed border-slate-100 bg-slate-50/60 opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="van_choice"
                        disabled={!van.eligible}
                        checked={selectedUnitId === van.unit_id}
                        onChange={() => setSelectedUnitId(van.unit_id)}
                        className="mt-1"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {van.unit_code} · {van.driver?.name || 'No driver'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {van.straight_meters != null ? `${(van.straight_meters / 1000).toFixed(1)} km away` : 'Distance unknown'}
                          {' · '}Spare {formatWhToKwh(van.spare_wh)}
                        </p>
                        {!van.eligible && van.reason && (
                          <p className="mt-1 text-xs font-medium text-red-600">Ineligible: {van.reason}</p>
                        )}
                      </div>
                    </div>
                    {van.eligible && <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />}
                  </label>
                ))}
              </div>
            )}

            {vanActionModal.mode === 'reassign' && (
              <label className="block text-xs font-semibold text-slate-600">
                Reason (optional, max 500 chars)
                <textarea
                  rows={2}
                  maxLength={500}
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  className={`${inputClass} mt-1`}
                  placeholder="Optional reason for reassigning to another van"
                />
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButtonClass} onClick={() => setVanActionModal(null)} disabled={actionSaving}>
                Cancel
              </button>
              <button type="submit" className={primaryButtonClass} disabled={actionSaving || !selectedUnitId}>
                {actionSaving ? 'Submitting…' : vanActionModal.mode === 'assign' ? 'Send offer to van' : 'Confirm reassign'}
              </button>
            </div>
          </form>
        </CowModal>
      )}

      {/* Cancel booking modal */}
      {cancelModal && (
        <CowModal
          title="Cancel roaming booking"
          subtitle={`Booking ${cancelModal.id.slice(0, 8)}… · Version ${cancelModal.version}`}
          onClose={() => !actionSaving && setCancelModal(null)}
        >
          <form onSubmit={submitCancel} className="space-y-4">
            <CowError onDismiss={() => setActionError('')}>{actionError}</CowError>
            <label className="block text-xs font-semibold text-slate-600">
              Cancellation reason (required, 1–500 chars)
              <textarea
                required
                minLength={1}
                maxLength={500}
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className={`${inputClass} mt-1`}
                placeholder="Explain why the office is cancelling this booking"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButtonClass} onClick={() => setCancelModal(null)} disabled={actionSaving}>
                Back
              </button>
              <button
                type="submit"
                disabled={actionSaving || !cancelReason.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {actionSaving ? 'Cancelling…' : 'Confirm cancel'}
              </button>
            </div>
          </form>
        </CowModal>
      )}
    </CowPageFrame>
  );
}
