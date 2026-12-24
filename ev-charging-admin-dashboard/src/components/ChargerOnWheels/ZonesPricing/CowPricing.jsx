import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock3, IndianRupee, Layers3, RefreshCw, ShieldCheck, SlidersHorizontal, Zap } from 'lucide-react';
import { useAuth } from '../../Authentication/AuthContext';
import {
  CPO_API,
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

const readPayload = (body, keys) => {
  const payload = body?.data ?? body;
  for (const key of keys) {
    if (payload?.[key] !== undefined) return payload[key];
  }
  return payload ?? {};
};

const PolicyMetric = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 p-3">
    <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
    <p className="mt-1 font-semibold text-slate-800">{value}</p>
  </div>
);
const ROAMING_SETTING_FIELDS = [
  { key: 'loss_percent', label: 'Loss percent (%)', type: 'text', placeholder: 'e.g. 5.0' },
  { key: 'spare_floor_wh', label: 'Spare floor (Wh)', type: 'number', placeholder: 'e.g. 10000' },
  { key: 'minimum_charge_check', label: 'Minimum charge check', type: 'boolean' },
  { key: 'minimum_charge_margin_percent', label: 'Min charge margin (%)', type: 'text', placeholder: 'e.g. 10.0' },
  { key: 'offer_seconds', label: 'Offer timeout (sec)', type: 'number', placeholder: 'e.g. 120' },
  { key: 'gps_interval_seconds', label: 'GPS interval (sec)', type: 'number', placeholder: 'e.g. 15' },
  { key: 'gps_stale_seconds', label: 'GPS stale threshold (sec)', type: 'number', placeholder: 'e.g. 120' },
  { key: 'shift_start_battery_percent', label: 'Shift start battery (%)', type: 'number', placeholder: 'e.g. 20' },
  { key: 'same_answer_seconds', label: 'Same answer window (sec)', type: 'number', placeholder: 'e.g. 30' },
  { key: 'customer_lookups', label: 'Customer lookup limit', type: 'number', placeholder: 'e.g. 10' },
  { key: 'customer_lookup_window_minutes', label: 'Lookup window (min)', type: 'number', placeholder: 'e.g. 60' },
  { key: 'multi_offer_max_vans', label: 'Multi-offer max vans', type: 'number', placeholder: 'e.g. 3' },
  { key: 'chargers_can_go_offline', label: 'Van chargers can go offline', type: 'boolean' },
  {
    key: 'charger_check_minutes',
    label: 'Ask the Driver again after (minutes)',
    type: 'number',
    placeholder: '5 to 30 (default 30)',
    min: 5,
    max: 30,
    requiresTruthyKey: 'chargers_can_go_offline',
  },
];

const blankSettingsForm = () => ({
  expected_version: '',
  loss_percent: '',
  spare_floor_wh: '',
  minimum_charge_check: '',
  minimum_charge_margin_percent: '',
  offer_seconds: '',
  gps_interval_seconds: '',
  gps_stale_seconds: '',
  shift_start_battery_percent: '',
  same_answer_seconds: '',
  customer_lookups: '',
  customer_lookup_window_minutes: '',
  multi_offer_max_vans: '',
  chargers_can_go_offline: '',
  charger_check_minutes: '',
});

const formatMoney = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
    : String(value);
};
const isRoamingZoneDefault = (channel, userGroupId) =>
  channel === 'ROAMING' && !userGroupId;
const allowsRoamingZoneDefaultFields = (sheet) =>
  sheet?.channel === 'ROAMING' && !sheet?.is_group_override && !sheet?.user_group_id;
const latestScheduledPrice = (sheet) =>
  (sheet?.scheduled ?? []).reduce((latest, version) => (
    !latest || Number(version.price_version ?? 0) > Number(latest.price_version ?? 0)
      ? version
      : latest
  ), null);
const latestSheetPrice = (sheet) => sheet?.current ?? latestScheduledPrice(sheet);

