import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Mail,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
} from 'lucide-react';
import Sidebar from '../Sidebar/Sidebar';
import { useAuth } from '../Authentication/AuthContext';
import { formatNotificationIstTime, getResourceLink } from './OfficeBellWidget';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'https://dev-evcmsnew.transev.site';
const CPO_API = `${API_BASE_URL}/api/v1/cpo`;

const TABS = [
  { key: 'bell', label: 'Office Bell', icon: Bell },
  { key: 'preferences', label: 'My Preferences & Pop-ups', icon: BellRing },
  { key: 'news', label: 'Customer News', icon: Megaphone },
  { key: 'rules', label: 'App Notification Rules', icon: SlidersHorizontal },
  { key: 'mailbox', label: 'Custom Mailbox', icon: Mail },
];

const NEWS_STATUS_BADGE = {
  SCHEDULED: 'bg-sky-100 text-sky-800',
  SENDING: 'bg-amber-100 text-amber-800',
  SENT: 'bg-emerald-100 text-emerald-800',
  MISSED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

const urlBase64ToUint8Array = (base64String) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export default function NotificationCentre() {
  const { authenticatedRequest } = useAuth();
  const [activeTab, setActiveTab] = useState('bell');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // 1. Office Bell Messages
  const [bellItems, setBellItems] = useState([]);
  const [bellMeta, setBellMeta] = useState({ unread_count: 0, has_more: false, next_before: null, next_before_id: null });
  const [bellTopic, setBellTopic] = useState('');
  const [bellLoading, setBellLoading] = useState(false);
  const [bellLoadingMore, setBellLoadingMore] = useState(false);

  // 2. Staff Notification Choices + Browser Pop-ups
  const [choices, setChoices] = useState([]);
  const [choicesNote, setChoicesNote] = useState('');
  const [choicesLoading, setChoicesLoading] = useState(false);
  const [savingChoiceTopic, setSavingChoiceTopic] = useState('');
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const pushSupported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;

  // 3. Customer News Broadcasts
  const [newsItems, setNewsItems] = useState([]);
  const [newsMeta, setNewsMeta] = useState({ has_more: false, next_before: null, next_before_id: null });
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsLoadingMore, setNewsLoadingMore] = useState(false);
  const [groups, setGroups] = useState([]);
  const [newsForm, setNewsForm] = useState({
    editingId: null,
    title: '',
    line: '',
    all_customers: true,
    group_ids: [],
    send_at: '',
  });
  const [recipientCount, setRecipientCount] = useState(null);
  const [countingRecipients, setCountingRecipients] = useState(false);
  const [submittingNews, setSubmittingNews] = useState(false);

  // 4. Customer/Driver App Notification Rules
  const [rules, setRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [savingRuleTopic, setSavingRuleTopic] = useState('');

  // 5. CPO Custom Mailbox
  const [mailbox, setMailbox] = useState(null);
  const [mailboxLoading, setMailboxLoading] = useState(false);
  const [mailboxForm, setMailboxForm] = useState({
    host: '',
    port: '587',
    username: '',
    password: '',
    from_address: '',
  });
  const [mailboxBusy, setMailboxBusy] = useState(false);

  const readJson = async (res, fallback) => {
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error?.message || body?.message || fallback);
    }
    return body;
  };

  // ---- Bell handlers ----
  const loadBell = useCallback(async (append = false, cursor = null) => {
    if (append) setBellLoadingMore(true);
    else setBellLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (bellTopic) params.set('topic', bellTopic);
      if (append && cursor?.next_before && cursor?.next_before_id) {
        params.set('before', cursor.next_before);
        params.set('before_id', cursor.next_before_id);
      }
      const qs = params.toString();
      const res = await authenticatedRequest(`${CPO_API}/office-messages${qs ? `?${qs}` : ''}`, { method: 'GET' });
      const body = await readJson(res, 'Could not load office messages.');
      const rows = Array.isArray(body?.items) ? body.items : [];
      setBellItems((prev) => (append ? [...prev, ...rows] : rows));
      setBellMeta({
        unread_count: Number(body?.unread_count ?? 0),
        has_more: Boolean(body?.has_more),
        next_before: body?.next_before || null,
        next_before_id: body?.next_before_id || null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBellLoading(false);
      setBellLoadingMore(false);
    }
  }, [authenticatedRequest, bellTopic]);

  const markMessageRead = async (id) => {
    try {
      const res = await authenticatedRequest(`${CPO_API}/office-messages/${encodeURIComponent(id)}/read`, { method: 'POST' });
      await readJson(res, 'Could not mark message as read.');
      setBellItems((prev) => prev.map((m) => (m.id === id ? { ...m, read_at: m.read_at || new Date().toISOString() } : m)));
      setBellMeta((m) => ({ ...m, unread_count: Math.max(0, m.unread_count - 1) }));
    } catch (err) {
      setError(err.message);
    }
  };

  const markAllRead = async () => {
    try {
      const res = await authenticatedRequest(`${CPO_API}/office-messages/read-all`, { method: 'POST' });
      await readJson(res, 'Could not mark all messages as read.');
      const nowIso = new Date().toISOString();
      setBellItems((prev) => prev.map((m) => ({ ...m, read_at: m.read_at || nowIso })));
      setBellMeta((m) => ({ ...m, unread_count: 0 }));
      setNotice('All office messages marked as read.');
    } catch (err) {
      setError(err.message);
    }
  };

  // ---- Preferences & Push handlers ----
  const checkPushSubscription = useCallback(async () => {
    if (!pushSupported) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!reg) {
        setPushSubscribed(false);
        return;
      }
      const sub = await reg.pushManager.getSubscription();
      setPushSubscribed(Boolean(sub));
    } catch {
      setPushSubscribed(false);
    }
  }, [pushSupported]);

  const loadChoices = useCallback(async () => {
    setChoicesLoading(true);
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/notification-choices`, { method: 'GET' });
      const body = await readJson(res, 'Could not load notification preferences.');
      setChoices(Array.isArray(body?.topics) ? body.topics : []);
      setChoicesNote(body?.note || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setChoicesLoading(false);
    }
  }, [authenticatedRequest]);

  const saveChoice = async (topicObj, nextEmail, nextPopup) => {
    setSavingChoiceTopic(topicObj.topic);
    setError('');
    try {
      const payload = { email: Boolean(nextEmail) };
      if (topicObj.popup !== null && topicObj.popup !== undefined) {
        payload.popup = Boolean(nextPopup);
      }
      const res = await authenticatedRequest(`${CPO_API}/notification-choices/${encodeURIComponent(topicObj.topic)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await readJson(res, 'Could not update preference.');
      if (Array.isArray(body?.topics)) {
        setChoices(body.topics);
      }
      setNotice('Notification preference saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingChoiceTopic('');
    }
  };

  const toggleBrowserPush = async () => {
    if (!pushSupported) return;
    setPushBusy(true);
    setError('');
    setNotice('');
    try {
      if (pushSubscribed) {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (sub?.endpoint) {
          const res = await authenticatedRequest(`${CPO_API}/browser-popups/unsubscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          if (!res.ok && res.status !== 204) {
            await readJson(res, 'Could not unsubscribe browser pop-ups.');
          }
          await sub.unsubscribe();
        }
        setPushSubscribed(false);
        setNotice('Browser pop-ups turned off for this browser.');
      } else {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          throw new Error('Browser notification permission was denied.');
        }
        const keyRes = await authenticatedRequest(`${CPO_API}/browser-popups/key`, { method: 'GET' });
        const keyBody = await readJson(keyRes, 'Could not fetch browser push key.');
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyBody.public_key),
        });
        const subJson = sub.toJSON();
        const subRes = await authenticatedRequest(`${CPO_API}/browser-popups/subscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: subJson.endpoint,
            keys: subJson.keys,
            expirationTime: subJson.expirationTime ?? null,
          }),
        });
        if (!subRes.ok && subRes.status !== 204) {
          await readJson(subRes, 'Could not subscribe browser pop-ups.');
        }
        setPushSubscribed(true);
        setNotice('Browser pop-ups enabled on this browser.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPushBusy(false);
    }
  };

  // ---- Customer News handlers ----
  const loadNews = useCallback(async (append = false, cursor = null) => {
    if (append) setNewsLoadingMore(true);
    else setNewsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (append && cursor?.next_before && cursor?.next_before_id) {
        params.set('before', cursor.next_before);
        params.set('before_id', cursor.next_before_id);
      }
      const qs = params.toString();
      const res = await authenticatedRequest(`${CPO_API}/customer-news${qs ? `?${qs}` : ''}`, { method: 'GET' });
      const body = await readJson(res, 'Could not load customer news.');
      const rows = Array.isArray(body?.items) ? body.items : [];
      setNewsItems((prev) => (append ? [...prev, ...rows] : rows));
      setNewsMeta({
        has_more: Boolean(body?.has_more),
        next_before: body?.next_before || null,
        next_before_id: body?.next_before_id || null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setNewsLoading(false);
      setNewsLoadingMore(false);
    }
  }, [authenticatedRequest]);

  const loadGroups = useCallback(async () => {
    try {
      const res = await authenticatedRequest(`${CPO_API}/user-groups?limit=100`, { method: 'GET' });
      if (res.ok) {
        const body = await res.json().catch(() => ({}));
        setGroups(Array.isArray(body?.items) ? body.items : Array.isArray(body?.groups) ? body.groups : []);
      }
    } catch {
      // non-blocking
    }
  }, [authenticatedRequest]);

  const countNewsRecipients = async () => {
    setCountingRecipients(true);
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/customer-news/count`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          all_customers: Boolean(newsForm.all_customers),
          group_ids: newsForm.all_customers ? [] : newsForm.group_ids,
        }),
      });
      const body = await readJson(res, 'Could not count recipients.');
      setRecipientCount(body?.customers ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setCountingRecipients(false);
    }
  };

  const submitNews = async (e) => {
    e.preventDefault();
    if (submittingNews) return;
    setSubmittingNews(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        title: newsForm.title.trim(),
        line: newsForm.line.trim(),
        all_customers: Boolean(newsForm.all_customers),
        group_ids: newsForm.all_customers ? [] : newsForm.group_ids,
        send_at: newsForm.send_at ? new Date(newsForm.send_at).toISOString() : null,
      };
      const isEdit = Boolean(newsForm.editingId);
      const url = isEdit
        ? `${CPO_API}/customer-news/${encodeURIComponent(newsForm.editingId)}`
        : `${CPO_API}/customer-news`;
      const res = await authenticatedRequest(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await readJson(res, isEdit ? 'Could not update broadcast.' : 'Could not send broadcast.');
      setNewsForm({ editingId: null, title: '', line: '', all_customers: true, group_ids: [], send_at: '' });
      setRecipientCount(null);
      setNotice(isEdit ? 'Scheduled broadcast updated.' : 'Customer news broadcast submitted.');
      await loadNews(false, null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingNews(false);
    }
  };

  const editNewsItem = async (id) => {
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/customer-news/${encodeURIComponent(id)}`, { method: 'GET' });
      const item = await readJson(res, 'Could not load broadcast details.');
      const localDt = item.send_at ? new Date(item.send_at).toISOString().slice(0, 16) : '';
      setNewsForm({
        editingId: item.id,
        title: item.title || '',
        line: item.line || '',
        all_customers: Boolean(item.all_customers),
        group_ids: Array.isArray(item.group_ids) ? item.group_ids : [],
        send_at: localDt,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const cancelNewsItem = async (id) => {
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/customer-news/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      });
      await readJson(res, 'Could not cancel scheduled broadcast.');
      setNotice('Scheduled broadcast cancelled.');
      await loadNews(false, null);
    } catch (err) {
      setError(err.message);
    }
  };

  // ---- App Rules handlers ----
  const loadRules = useCallback(async () => {
    setRulesLoading(true);
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/notification-rules`, { method: 'GET' });
      const body = await readJson(res, 'Could not load app notification rules.');
      setRules(Array.isArray(body?.rules) ? body.rules : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setRulesLoading(false);
    }
  }, [authenticatedRequest]);

  const toggleRule = async (rule) => {
    setSavingRuleTopic(rule.topic);
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/notification-rules/${encodeURIComponent(rule.topic)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ may_switch_off: !rule.may_switch_off }),
      });
      const body = await readJson(res, 'Could not update rule.');
      if (Array.isArray(body?.rules)) {
        setRules(body.rules);
      }
      setNotice(`Updated rule for "${rule.name}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingRuleTopic('');
    }
  };

  // ---- Mailbox handlers ----
  const loadMailbox = useCallback(async () => {
    setMailboxLoading(true);
    setError('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/mailbox`, { method: 'GET' });
      const body = await readJson(res, 'Could not load mailbox settings.');
      setMailbox(body);
      setMailboxForm({
        host: body.host || '',
        port: body.port ? String(body.port) : '587',
        username: body.username || '',
        password: '',
        from_address: body.from_address || '',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setMailboxLoading(false);
    }
  }, [authenticatedRequest]);

  const saveMailbox = async (e) => {
    e.preventDefault();
    setMailboxBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        host: mailboxForm.host.trim(),
        port: Number(mailboxForm.port),
        username: mailboxForm.username.trim(),
        password: mailboxForm.password,
        from_address: mailboxForm.from_address.trim(),
      };
      const res = await authenticatedRequest(`${CPO_API}/mailbox`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await readJson(res, 'Could not save mailbox settings.');
      setMailbox(body);
      setMailboxForm((f) => ({ ...f, password: '' }));
      setNotice('Mailbox verified and saved. A test email was sent to your address.');
    } catch (err) {
      setError(err.message);
    } finally {
      setMailboxBusy(false);
    }
  };

  const testMailbox = async () => {
    setMailboxBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/mailbox/test`, { method: 'POST' });
      const body = await readJson(res, 'Mailbox test failed.');
      setMailbox(body);
      setNotice('Mailbox test succeeded! Check your inbox.');
    } catch (err) {
      setError(err.message);
    } finally {
      setMailboxBusy(false);
    }
  };

  const deleteMailbox = async () => {
    setMailboxBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await authenticatedRequest(`${CPO_API}/mailbox`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        await readJson(res, 'Could not disconnect mailbox.');
      }
      setMailbox({ connected: false, working: false });
      setMailboxForm({ host: '', port: '587', username: '', password: '', from_address: '' });
      setNotice('Custom mailbox disconnected.');
    } catch (err) {
      setError(err.message);
    } finally {
      setMailboxBusy(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'bell') loadBell(false, null);
    else if (activeTab === 'preferences') {
      loadChoices();
      checkPushSubscription();
    } else if (activeTab === 'news') {
      loadNews(false, null);
      loadGroups();
    } else if (activeTab === 'rules') loadRules();
    else if (activeTab === 'mailbox') loadMailbox();
  }, [activeTab, loadBell, loadChoices, checkPushSubscription, loadNews, loadGroups, loadRules, loadMailbox]);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar />
      <main className="flex-1 min-w-0">
        <div className="h-1 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500" />
        <header className="border-b border-slate-200 bg-white px-5 py-6 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
                Account &amp; Notifications
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Notification Centre
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Manage your office bell, email &amp; browser pop-ups, customer broadcasts, app rules, and custom SMTP mailbox.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'bell') loadBell(false, null);
                else if (activeTab === 'preferences') loadChoices();
                else if (activeTab === 'news') loadNews(false, null);
                else if (activeTab === 'rules') loadRules();
                else if (activeTab === 'mailbox') loadMailbox();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </header>

        <nav className="border-b border-slate-200 bg-white px-5 sm:px-8">
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto">
            {TABS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => { setActiveTab(key); setError(''); setNotice(''); }}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3.5 text-sm font-semibold transition ${
                  activeTab === key
                    ? 'border-emerald-600 bg-emerald-50/70 text-emerald-800'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon size={16} />
                {label}
                {key === 'bell' && bellMeta.unread_count > 0 && (
                  <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {bellMeta.unread_count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>

        <div className="mx-auto max-w-6xl p-5 sm:p-8 space-y-5">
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

          {/* TAB 1: OFFICE BELL */}
          {activeTab === 'bell' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-bold text-slate-900">Office Bell Messages</h2>
                  <input
                    type="text"
                    value={bellTopic}
                    onChange={(e) => setBellTopic(e.target.value)}
                    placeholder="Filter by topic (optional)"
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
                {bellMeta.unread_count > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <CheckCheck size={14} /> Mark all read
                  </button>
                )}
              </div>

              {bellLoading && bellItems.length === 0 ? (
                <div className="flex items-center justify-center p-10 text-sm text-slate-500">
                  <Loader2 size={16} className="mr-2 animate-spin text-emerald-600" /> Loading messages…
                </div>
              ) : bellItems.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-500">No office messages for your permissions.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {bellItems.map((msg) => {
                    const link = getResourceLink(msg.resource_type, msg.resource_id);
                    const unread = !msg.read_at;
                    return (
                      <div key={msg.id} className={`flex flex-wrap items-start justify-between gap-3 px-6 py-4 ${unread ? 'bg-emerald-50/40' : ''}`}>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                              {msg.topic_name || msg.topic}
                            </span>
                            <span className="text-xs text-slate-400">{formatNotificationIstTime(msg.created_at)}</span>
                            {msg.solved_at && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                Solved
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-bold text-slate-900">{msg.title}</p>
                          {msg.line && <p className="text-sm text-slate-600">{msg.line}</p>}
                          {msg.next_step && <p className="text-xs font-medium text-emerald-800">Next: {msg.next_step}</p>}
                        </div>
                        <div className="flex items-center gap-3">
                          {link && (
                            <Link to={link} className="text-xs font-semibold text-emerald-700 hover:underline">
                              Open →
                            </Link>
                          )}
                          {unread && (
                            <button
                              type="button"
                              onClick={() => markMessageRead(msg.id)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {bellMeta.has_more && (
                <div className="border-t border-slate-100 p-4 text-center">
                  <button
                    type="button"
                    disabled={bellLoadingMore}
                    onClick={() => loadBell(true, bellMeta)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {bellLoadingMore ? 'Loading…' : 'Load more'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: MY PREFERENCES & BROWSER POP-UPS */}
          {activeTab === 'preferences' && (
            <div className="space-y-5">
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Browser Push Pop-ups (This Computer)</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Receive real-time desktop pop-ups for ticked topics. Automatically unsubscribes on sign-out.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!pushSupported || pushBusy}
                  onClick={toggleBrowserPush}
                  className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50 ${
                    pushSubscribed ? 'bg-slate-700 hover:bg-slate-800' : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {pushBusy ? 'Updating…' : !pushSupported ? 'Push unsupported' : pushSubscribed ? 'Turn Off Browser Pop-ups' : 'Enable Browser Pop-ups'}
                </button>
              </section>

              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-bold text-slate-900">Email &amp; Pop-up Choices</h2>
                  {choicesNote && <p className="mt-1 text-xs text-slate-500">{choicesNote}</p>}
                </div>
                {choicesLoading ? (
                  <div className="flex items-center justify-center p-10 text-sm text-slate-500">
                    <Loader2 size={16} className="mr-2 animate-spin text-emerald-600" /> Loading preferences…
                  </div>
                ) : choices.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No notification topics available for your role.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {choices.map((t) => {
                      const hasPopup = t.popup !== null && t.popup !== undefined;
                      const busy = savingChoiceTopic === t.topic;
                      return (
                        <div key={t.topic} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                          <div>
                            <p className="text-sm font-bold text-slate-900">{t.name}</p>
                            <p className="text-xs text-slate-500">{t.description}</p>
                          </div>
                          <div className="flex items-center gap-5 text-sm">
                            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(t.email)}
                                disabled={busy}
                                onChange={(e) => saveChoice(t, e.target.checked, t.popup)}
                                className="h-4 w-4 rounded accent-emerald-600"
                              />
                              Email
                            </label>
                            {hasPopup && (
                              <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={Boolean(t.popup)}
                                  disabled={busy}
                                  onChange={(e) => saveChoice(t, t.email, e.target.checked)}
                                  className="h-4 w-4 rounded accent-emerald-600"
                                />
                                Pop-up
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: CUSTOMER NEWS BROADCASTS */}
          {activeTab === 'news' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={submitNews} className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  {newsForm.editingId ? 'Edit Scheduled Broadcast' : 'New Customer News Broadcast'}
                </h2>
                <label className="block text-xs font-semibold text-slate-600">
                  Title * (max 60 chars)
                  <input
                    required
                    maxLength={60}
                    value={newsForm.title}
                    onChange={(e) => setNewsForm((f) => ({ ...f, title: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    placeholder="e.g. Weekend Tariff Offer"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Message line * (max 200 chars)
                  <textarea
                    required
                    maxLength={200}
                    rows={3}
                    value={newsForm.line}
                    onChange={(e) => setNewsForm((f) => ({ ...f, line: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    placeholder="Short announcement shown to customers"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={newsForm.all_customers}
                    onChange={(e) => {
                      setRecipientCount(null);
                      setNewsForm((f) => ({ ...f, all_customers: e.target.checked }));
                    }}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  Send to all customers
                </label>

                {!newsForm.all_customers && (
                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-slate-600">Select Customer Groups (up to 50)</p>
                    <div className="max-h-36 space-y-1 overflow-y-auto">
                      {groups.map((g) => {
                        const checked = newsForm.group_ids.includes(g.id);
                        return (
                          <label key={g.id} className="flex items-center gap-2 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setRecipientCount(null);
                                setNewsForm((f) => ({
                                  ...f,
                                  group_ids: e.target.checked
                                    ? [...f.group_ids, g.id]
                                    : f.group_ids.filter((id) => id !== g.id),
                                }));
                              }}
                              className="h-3.5 w-3.5 rounded accent-emerald-600"
                            />
                            {g.name}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="block text-xs font-semibold text-slate-600">
                  Schedule time (optional — leave blank to send now, 8 AM–9 PM IST)
                  <input
                    type="datetime-local"
                    value={newsForm.send_at}
                    onChange={(e) => setNewsForm((f) => ({ ...f, send_at: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={countNewsRecipients}
                    disabled={countingRecipients}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Users size={14} />
                    {countingRecipients ? 'Counting…' : recipientCount !== null ? `${recipientCount} customers` : 'Count recipients'}
                  </button>
                  <div className="flex items-center gap-2">
                    {newsForm.editingId && (
                      <button
                        type="button"
                        onClick={() => setNewsForm({ editingId: null, title: '', line: '', all_customers: true, group_ids: [], send_at: '' })}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                      >
                        Cancel edit
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={submittingNews}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Send size={14} />
                      {submittingNews ? 'Sending…' : newsForm.editingId ? 'Save changes' : newsForm.send_at ? 'Schedule' : 'Send now'}
                    </button>
                  </div>
                </div>
              </form>

              <section className="lg:col-span-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-bold text-slate-900">Sent &amp; Scheduled Broadcasts</h2>
                </div>
                {newsLoading && newsItems.length === 0 ? (
                  <div className="flex items-center justify-center p-10 text-sm text-slate-500">
                    <Loader2 size={16} className="mr-2 animate-spin text-emerald-600" /> Loading broadcasts…
                  </div>
                ) : newsItems.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-500">No customer news broadcasts yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {newsItems.map((item) => (
                      <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-6 py-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${NEWS_STATUS_BADGE[item.status] || 'bg-slate-100 text-slate-700'}`}>
                              {item.status}
                            </span>
                            <span className="text-xs text-slate-400">
                              {formatNotificationIstTime(item.send_at || item.created_at)}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900">{item.title}</p>
                          <p className="text-xs text-slate-600">{item.line}</p>
                        </div>
                        {item.can_change && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => editNewsItem(item.id)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => cancelNewsItem(item.id)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {newsMeta.has_more && (
                  <div className="border-t border-slate-100 p-4 text-center">
                    <button
                      type="button"
                      disabled={newsLoadingMore}
                      onClick={() => loadNews(true, newsMeta)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {newsLoadingMore ? 'Loading…' : 'Load more'}
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: APP NOTIFICATION RULES */}
          {activeTab === 'rules' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-6 py-4">
                <h2 className="text-base font-bold text-slate-900">Customer &amp; Driver App Rules</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Decide which notification topics users may switch off in the Customer and Driver apps.
                </p>
              </div>
              {rulesLoading ? (
                <div className="flex items-center justify-center p-10 text-sm text-slate-500">
                  <Loader2 size={16} className="mr-2 animate-spin text-emerald-600" /> Loading rules…
                </div>
              ) : rules.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">No configurable notification rules.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {rules.map((r) => (
                    <div key={r.topic} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">{r.name}</p>
                          {r.audience && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                              {r.audience}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{r.description}</p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(r.may_switch_off)}
                          disabled={savingRuleTopic === r.topic}
                          onChange={() => toggleRule(r)}
                          className="h-4 w-4 rounded accent-emerald-600"
                        />
                        Users may switch off
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 5: CUSTOM MAILBOX */}
          {activeTab === 'mailbox' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">CPO Custom SMTP Mailbox</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Saving or testing sends a real verification email to your signed-in address (may take up to 12 seconds).
                  </p>
                </div>
                {mailbox?.connected && (
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    mailbox.working ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    <ShieldCheck size={14} />
                    {mailbox.working ? 'Connected & working' : 'Connected (needs check)'}
                  </span>
                )}
              </div>

              {mailbox?.problem && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <strong>Last problem:</strong> {mailbox.problem}
                  {mailbox.failed_at && ` (${formatNotificationIstTime(mailbox.failed_at)})`}
                </div>
              )}

              {mailboxLoading ? (
                <div className="flex items-center justify-center p-8 text-sm text-slate-500">
                  <Loader2 size={16} className="mr-2 animate-spin text-emerald-600" /> Loading mailbox…
                </div>
              ) : (
                <form onSubmit={saveMailbox} className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-600">
                    SMTP Host *
                    <input
                      required
                      value={mailboxForm.host}
                      onChange={(e) => setMailboxForm((f) => ({ ...f, host: e.target.value }))}
                      placeholder="smtp.example.com"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Port *
                    <select
                      value={mailboxForm.port}
                      onChange={(e) => setMailboxForm((f) => ({ ...f, port: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    >
                      <option value="587">587 (STARTTLS)</option>
                      <option value="465">465 (SSL/TLS)</option>
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Username *
                    <input
                      required
                      value={mailboxForm.username}
                      onChange={(e) => setMailboxForm((f) => ({ ...f, username: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Password {mailbox?.connected ? '(leave blank to keep saved)' : '*'}
                    <input
                      type="password"
                      required={!mailbox?.connected}
                      value={mailboxForm.password}
                      onChange={(e) => setMailboxForm((f) => ({ ...f, password: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </label>
                  <label className="sm:col-span-2 text-xs font-semibold text-slate-600">
                    From Address *
                    <input
                      type="email"
                      required
                      value={mailboxForm.from_address}
                      onChange={(e) => setMailboxForm((f) => ({ ...f, from_address: e.target.value }))}
                      placeholder="noreply@yourcompany.com"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </label>

                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      {mailbox?.connected && (
                        <>
                          <button
                            type="button"
                            disabled={mailboxBusy}
                            onClick={testMailbox}
                            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Test Saved Mailbox
                          </button>
                          <button
                            type="button"
                            disabled={mailboxBusy}
                            onClick={deleteMailbox}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 size={13} /> Disconnect
                          </button>
                        </>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={mailboxBusy}
                      className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {mailboxBusy ? 'Testing & Saving…' : 'Save & Test Mailbox'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
