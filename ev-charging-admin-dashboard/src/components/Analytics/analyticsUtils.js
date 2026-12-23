export const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';

export const ANALYTICS_API = `${API_BASE_URL}/api/v1/cpo/analytics`;

export const formatIndianMoney = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  const raw = String(value).trim();
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPartRaw, decPart] = unsigned.split('.');
  const intDigits = intPartRaw.replace(/[^0-9]/g, '');
  if (!intDigits) return '—';
  const formattedInt = Number(intDigits).toLocaleString('en-IN');
  const dec = decPart !== undefined ? `.${decPart.padEnd(2, '0').slice(0, 2)}` : '.00';
  return `${negative ? '-' : ''}₹${formattedInt}${dec}`;
};

export const formatNullable = (value, suffix = '') => {
  if (value === null || value === undefined || value === '') return '—';
  return `${value}${suffix}`;
};

export const formatChangePercent = (value) => {
  if (value === null || value === undefined || value === '') return 'New';
  const raw = String(value).trim();
  if (raw.startsWith('-') || raw.startsWith('+')) return `${raw}%`;
  return `+${raw}%`;
};

export const formatIstDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const SITE_LABELS = {
  HUB: 'Hub',
  COW_FIXED: 'Van at a spot',
  COW_ROAMING: 'Van booking',
  UNKNOWN: 'Place not recorded',
};

export const DISPUTE_REASON_LABELS = {
  CHARGED_TWICE: 'Charged twice',
  WRONG_AMOUNT: 'Wrong amount',
  FAILED_BUT_BILLED: 'Charging failed but billed',
  REFUND_NOT_RECEIVED: 'Refund not received',
  OTHER: 'Other (see the message)',
};

export const FAILURE_REASON_LABELS = {
  REFUSED: 'Charger refused',
  NO_CHARGE_BEGAN: 'Accepted, but no charge began',
  CHARGER_NO_REPLY: 'Charger did not answer',
  OTHER: 'Other',
};

export const ENDING_REASON_LABELS = {
  STOPPED_REMOTELY: 'Stopped from app or office',
  ENDED_AT_CHARGER: 'Unplugged or stopped at charger',
  LIMIT_REACHED: 'Limit reached',
  CHARGER_PROBLEM: 'Charger problem',
  CLOSED_WITHOUT_CHARGER: 'Closed without charger word',
  NOT_KNOWN: 'Not known',
};

export const getAttentionRoute = (item, mode = 'cms') => {
  if (!item?.id) return null;
  switch (item.entity_type) {
    case 'CHARGING_SESSION':
      return mode === 'cow' ? '/charger-on-wheels/sessions' : '/charger-session';
    case 'CHARGER':
      return `/charger-details/${item.id}`;
    case 'VAN_BOOKING':
      return '/charger-on-wheels/roaming-bookings';
    case 'SUPPORT_TICKET':
      return '/customer-alerts';
    case 'CUSTOMER':
      return '/customers';
    default:
      return null;
  }
};