export default function CowPricing({ revenue = false }) {
  const { authenticatedRequest } = useAuth();
  const [zones, setZones] = useState([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [sheetStatusFilter, setSheetStatusFilter] = useState('');
  const [sheets, setSheets] = useState([]);
  const [publishedSheetIds, setPublishedSheetIds] = useState(() => new Set());
  const [assignedUnitCounts, setAssignedUnitCounts] = useState(null);
  const [unitCountError, setUnitCountError] = useState('');
  const [readiness, setReadiness] = useState(null);
  const [cpoPolicy, setCpoPolicy] = useState(null);
  const [zonePolicy, setZonePolicy] = useState(null);
  const [customerGroups, setCustomerGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sheetModal, setSheetModal] = useState(null);
  const [publishModal, setPublishModal] = useState(null);
  const [sheetForm, setSheetForm] = useState({
    channel: 'FIXED',
    user_group_id: '',
    effective_from: '',
    price_type: 'energy',
    price_per_unit: '',
    transport_fee: '',
    visit_fee: '',
    slabs: [],
    note: '',
  });
  const [publishForm, setPublishForm] = useState({
    expected_version: 1,
    effective_from: '',
    price_type: 'energy',
    price_per_unit: '',
    transport_fee: '',
    visit_fee: '',
    slabs: [],
    note: '',
  });
  const [publishingSheetId, setPublishingSheetId] = useState('');
  const [statusModal, setStatusModal] = useState(null);
  const [statusForm, setStatusForm] = useState({
    expected_version: 1,
    status: 'ACTIVE',
    reason: '',
  });
  const [policyModal, setPolicyModal] = useState(null);
  const [policyForm, setPolicyForm] = useState({
    expected_version: 1,
    no_show_wait_minutes: 1,
    arrival_geofence_meters: 25,
    safety_buffer_amount: 0,
    en_route_cancel_charges_visit_fees: true,
    no_show_charges_visit_fees: true,
  });
  const [zoneStatusForm, setZoneStatusForm] = useState({
    expected_version: 1,
    status: 'ACTIVE',
    reason: '',
  });
  const [detail, setDetail] = useState(null);
  const [sheetVersions, setSheetVersions] = useState(null);
  const [policyVersions, setPolicyVersions] = useState(null);
  const [activePricingTab, setActivePricingTab] = useState('price-sheets');
  const [cpoSettingsView, setCpoSettingsView] = useState(null);
  const [zoneSettingsView, setZoneSettingsView] = useState(null);
  const [settingsModal, setSettingsModal] = useState(null);
  const [settingsForm, setSettingsForm] = useState(blankSettingsForm);
  const [settingsVersions, setSettingsVersions] = useState(null);

  const loadZones = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '100' });
      const response = await authenticatedRequest(`${COW_API}/zones?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load CoW zones.');
      const items = responseItems(body);
      setZones(items);
      if (!selectedZoneId && items.length) setSelectedZoneId(items[0].id);
    } catch (requestError) {
      setError(requestError.message || 'Could not load CoW zones.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, selectedZoneId]);

  const loadCustomerGroups = useCallback(async () => {
    try {
      const response = await authenticatedRequest(`${CPO_API}/user-groups?limit=100`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load customer groups.');
      const items = body?.user_groups ?? body?.items ?? body?.data?.items ?? body?.data?.user_groups ?? [];
      setCustomerGroups(Array.isArray(items) ? items : []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load customer groups.');
    }
  }, [authenticatedRequest]);

  const loadAssignedUnitCounts = useCallback(async (zoneId) => {
    const units = [];
    let cursor = '';
    const visitedCursors = new Set();
    while (true) {
      const params = new URLSearchParams({ limit: '100' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/units?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not verify assigned units.');
      units.push(...responseItems(body));
      const nextCursor = body?.next_cursor ?? body?.data?.next_cursor ?? null;
      if (!nextCursor) break;
      if (visitedCursors.has(nextCursor)) {
        throw new Error('The unit list returned a repeated cursor.');
      }
      visitedCursors.add(nextCursor);
      cursor = nextCursor;
    }
    const assignedToZone = units.filter((unit) =>
      (unit.zone_id ?? unit.zone?.id) === zoneId,
    );
    return {
      fixed: assignedToZone.filter((unit) => String(unit.operating_mode ?? '').toUpperCase() === 'FIXED').length,
      roaming: assignedToZone.filter((unit) => String(unit.operating_mode ?? '').toUpperCase() === 'ROAMING').length,
    };
  }, [authenticatedRequest]);

  const loadCpoPolicy = useCallback(async () => {
    try {
      const [policyRes, settingsRes] = await Promise.all([
        authenticatedRequest(`${COW_API}/roaming-policy`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/roaming-settings`, { method: 'GET' }),
      ]);
      try {
        const body = await responseJson(policyRes, 'Could not load the CPO roaming policy.');
        setCpoPolicy(readPayload(body, ['roaming_policy', 'policy']));
      } catch (policyErr) {
        if (String(policyErr.message || '').toLowerCase().includes('not found')) setCpoPolicy(null);
        else setError(policyErr.message || 'Could not load the CPO roaming policy.');
      }
      if (settingsRes.ok) {
        const sBody = await settingsRes.json();
        setCpoSettingsView(sBody?.data ?? sBody);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not load the CPO roaming policy.');
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadZones();
    loadCustomerGroups();
    loadCpoPolicy();
  }, [loadZones, loadCustomerGroups, loadCpoPolicy]);

  const loadZonePricing = useCallback(async (zoneId) => {
    if (!zoneId) return;
    setLoading(true);
    setError('');
    setSheets([]);
    setReadiness(null);
    setZonePolicy(null);
    setZoneSettingsView(null);
    setAssignedUnitCounts(null);
    setUnitCountError('');
    try {
      const sheetParams = new URLSearchParams();
      if (channelFilter) sheetParams.set('channel', channelFilter);
      if (sheetStatusFilter) sheetParams.set('status', sheetStatusFilter);
      const sheetQuery = sheetParams.toString();
      const [sheetsResponse, readinessResponse, policyResponse, zoneSettingsResponse] = await Promise.all([
        authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zoneId)}/price-sheets${sheetQuery ? `?${sheetQuery}` : ''}`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zoneId)}/pricing-readiness`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zoneId)}/roaming-policy`, { method: 'GET' }),
        authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(zoneId)}/roaming-settings`, { method: 'GET' }),
      ]);
      const sheetsBody = await responseJson(sheetsResponse, 'Could not load zone price sheets.');
      setSheets(responseItems(sheetsBody));
      const readinessBody = await responseJson(readinessResponse, 'Could not load pricing readiness.');
      setReadiness(readinessBody?.data ?? readinessBody);
      try {
        setAssignedUnitCounts(await loadAssignedUnitCounts(zoneId));
      } catch (countError) {
        setUnitCountError(countError.message || 'Could not verify assigned units from the fleet list.');
      }
      const policyBody = await responseJson(policyResponse, 'Could not load the zone roaming policy.');
      setZonePolicy(policyBody?.data ?? policyBody);
      if (zoneSettingsResponse.ok) {
        const zsBody = await zoneSettingsResponse.json();
        setZoneSettingsView(zsBody?.data ?? zsBody);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not load zone pricing.');
    } finally {
      setLoading(false);
    }
  }, [authenticatedRequest, channelFilter, loadAssignedUnitCounts, sheetStatusFilter]);

  useEffect(() => {
    if (selectedZoneId) loadZonePricing(selectedZoneId);
  }, [selectedZoneId, loadZonePricing]);

  const openCreateSheet = () => {
    setSheetForm({
      channel: 'FIXED',
      user_group_id: '',
      effective_from: '',
      price_type: 'energy',
      price_per_unit: '',
      transport_fee: '',
      visit_fee: '',
      slabs: [],
      note: '',
    });
    setSheetModal('create');
  };

  const updateSheetForm = (field, value) => {
    setSheetForm((current) => ({
      ...current,
      [field]: value,
      ...(field === 'channel' && value === 'ROAMING' ? { price_type: 'energy' } : {}),
    }));
  };

  const updateSlab = (index, field, value) => {
    setSheetForm((current) => ({
      ...current,
      slabs: current.slabs.map((slab, slabIndex) => (
        slabIndex === index ? { ...slab, [field]: value } : slab
      )),
    }));
  };

  const addSlab = () => {
    setSheetForm((current) => ({
      ...current,
      slabs: [...current.slabs, { from_km: current.slabs.length === 0 ? '0' : '', to_km: '', minimum_charge: '' }],
    }));
  };

  const removeSlab = (index) => {
    setSheetForm((current) => ({
      ...current,
      slabs: current.slabs.filter((_, slabIndex) => slabIndex !== index),
    }));
  };

  const saveSheet = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (!sheetForm.effective_from) throw new Error('Select an effective-from date and time.');
      if (!sheetForm.price_per_unit && Number(sheetForm.price_per_unit) !== 0) {
        throw new Error('Enter the price per unit.');
      }
      const supportsRoamingFields = isRoamingZoneDefault(sheetForm.channel, sheetForm.user_group_id);
      const hasChannelDefault = sheets.some((sheet) =>
        sheet.channel === sheetForm.channel &&
        !sheet.is_group_override &&
        !sheet.user_group_id,
      );
      if (sheetForm.user_group_id && !hasChannelDefault) {
        throw new Error(`Create the zone's ${sheetForm.channel} default price sheet first, then add a customer-group override.`);
      }
      if (supportsRoamingFields && sheetForm.slabs.some((slab) => slab.from_km === '' || slab.to_km === '' || slab.minimum_charge === '')) {
        throw new Error('Complete every slab or remove the incomplete slab.');
      }
      if (supportsRoamingFields && sheetForm.slabs.length === 0) {
        throw new Error('Add at least one distance slab. The first band must start at 0 km.');
      }

      const payload = {
        channel: sheetForm.channel,
        effective_from: new Date(sheetForm.effective_from).toISOString(),
        price_type: sheetForm.channel === 'ROAMING' ? 'energy' : sheetForm.price_type,
        price_per_unit: Number(sheetForm.price_per_unit),
      };
      if (sheetForm.user_group_id) payload.user_group_id = sheetForm.user_group_id;
      if (supportsRoamingFields) {
        payload.slabs = sheetForm.slabs.map((slab, index) => ({
          from_km: index === 0 ? 0 : Number(slab.from_km),
          to_km: Number(slab.to_km),
          minimum_charge: Number(slab.minimum_charge),
        }));
        payload.transport_fee = Number(sheetForm.transport_fee || 0);
        payload.visit_fee = Number(sheetForm.visit_fee || 0);
      }
      if (sheetForm.note.trim()) payload.note = sheetForm.note.trim();

      const response = await authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(selectedZoneId)}/price-sheets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await responseJson(response, 'Could not create the zone price sheet.');
      setSheetModal(null);
      setNotice('Price sheet created successfully.');
      await loadZonePricing(selectedZoneId);
    } catch (requestError) {
      setError(requestError.message || 'Could not create the price sheet.');
    } finally {
      setSaving(false);
    }
  };

  const loadSheet = async (sheet) => {
    setError('');
    try {
      const response = await authenticatedRequest(`${COW_API}/price-sheets/${encodeURIComponent(sheet.id)}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load the price sheet.');
      setDetail(readPayload(body, ['price_sheet', 'sheet']));
    } catch (requestError) {
      setError(requestError.message || 'Could not load the price sheet.');
    }
  };

  const openPublishVersion = async (sheet) => {
    setError('');
    setNotice('');
    try {
      let sheetDetails = sheet;
      if (!sheetDetails.current && !(sheetDetails.scheduled?.length)) {
        const detailResponse = await authenticatedRequest(
          `${COW_API}/price-sheets/${encodeURIComponent(sheet.id)}`,
          { method: 'GET' },
        );
        const detailBody = await responseJson(detailResponse, 'Could not load the current price sheet version.');
        sheetDetails = { ...sheet, ...readPayload(detailBody, ['price_sheet', 'sheet']) };
      }
      const latest = latestSheetPrice(sheetDetails) ?? {};
      const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setPublishForm({
        expected_version: Number(sheetDetails.version ?? sheet.version ?? 1),
        effective_from: nowLocal,
        price_type: sheetDetails.channel === 'ROAMING' ? 'energy' : (latest.price_type ?? 'energy'),
        price_per_unit: latest.price_per_unit !== undefined && latest.price_per_unit !== null ? String(latest.price_per_unit) : '',
        transport_fee: latest.transport_fee !== undefined && latest.transport_fee !== null ? String(latest.transport_fee) : '0',
        visit_fee: latest.visit_fee !== undefined && latest.visit_fee !== null ? String(latest.visit_fee) : '0',
        slabs: Array.isArray(latest.slabs)
          ? latest.slabs.map((slab) => ({
            from_km: String(slab.from_km ?? 0),
            to_km: String(slab.to_km ?? ''),
            minimum_charge: String(slab.minimum_charge ?? ''),
          }))
          : [],
        note: latest.note ?? '',
      });
      setPublishModal(sheetDetails);
    } catch (requestError) {
      setError(requestError.message || 'Could not load the price sheet for publishing.');
    }
  };

  const updatePublishSlab = (index, field, value) => {
    setPublishForm((current) => ({
      ...current,
      slabs: current.slabs.map((slab, slabIndex) => (
        slabIndex === index ? { ...slab, [field]: value } : slab
      )),
    }));
  };

  const addPublishSlab = () => {
    setPublishForm((current) => ({
      ...current,
      slabs: [...current.slabs, { from_km: current.slabs.length === 0 ? '0' : '', to_km: '', minimum_charge: '' }],
    }));
  };

  const removePublishSlab = (index) => {
    setPublishForm((current) => ({
      ...current,
      slabs: current.slabs.filter((_, slabIndex) => slabIndex !== index),
    }));
  };

  const submitPublishVersion = async (event) => {
    event.preventDefault();
    if (!publishModal) return;
    setPublishingSheetId(publishModal.id);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (!publishForm.effective_from) throw new Error('Select an effective-from date and time.');
      if (publishForm.price_per_unit === '' && Number(publishForm.price_per_unit) !== 0) {
        throw new Error('Enter the price per unit.');
      }
      const supportsRoamingFields = allowsRoamingZoneDefaultFields(publishModal);
      if (supportsRoamingFields && publishForm.slabs.length === 0) {
        throw new Error('Add at least one distance slab. The first band must start at 0 km.');
      }
      if (supportsRoamingFields && publishForm.slabs.some((slab) => slab.from_km === '' || slab.to_km === '' || slab.minimum_charge === '')) {
        throw new Error('Complete every distance slab or remove incomplete slabs.');
      }

      const payload = {
        expected_version: Number(publishForm.expected_version),
        effective_from: new Date(publishForm.effective_from).toISOString(),
        price_type: publishModal.channel === 'ROAMING' ? 'energy' : publishForm.price_type,
        price_per_unit: Number(publishForm.price_per_unit),
      };
      if (supportsRoamingFields) {
        payload.slabs = publishForm.slabs.map((slab, index) => ({
          from_km: index === 0 ? 0 : Number(slab.from_km),
          to_km: Number(slab.to_km),
          minimum_charge: Number(slab.minimum_charge),
        }));
        payload.transport_fee = Number(publishForm.transport_fee || 0);
        payload.visit_fee = Number(publishForm.visit_fee || 0);
      }
      if (publishForm.note.trim()) payload.note = publishForm.note.trim();

      const response = await authenticatedRequest(`${COW_API}/price-sheets/${encodeURIComponent(publishModal.id)}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await responseJson(response, 'Could not publish the price version.');
      setPublishedSheetIds((currentIds) => {
        const nextIds = new Set(currentIds);
        sheets.forEach((candidate) => {
          if (candidate.channel === publishModal.channel) nextIds.delete(candidate.id);
        });
        nextIds.add(publishModal.id);
        return nextIds;
      });
      const publishedTarget = publishModal;
      setPublishModal(null);
      setNotice('New immutable price version published successfully.');
      await loadZonePricing(selectedZoneId);
      await loadSheetVersions(publishedTarget);
    } catch (requestError) {
      setError(requestError.message || 'Could not publish the price version.');
    } finally {
      setPublishingSheetId('');
      setSaving(false);
    }
  };

  const loadSheetVersions = async (sheet, cursor = '') => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/price-sheets/${encodeURIComponent(sheet.id)}/versions?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load price versions.');
      setSheetVersions((current) => ({
        sheet,
        items: cursor && current?.sheet.id === sheet.id ? [...current.items, ...responseItems(body)] : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load price versions.');
    }
  };

  const openStatus = (sheet) => {
    setStatusModal(sheet);
    setStatusForm({
      expected_version: Number(sheet.version ?? 1),
      status: sheet.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      reason: '',
    });
  };

  const saveStatus = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (statusForm.reason.trim().length < 3) throw new Error('Enter a status reason of at least 3 characters.');
      const payload = {
        expected_version: Number(statusForm.expected_version),
        status: statusForm.status,
        reason: statusForm.reason.trim(),
      };
      const response = await authenticatedRequest(`${COW_API}/price-sheets/${encodeURIComponent(statusModal.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await responseJson(response, 'Could not update the price sheet status.');
      setStatusModal(null);
      setNotice('Price sheet status updated successfully.');
      await loadZonePricing(selectedZoneId);
    } catch (requestError) {
      setError(requestError.message || 'Could not update the price sheet status.');
    } finally {
      setSaving(false);
    }
  };

  const openCpoPolicy = () => {
    setPolicyModal({ scope: 'cpo', policy: cpoPolicy });
    const policy = cpoPolicy ?? {};
    setPolicyForm({
      expected_version: Number(policy.version ?? 1),
      no_show_wait_minutes: policy.no_show_wait_minutes ?? 1,
      arrival_geofence_meters: policy.arrival_geofence_meters ?? 25,
      safety_buffer_amount: policy.safety_buffer_amount ?? 0,
      en_route_cancel_charges_visit_fees: policy.en_route_cancel_charges_visit_fees ?? true,
      no_show_charges_visit_fees: policy.no_show_charges_visit_fees ?? true,
    });
  };

  const openZonePolicy = () => {
    const policy = zonePolicy?.override ?? zonePolicy?.effective ?? zonePolicy ?? {};
    setPolicyModal({ scope: 'zone', policy });
    setPolicyForm({
      expected_version: Number(policy.version ?? 1),
      no_show_wait_minutes: policy.no_show_wait_minutes ?? 1,
      arrival_geofence_meters: policy.arrival_geofence_meters ?? 25,
      safety_buffer_amount: policy.safety_buffer_amount ?? 0,
      en_route_cancel_charges_visit_fees: policy.en_route_cancel_charges_visit_fees ?? true,
      no_show_charges_visit_fees: policy.no_show_charges_visit_fees ?? true,
    });
  };

  const savePolicy = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        expected_version: Number(policyForm.expected_version),
        no_show_wait_minutes: Number(policyForm.no_show_wait_minutes),
        arrival_geofence_meters: Number(policyForm.arrival_geofence_meters),
        safety_buffer_amount: Number(policyForm.safety_buffer_amount),
        en_route_cancel_charges_visit_fees: Boolean(policyForm.en_route_cancel_charges_visit_fees),
        no_show_charges_visit_fees: Boolean(policyForm.no_show_charges_visit_fees),
      };
      const url = policyModal.scope === 'cpo'
        ? `${COW_API}/roaming-policy`
        : `${COW_API}/zones/${encodeURIComponent(selectedZoneId)}/roaming-policy`;
      const response = await authenticatedRequest(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await responseJson(response, 'Could not save the roaming policy.');
      const saved = readPayload(body, ['roaming_policy', 'policy']);
      if (policyModal.scope === 'cpo') {
        setCpoPolicy(saved);
      }
      setPolicyModal(null);
      setNotice('Roaming policy saved successfully.');
      if (selectedZoneId) {
        await loadZonePricing(selectedZoneId);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not save the roaming policy.');
    } finally {
      setSaving(false);
    }
  };

  const setZonePolicyStatus = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (zoneStatusForm.reason.trim().length < 3) throw new Error('Enter a status reason of at least 3 characters.');
      const payload = {
        expected_version: Number(zoneStatusForm.expected_version),
        status: zoneStatusForm.status,
        reason: zoneStatusForm.reason.trim(),
      };
      const response = await authenticatedRequest(`${COW_API}/zones/${encodeURIComponent(selectedZoneId)}/roaming-policy/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await responseJson(response, 'Could not update zone roaming policy status.');
      setPolicyModal(null);
      setNotice('Zone roaming policy status updated.');
      await loadZonePricing(selectedZoneId);
    } catch (requestError) {
      setError(requestError.message || 'Could not update zone roaming policy status.');
    } finally {
      setSaving(false);
    }
  };

  const loadPolicyVersions = async (policy, cursor = '') => {
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(`${COW_API}/roaming-policies/${encodeURIComponent(policy.id)}/versions?${params}`, { method: 'GET' });
      const body = await responseJson(response, 'Could not load roaming policy versions.');
      setPolicyVersions((current) => ({
        policy,
        items: cursor && current?.policy.id === policy.id ? [...current.items, ...responseItems(body)] : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load roaming policy versions.');
    }
  };

  const openRoamingSettingsModal = (scope) => {
    const view = scope === 'cpo' ? cpoSettingsView : zoneSettingsView;
    const row = scope === 'cpo' ? view?.cpo_default : view?.override;
    const next = blankSettingsForm();
    if (row?.version != null) next.expected_version = String(row.version);
    ROAMING_SETTING_FIELDS.forEach(({ key, type }) => {
      const val = row?.[key];
      if (val === null || val === undefined) {
        next[key] = '';
      } else if (type === 'boolean') {
        next[key] = val ? 'true' : 'false';
      } else {
        next[key] = String(val);
      }
    });
    setSettingsForm(next);
    setSettingsModal({ scope, row, effective: view?.effective ?? {} });
  };

  const saveRoamingSettings = async (event) => {
    event.preventDefault();
    if (!settingsModal) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const checkMinutesRaw = settingsForm.charger_check_minutes;
      const offlineSwitchOn = settingsForm.chargers_can_go_offline === 'true'
        || (settingsForm.chargers_can_go_offline === '' && settingsModal.effective?.chargers_can_go_offline?.value === true);
      if (offlineSwitchOn && checkMinutesRaw !== '' && checkMinutesRaw !== null && checkMinutesRaw !== undefined) {
        const mins = Number(checkMinutesRaw);
        if (!Number.isInteger(mins) || mins < 5 || mins > 30) {
          setError('Ask the Driver again after (minutes) must be a whole number between 5 and 30.');
          setSaving(false);
          return;
        }
      }

      const payload = {};
      if (settingsModal.row?.version != null && settingsForm.expected_version !== '') {
        payload.expected_version = Number(settingsForm.expected_version);
      }
      ROAMING_SETTING_FIELDS.forEach(({ key, type }) => {
        const raw = settingsForm[key];
        if (raw === '' || raw === null || raw === undefined) {
          payload[key] = null;
        } else if (type === 'boolean') {
          payload[key] = raw === 'true';
        } else if (type === 'number') {
          payload[key] = Number(raw);
        } else {
          payload[key] = String(raw).trim();
        }
      });

      const url = settingsModal.scope === 'cpo'
        ? `${COW_API}/roaming-settings`
        : `${COW_API}/zones/${encodeURIComponent(selectedZoneId)}/roaming-settings`;

      const response = await authenticatedRequest(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await responseJson(response, 'Could not save roaming settings.');
      const savedView = body?.data ?? body;
      if (settingsModal.scope === 'cpo') {
        setCpoSettingsView(savedView);
        if (selectedZoneId) await loadZonePricing(selectedZoneId);
      } else {
        setZoneSettingsView(savedView);
      }
      setSettingsModal(null);
      setNotice(`${settingsModal.scope === 'cpo' ? 'CPO-wide' : 'Zone'} roaming settings saved successfully.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not save roaming settings.');
    } finally {
      setSaving(false);
    }
  };

  const loadSettingsVersions = async (settingsId, title, cursor = '') => {
    if (!settingsId) return;
    setError('');
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (cursor) params.set('cursor', cursor);
      const response = await authenticatedRequest(
        `${COW_API}/roaming-settings/${encodeURIComponent(settingsId)}/versions?${params}`,
        { method: 'GET' },
      );
      const body = await responseJson(response, 'Could not load roaming settings version history.');
      setSettingsVersions((current) => ({
        settingsId,
        title,
        items: cursor && current?.settingsId === settingsId
          ? [...current.items, ...responseItems(body)]
          : responseItems(body),
        nextCursor: body?.next_cursor ?? body?.data?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(requestError.message || 'Could not load roaming settings version history.');
    }
  };

  const selectedZone = zones.find((zone) => zone.id === selectedZoneId);
  const resolveGroupName = (groupId) => {
    if (!groupId) return 'All customers';
    const match = customerGroups.find((group) => group.id === groupId);
    return match?.name ? `${match.name}` : groupId;
  };
  const isPublishedPriceVersion = (sheet) =>
    publishedSheetIds.has(sheet.id) ||
    Math.max(
      Number(sheet.latest_price_version ?? 0),
      Number(latestSheetPrice(sheet)?.price_version ?? 0),
    ) > 1;
  const publishCandidates = sheets.filter(isPublishedPriceVersion);
  const publishedSheetByChannel = new Map();
  publishCandidates.forEach((sheet) => {
    const previous = publishedSheetByChannel.get(sheet.channel);
    const isLocalWinner = publishedSheetIds.has(sheet.id);
    const previousIsLocal = previous && publishedSheetIds.has(previous.id);
    const timestamp = Date.parse(latestSheetPrice(sheet)?.created_at ?? sheet.updated_at ?? '') || 0;
    const previousTimestamp = previous
      ? Date.parse(latestSheetPrice(previous)?.created_at ?? previous.updated_at ?? '') || 0
      : 0;
    if (!previous || (isLocalWinner && !previousIsLocal) || (isLocalWinner === previousIsLocal && timestamp > previousTimestamp)) {
      publishedSheetByChannel.set(sheet.channel, sheet);
    }
  });
  const isPriceSheetPublished = (sheet) => publishedSheetByChannel.get(sheet.channel)?.id === sheet.id;
  const visibleSheets = sheets.filter((sheet) =>
    (!channelFilter || sheet.channel === channelFilter) &&
    (!sheetStatusFilter || sheet.status === sheetStatusFilter),
  );
  const publishedSheets = visibleSheets.filter(isPriceSheetPublished);
  const unpublishedSheets = visibleSheets.filter((sheet) => !isPriceSheetPublished(sheet));
  const selectedChannelDefaultExists = sheets.some((sheet) =>
    sheet.channel === sheetForm.channel &&
    !sheet.is_group_override &&
    !sheet.user_group_id,
  );
  const renderPriceSheetCard = (sheet, published) => {
    const price = latestSheetPrice(sheet);
    const hasPublishedVersion = isPublishedPriceVersion(sheet);
    const priceVersion = Math.max(
      Number(sheet.latest_price_version ?? 0),
      Number(price?.price_version ?? 0),
    );
    const tone = sheet.channel === 'ROAMING'
      ? 'from-violet-600 to-indigo-700'
      : 'from-cyan-600 to-blue-700';
    return (
      <article key={sheet.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg">
        <div className={`bg-gradient-to-br ${tone} p-5 text-white`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15"><IndianRupee size={22} /></span>
              <div>
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]">{sheet.channel}</span>
                <h3 className="mt-2 text-lg font-bold">{sheet.is_group_override ? 'Customer-group override' : 'Zone default'}</h3>
              </div>
            </div>
            <CowStatus value={sheet.status} />
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Price per unit</p>
              <p className="mt-1 text-3xl font-black tracking-tight">{price ? formatMoney(price.price_per_unit) : '—'}</p>
              <p className="mt-1 text-xs text-white/75">{price?.price_type ?? 'No price version'}{price?.units ? ` · ${price.units}` : ''}</p>
            </div>
            {published ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-300 px-3 py-1.5 text-xs font-bold text-emerald-950">
                <CheckCircle2 size={15} /> Published{priceVersion ? ` · v${priceVersion}` : ''}
              </span>
            ) : hasPublishedVersion ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
                <Clock3 size={14} /> Unpublished
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
                <Clock3 size={14} /> {price ? 'Scheduled price' : 'No price yet'}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-4 p-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Scope</p>
              <p className="mt-1 truncate text-sm font-semibold text-slate-800" title={sheet.user_group_id || 'All customers'}>
                {resolveGroupName(sheet.user_group_id)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{sheet.current ? 'Effective from' : 'Scheduled from'}</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{formatCowDate(price?.effective_from)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="max-w-[200px] truncate text-[10px] text-slate-400" title={sheet.id}>Sheet ID · {sheet.id}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200" onClick={() => loadSheet(sheet)}>Details</button>
              <button type="button" className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100" onClick={() => loadSheetVersions(sheet)}>Versions</button>
              <button
                type="button"
                disabled={publishingSheetId === sheet.id}
                title="Publish or schedule a new immutable price version"
                className="rounded-lg bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-200 disabled:opacity-50"
                onClick={() => openPublishVersion(sheet)}
              >
                {publishingSheetId === sheet.id ? 'Publishing…' : 'New version'}
              </button>
              {sheet.is_group_override && <button type="button" className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-bold text-teal-700 transition hover:bg-teal-100" onClick={() => openStatus(sheet)}>Status</button>}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <CowPageFrame
      title="CoW pricing"
      subtitle="Manage zone price sheets, immutable versions, readiness, and roaming policies."
      activeKey="pricing"
      tabs={[]}
      revenue={revenue}
      action={
        <button type="button" className={secondaryButtonClass} onClick={() => { loadZones(); if (selectedZoneId) loadZonePricing(selectedZoneId); loadCpoPolicy(); }}>
          <RefreshCw size={16} /> Refresh
        </button>
      }
    >
      <CowError onDismiss={() => setError('')}>{error}</CowError>
      {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{notice}</div>}

      <div className="mb-6 grid gap-4 xl:grid-cols-[320px_1fr]">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-emerald-950 to-teal-700 p-5 text-white shadow-lg">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-emerald-300/10 blur-2xl" />
          <div className="relative">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-emerald-100"><IndianRupee size={25} /></span>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-emerald-200">Zone pricing</p>
            <h2 className="mt-1 text-xl font-bold">Choose a service zone</h2>
            <p className="mt-2 text-sm leading-5 text-white/70">Review rates and readiness for one operating area.</p>
            <select value={selectedZoneId} onChange={(event) => setSelectedZoneId(event.target.value)} className={`${inputClass} mt-4 border-white/20 bg-white text-slate-900`}>
              <option value="">Select a zone</option>
              {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
            </select>
          </div>
        </section>
        <section className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-white via-emerald-50/60 to-cyan-50/70 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-emerald-700"><Zap size={14} /> Pricing readiness</p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">{selectedZone?.name || 'No zone selected'}</h2>
              {readiness?.checked_at && (
                <p className="mt-0.5 text-xs text-slate-500">Checked {formatCowDate(readiness.checked_at)}</p>
              )}
            </div>
            {readiness && (
              <div className="flex items-center gap-2">
                {readiness.zone_status && <CowStatus value={readiness.zone_status} />}
                <CowStatus value={readiness.fixed?.ready && readiness.roaming?.ready ? 'ACTIVE' : 'INACTIVE'} />
              </div>
            )}
          </div>
          {readiness ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ['Fixed', readiness.fixed],
                ['Roaming', readiness.roaming],
              ].map(([label, channel]) => {
                const count = assignedUnitCounts?.[label.toLowerCase()] ?? channel?.assigned_units;
                return (
                  <div key={label} className={`rounded-2xl border p-4 ${label === 'Fixed' ? 'border-blue-100 bg-blue-50/70' : 'border-violet-100 bg-violet-50/70'}`}>
                    <div className="flex items-center justify-between"><p className="font-semibold text-slate-800">{label}</p><CowStatus value={channel?.ready ? 'ACTIVE' : 'INACTIVE'} /></div>
                    <p className="mt-2 flex items-baseline gap-2 text-slate-500">
                      <strong className="text-2xl font-black text-slate-900">{count ?? (loading ? '…' : '—')}</strong>
                      <span className="text-xs">assigned units</span>
                    </p>
                    {channel?.missing?.length > 0 && <p className="mt-2 text-xs text-amber-700">Missing: {channel.missing.join(', ')}</p>}
                  </div>
                );
              })}
              {readiness.gst && (
                <div className="rounded-2xl border border-emerald-100 bg-white/80 p-4 sm:col-span-2">
                  <p className="font-semibold text-slate-800">GST profile</p>
                  <p className="mt-1 text-sm text-slate-500">{readiness.gst.name} · {readiness.gst.state}</p>
                  <p className="mt-1 text-xs text-slate-500">CGST {readiness.gst.cgst_rate}% · SGST {readiness.gst.sgst_rate}% · IGST {readiness.gst.igst_rate}%</p>
                </div>
              )}
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">{loading ? 'Loading readiness…' : 'No readiness data available.'}</p>}
          {unitCountError && <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Could not verify unit totals from the fleet list; showing the pricing-readiness response count. {unitCountError}</p>}
        </section>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActivePricingTab('price-sheets')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activePricingTab === 'price-sheets'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <IndianRupee size={15} className={activePricingTab === 'price-sheets' ? 'text-emerald-600' : 'text-slate-400'} />
            Zone price sheets
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
              {visibleSheets.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActivePricingTab('roaming-policies')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activePricingTab === 'roaming-policies'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck size={15} className={activePricingTab === 'roaming-policies' ? 'text-emerald-600' : 'text-slate-400'} />
            Roaming policies
          </button>
          <button
            type="button"
            onClick={() => setActivePricingTab('roaming-settings')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activePricingTab === 'roaming-settings'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal size={15} className={activePricingTab === 'roaming-settings' ? 'text-emerald-600' : 'text-slate-400'} />
            Roaming settings
          </button>
        </div>
        {selectedZone && (
          <p className="px-2 text-xs font-medium text-slate-500">
            Active zone: <strong className="text-slate-800">{selectedZone.name}</strong>
          </p>
        )}
      </div>

      {activePricingTab === 'price-sheets' && (
      <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-white/10 bg-gradient-to-r from-slate-950 via-emerald-950 to-teal-800 p-5 text-white sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-emerald-200"><Layers3 size={15} /> Pricing catalogue</p>
            <h2 className="mt-1 text-xl font-bold">Zone price sheets</h2>
            <p className="mt-1 text-sm text-white/70">Default tariffs and customer-group rates, organized by channel.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={channelFilter} onChange={(event) => setChannelFilter(event.target.value)} className={`${inputClass} border-white/15 bg-white text-slate-900`}>
              <option value="">All channels</option>
              <option value="FIXED">Fixed</option>
              <option value="ROAMING">Roaming</option>
            </select>
            <select value={sheetStatusFilter} onChange={(event) => setSheetStatusFilter(event.target.value)} className={`${inputClass} border-white/15 bg-white text-slate-900`}>
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <button type="button" className="rounded-xl bg-emerald-300 px-4 py-2.5 text-sm font-bold text-emerald-950 shadow-sm transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50" disabled={!selectedZoneId || loading} onClick={openCreateSheet}>+ Create price sheet</button>
          </div>
        </div>
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading price sheets…</div>
        ) : visibleSheets.length === 0 ? (
          <div className="p-12 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-emerald-100 to-cyan-100 text-emerald-700"><IndianRupee size={25} /></span>
            <h3 className="mt-4 font-bold text-slate-900">No price sheets for this selection</h3>
            <p className="mt-1 text-sm text-slate-500">Create a zone-default sheet first, then add any customer-group overrides.</p>
          </div>
        ) : (
          <div className="space-y-5 bg-slate-50/70 p-4 sm:p-5">
            <section className="rounded-2xl border border-emerald-100 bg-white p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-bold text-emerald-900"><CheckCircle2 size={17} /> Published</h3>
                  <p className="mt-1 text-xs text-slate-500">The latest published sheet for each channel in this zone.</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">{publishedSheets.length} sheet{publishedSheets.length === 1 ? '' : 's'}</span>
              </div>
              {publishedSheets.length > 0 ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {publishedSheets.map((sheet) => renderPriceSheetCard(sheet, true))}
                </div>
              ) : (
                <p className="rounded-xl bg-emerald-50/60 p-4 text-sm text-slate-600">No price sheet has been published for this selection yet.</p>
              )}
            </section>
            <section className="rounded-2xl border border-amber-100 bg-white p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-bold text-amber-900"><Clock3 size={17} /> Unpublished</h3>
                  <p className="mt-1 text-xs text-slate-500">Publish one of these sheets to make it current for its channel.</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{unpublishedSheets.length} sheet{unpublishedSheets.length === 1 ? '' : 's'}</span>
              </div>
              {unpublishedSheets.length > 0 ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {unpublishedSheets.map((sheet) => renderPriceSheetCard(sheet, false))}
                </div>
              ) : (
                <p className="rounded-xl bg-amber-50/60 p-4 text-sm text-slate-600">All price sheets in this selection are currently marked as published.</p>
              )}
            </section>
            <p className="px-1 text-xs text-slate-500">Published and unpublished are organized here for clarity; older immutable versions remain available in version history.</p>
          </div>
        )}
      </section>
      )}

      {activePricingTab === 'roaming-policies' && (
      <section className="grid gap-5 lg:grid-cols-2">
        <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-950 via-emerald-950 to-teal-800 p-5 text-white">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-emerald-200">CPO default</p>
              <h2 className="mt-1 text-lg font-bold">CPO roaming policy</h2>
              <p className="mt-0.5 text-xs text-white/70">CPO-wide default no-show, geofence & visit fee rules.</p>
            </div>
            {cpoPolicy?.status && <CowStatus value={cpoPolicy.status} />}
          </div>
          <div className="p-5">
          {cpoPolicy ? <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <PolicyMetric label="No-show wait" value={`${cpoPolicy.no_show_wait_minutes ?? '—'} min`} />
            <PolicyMetric label="Arrival geofence" value={`${cpoPolicy.arrival_geofence_meters ?? '—'} m`} />
            <PolicyMetric label="Safety buffer" value={formatMoney(cpoPolicy.safety_buffer_amount)} />
            <PolicyMetric label="Effective scope" value={cpoPolicy.scope ?? 'CPO'} />
            <PolicyMetric label="En-route cancel fee" value={cpoPolicy.en_route_cancel_charges_visit_fees ? 'Charges visit fee' : 'Waived'} />
            <PolicyMetric label="No-show fee" value={cpoPolicy.no_show_charges_visit_fees ? 'Charges visit fee' : 'Waived'} />
          </div> : <p className="mt-4 text-sm text-slate-500">No CPO-wide policy has been configured.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={primaryButtonClass} onClick={openCpoPolicy}>{cpoPolicy ? 'Update policy' : 'Create policy'}</button>
            {cpoPolicy?.id && <button type="button" className={secondaryButtonClass} onClick={() => loadPolicyVersions(cpoPolicy)}>Version history</button>}
          </div>
          </div>
        </article>
        <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-800 p-5 text-white">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-violet-200">Zone override</p>
              <h2 className="mt-1 text-lg font-bold">Zone roaming policy</h2>
              <p className="mt-0.5 text-xs text-white/70">Effective override for {selectedZone?.name || 'the selected zone'}.</p>
            </div>
            {(zonePolicy?.override?.status ?? zonePolicy?.effective?.status) && <CowStatus value={zonePolicy.override?.status ?? zonePolicy.effective.status} />}
          </div>
          <div className="p-5">
          {zonePolicy ? <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <PolicyMetric label="Effective scope" value={zonePolicy.effective_scope ?? 'CPO'} />
            <PolicyMetric label="Override" value={zonePolicy.override ? `v${zonePolicy.override.version ?? 1} (${zonePolicy.override.status ?? 'ACTIVE'})` : 'Not configured'} />
            <PolicyMetric label="No-show wait" value={`${(zonePolicy.effective?.no_show_wait_minutes ?? '—')} min`} />
            <PolicyMetric label="Arrival geofence" value={`${zonePolicy.effective?.arrival_geofence_meters ?? '—'} m`} />
            <PolicyMetric label="En-route cancel fee" value={zonePolicy.effective?.en_route_cancel_charges_visit_fees ? 'Charges visit fee' : 'Waived'} />
            <PolicyMetric label="No-show fee" value={zonePolicy.effective?.no_show_charges_visit_fees ? 'Charges visit fee' : 'Waived'} />
          </div> : <p className="mt-4 text-sm text-slate-500">No zone override policy is configured.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={primaryButtonClass} disabled={!selectedZoneId} onClick={openZonePolicy}>{zonePolicy?.override ? 'Update override' : 'Create override'}</button>
            {(zonePolicy?.override?.id ?? zonePolicy?.effective?.id) && (
              <button type="button" className={secondaryButtonClass} onClick={() => loadPolicyVersions(zonePolicy.override ?? zonePolicy.effective)}>Version history</button>
            )}
            {zonePolicy?.override?.id && (
              <button type="button" className={secondaryButtonClass} onClick={() => {
                const policy = zonePolicy.override;
                setZoneStatusForm({
                  expected_version: Number(policy?.version ?? 1),
                  status: policy?.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                  reason: '',
                });
                setPolicyModal({ scope: 'zone-status', policy });
              }}>Change status</button>
            )}
          </div>
          </div>
        </article>
      </section>
      )}

      {activePricingTab === 'roaming-settings' && (
      <section className="grid gap-5 lg:grid-cols-2">
        {[
          {
            scope: 'cpo',
            eyebrow: 'CPO-wide defaults',
            headerClass: 'from-slate-950 via-emerald-950 to-teal-800 text-emerald-200',
            title: 'CPO-wide ROAMING settings',
            subtitle: 'Operational thresholds, offer timeouts, GPS & lookup limits across the CPO.',
            view: cpoSettingsView,
            row: cpoSettingsView?.cpo_default,
            emptyText: 'No CPO-wide ROAMING settings configured; code defaults apply.',
            disabled: false,
          },
          {
            scope: 'zone',
            eyebrow: selectedZone?.name ? `Zone · ${selectedZone.name}` : 'Zone override',
            headerClass: 'from-slate-900 via-indigo-950 to-violet-800 text-violet-200',
            title: 'Zone ROAMING settings override',
            subtitle: 'Per-zone overrides that fall back to CPO-wide settings and then code defaults.',
            view: zoneSettingsView,
            row: zoneSettingsView?.override,
            emptyText: 'Select a zone to view or override ROAMING settings.',
            disabled: !selectedZoneId,
          },
        ].map((card) => (
          <article key={card.scope} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className={`flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r p-5 text-white ${card.headerClass}`}>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] opacity-85">{card.eyebrow}</p>
                <h2 className="mt-1 text-lg font-bold text-white">{card.title}</h2>
                <p className="mt-0.5 text-xs text-white/70">{card.subtitle}</p>
              </div>
              {card.row && (
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
                  v{card.row.version}
                </span>
              )}
            </div>
            <div className="p-5">

            {card.view?.effective ? (
              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                {ROAMING_SETTING_FIELDS.map(({ key, label }) => {
                  const eff = card.view.effective?.[key];
                  const displayVal = eff?.value === null || eff?.value === undefined
                    ? '—'
                    : typeof eff.value === 'boolean'
                      ? (eff.value ? 'Enabled' : 'Disabled')
                      : String(eff.value);
                  return (
                    <div key={key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
                      <p className="truncate font-semibold text-slate-500" title={label}>{label}</p>
                      <div className="mt-1 flex items-center justify-between gap-1">
                        <span className="font-bold text-slate-900">{displayVal}</span>
                        {eff?.source && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200">
                            {eff.source}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">{card.emptyText}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryButtonClass}
                disabled={card.disabled}
                onClick={() => openRoamingSettingsModal(card.scope)}
              >
                {card.row ? (card.scope === 'cpo' ? 'Update settings' : 'Update override') : (card.scope === 'cpo' ? 'Configure settings' : 'Create override')}
              </button>
              {card.row?.id && (
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => loadSettingsVersions(card.row.id, card.title)}
                >
                  Version history
                </button>
              )}
            </div>
            </div>
          </article>
        ))}
      </section>
      )}

      {sheetModal && (
        <CowModal title="Create zone price sheet" onClose={() => setSheetModal(null)} wide>
          <form onSubmit={saveSheet} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                Channel *
                <select
                  required
                  value={sheetForm.channel}
                  onChange={(event) => updateSheetForm('channel', event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="FIXED">Fixed</option>
                  <option value="ROAMING">Roaming</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Customer group override
                <select
                  value={sheetForm.user_group_id}
                  disabled={loading}
                  onChange={(event) => updateSheetForm('user_group_id', event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Zone default (no override)</option>
                  {customerGroups.map((group) => (
                    <option key={group.id} value={group.id}>{group.name || 'Unnamed group'} — {group.id}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Effective from *
                <input
                  required
                  type="datetime-local"
                  value={sheetForm.effective_from}
                  onChange={(event) => updateSheetForm('effective_from', event.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Price type *
                <select
                  required
                  value={sheetForm.price_type}
                  onChange={(event) => updateSheetForm('price_type', event.target.value)}
                  disabled={sheetForm.channel === 'ROAMING'}
                  className={`${inputClass} mt-1`}
                >
                  {sheetForm.channel === 'ROAMING' ? (
                    <option value="energy">Energy (per kWh)</option>
                  ) : (
                    <>
                      <option value="energy">Energy</option>
                      <option value="time">Time</option>
                      <option value="distance">Distance</option>
                    </>
                  )}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Price per unit *
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={sheetForm.price_per_unit}
                  onChange={(event) => updateSheetForm('price_per_unit', event.target.value)}
                  className={`${inputClass} mt-1`}
                  placeholder="0.00"
                />
              </label>
              {sheetForm.channel === 'ROAMING' && !sheetForm.user_group_id && <>
                <label className="text-xs font-semibold text-slate-600">
                  Transport fee
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sheetForm.transport_fee}
                    onChange={(event) => updateSheetForm('transport_fee', event.target.value)}
                    className={`${inputClass} mt-1`}
                    placeholder="0.00"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-600">
                  Visit fee
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sheetForm.visit_fee}
                    onChange={(event) => updateSheetForm('visit_fee', event.target.value)}
                    className={`${inputClass} mt-1`}
                    placeholder="0.00"
                  />
                </label>
              </>}
              <label className="text-xs font-semibold text-slate-600">
                Note
                <input
                  type="text"
                  value={sheetForm.note}
                  onChange={(event) => updateSheetForm('note', event.target.value)}
                  className={`${inputClass} mt-1`}
                  placeholder="Optional pricing note"
                />
              </label>
            </div>

            {sheetForm.user_group_id && !selectedChannelDefaultExists && (
              <div role="status" className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm leading-5 text-amber-900">
                  Create the zone-default <strong>{sheetForm.channel}</strong> price sheet first. Then you can create this customer-group override.
                </p>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => {
                    updateSheetForm('user_group_id', '');
                    setError('');
                  }}
                >
                  Create default first
                </button>
              </div>
            )}

            {isRoamingZoneDefault(sheetForm.channel, sheetForm.user_group_id) ? (
              <div className="rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Distance slabs</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Add distance ranges; the first band must start at 0 km.</p>
                  </div>
                  <button type="button" className={secondaryButtonClass} onClick={addSlab}>+ Add slab</button>
                </div>
                {sheetForm.slabs.length === 0 ? (
                  <p className="p-5 text-center text-sm text-slate-500">Add at least one slab. The first band starts at 0 km.</p>
                ) : (
                  <div className="space-y-3 p-4">
                    {sheetForm.slabs.map((slab, index) => (
                      <div key={index} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                        <label className="text-xs font-semibold text-slate-600">From km
                          <input required type="number" min="0" step="0.01" value={index === 0 ? '0' : slab.from_km} readOnly={index === 0} onChange={(event) => updateSlab(index, 'from_km', event.target.value)} className={`${inputClass} mt-1`} />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">To km
                          <input required type="number" min="0" step="0.01" value={slab.to_km} onChange={(event) => updateSlab(index, 'to_km', event.target.value)} className={`${inputClass} mt-1`} />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">Minimum charge
                          <input required type="number" min="0" step="0.01" value={slab.minimum_charge} onChange={(event) => updateSlab(index, 'minimum_charge', event.target.value)} className={`${inputClass} mt-1`} />
                        </label>
                        <button type="button" onClick={() => removeSlab(index)} className="mt-5 h-10 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50">Remove</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                Distance slabs and roaming fees are only available for a ROAMING zone-default sheet. They are excluded from this request.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButtonClass} onClick={() => setSheetModal(null)}>Cancel</button>
              <button type="submit" className={primaryButtonClass} disabled={saving || loading || (Boolean(sheetForm.user_group_id) && !selectedChannelDefaultExists)}>{saving ? 'Creating…' : 'Create price sheet'}</button>
            </div>
          </form>
        </CowModal>
      )}
      
            
      {publishModal && (
        <CowModal
          title="Publish new immutable price version"
          subtitle={`${publishModal.channel} · ${publishModal.is_group_override ? resolveGroupName(publishModal.user_group_id) : 'Zone default'}`}
          onClose={() => !saving && setPublishModal(null)}
          wide
        >
          <form onSubmit={submitPublishVersion} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                Expected sheet version *
                <input
                  required
                  type="number"
                  min="1"
                  value={publishForm.expected_version}
                  onChange={(event) => setPublishForm((c) => ({ ...c, expected_version: event.target.value }))}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Effective from *
                <input
                  required
                  type="datetime-local"
                  value={publishForm.effective_from}
                  onChange={(event) => setPublishForm((c) => ({ ...c, effective_from: event.target.value }))}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Price type *
                <select
                  required
                  value={publishForm.price_type}
                  onChange={(event) => setPublishForm((c) => ({ ...c, price_type: event.target.value }))}
                  disabled={publishModal.channel === 'ROAMING'}
                  className={`${inputClass} mt-1`}
                >
                  {publishModal.channel === 'ROAMING' ? (
                    <option value="energy">Energy (per kWh)</option>
                  ) : (
                    <>
                      <option value="energy">Energy</option>
                      <option value="time">Time</option>
                      <option value="distance">Distance</option>
                    </>
                  )}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Price per unit *
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={publishForm.price_per_unit}
                  onChange={(event) => setPublishForm((c) => ({ ...c, price_per_unit: event.target.value }))}
                  className={`${inputClass} mt-1`}
                  placeholder="0.00"
                />
              </label>
              {allowsRoamingZoneDefaultFields(publishModal) && (
                <>
                  <label className="text-xs font-semibold text-slate-600">
                    Transport fee
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={publishForm.transport_fee}
                      onChange={(event) => setPublishForm((c) => ({ ...c, transport_fee: event.target.value }))}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Visit fee
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={publishForm.visit_fee}
                      onChange={(event) => setPublishForm((c) => ({ ...c, visit_fee: event.target.value }))}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                </>
              )}
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
                Note
                <input
                  type="text"
                  value={publishForm.note}
                  onChange={(event) => setPublishForm((c) => ({ ...c, note: event.target.value }))}
                  className={`${inputClass} mt-1`}
                  placeholder="Reason or summary for this price version"
                />
              </label>
            </div>

            {allowsRoamingZoneDefaultFields(publishModal) && (
              <div className="rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Distance slabs</h3>
                    <p className="mt-0.5 text-xs text-slate-500">The first band must start at 0 km.</p>
                  </div>
                  <button type="button" className={secondaryButtonClass} onClick={addPublishSlab}>+ Add slab</button>
                </div>
                {publishForm.slabs.length === 0 ? (
                  <p className="p-5 text-center text-sm text-slate-500">Add at least one slab starting at 0 km.</p>
                ) : (
                  <div className="space-y-3 p-4">
                    {publishForm.slabs.map((slab, index) => (
                      <div key={index} className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                        <label className="text-xs font-semibold text-slate-600">
                          From km
                          <input required type="number" min="0" step="0.01" value={index === 0 ? '0' : slab.from_km} readOnly={index === 0} onChange={(event) => updatePublishSlab(index, 'from_km', event.target.value)} className={`${inputClass} mt-1`} />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          To km
                          <input required type="number" min="0" step="0.01" value={slab.to_km} onChange={(event) => updatePublishSlab(index, 'to_km', event.target.value)} className={`${inputClass} mt-1`} />
                        </label>
                        <label className="text-xs font-semibold text-slate-600">
                          Minimum charge
                          <input required type="number" min="0" step="0.01" value={slab.minimum_charge} onChange={(event) => updatePublishSlab(index, 'minimum_charge', event.target.value)} className={`${inputClass} mt-1`} />
                        </label>
                        <button type="button" onClick={() => removePublishSlab(index)} className="mt-5 h-10 rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50">Remove</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButtonClass} onClick={() => setPublishModal(null)} disabled={saving}>Cancel</button>
              <button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Publishing…' : 'Publish version'}</button>
            </div>
          </form>
        </CowModal>
      )}

      {statusModal && (
        <CowModal title="Set customer-group price sheet status" onClose={() => setStatusModal(null)}>
          <form onSubmit={saveStatus} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">Expected version *<input required type="number" min="1" value={statusForm.expected_version} onChange={(event) => setStatusForm((current) => ({ ...current, expected_version: event.target.value }))} className={`${inputClass} mt-1`} /></label>
              <label className="text-xs font-semibold text-slate-600">Status *<select required value={statusForm.status} onChange={(event) => setStatusForm((current) => ({ ...current, status: event.target.value }))} className={`${inputClass} mt-1`}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
              <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Reason *<textarea required minLength={3} rows={4} value={statusForm.reason} onChange={(event) => setStatusForm((current) => ({ ...current, reason: event.target.value }))} className={`${inputClass} mt-1`} placeholder="Explain this status change" /></label>
            </div>
            <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setStatusModal(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : 'Update status'}</button></div>
          </form>
        </CowModal>
      )}
      {policyModal && (
        <CowModal title={policyModal.scope === 'zone-status' ? 'Set zone roaming policy status' : `${policyModal.scope === 'cpo' ? 'CPO-wide' : 'Zone'} roaming policy`} onClose={() => setPolicyModal(null)} wide>
          {policyModal.scope === 'zone-status' ? (
            <form onSubmit={setZonePolicyStatus} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-600">Expected version *<input required type="number" min="1" value={zoneStatusForm.expected_version} onChange={(event) => setZoneStatusForm((current) => ({ ...current, expected_version: event.target.value }))} className={`${inputClass} mt-1`} /></label>
                <label className="text-xs font-semibold text-slate-600">Status *<select required value={zoneStatusForm.status} onChange={(event) => setZoneStatusForm((current) => ({ ...current, status: event.target.value }))} className={`${inputClass} mt-1`}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
                <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Reason *<textarea required minLength={3} rows={4} value={zoneStatusForm.reason} onChange={(event) => setZoneStatusForm((current) => ({ ...current, reason: event.target.value }))} className={`${inputClass} mt-1`} /></label>
              </div>
              <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setPolicyModal(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : 'Update status'}</button></div>
            </form>
          ) : (
            <form onSubmit={savePolicy} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-600">Expected version *<input required type="number" min="1" value={policyForm.expected_version} onChange={(event) => setPolicyForm((current) => ({ ...current, expected_version: event.target.value }))} className={`${inputClass} mt-1`} /></label>
                <label className="text-xs font-semibold text-slate-600">No-show wait minutes *<input required type="number" min="0" value={policyForm.no_show_wait_minutes} onChange={(event) => setPolicyForm((current) => ({ ...current, no_show_wait_minutes: event.target.value }))} className={`${inputClass} mt-1`} /></label>
                <label className="text-xs font-semibold text-slate-600">Arrival geofence meters *<input required type="number" min="0" value={policyForm.arrival_geofence_meters} onChange={(event) => setPolicyForm((current) => ({ ...current, arrival_geofence_meters: event.target.value }))} className={`${inputClass} mt-1`} /></label>
                <label className="text-xs font-semibold text-slate-600">Safety buffer amount *<input required type="number" min="0" step="0.01" value={policyForm.safety_buffer_amount} onChange={(event) => setPolicyForm((current) => ({ ...current, safety_buffer_amount: event.target.value }))} className={`${inputClass} mt-1`} /></label>
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700"><input type="checkbox" checked={policyForm.en_route_cancel_charges_visit_fees} onChange={(event) => setPolicyForm((current) => ({ ...current, en_route_cancel_charges_visit_fees: event.target.checked }))} />En-route cancellation charges visit fee</label>
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700"><input type="checkbox" checked={policyForm.no_show_charges_visit_fees} onChange={(event) => setPolicyForm((current) => ({ ...current, no_show_charges_visit_fees: event.target.checked }))} />No-show charges visit fee</label>
              </div>
              <div className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={() => setPolicyModal(null)}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : 'Save policy'}</button></div>
            </form>
          )}
        </CowModal>
      )}
      {detail && (
        <CowModal title="Price sheet details" onClose={() => setDetail(null)} wide>
          <div className="grid gap-4 sm:grid-cols-2">
            <PolicyMetric label="Channel" value={detail.channel ?? '—'} />
            <PolicyMetric label="Status" value={detail.status ?? '—'} />
            <PolicyMetric label="Scope" value={detail.is_group_override ? 'Customer-group override' : 'Zone default'} />
            <PolicyMetric label="User group" value={resolveGroupName(detail.user_group_id)} />
            <PolicyMetric label="Sheet version" value={detail.version ?? '—'} />
            <PolicyMetric label="Latest price version" value={detail.latest_price_version ?? '—'} />
          </div>
          {detail.current && (
            <div className="mt-4 rounded-2xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900">Current price (v{detail.current.price_version ?? '—'})</h3>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                <PolicyMetric label="Effective from" value={formatCowDate(detail.current.effective_from)} />
                <PolicyMetric label="Price type" value={detail.current.price_type ?? '—'} />
                <PolicyMetric label="Price per unit" value={formatMoney(detail.current.price_per_unit)} />
                <PolicyMetric label="Transport fee" value={formatMoney(detail.current.transport_fee)} />
                <PolicyMetric label="Visit fee" value={formatMoney(detail.current.visit_fee)} />
                <PolicyMetric label="Note" value={detail.current.note || '—'} />
              </div>
              {detail.current.slabs?.length > 0 && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Distance slabs</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {detail.current.slabs.map((slab, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold">{slab.from_km} – {slab.to_km} km:</span> min {formatMoney(slab.minimum_charge)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {detail.scheduled?.length > 0 && <div className="mt-4"><h3 className="mb-2 font-bold text-slate-900">Scheduled prices</h3>{detail.scheduled.map((item) => <div key={item.price_version} className="mb-2 rounded-xl border border-slate-200 p-3 text-sm"><strong>v{item.price_version}</strong> · {formatCowDate(item.effective_from)} · {formatMoney(item.price_per_unit)}</div>)}</div>}
        </CowModal>
      )}
      {sheetVersions && (
        <CowModal title={`Price versions — ${sheetVersions.sheet.name || sheetVersions.sheet.id}`} onClose={() => setSheetVersions(null)} wide>
          {sheetVersions.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No price versions found.</p> : <div className="space-y-3">{sheetVersions.items.map((version, index) => (
            <article key={version.price_version || index} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap justify-between gap-3"><strong className="text-sm text-slate-900">Version {version.price_version}</strong><span className="text-xs text-slate-500">{formatCowDate(version.created_at)}</span></div>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                <PolicyMetric label="Effective from" value={formatCowDate(version.effective_from)} />
                <PolicyMetric label="Price type" value={version.price_type ?? '—'} />
                <PolicyMetric label="Price per unit" value={formatMoney(version.price_per_unit)} />
                <PolicyMetric label="Transport fee" value={formatMoney(version.transport_fee)} />
                <PolicyMetric label="Visit fee" value={formatMoney(version.visit_fee)} />
                <PolicyMetric label="Note" value={version.note || '—'} />
              </div>
              {version.slabs?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {version.slabs.map((slab, slabIdx) => (
                    <span key={slabIdx} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {slab.from_km}–{slab.to_km} km: min {formatMoney(slab.minimum_charge)}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}</div>}
          {sheetVersions.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadSheetVersions(sheetVersions.sheet, sheetVersions.nextCursor)}>Load more</button></div>}
        </CowModal>
      )}
      {policyVersions && (
        <CowModal title="Roaming policy version history" onClose={() => setPolicyVersions(null)} wide>
          {policyVersions.items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No policy versions found.</p> : <div className="space-y-3">{policyVersions.items.map((version, index) => (
            <article key={`${version.version}-${index}`} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap justify-between gap-3"><strong className="text-sm text-slate-900">Version {version.version} · {version.change}</strong><CowStatus value={version.status} /></div>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                <PolicyMetric label="No-show wait" value={`${version.no_show_wait_minutes ?? '—'} min`} />
                <PolicyMetric label="Arrival geofence" value={`${version.arrival_geofence_meters ?? '—'} m`} />
                <PolicyMetric label="Safety buffer" value={formatMoney(version.safety_buffer_amount)} />
                <PolicyMetric label="En-route cancel fee" value={version.en_route_cancel_charges_visit_fees ? 'Charges visit fee' : 'Waived'} />
                <PolicyMetric label="No-show fee" value={version.no_show_charges_visit_fees ? 'Charges visit fee' : 'Waived'} />
              </div>
              <p className="mt-3 text-xs text-slate-500">{formatCowDate(version.changed_at)}{version.status_reason ? ` · ${version.status_reason}` : ''}</p>
            </article>
          ))}</div>}
          {policyVersions.nextCursor && <div className="mt-4 flex justify-end"><button type="button" className={secondaryButtonClass} onClick={() => loadPolicyVersions(policyVersions.policy, policyVersions.nextCursor)}>Load more</button></div>}
        </CowModal>
      )}
      {settingsModal && (
        <CowModal
          title={settingsModal.scope === 'cpo' ? 'CPO-wide ROAMING settings' : `Zone ROAMING settings (${selectedZone?.name || ''})`}
          subtitle="Leave any field blank to fall back to the parent/code default."
          onClose={() => !saving && setSettingsModal(null)}
          wide
        >
          <form onSubmit={saveRoamingSettings} className="space-y-4">
            {settingsModal.row?.version != null && (
              <label className="block max-w-xs text-xs font-semibold text-slate-600">
                Expected version *
                <input
                  required
                  type="number"
                  min="1"
                  value={settingsForm.expected_version}
                  onChange={(e) => setSettingsForm((c) => ({ ...c, expected_version: e.target.value }))}
                  className={`${inputClass} mt-1`}
                />
              </label>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ROAMING_SETTING_FIELDS.map(({ key, label, type, placeholder, min, max, requiresTruthyKey }) => {
                const eff = settingsModal.effective?.[key];
                const effLabel = eff?.value === null || eff?.value === undefined
                  ? '—'
                  : typeof eff.value === 'boolean'
                    ? (eff.value ? 'Enabled' : 'Disabled')
                    : String(eff.value);
                if (requiresTruthyKey) {
                  const parentFormVal = settingsForm[requiresTruthyKey];
                  const parentEffVal = settingsModal.effective?.[requiresTruthyKey]?.value;
                  const parentIsOn = parentFormVal === 'true' || (parentFormVal === '' && parentEffVal === true);
                  if (!parentIsOn) return null;
                }
                return (
                  <label key={key} className="text-xs font-semibold text-slate-600">
                    <span>{label}</span>
                    {type === 'boolean' ? (
                      <select
                        value={settingsForm[key]}
                        onChange={(e) => setSettingsForm((c) => ({ ...c, [key]: e.target.value }))}
                        className={`${inputClass} mt-1`}
                      >
                        <option value="">Use default ({effLabel})</option>
                        <option value="true">Enabled (true)</option>
                        <option value="false">Disabled (false)</option>
                      </select>
                    ) : (
                      <input
                        type={type}
                        step={type === 'number' ? '1' : undefined}
                        min={min}
                        max={max}
                        value={settingsForm[key]}
                        placeholder={placeholder || `Default: ${effLabel}`}
                        onChange={(e) => setSettingsForm((c) => ({ ...c, [key]: e.target.value }))}
                        className={`${inputClass} mt-1`}
                      />
                    )}
                    {eff?.source && (
                      <span className="mt-1 block text-[11px] font-normal text-slate-400">
                        Effective: {effLabel} ({eff.source})
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButtonClass} onClick={() => setSettingsModal(null)} disabled={saving}>Cancel</button>
              <button type="submit" className={primaryButtonClass} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
            </div>
          </form>
        </CowModal>
      )}
      {settingsVersions && (
        <CowModal title={`${settingsVersions.title} — version history`} onClose={() => setSettingsVersions(null)} wide>
          {settingsVersions.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No settings versions found.</p>
          ) : (
            <div className="space-y-3">
              {settingsVersions.items.map((ver, idx) => (
                <article key={`${ver.version}-${idx}`} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-slate-900">Version {ver.version}</strong>
                    <span className="text-xs text-slate-500">{formatCowDate(ver.changed_at)}</span>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                    {Object.entries(ver.values || {}).map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <span className="text-slate-500">{k}:</span>{' '}
                        <strong className="text-slate-800">{v === null || v === undefined ? 'null' : String(v)}</strong>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
          {settingsVersions.nextCursor && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => loadSettingsVersions(settingsVersions.settingsId, settingsVersions.title, settingsVersions.nextCursor)}
              >
                Load more
              </button>
            </div>
          )}
        </CowModal>
      )}
    </CowPageFrame>
  );
}
