/* Flashé Photobooth — a small, dependency-free front-end for two roles:
   the queue host and the guest holding a ticket. */

const appEl = document.getElementById('app');
const toastEl = document.getElementById('toast');
const footerEl = document.getElementById('footer');
const PREVIEW = new URLSearchParams(location.search).has('preview');

const FALLBACK_YEARS = [
  { id: 'y1', label: 'ปี 1' },
  { id: 'y2', label: 'ปี 2' },
  { id: 'y3', label: 'ปี 3' },
  { id: 'y4', label: 'ปี 4' },
  { id: 'grad', label: 'บัณฑิต' },
  { id: 'alumni', label: 'ศิษย์เก่า' },
  { id: 'senior', label: 'พี่ปีสูง' },
  { id: 'teacher', label: 'อาจารย์' }
];

const STATUS = {
  waiting: { label: 'รอเรียกคิว', short: 'รอคิว' },
  called: { label: 'ถึงคิวแล้ว', short: 'ถึงคิว' },
  coming: { label: 'กำลังไปที่บูธ', short: 'กำลังไป' },
  serving: { label: 'กำลังถ่ายรูป', short: 'ถ่ายรูป' },
  done: { label: 'ถ่ายเสร็จแล้ว', short: 'เสร็จ' },
  skipped: { label: 'ถูกข้าม', short: 'ข้าม' },
  cancelled: { label: 'ยกเลิก', short: 'ยกเลิก' }
};

const icons = {
  camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5h3l1.3-2h7.4l1.3 2h3a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="13.5" r="3.5"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>`,
  qr: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/></svg>`,
  print: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v7H7z"/><path d="M17 11h.01"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  arrowLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1L10.8 5"/><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.2-1.2"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 13.7 9l6.2 1.7-6.2 1.7L12 18.6l-1.7-6.2L4.1 10.7 10.3 9 12 2.8Z"/><path d="M19 17.5v2M18 18.5h2M4.5 4.5v2M3.5 5.5h2"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>`,
  ticket: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2.5 2.5 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2.5 2.5 0 0 0 0-4V7Z"/><path d="M13 5v2M13 11v2M13 17v2"/></svg>`,
  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>`,
  volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`,
  volumeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m16 9 5 6M21 9l-5 6"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.9-3M4 5v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3M20 19v-4h-4"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3h7v7M21 3l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/></svg>`,
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9Z"/><path d="M9 21v-7h6v7"/></svg>`
};

/* --------------------------------------------------------------------------
   Tiny helpers
   -------------------------------------------------------------------------- */

const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const pad = (number) => String(number).padStart(2, '0');

const timeFmt = new Intl.DateTimeFormat('th-TH', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Bangkok'
});

const dateFmt = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Asia/Bangkok'
});

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    return timeFmt.format(new Date(iso));
  } catch {
    return '—';
  }
}

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return dateFmt.format(new Date(iso));
  } catch {
    return '';
  }
}

function statusPill(status) {
  const meta = STATUS[status] || STATUS.waiting;
  return `<span class="status-pill status-pill--${esc(status)}">${esc(meta.label)}</span>`;
}

function yearLabel(id) {
  return (CONFIG.years || FALLBACK_YEARS).find((year) => year.id === id)?.label || id || '—';
}

function yearOptions(selected) {
  return (CONFIG.years || FALLBACK_YEARS)
    .map(
      (year) => `
        <label class="year-option">
          <input type="radio" name="year" value="${esc(year.id)}" ${selected === year.id ? 'checked' : ''} />
          <span>${esc(year.label)}</span>
        </label>`
    )
    .join('');
}

function icon(name, className = '') {
  const markup = icons[name] || '';
  return className ? markup.replace('<svg ', `<svg class="${className}" `) : markup;
}

function isIosDevice() {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isIosBrowser() {
  return isIosDevice() && !window.navigator.standalone;
}

/* --------------------------------------------------------------------------
   Config, API, local storage
   -------------------------------------------------------------------------- */

let CONFIG = {
  vapidPublicKey: null,
  pushReady: false,
  years: FALLBACK_YEARS,
  realtime: 'sse',
  pollHostMs: 2500,
  pollGuestMs: 5000,
  photoDriveUrl: null
};

const configPromise = (async () => {
  try {
    const response = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    if (response.ok) {
      const data = await response.json();
      CONFIG = { ...CONFIG, ...data };
    }
  } catch {
    /* The app still works with the fallback year list. */
  }
  return CONFIG;
})();

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function api(path, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.hostKey) headers['X-Host-Key'] = options.hostKey;
  if (options.entryToken) headers['X-Entry-Token'] = options.entryToken;

  let response;
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
  } catch {
    throw new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต', 0);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiError(data?.error || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง', response.status, data);
  }
  return data;
}

const storage = {
  read(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Private mode or full storage: the current page still works. */
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* no-op */
    }
  }
};

function hostKeyKey(code) {
  return `pb.host.${code}`;
}

function getHostKey(code) {
  return storage.read(hostKeyKey(code), '');
}

function saveHostKey(code, key) {
  if (key) storage.write(hostKeyKey(code), key);
}

function savedHostRooms() {
  const rooms = storage.read('pb.hostRooms', []);
  return Array.isArray(rooms) ? rooms : [];
}

function saveHostRoom(room, hostKey) {
  const rooms = savedHostRooms().filter((item) => item.code !== room.code);
  rooms.unshift({
    code: room.code,
    name: room.name,
    createdAt: room.createdAt || new Date().toISOString(),
    hostKey
  });
  storage.write('pb.hostRooms', rooms.slice(0, 12));
  saveHostKey(room.code, hostKey);
}

function ticketKey(id) {
  return `pb.ticket.${id}`;
}

function roomTicketKey(code) {
  return `pb.roomTicket.${code}`;
}

function getTicketById(id) {
  return storage.read(ticketKey(id), null);
}

function getTicketForRoom(code) {
  return storage.read(roomTicketKey(code), null);
}

function saveTicket(ticket, token, room, ticketUrl) {
  const record = {
    id: ticket.entry.id,
    token,
    number: ticket.entry.number,
    name: ticket.entry.name,
    year: ticket.entry.year,
    roomCode: room.code,
    roomName: room.name,
    ticketUrl,
    savedAt: new Date().toISOString()
  };
  storage.write(ticketKey(ticket.entry.id), record);
  storage.write(roomTicketKey(room.code), record);
  return record;
}

/* --------------------------------------------------------------------------
   Service worker + push
   -------------------------------------------------------------------------- */

let swRegistration = null;

function canPush() {
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    window.isSecureContext
  );
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  if (swRegistration) return swRegistration;
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('service worker timeout')), 8000)
      )
    ]);
    return swRegistration;
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

async function requestPushPermission() {
  if (!canPush()) {
    if (!window.isSecureContext) {
      throw new Error('การแจ้งเตือนต้องเปิดเว็บผ่าน HTTPS');
    }
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน');
  }
  if (Notification.permission === 'denied') {
    throw new Error('การแจ้งเตือนถูกปิดอยู่ในเบราว์เซอร์');
  }
  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('ยังไม่ได้อนุญาตการแจ้งเตือน');
  }
  return true;
}

async function ensurePush(entryId, token) {
  await configPromise;
  if (!CONFIG.vapidPublicKey) {
    throw new Error('เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการแจ้งเตือน');
  }
  if (!canPush()) {
    throw new Error('การแจ้งเตือนต้องเปิดเว็บผ่าน HTTPS');
  }
  if (Notification.permission !== 'granted') {
    throw new Error('กรุณาอนุญาตการแจ้งเตือนก่อน');
  }

  const registration = await registerServiceWorker();
  if (!registration) throw new Error('ไม่สามารถเปิดระบบแจ้งเตือนได้');

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(CONFIG.vapidPublicKey)
    });
  }

  await api(`/api/entries/${entryId}/push`, {
    method: 'POST',
    entryToken: token,
    body: { subscription: subscription.toJSON() }
  });
  return subscription;
}

/* --------------------------------------------------------------------------
   UI helpers
   -------------------------------------------------------------------------- */

let toastTimer = null;

function showToast(message, type = 'info') {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.toggle('toast--error', type === 'error');
  toastEl.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 4200);
}

async function copyText(text, successMessage = 'คัดลอกลิงก์แล้ว') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMessage);
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    try {
      document.execCommand('copy');
      showToast(successMessage);
    } catch {
      showToast('คัดลอกไม่สำเร็จ กรุณาคัดลอกจากช่องทางอื่น', 'error');
    }
    input.remove();
  }
}

async function withBusy(button, task) {
  if (!button || button.dataset.busy === '1') return null;
  button.dataset.busy = '1';
  button.disabled = true;
  const original = button.innerHTML;
  if (button.classList.contains('btn')) {
    button.textContent = 'กำลังบันทึก...';
  }
  try {
    return await task();
  } catch (error) {
    showToast(error.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่', 'error');
    return null;
  } finally {
    delete button.dataset.busy;
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

let audioContext = null;

function playChime(kind = 'soft') {
  if (storage.read('pb.sound', 'on') === 'off') return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioContext ||= new AudioCtor();
    if (audioContext.state === 'suspended') audioContext.resume();
    const now = audioContext.currentTime;
    const notes = kind === 'call' ? [784, 1175] : [659, 880];
    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const start = now + index * 0.12;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.38);
    });
  } catch {
    /* Sound is an enhancement, never a blocker. */
  }
}

/* --------------------------------------------------------------------------
   Router
   -------------------------------------------------------------------------- */

let routeSeq = 0;
let routeAbort = null;
let routeCleanups = [];

function addCleanup(fn) {
  routeCleanups.push(fn);
}

function on(target, type, handler, options = {}) {
  if (!routeAbort) return;
  target.addEventListener(type, handler, { ...options, signal: routeAbort.signal });
}

function openStream(url, handlers) {
  if (!('EventSource' in window)) return null;
  const source = new EventSource(url);
  source.addEventListener('state', (event) => {
    try {
      handlers.onState?.(JSON.parse(event.data));
    } catch {
      /* A malformed event is ignored; the next one usually heals it. */
    }
  });
  source.addEventListener('open', () => handlers.onStatus?.(true));
  source.addEventListener('error', () => handlers.onStatus?.(false));
  addCleanup(() => source.close());
  return source;
}

// Vercel functions cannot hold an SSE connection open. In that mode the page
// re-fetches a small JSON snapshot on a short interval instead.
function startPolling(task, intervalMs) {
  let stopped = false;
  let timer = null;
  let inFlight = false;

  const tick = async () => {
    if (stopped || inFlight) return;
    inFlight = true;
    try {
      await task();
    } catch {
      /* The next tick retries; pages show their own connection state. */
    } finally {
      inFlight = false;
      if (stopped) return;
      const delay = document.hidden ? Math.max(intervalMs, 15000) : intervalMs;
      timer = setTimeout(tick, delay);
    }
  };

  const onVisibility = () => {
    if (document.hidden || stopped) return;
    clearTimeout(timer);
    tick();
  };

  document.addEventListener('visibilitychange', onVisibility);
  tick();
  addCleanup(() => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  });
}

function parseRoute() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  let match;

  if (path === '/') return { name: 'home' };
  if (path === '/join') return { name: 'join-gate' };
  if (path === '/host') return { name: 'host-home' };
  if ((match = path.match(/^\/host\/r\/([a-z0-9]{5})$/i))) {
    return { name: 'host-room', code: match[1].toUpperCase() };
  }
  if ((match = path.match(/^\/r\/([a-z0-9]{5})$/i))) {
    return { name: 'join', code: match[1].toUpperCase() };
  }
  if ((match = path.match(/^\/t\/([^/]+)$/i))) {
    return { name: 'ticket', id: decodeURIComponent(match[1]) };
  }
  if ((match = path.match(/^\/poster\/([a-z0-9]{5})$/i))) {
    return { name: 'poster', code: match[1].toUpperCase() };
  }
  return { name: 'notfound' };
}

function navigate(path, options = {}) {
  if (options.replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  render();
}

function updateChrome(route) {
  const isHost = route.name === 'host-home' || route.name === 'host-room';
  document.querySelectorAll('.topbar__link').forEach((link) => {
    const href = link.getAttribute('href');
    if ((href === '/' && route.name === 'home') || (href === '/host' && isHost)) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  document.body.classList.toggle('poster-mode', route.name === 'poster');
  if (footerEl) footerEl.hidden = route.name === 'poster';

  const titles = {
    home: 'Flashé — คิวถ่ายรูป Photobooth',
    'host-home': 'เปิดห้องคิว · Flashé Photobooth',
    'host-room': 'คุมคิว · Flashé Photobooth',
    'join-gate': 'กรอกรหัสห้อง · Flashé Photobooth',
    join: 'จองคิว · Flashé Photobooth',
    ticket: 'คิวของฉัน · Flashé Photobooth',
    poster: 'โปสเตอร์ QR · Flashé Photobooth',
    notfound: 'ไม่พบหน้า · Flashé Photobooth'
  };
  document.title = titles[route.name] || titles.home;
}

function beginRoute() {
  if (routeAbort) routeAbort.abort();
  for (const cleanup of routeCleanups) {
    try {
      cleanup();
    } catch {
      /* Cleanup must never block the next route. */
    }
  }
  routeCleanups = [];
  routeAbort = new AbortController();
}

function renderLoading() {
  appEl.innerHTML = `
    <div class="loading">
      <span class="loading__ring" aria-hidden="true"></span>
      <span>กำลังโหลด...</span>
    </div>`;
}

function renderError(message, options = {}) {
  appEl.innerHTML = `
    <div class="shell">
      <section class="notfound">
        <div>
          <span class="eyebrow">FLASHÉ PHOTOBOOTH</span>
          <h1>อุ๊ปส์...</h1>
          <p>${esc(message)}</p>
          ${
            options.href
              ? `<a class="btn btn--primary" href="${esc(options.href)}" data-link>${esc(options.label || 'กลับหน้าแรก')}</a>`
              : ''
          }
        </div>
      </section>
    </div>`;
}

async function render() {
  const seq = ++routeSeq;
  const route = parseRoute();
  beginRoute();
  updateChrome(route);
  renderLoading();
  appEl.setAttribute('aria-busy', 'true');
  window.scrollTo(0, 0);

  try {
    await configPromise;
    if (seq !== routeSeq) return;

    switch (route.name) {
      case 'home':
        renderHome();
        break;
      case 'host-home':
        renderHostHome();
        break;
      case 'host-room':
        await renderHostRoom(route, seq);
        break;
      case 'join-gate':
        renderJoinGate();
        break;
      case 'join':
        await renderJoin(route, seq);
        break;
      case 'ticket':
        await renderTicket(route, seq);
        break;
      case 'poster':
        await renderPoster(route, seq);
        break;
      default:
        renderNotFound();
    }

    if (seq !== routeSeq) return;
    appEl.classList.remove('page-enter');
    void appEl.offsetWidth;
    appEl.classList.add('page-enter');
    const heading = appEl.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  } catch (error) {
    if (seq !== routeSeq) return;
    renderError(error.message || 'โหลดหน้านี้ไม่สำเร็จ', {
      href: '/',
      label: 'กลับหน้าแรก'
    });
  } finally {
    if (seq === routeSeq) appEl.removeAttribute('aria-busy');
  }
}

/* --------------------------------------------------------------------------
   Home
   -------------------------------------------------------------------------- */

function renderHome() {
  appEl.innerHTML = `
    <div class="shell">
      <section class="home-hero">
        <div class="home-hero__copy">
          <span class="eyebrow">PHOTOBOOTH · GRADUATION DAY</span>
          <h1 class="display">
            <span class="display-line">เก็บโมเมนต์นี้</span>
            <span class="display-line">ไว้ใน <em>คิวเดียว</em></span>
          </h1>
          <p class="lead">
            จองคิวถ่ายรูปจากมือถือ ไม่ต้องยืนรอที่บูธ
            ระบบจะบอกลำดับและเวลารอโดยประมาณ พร้อมเด้งแจ้งเตือนเมื่อถึงคิวคุณ
          </p>
          <div class="hero-actions">
            <button class="btn btn--primary" type="button" data-action="focus-code">
              ${icon('camera')} จองคิวถ่ายรูป
            </button>
            <a class="btn btn--secondary" href="/host" data-link>
              สำหรับคนคุมคิว ${icon('arrow')}
            </a>
          </div>
          <div class="hero-meta">
            <span>${icon('check')} ไม่ต้องสมัครสมาชิก</span>
            <span>${icon('clock')} ใช้เวลาประมาณ 4 นาที / คิว</span>
            <span>${icon('bell')} แจ้งเตือนเมื่อถึงคิว</span>
          </div>
        </div>

        <div class="home-hero__visual" aria-label="ตัวอย่างหน้าจอคิวถ่ายรูป">
          <div class="home-hero__halo" aria-hidden="true"></div>

          <div class="demo-board" aria-hidden="true">
            <div class="demo-board__head">
              <span>NOW SERVING</span>
              <span class="demo-board__live">LIVE</span>
            </div>
            <div class="demo-board__row">
              <span class="demo-board__num">06</span>
              <span>
                <span class="demo-board__name">เฟิร์น</span>
                <span class="demo-board__year">บัณฑิต · กำลังถ่ายรูป</span>
              </span>
              <span class="demo-board__status">ในบูธ</span>
            </div>
            <div class="demo-board__bar"><span></span></div>
          </div>

          <article class="queue-ticket">
            <header class="queue-ticket__head">
              <span class="queue-ticket__brand">FLASHÉ</span>
              <span class="queue-ticket__room">ห้องรับปริญญา · วิทย์ศึกษา</span>
            </header>
            <p class="queue-ticket__label">คิวของคุณ</p>
            <div class="queue-ticket__number">
              <strong>07</strong>
              <span>คิวที่</span>
            </div>
            <div class="queue-ticket__person">
              <div>
                <div class="queue-ticket__name">มีน</div>
                <div class="queue-ticket__year">บัณฑิต</div>
              </div>
              <span class="status-pill status-pill--waiting">รอเรียกคิว</span>
            </div>
            <div class="queue-ticket__perf" aria-hidden="true"></div>
            <div class="queue-ticket__eta">
              <div>
                <small>รออีกประมาณ</small>
                <strong>8 นาที</strong>
              </div>
              ${icon('clock')}
            </div>
            <div class="queue-ticket__dots" aria-hidden="true">
              <span></span><span></span><span></span><span></span>
            </div>
            <p class="queue-ticket__foot">ตัวอย่างคิว · ระบบจะแจ้งเตือนเมื่อถึงคิวคุณ</p>
          </article>

          <span class="sticker sticker--spark" aria-hidden="true">${icon('spark')}</span>
          <span class="sticker sticker--bell">${icon('bell')} แจ้งเตือนแล้ว</span>
        </div>
      </section>

      <section class="section" id="how">
        <div class="section-head">
          <div>
            <span class="eyebrow">HOW IT WORKS</span>
            <h2>แค่สามขั้นตอน<br />ก็ได้รูปสวยกลับบ้าน</h2>
          </div>
          <p>ไม่ต้องยืนต่อแถว ไม่ต้องเฝ้าบูธ — จองไว้แล้วไปทำธุระได้เลย</p>
        </div>
        <div class="how-grid">
          <article class="step">
            <div class="step__top">
              <span class="step__num">01</span>
              <span class="step__icon">${icon('qr')}</span>
            </div>
            <h3>สแกน QR ที่บูธ</h3>
            <p>สแกน QR Code หน้างาน หรือเปิดลิงก์ห้องคิวที่ได้รับมา แล้วเริ่มจองได้ทันที</p>
          </article>
          <article class="step">
            <div class="step__top">
              <span class="step__num">02</span>
              <span class="step__icon">${icon('ticket')}</span>
            </div>
            <h3>กรอกชื่อและชั้นปี</h3>
            <p>ใส่ชื่อที่ใช้เรียกคิว เลือกชั้นปีของคุณ แล้วระบบจะออกคิวพร้อมเวลารอโดยประมาณ</p>
          </article>
          <article class="step">
            <div class="step__top">
              <span class="step__num">03</span>
              <span class="step__icon">${icon('bell')}</span>
            </div>
            <h3>รอเรียก แล้วแชะ</h3>
            <p>เมื่อถึงคิว ระบบจะเด้งแจ้งเตือน กดยืนยันแล้วมาที่บูธ แจ้งชื่อให้เจ้าหน้าที่</p>
          </article>
        </div>
      </section>

      <section class="section" id="roles">
        <div class="section-head">
          <div>
            <span class="eyebrow">TWO SIDES, ONE FLOW</span>
            <h2>สองมุมมอง<br />ที่ทำงานร่วมกัน</h2>
          </div>
          <p>ฝั่งผู้ร่วมงานเห็นคิวและเวลารอ ฝั่งคนคุมคิวเห็นลำดับและเรียกคิวได้ทันที</p>
        </div>
        <div class="roles-grid">
          <article class="role-card">
            <div class="role-card__body">
              <span class="eyebrow eyebrow--thai">สำหรับผู้ร่วมงาน</span>
              <h3>คิวของฉัน</h3>
              <p>สแกน จอง ดูตำแหน่งคิว และรับการแจ้งเตือนเมื่อถึงคิว — ไม่ต้องเปิดหน้าเว็บค้างไว้</p>
              <a class="role-card__link" href="#find-room" data-action="focus-code">
                จองคิวในห้องที่เปิดอยู่ ${icon('arrow')}
              </a>
            </div>
            <div class="role-card__visual" aria-hidden="true">
              <div class="mini-row mini-row--active">
                <span class="mini-row__num">07</span>
                <span class="mini-row__name">มีน · บัณฑิต</span>
                <span class="mini-row__meta">อีก 2 คิว</span>
              </div>
              <div class="mini-row">
                <span class="mini-row__num">08</span>
                <span class="mini-row__name">เจได · ปี 4</span>
                <span class="mini-row__meta">รอเรียก</span>
              </div>
            </div>
          </article>

          <article class="role-card role-card--host">
            <div class="role-card__body">
              <span class="eyebrow eyebrow--thai">สำหรับคนคุมคิว</span>
              <h3>แผงควบคุมคิว</h3>
              <p>เปิดห้อง รับคิว เรียกคิวถัดไป และยืนยันรับคิวที่บูธ — เห็นทุกอย่างในหน้าเดียว</p>
              <a class="role-card__link" href="/host" data-link>
                เปิดห้องคิว ${icon('arrow')}
              </a>
            </div>
            <div class="role-card__visual" aria-hidden="true">
              <div class="mini-row">
                <span class="mini-row__num">06</span>
                <span class="mini-row__name">เฟิร์น · บัณฑิต</span>
                <span class="mini-row__meta">กำลังถ่าย</span>
              </div>
              <div class="mini-row mini-row--active">
                <span class="mini-row__num">07</span>
                <span class="mini-row__name">มีน · บัณฑิต</span>
                <span class="mini-row__meta">รอรับคิว</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section class="section" id="find-room">
        <div class="code-band">
          <div>
            <span class="eyebrow">ALREADY HAVE A ROOM?</span>
            <h2>มีรหัสห้องอยู่แล้ว?<br />เปิดคิวของคุณได้เลย</h2>
            <p>กรอกรหัส 5 ตัวจากโปสเตอร์ QR หน้างาน หรือเปิดลิงก์ที่ได้รับจากเจ้าหน้าที่</p>
          </div>
          <form class="code-form" id="code-form" novalidate>
            <div class="field">
              <label for="room-code">รหัสห้องคิว</label>
              <input
                class="code-input"
                id="room-code"
                name="code"
                type="text"
                maxlength="5"
                inputmode="text"
                autocomplete="off"
                spellcheck="false"
                placeholder="A7K2P"
                aria-describedby="code-status"
              />
              <p class="form-status" id="code-status" role="status"></p>
            </div>
            <button class="btn btn--light" type="submit">
              เปิดห้อง ${icon('arrow')}
            </button>
          </form>
        </div>
      </section>
    </div>`;

  const codeForm = document.getElementById('code-form');
  const codeInput = document.getElementById('room-code');
  const codeStatus = document.getElementById('code-status');

  on(document, 'click', (event) => {
    const trigger = event.target.closest('[data-action="focus-code"]');
    if (!trigger) return;
    document.getElementById('find-room')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => codeInput?.focus({ preventScroll: true }), 350);
  });

  on(codeInput, 'input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    codeStatus.textContent = '';
  });

  on(codeForm, 'submit', (event) => {
    event.preventDefault();
    const code = codeInput.value.trim().toUpperCase();
    if (code.length !== 5) {
      codeStatus.textContent = 'กรอกรหัสห้อง 5 ตัวอักษร';
      codeStatus.classList.add('form-status--error');
      codeInput.focus();
      return;
    }
    codeStatus.classList.remove('form-status--error');
    navigate(`/r/${code}`);
  });
}

/* --------------------------------------------------------------------------
   Host home
   -------------------------------------------------------------------------- */

function renderHostHome() {
  const rooms = savedHostRooms();

  appEl.innerHTML = `
    <div class="shell">
      <section class="host-home">
        <div class="host-home__copy">
          <span class="eyebrow">QUEUE CONSOLE</span>
          <h1 class="display">เปิดห้องคิว<br />แล้วปล่อยให้ <em>ระบบทำงาน</em></h1>
          <p class="lead">
            ตั้งชื่อห้อง เปิดรับคิว แล้วปริ้น QR ให้ผู้ร่วมงานสแกน
            จากนั้นดูลำดับ เรียกคิว และยืนยันรับคิวได้จากหน้าเดียว
          </p>
          <div class="host-home__points">
            <div class="host-point">
              <span class="host-point__num">01</span>
              <span>เปิดห้องด้วยชื่อห้องอย่างเดียว ไม่ต้องสมัครหรือล็อกอิน</span>
            </div>
            <div class="host-point">
              <span class="host-point__num">02</span>
              <span>QR และโปสเตอร์พร้อมปริ้นจากเบราว์เซอร์ได้ทันที</span>
            </div>
            <div class="host-point">
              <span class="host-point__num">03</span>
              <span>คิวอัปเดตแบบเรียลไทม์ พร้อมแจ้งเตือนผู้ใช้เมื่อถึงคิว</span>
            </div>
          </div>
        </div>

        <div>
          <div class="form-card">
            <div class="form-card__head">
              <span class="icon-badge">${icon('camera')}</span>
              <div>
                <h2>เปิดห้องคิวใหม่</h2>
                <p>ตั้งชื่อให้ผู้ร่วมงานจำได้ง่าย เช่น “บูธรับปริญญา วิทย์ศึกษา”</p>
              </div>
            </div>
            <form id="create-room-form" novalidate>
              <div class="field">
                <label for="room-name">ชื่อห้องคิว</label>
                <input
                  id="room-name"
                  name="name"
                  type="text"
                  maxlength="60"
                  autocomplete="off"
                  placeholder="เช่น บูธรับปริญญา วิทย์ศึกษา"
                  aria-describedby="create-status"
                  required
                />
                <p class="field__error" id="room-name-error" hidden></p>
              </div>
              <p class="form-status" id="create-status" role="status"></p>
              <button class="btn btn--primary btn--block" type="submit">
                เปิดห้องคิว ${icon('arrow')}
              </button>
              <p class="form-note">
                หลังกรอกชื่อห้อง ระบบจะให้ตั้ง PIN 4 หลัก
                เพื่อใช้เข้าห้องคุมคิวจากเครื่องอื่น
              </p>
            </form>
          </div>

          <div class="form-card recover-card">
            <div class="form-card__head">
              <span class="icon-badge">${icon('link')}</span>
              <div>
                <h2>เข้าห้องคุมคิวที่มีอยู่</h2>
                <p>ย้ายเครื่องหรือเครื่องเดิมค้าง ใช้รหัสห้อง + PIN เพื่อเข้าควบคุมต่อ</p>
              </div>
            </div>
            <form id="recover-form" novalidate>
              <div class="field">
                <label for="recover-code">รหัสห้อง 5 ตัว</label>
                <input
                  id="recover-code"
                  name="code"
                  type="text"
                  maxlength="5"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="เช่น 8DLWL"
                  required
                />
              </div>
              <div class="field">
                <label for="recover-pin">PIN 4 หลัก</label>
                <input
                  id="recover-pin"
                  name="pin"
                  type="password"
                  inputmode="numeric"
                  maxlength="4"
                  autocomplete="current-password"
                  placeholder="••••"
                  class="pin-input"
                  required
                />
              </div>
              <p class="form-status" id="recover-status" role="status"></p>
              <button class="btn btn--secondary btn--block" type="submit">
                เข้าห้องคุมคิว ${icon('arrow')}
              </button>
            </form>
          </div>

          <div class="pin-setup" id="pin-setup-modal" hidden>
            <div class="pin-setup__backdrop" data-pin-close></div>
            <div class="pin-setup__sheet" role="dialog" aria-modal="true" aria-labelledby="pin-setup-title">
              <button class="pin-setup__close" type="button" data-pin-close aria-label="ปิด">×</button>
              <div class="pin-setup__lock">${icon('camera')}</div>
              <span class="eyebrow">SECURE YOUR ROOM</span>
              <h2 id="pin-setup-title">ตั้ง PIN สำหรับห้องคุมคิว</h2>
              <p class="pin-setup__hint" id="pin-setup-hint">
                ใช้ 4 หลักสำหรับเข้าห้องจากเครื่องอื่น<br />
                ไม่ต้องบอก PIN นี้ให้ผู้ร่วมงาน
              </p>
              <div class="pin-dots" id="pin-dots" aria-hidden="true">
                <span></span><span></span><span></span><span></span>
              </div>
              <p class="pin-setup__status" id="pin-setup-status" role="status"></p>
              <div class="pin-keypad" aria-label="แป้นตัวเลข PIN">
                <button type="button" data-pin="1">1</button>
                <button type="button" data-pin="2">2</button>
                <button type="button" data-pin="3">3</button>
                <button type="button" data-pin="4">4</button>
                <button type="button" data-pin="5">5</button>
                <button type="button" data-pin="6">6</button>
                <button type="button" data-pin="7">7</button>
                <button type="button" data-pin="8">8</button>
                <button type="button" data-pin="9">9</button>
                <button type="button" class="pin-keypad__muted" data-pin-clear>ล้าง</button>
                <button type="button" data-pin="0">0</button>
                <button type="button" class="pin-keypad__muted" data-pin-back aria-label="ลบตัวเลข">⌫</button>
              </div>
              <button class="btn btn--primary btn--block" type="button" id="pin-setup-next" disabled>
                ต่อไป
              </button>
              <button class="btn btn--ghost btn--block" type="button" id="pin-setup-cancel">
                ยกเลิก
              </button>
            </div>
          </div>

          ${
            rooms.length
              ? `<div class="recent-rooms">
                  <div class="recent-rooms__head"><h2>ห้องที่เพิ่งเปิดในเครื่องนี้</h2></div>
                  ${rooms
                    .map(
                      (room) => `
                        <div class="recent-room">
                          <span class="recent-room__mark">${esc(room.name.slice(0, 1))}</span>
                          <div class="recent-room__body">
                            <div class="recent-room__name">${esc(room.name)}</div>
                            <div class="recent-room__meta">${esc(room.code)} · ${esc(fmtDate(room.createdAt))}</div>
                          </div>
                          <a class="recent-room__open" href="/host/r/${esc(room.code)}" data-link>เปิด</a>
                        </div>`
                    )
                    .join('')}
                </div>`
              : ''
          }
        </div>
      </section>
    </div>`;

  const form = document.getElementById('create-room-form');
  const nameInput = document.getElementById('room-name');
  const errorEl = document.getElementById('room-name-error');
  const statusEl = document.getElementById('create-status');
  const pinModal = document.getElementById('pin-setup-modal');
  const pinTitle = document.getElementById('pin-setup-title');
  const pinHint = document.getElementById('pin-setup-hint');
  const pinDots = [...document.querySelectorAll('#pin-dots span')];
  const pinStatus = document.getElementById('pin-setup-status');
  const pinNext = document.getElementById('pin-setup-next');
  const pinCancel = document.getElementById('pin-setup-cancel');

  let pendingName = '';
  let firstPin = '';
  let pinBuffer = '';
  let pinStage = 'set';
  let pinBusy = false;

  on(nameInput, 'input', () => {
    errorEl.hidden = true;
    statusEl.textContent = '';
    statusEl.classList.remove('form-status--error');
  });

  const renderPin = () => {
    pinDots.forEach((dot, index) => dot.classList.toggle('is-filled', index < pinBuffer.length));
    pinNext.disabled = pinBusy || pinBuffer.length !== 4;
    pinNext.textContent = pinStage === 'set' ? 'ต่อไป' : 'เปิดห้องคิว';
  };

  const resetPin = () => {
    pinBuffer = '';
    pinStatus.textContent = '';
    renderPin();
  };

  const closePinSetup = () => {
    if (pinBusy) return;
    pinModal.hidden = true;
    document.body.classList.remove('modal-open');
    resetPin();
    nameInput.focus({ preventScroll: true });
  };

  const openPinSetup = (name) => {
    pendingName = name;
    firstPin = '';
    pinStage = 'set';
    pinBusy = false;
    pinTitle.textContent = 'ตั้ง PIN สำหรับห้องคุมคิว';
    pinHint.innerHTML = 'ใช้ 4 หลักสำหรับเข้าห้องจากเครื่องอื่น<br />ไม่ต้องบอก PIN นี้ให้ผู้ร่วมงาน';
    resetPin();
    appEl.classList.remove('page-enter');
    pinModal.hidden = false;
    document.body.classList.add('modal-open');
    pinModal.querySelector('[data-pin="1"]')?.focus();
  };

  const addDigit = (digit) => {
    if (pinBuffer.length >= 4) return;
    pinBuffer += digit;
    pinStatus.textContent = '';
    renderPin();
  };

  const submitPin = async () => {
    if (pinBusy || pinBuffer.length !== 4) return;

    if (pinStage === 'set') {
      firstPin = pinBuffer;
      pinStage = 'confirm';
      pinTitle.textContent = 'ยืนยัน PIN อีกครั้ง';
      pinHint.textContent = 'กรอก PIN เดิมอีกครั้งเพื่อยืนยัน';
      resetPin();
      pinModal.querySelector('[data-pin="1"]')?.focus();
      return;
    }

    if (pinBuffer !== firstPin) {
      pinStatus.textContent = 'PIN ไม่ตรงกัน ลองอีกครั้ง';
      pinStage = 'set';
      firstPin = '';
      pinTitle.textContent = 'ตั้ง PIN สำหรับห้องคุมคิว';
      pinHint.innerHTML = 'ใช้ 4 หลักสำหรับเข้าห้องจากเครื่องอื่น<br />ไม่ต้องบอก PIN นี้ให้ผู้ร่วมงาน';
      resetPin();
      return;
    }

    pinBusy = true;
    pinStatus.textContent = '';
    renderPin();
    try {
      const result = await api('/api/rooms', {
        method: 'POST',
        body: { name: pendingName, pin: firstPin }
      });
      saveHostRoom(result.room, result.hostKey);
      sessionStorage.setItem(`pb.hostUnlocked.${result.room.code}`, '1');
      pinBusy = false;
      pinModal.hidden = true;
      document.body.classList.remove('modal-open');
      showToast(`เปิดห้อง “${result.room.name}” แล้ว · อย่าลืมจำ PIN ไว้`);
      navigate(`/host/r/${result.room.code}`);
    } catch (error) {
      pinStatus.textContent = error.message || 'เปิดห้องไม่สำเร็จ';
      pinBusy = false;
      renderPin();
    }
  };

  on(form, 'submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      errorEl.textContent = 'ใส่ชื่อห้องคิวก่อนเปิดห้อง';
      errorEl.hidden = false;
      nameInput.setAttribute('aria-invalid', 'true');
      nameInput.focus();
      return;
    }
    nameInput.removeAttribute('aria-invalid');
    statusEl.textContent = '';
    openPinSetup(name);
  });

  on(pinModal, 'click', (event) => {
    const target = event.target.closest('button');
    if (!target) {
      if (event.target.closest('[data-pin-close]')) closePinSetup();
      return;
    }
    if (target.dataset.pin !== undefined) addDigit(target.dataset.pin);
    else if (target.hasAttribute('data-pin-clear')) {
      pinBuffer = '';
      pinStatus.textContent = '';
      renderPin();
    } else if (target.hasAttribute('data-pin-back')) {
      pinBuffer = pinBuffer.slice(0, -1);
      pinStatus.textContent = '';
      renderPin();
    } else if (target.closest('[data-pin-close]')) {
      closePinSetup();
    }
  });

  on(pinNext, 'click', submitPin);
  on(pinCancel, 'click', closePinSetup);

  on(document, 'keydown', (event) => {
    if (pinModal.hidden) return;
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      addDigit(event.key);
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      pinBuffer = pinBuffer.slice(0, -1);
      renderPin();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      submitPin();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closePinSetup();
    }
  });

  renderPin();

  const normalizePin = (input) => {
    input.value = input.value.replace(/\D/g, '').slice(0, 4);
  };

  const recoverForm = document.getElementById('recover-form');
  const recoverCode = document.getElementById('recover-code');
  const recoverPin = document.getElementById('recover-pin');
  const recoverStatus = document.getElementById('recover-status');

  on(recoverCode, 'input', () => {
    recoverCode.value = recoverCode.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    recoverStatus.textContent = '';
    recoverStatus.classList.remove('form-status--error');
  });

  on(recoverPin, 'input', () => {
    normalizePin(recoverPin);
    recoverStatus.textContent = '';
    recoverStatus.classList.remove('form-status--error');
  });

  on(recoverForm, 'submit', async (event) => {
    event.preventDefault();
    const code = recoverCode.value.trim().toUpperCase();
    const pin = recoverPin.value.trim();
    if (code.length !== 5) {
      recoverStatus.textContent = 'กรอกรหัสห้อง 5 ตัว';
      recoverStatus.classList.add('form-status--error');
      recoverCode.focus();
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      recoverStatus.textContent = 'กรอก PIN 4 หลัก';
      recoverStatus.classList.add('form-status--error');
      recoverPin.focus();
      return;
    }

    const submit = recoverForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const result = await api(`/api/host/rooms/${code}/unlock`, {
        method: 'POST',
        body: { pin }
      });
      saveHostRoom(result.room, result.hostKey);
      markHostUnlocked(code);
      showToast(`เข้าห้อง “${result.room.name}” แล้ว`);
      navigate(`/host/r/${code}`);
    } catch (error) {
      recoverStatus.textContent =
        error.status === 401
          ? 'PIN ไม่ถูกต้อง'
          : error.status === 404
            ? 'ไม่พบห้องคิวนี้'
            : error.message;
      recoverStatus.classList.add('form-status--error');
    } finally {
      submit.disabled = false;
    }
  });
}

/* --------------------------------------------------------------------------
   Host dashboard
   -------------------------------------------------------------------------- */

function hostShell(data) {
  const { room } = data;
  return `
    <div class="shell shell--wide">
      <section class="host-page">
        <header class="host-head">
          <div>
            <span class="eyebrow">QUEUE CONSOLE</span>
            <h1 id="host-title">${esc(room.name)}</h1>
            <div class="host-head__meta">
              <span class="room-code" id="host-code">${esc(room.code)}</span>
              <span id="host-status"></span>
              <span class="conn" id="host-conn"><span class="live__dot" aria-hidden="true"></span> กำลังเชื่อมต่อ</span>
            </div>
          </div>
          <div class="host-actions">
            <button class="sound-toggle" type="button" data-action="toggle-sound" aria-pressed="${storage.read('pb.sound', 'on') !== 'off'}">
              ${icon('volume')} <span>เสียงแจ้งเตือน</span>
            </button>
            <a class="btn btn--secondary btn--small" href="/poster/${esc(room.code)}" target="_blank" rel="noopener">
              ${icon('print')} โปสเตอร์
            </a>
            <button class="btn btn--secondary btn--small" type="button" data-action="copy-link">
              ${icon('link')} คัดลอกลิงก์
            </button>
            <a class="btn btn--primary btn--small" href="/poster/${esc(room.code)}" target="_blank" rel="noopener">
              ${icon('qr')} เปิด QR รับคิว
            </a>
          </div>
        </header>

        <div class="stat-grid" id="host-stats"></div>

        <div class="host-grid">
          <div class="host-main">
            <section id="host-current"></section>
            <section class="card queue-card" id="host-queue"></section>
          </div>
          <aside class="host-side">
            <section class="card qr-card" id="host-qr"></section>
            <section class="card quick-card">
              <h2>สถานะห้อง</h2>
              <p>ปิดรับคิวใหม่ได้ โดยคิวที่จองแล้วยังดำเนินต่อได้ตามปกติ</p>
              <div class="quick-card__row">
                <span>รับคิวใหม่</span>
                <strong id="host-room-state">—</strong>
              </div>
              <div class="quick-card__row">
                <span>เวลาเฉลี่ยต่อคิว</span>
                <strong id="host-avg">—</strong>
              </div>
              <div class="quick-card__row">
                <span>ลิงก์ผู้ร่วมงาน</span>
                <button class="btn btn--ghost btn--small" type="button" data-action="copy-link">คัดลอก</button>
              </div>
              <p class="tiny muted" style="margin-top: 12px">
                เคล็ดลับ: เปิดหน้านี้ค้างไว้บนแท็บเล็ตหรือโน้ตบุ๊กที่บูธ
                ระบบจะอัปเดตคิวเองทุกครั้งที่มีคนจอง
              </p>
            </section>
          </aside>
        </div>
      </section>
    </div>`;
}

function hostStatsMarkup(data) {
  return `
    <article class="stat">
      <div class="stat__label">${icon('users')} รออยู่ในคิว</div>
      <div class="stat__value" id="stat-waiting">${data.stats.waiting}<small>คน</small></div>
    </article>
    <article class="stat">
      <div class="stat__label">${icon('camera')} กำลังถ่ายรูป</div>
      <div class="stat__value">${data.stats.active}<small>คิว</small></div>
    </article>
    <article class="stat">
      <div class="stat__label">${icon('check')} ถ่ายเสร็จแล้ว</div>
      <div class="stat__value">${data.stats.done}<small>คิว</small></div>
    </article>
    <article class="stat">
      <div class="stat__label">${icon('clock')} เวลาเฉลี่ย / คิว</div>
      <div class="stat__value">${data.stats.avgServiceMinutes}<small>นาที</small></div>
    </article>`;
}

function currentCardMarkup(data) {
  const current = data.current;

  if (!current) {
    const hasNext = Boolean(data.next);
    return `
      <article class="current-card">
        <div class="current-card__top">
          <span class="current-card__label">NOW SERVING</span>
          <span class="status-pill status-pill--done">ว่าง</span>
        </div>
        <div class="current-card__empty">
          <div>
            <h2 style="font-size: 30px">ยังไม่มีคิวในบูธ</h2>
            <p>${hasNext ? 'กดเรียกคิวถัดไปเพื่อเริ่มรับผู้ร่วมงานคนแรก' : 'เมื่อมีคนจองคิว รายชื่อจะขึ้นที่นี่ทันที'}</p>
          </div>
          <button class="btn btn--primary" type="button" data-action="call-next" ${hasNext ? '' : 'disabled'}>
            ${icon('arrow')} เรียกคิวถัดไป
          </button>
        </div>
        ${
          hasNext
            ? `<div class="next-preview">
                <span class="next-preview__num">${pad(data.next.number)}</span>
                <span>คิวถัดไป · <strong>${esc(data.next.name)}</strong> · ${esc(data.next.yearLabel)}</span>
              </div>`
            : ''
        }
      </article>`;
  }

  const isCalled = current.status === 'called' || current.status === 'coming';
  const isServing = current.status === 'serving';
  return `
    <article class="current-card current-card--live">
      <div class="current-card__top">
        <span class="current-card__label">NOW SERVING</span>
        ${statusPill(current.status)}
      </div>
      <div class="current-card__body">
        <div class="current-card__number">${pad(current.number)}</div>
        <div class="current-card__info">
          <div class="current-card__name">${esc(current.name)}</div>
          <div class="current-card__meta">
            <span>${esc(current.yearLabel)}</span>
            <span>·</span>
            <span>จองเมื่อ ${esc(fmtTime(current.joinedAt))}</span>
            ${
              current.status === 'called'
                ? '<span>·</span><span>รอผู้ใช้กดยืนยัน</span>'
                : current.status === 'coming'
                  ? '<span>·</span><span>ผู้ใช้กำลังมาที่บูธ</span>'
                  : '<span>·</span><span>อยู่ในบูธ</span>'
            }
          </div>
        </div>
      </div>
      <div class="current-card__actions">
        ${
          isCalled
            ? `<button class="btn btn--light" type="button" data-action="arrive" data-id="${esc(current.id)}">
                ${icon('check')} ยืนยันรับคิว
              </button>`
            : ''
        }
        ${
          isServing
            ? `<button class="btn btn--light" type="button" data-action="done" data-id="${esc(current.id)}">
                ${icon('camera')} ถ่ายเสร็จ · เรียกคิวถัดไป
              </button>`
            : ''
        }
        ${
          isCalled
            ? `<button class="btn btn--outline-light" type="button" data-action="skip-entry" data-id="${esc(current.id)}" data-number="${esc(current.number)}">
                ข้ามคิว
              </button>`
            : ''
        }
      </div>
      <p class="current-card__hint">
        ${
          isCalled
            ? 'ยืนยันรับคิวได้เลยเมื่อผู้ร่วมงานมาถึงบูธ ไม่ต้องรอให้กดยืนยันในมือถือ'
            : isServing
              ? 'กด “ถ่ายเสร็จ” ระบบจะบันทึกเวลาและเรียกคิวถัดไปให้อัตโนมัติ'
              : 'กำลังถ่ายรูปอยู่ — เมื่อเสร็จแล้วกดปุ่มด้านบนเพื่อไปคิวถัดไป'
        }
      </p>
    </article>`;
}

function queueMarkup(data) {
  const activeId = data.current?.id;
  const live = data.entries.filter((entry) =>
    ['waiting', 'called', 'coming', 'serving'].includes(entry.status)
  );
  const finished = data.entries.filter((entry) => ['done', 'skipped'].includes(entry.status));

  const rows = live
    .map(
      (entry) => `
        <div class="queue-row ${entry.id === activeId ? 'queue-row--active' : ''}">
          <span class="queue-row__num">${pad(entry.number)}</span>
          <div class="queue-row__body">
            <div class="queue-row__name">${esc(entry.name)}</div>
            <div class="queue-row__meta">
              <span>${esc(entry.yearLabel)}</span>
              <span>·</span>
              <span>จอง ${esc(fmtTime(entry.joinedAt))}</span>
            </div>
          </div>
          <div class="queue-row__right">
            ${statusPill(entry.status)}
            ${
              entry.status === 'waiting'
                ? `<button class="queue-row__skip" type="button" data-action="skip-entry" data-id="${esc(entry.id)}" data-number="${esc(entry.number)}">ข้าม</button>`
                : `<span class="queue-row__time">${esc(fmtTime(entry.calledAt || entry.joinedAt))}</span>`
            }
          </div>
        </div>`
    )
    .join('');

  return `
    <div class="queue-card__head">
      <h2>ลำดับคิว</h2>
      <span class="queue-card__count">${data.stats.waiting} คนกำลังรอ</span>
    </div>
    ${
      live.length
        ? `<div class="queue-list">${rows}</div>`
        : `<div class="empty">
            <span class="empty__mark">${icon('list')}</span>
            <h3>ยังไม่มีคิวในระบบ</h3>
            <p>ให้ผู้ร่วมงานสแกน QR หน้างาน แล้วรายชื่อจะขึ้นที่นี่</p>
          </div>`
    }
    <div class="queue-card__foot">
      ${
        data.room.status === 'open'
          ? 'ห้องเปิดรับคิวอยู่ · รายการอัปเดตทันทีเมื่อมีคนจอง'
          : 'ปิดรับคิวใหม่แล้ว · คิวที่จองไว้ยังเรียกได้ตามปกติ'
      }
    </div>
    ${
      finished.length
        ? `<details class="done-list">
            <summary>ประวัติคิวที่จบแล้ว · ${finished.length} รายการ</summary>
            ${finished
              .slice()
              .reverse()
              .map(
                (entry) => `
                  <div class="done-row">
                    <span class="done-row__num">${pad(entry.number)}</span>
                    <span class="done-row__name">${esc(entry.name)}</span>
                    <span>${esc(entry.yearLabel)}</span>
                    ${statusPill(entry.status)}
                  </div>`
              )
              .join('')}
          </details>`
        : ''
    }`;
}

function qrCardMarkup(data) {
  const localOnly = /localhost|127\.0\.0\.1/.test(data.joinUrl);
  const insecure = !localOnly && data.joinUrl.startsWith('http://');
  return `
    <h2>QR รับคิว</h2>
    <p>สแกน QR แล้วกรอกรหัสห้องนี้เพื่อจองคิว</p>
    <div class="qr-frame">
      <span class="qr-frame__corner qr-frame__corner--tl" aria-hidden="true"></span>
      <span class="qr-frame__corner qr-frame__corner--tr" aria-hidden="true"></span>
      <span class="qr-frame__corner qr-frame__corner--bl" aria-hidden="true"></span>
      <span class="qr-frame__corner qr-frame__corner--br" aria-hidden="true"></span>
      <img src="/api/rooms/${esc(data.room.code)}/qr.png?size=420" alt="QR Code สำหรับเข้าสู่ระบบจองคิว" />
    </div>
    <div class="qr-card__code">
      <span>รหัสห้อง</span>
      <strong>${esc(data.room.code)}</strong>
    </div>
    <div class="qr-card__actions">
      <a class="btn btn--primary" href="/poster/${esc(data.room.code)}" target="_blank" rel="noopener">
        ${icon('print')} เปิดโปสเตอร์
      </a>
      <button class="btn btn--secondary" type="button" data-action="copy-link">
        ${icon('copy')} คัดลอกลิงก์
      </button>
    </div>
    ${
      localOnly
        ? `<p class="qr-warning">QR นี้ชี้ไปที่ localhost — ให้เปิดเว็บผ่าน IP เครือข่ายหรือโดเมนก่อนพิมพ์ เพื่อให้มือถือสแกนได้</p>`
        : insecure
          ? `<p class="qr-warning">ลิงก์นี้เป็น HTTP — จองคิวได้ แต่การแจ้งเตือนจะใช้ได้เฉพาะเมื่อเปิดผ่าน HTTPS</p>`
          : ''
    }`;
}

function paintHost(data, previous = null) {
  const hostStatus = document.getElementById('host-status');
  if (hostStatus) {
    hostStatus.innerHTML =
      data.room.status === 'open'
        ? '<span class="status-pill status-pill--serving">เปิดรับคิว</span>'
        : '<span class="status-pill status-pill--skipped">ปิดรับคิวใหม่</span>';
  }

  const stats = document.getElementById('host-stats');
  if (stats) stats.innerHTML = hostStatsMarkup(data);

  const current = document.getElementById('host-current');
  if (current) current.innerHTML = currentCardMarkup(data);

  const queue = document.getElementById('host-queue');
  if (queue) queue.innerHTML = queueMarkup(data);

  const qr = document.getElementById('host-qr');
  if (qr) qr.innerHTML = qrCardMarkup(data);

  const roomState = document.getElementById('host-room-state');
  if (roomState) roomState.textContent = data.room.status === 'open' ? 'เปิดอยู่' : 'ปิดรับคิวใหม่';

  const avg = document.getElementById('host-avg');
  if (avg) avg.textContent = `${data.stats.avgServiceMinutes} นาที`;

  const toggle = document.querySelector('[data-action="toggle-status"]');
  if (toggle) toggle.textContent = data.room.status === 'open' ? 'ปิดรับคิว' : 'เปิดรับคิว';

  if (previous) {
    const oldIds = new Set(previous.entries.map((entry) => entry.id));
    const newEntries = data.entries.filter((entry) => !oldIds.has(entry.id));
    if (newEntries.length) {
      const newest = newEntries[0];
      showToast(`คิวใหม่ · ${newest.name} (${newest.yearLabel})`);
      playChime('soft');
    } else {
      const oldStatuses = new Map(previous.entries.map((entry) => [entry.id, entry.status]));
      const arriving = data.entries.find(
        (entry) => oldStatuses.get(entry.id) === 'called' && entry.status === 'coming'
      );
      if (arriving) {
        showToast(`${arriving.name} กำลังไปที่บูธ`);
        playChime('soft');
      }
    }
  }
}

function hostUnlocked(code) {
  try {
    return sessionStorage.getItem(`pb.hostUnlocked.${code}`) === '1';
  } catch {
    return false;
  }
}

function markHostUnlocked(code) {
  try {
    sessionStorage.setItem(`pb.hostUnlocked.${code}`, '1');
  } catch {
    /* The current tab still works; a new tab will ask for the PIN again. */
  }
}

function renderHostPinGate(code, room) {
  appEl.innerHTML = `
    <div class="shell shell--narrow">
      <section class="pin-gate">
        <div class="pin-gate__mark">${icon('camera')}</div>
        <span class="eyebrow">QUEUE CONSOLE</span>
        <h1>${esc(room.name)}</h1>
        <p>ห้องนี้ต้องใช้ PIN 4 หลักเพื่อเข้าหน้าคุมคิว</p>
        <form id="pin-form" class="pin-form" novalidate>
          <div class="field">
            <label for="host-pin">PIN 4 หลัก</label>
            <input
              id="host-pin"
              name="pin"
              type="password"
              inputmode="numeric"
              maxlength="4"
              autocomplete="current-password"
              class="pin-input"
              placeholder="••••"
              required
            />
            <p class="field__error" id="pin-error" hidden></p>
          </div>
          <p class="form-status" id="pin-status" role="status"></p>
          <button class="btn btn--primary btn--block" type="submit">
            เข้าหน้าคุมคิว ${icon('arrow')}
          </button>
        </form>
        <div class="pin-gate__foot">
          <span>รหัสห้อง ${esc(code)}</span>
          <a class="link" href="/host" data-link>กลับหน้าคุมคิว</a>
        </div>
      </section>
    </div>`;

  const form = document.getElementById('pin-form');
  const input = document.getElementById('host-pin');
  const errorEl = document.getElementById('pin-error');
  const statusEl = document.getElementById('pin-status');

  input.focus({ preventScroll: true });

  on(input, 'input', () => {
    input.value = input.value.replace(/\D/g, '').slice(0, 4);
    errorEl.hidden = true;
    statusEl.textContent = '';
  });

  on(form, 'submit', async (event) => {
    event.preventDefault();
    const pin = input.value.trim();
    if (!/^\d{4}$/.test(pin)) {
      errorEl.textContent = 'PIN ต้องเป็นตัวเลข 4 หลัก';
      errorEl.hidden = false;
      input.focus();
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const result = await api(`/api/host/rooms/${code}/unlock`, {
        method: 'POST',
        body: { pin }
      });
      saveHostKey(code, result.hostKey);
      markHostUnlocked(code);
      showToast('เข้าห้องคุมคิวแล้ว');
      navigate(`/host/r/${code}`, { replace: true });
    } catch (error) {
      errorEl.textContent = error.message || 'PIN ไม่ถูกต้อง';
      errorEl.hidden = false;
      input.focus();
    } finally {
      submit.disabled = false;
    }
  });
}

async function renderHostRoom(route, seq) {
  const code = route.code;
  const queryKey = new URLSearchParams(location.search).get('key');
  const hostKey = queryKey || getHostKey(code);

  const publicData = await api(`/api/rooms/${code}`);
  if (seq !== routeSeq) return;

  if (publicData.room.hasPin && !hostUnlocked(code) && !PREVIEW) {
    renderHostPinGate(code, publicData.room);
    return;
  }

  if (!hostKey) {
    appEl.innerHTML = `
      <div class="shell shell--narrow">
        <section class="notfound">
          <div>
            <span class="eyebrow">QUEUE CONSOLE</span>
            <h1>ห้องนี้ถูกล็อก</h1>
            <p>
              แดชบอร์ดของห้อง <strong>${esc(code)}</strong> ผูกกับเบราว์เซอร์ที่ใช้สร้างห้อง
              กรุณาเปิดจากเครื่องเดิม หรือกลับไปเปิดห้องใหม่
            </p>
            <a class="btn btn--primary" href="/host" data-link>กลับหน้าคุมคิว</a>
          </div>
        </section>
      </div>`;
    return;
  }

  let data;
  try {
    data = await api(`/api/host/rooms/${code}`, { hostKey });
    if (queryKey) {
      saveHostKey(code, queryKey);
      history.replaceState({}, '', `/host/r/${code}`);
    }
  } catch (error) {
    if (error.status === 401) {
      appEl.innerHTML = `
        <div class="shell shell--narrow">
          <section class="notfound">
            <div>
              <span class="eyebrow">QUEUE CONSOLE</span>
              <h1>ไม่สามารถเข้าห้องนี้ได้</h1>
              <p>คีย์ผู้ดูแลของห้อง ${esc(code)} ไม่ถูกต้องหรือหมดอายุจากเครื่องนี้</p>
              <a class="btn btn--primary" href="/host" data-link>กลับหน้าคุมคิว</a>
            </div>
          </section>
        </div>`;
      return;
    }
    throw error;
  }

  if (seq !== routeSeq) return;

  appEl.innerHTML = hostShell(data);
  let hostData = data;
  let lastSnapshot = JSON.stringify(data);
  paintHost(data);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'btn btn--secondary btn--small';
  toggle.dataset.action = 'toggle-status';
  toggle.textContent = data.room.status === 'open' ? 'ปิดรับคิว' : 'เปิดรับคิว';
  document.querySelector('.host-actions')?.insertBefore(toggle, document.querySelector('.host-actions .btn--primary'));

  const connection = document.getElementById('host-conn');
  const setConnection = (online) => {
    if (!connection) return;
    const label =
      CONFIG.realtime === 'poll'
        ? online
          ? 'อัปเดตอัตโนมัติ'
          : 'กำลังอัปเดต...'
        : online
          ? 'เชื่อมต่อแล้ว'
          : 'กำลังเชื่อมต่อใหม่...';
    connection.innerHTML = `<span class="live__dot" aria-hidden="true"></span> ${label}`;
    connection.classList.toggle('live--off', !online);
  };
  setConnection(true);

  const applyHostState = (next) => {
    if (seq !== routeSeq) return;
    const snapshot = JSON.stringify(next);
    if (snapshot === lastSnapshot) return;
    const previous = hostData;
    hostData = next;
    lastSnapshot = snapshot;
    paintHost(next, previous);
    setConnection(true);
  };

  if (!PREVIEW) {
    if (CONFIG.realtime === 'poll') {
      startPolling(async () => {
        try {
          const next = await api(`/api/host/rooms/${code}`, { hostKey });
          applyHostState(next);
        } catch {
          setConnection(false);
        }
      }, CONFIG.pollHostMs || 2500);
    } else {
      openStream(`/api/host/rooms/${code}/stream?key=${encodeURIComponent(hostKey)}`, {
        onState: applyHostState,
        onStatus: setConnection
      });
    }
  }

  on(appEl, 'click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === 'copy-link') {
      await copyText(hostData.joinUrl, 'คัดลอกลิงก์เข้าร่วมแล้ว · ผู้ใช้ต้องกรอกรหัสห้อง');
      return;
    }

    if (action === 'toggle-sound') {
      const next = storage.read('pb.sound', 'on') === 'off' ? 'on' : 'off';
      storage.write('pb.sound', next);
      button.setAttribute('aria-pressed', String(next !== 'off'));
      button.innerHTML = `${next === 'off' ? icon('volumeOff') : icon('volume')} <span>เสียงแจ้งเตือน</span>`;
      showToast(next === 'off' ? 'ปิดเสียงแจ้งเตือนแล้ว' : 'เปิดเสียงแจ้งเตือนแล้ว');
      return;
    }

    if (action === 'toggle-status') {
      await withBusy(button, async () => {
        const next = hostData.room.status === 'open' ? 'paused' : 'open';
        const result = await api(`/api/host/rooms/${code}/status`, {
          method: 'POST',
          hostKey,
          body: { status: next }
        });
        hostData = result;
        lastSnapshot = JSON.stringify(result);
        paintHost(result);
        showToast(next === 'open' ? 'เปิดรับคิวใหม่แล้ว' : 'ปิดรับคิวใหม่แล้ว');
      });
      return;
    }

    if (action === 'call-next') {
      await withBusy(button, async () => {
        const result = await api(`/api/host/rooms/${code}/call-next`, {
          method: 'POST',
          hostKey,
          body: {}
        });
        hostData = result;
        lastSnapshot = JSON.stringify(result);
        paintHost(result);
        showToast(
          result.current
            ? `เรียกคิว ${pad(result.current.number)} · ${result.current.name}`
            : 'เรียกคิวแล้ว'
        );
        playChime('call');
      });
      return;
    }

    if (action === 'arrive') {
      await withBusy(button, async () => {
        const result = await api(`/api/host/rooms/${code}/entries/${id}/arrive`, {
          method: 'POST',
          hostKey,
          body: {}
        });
        hostData = result;
        lastSnapshot = JSON.stringify(result);
        paintHost(result);
        showToast('ยืนยันรับคิวแล้ว · เชิญเข้าบูธได้');
        playChime('call');
      });
      return;
    }

    if (action === 'done') {
      await withBusy(button, async () => {
        const result = await api(`/api/host/rooms/${code}/entries/${id}/done`, {
          method: 'POST',
          hostKey,
          body: { callNext: true }
        });
        hostData = result;
        lastSnapshot = JSON.stringify(result);
        paintHost(result);
        showToast(
          result.current
            ? `ถ่ายเสร็จแล้ว · เรียกคิว ${pad(result.current.number)} ต่อ`
            : 'ถ่ายเสร็จแล้ว'
        );
        playChime('call');
      });
      return;
    }

    if (action === 'skip-entry') {
      const number = button.dataset.number || '';
      if (!window.confirm(`ข้ามคิว ${number} ใช่ไหม? ผู้ใช้จะไม่ถูกเรียกคิวอีก`)) return;
      await withBusy(button, async () => {
        const result = await api(`/api/host/rooms/${code}/entries/${id}/skip`, {
          method: 'POST',
          hostKey,
          body: {}
        });
        hostData = result;
        lastSnapshot = JSON.stringify(result);
        paintHost(result);
        showToast('ข้ามคิวแล้ว');
      });
    }
  });
}

/* --------------------------------------------------------------------------
   Join room
   -------------------------------------------------------------------------- */

function joinRoomMarkup(data, savedTicket) {
  const open = data.room.status === 'open';
  const pushSupported = canPush() && CONFIG.pushReady !== false;
  const iosHint = isIosBrowser();
  const notifyHint = iosHint
    ? 'บน iPhone/iPad ให้เพิ่มเว็บนี้ไปที่หน้าจอโฮมก่อน แล้วจึงเปิดแจ้งเตือน'
    : !pushSupported
      ? 'การแจ้งเตือนยังไม่พร้อม หรือต้องเปิดเว็บผ่าน HTTPS — ตอนนี้ยังจองคิวได้ตามปกติ'
      : 'ระบบจะเด้งแจ้งเตือนแม้ไม่ได้เปิดหน้านี้ค้างไว้ (ต้องอนุญาตการแจ้งเตือน)';
  return `
    <div class="shell">
      <header class="room-head">
        <div>
          <span class="eyebrow">JOIN THE QUEUE</span>
          <h1>${esc(data.room.name)}</h1>
          <div class="room-head__meta">
            <span class="room-code">${esc(data.room.code)}</span>
            <span id="join-status">${open ? '<span class="status-pill status-pill--serving">เปิดรับคิว</span>' : '<span class="status-pill status-pill--skipped">ปิดรับคิวชั่วคราว</span>'}</span>
            <span id="join-waiting">มีคิวรอ ${data.stats.waiting} คน</span>
            <span id="join-avg">เฉลี่ย ${data.stats.avgServiceMinutes} นาที / คิว</span>
          </div>
        </div>
        <div class="room-head__actions">
          <a class="btn btn--secondary btn--small" href="/" data-link>${icon('home')} หน้าแรก</a>
        </div>
      </header>

      <div class="join-layout">
        <section class="form-card join-form-card">
          ${
            savedTicket
              ? `<div class="saved-ticket">
                  <span class="saved-ticket__num">${pad(savedTicket.number)}</span>
                  <div class="saved-ticket__body">
                    <strong>คุณมีคิวอยู่ในห้องนี้แล้ว</strong>
                    <span>คิว ${pad(savedTicket.number)} · ${esc(savedTicket.name)}</span>
                  </div>
                  <a href="/t/${esc(savedTicket.id)}?t=${encodeURIComponent(savedTicket.token)}" data-link>เปิดคิว</a>
                </div>`
              : ''
          }
          <h2>จองคิวถ่ายรูป</h2>
          <p>กรอกชื่อที่ใช้เรียกคิวและเลือกชั้นปี ใช้เวลาไม่ถึงนาที</p>

          <div id="join-closed" ${open ? 'hidden' : ''}>
            <div class="notice notice--rose">
              ${icon('info')}
              <span>ห้องนี้ปิดรับคิวใหม่ชั่วคราว หากต้องการจอง กรุณาสอบถามเจ้าหน้าที่ที่บูธ</span>
            </div>
          </div>

          <form id="join-form" novalidate>
            <div class="field">
              <label for="guest-name">ชื่อที่ใช้เรียกคิว</label>
              <input
                id="guest-name"
                name="name"
                type="text"
                maxlength="50"
                autocomplete="name"
                placeholder="เช่น มีน"
                aria-describedby="name-error"
                required
              />
              <p class="field__error" id="name-error" hidden></p>
            </div>

            <fieldset class="year-field" aria-describedby="year-error">
              <legend>ชั้นปี</legend>
              <div class="year-grid" id="year-grid">${yearOptions()}</div>
              <p class="field__error" id="year-error" hidden></p>
            </fieldset>

            <div class="switch-row">
              <div class="switch-row__copy">
                <strong>แจ้งเตือนเมื่อถึงคิว</strong>
                <span id="notify-hint">${esc(notifyHint)}</span>
              </div>
              <label class="switch">
                <input type="checkbox" id="notify" name="notify" ${pushSupported ? 'checked' : 'disabled'} />
                <span class="switch__track" aria-hidden="true"></span>
                <span class="sr-only">เปิดแจ้งเตือนเมื่อถึงคิว</span>
              </label>
            </div>

            <p class="form-status" id="join-status-line" role="status"></p>
            <div class="form-actions">
              <button class="btn btn--primary btn--block" type="submit" id="join-submit" ${open ? '' : 'disabled'}>
                ${icon('ticket')} จองคิวของฉัน
              </button>
            </div>
            <p class="form-note">
              การจองจะผูกกับเบราว์เซอร์นี้ — เก็บลิงก์คิวไว้หรือเพิ่มไปที่หน้าจอโฮมเพื่อกลับมาดูอีกครั้ง
            </p>
          </form>
        </section>

        <aside class="side-card">
          <h2>หลังจากจองแล้ว</h2>
          <p>ระบบจะพาคุณไปยังหน้าคิวส่วนตัว</p>
          <div class="side-steps">
            <div class="side-step">
              <span class="side-step__rail"><span class="side-step__num">01</span></span>
              <div>
                <h3>เห็นลำดับและเวลารอ</h3>
                <p>หน้าคิวจะบอกว่าอีกกี่คิวและรอประมาณกี่นาที</p>
              </div>
            </div>
            <div class="side-step">
              <span class="side-step__rail"><span class="side-step__num">02</span></span>
              <div>
                <h3>รับแจ้งเตือนเมื่อถึงคิว</h3>
                <p>กดอนุญาตการแจ้งเตือนไว้ ระบบจะเด้งแม้ไม่ได้เปิดหน้าเว็บ</p>
              </div>
            </div>
            <div class="side-step">
              <span class="side-step__rail"><span class="side-step__num">03</span></span>
              <div>
                <h3>ยืนยัน แล้วมาที่บูธ</h3>
                <p>กด “กำลังไปที่บูธ” และแจ้งชื่อให้เจ้าหน้าที่เพื่อรับคิว</p>
              </div>
            </div>
          </div>
          <div class="notice" style="margin-top: 18px">
            ${icon('info')}
            <span>เวลารอเป็นเพียงค่าประมาณ อาจเร็วหรือช้ากว่าที่แสดงได้</span>
          </div>
        </aside>
      </div>

      <div class="modal" id="notify-modal" hidden>
        <div class="modal__backdrop" data-action="notify-close"></div>
        <div class="modal__dialog" role="dialog" aria-modal="true" aria-labelledby="notify-modal-title">
          <button class="modal__close" type="button" data-action="notify-close" aria-label="ปิด">×</button>
          <span class="modal__eyebrow">DON'T MISS YOUR TURN</span>
          <h2 id="notify-modal-title">อย่าพลาดคิวของคุณ</h2>
          <p>
            เปิดแจ้งเตือนไว้ เพื่อให้ระบบเด้งบอกเมื่อใกล้ถึงคิว
            แม้คุณจะปิดหน้าเว็บหรือสลับไปแอปอื่น
          </p>
          ${
            iosHint
              ? `<div class="modal__steps">
                  <strong>วิธีเปิดบน iPhone / iPad</strong>
                  <ol>
                    <li>กดปุ่มแชร์ของ Safari</li>
                    <li>เลือก “เพิ่มไปที่หน้าจอโฮม”</li>
                    <li>เปิดเว็บจากไอคอนที่เพิ่มไว้ แล้วกดเปิดแจ้งเตือน</li>
                  </ol>
                </div>`
              : `<div class="modal__steps">
                  <strong>วิธีเปิดบน Android</strong>
                  <ol>
                    <li>เปิดลิงก์นี้ด้วย Chrome</li>
                    <li>กดปุ่มด้านล่าง แล้วเลือก “อนุญาต”</li>
                    <li>ถ้าเคยกดบล็อก ไปที่ตั้งค่าเว็บ → Notifications → Allow</li>
                  </ol>
                </div>`
          }
          <div class="modal__actions">
            ${
              pushSupported
                ? `<button class="btn btn--primary" type="button" id="notify-enable">
                    ${icon('bell')} เปิดแจ้งเตือน
                  </button>`
                : ''
            }
            <button class="btn btn--secondary" type="button" data-action="notify-close">
              ${pushSupported ? 'ไว้ก่อน' : 'เข้าใจแล้ว'}
            </button>
          </div>
          <p class="modal__status" id="notify-modal-status" role="status"></p>
        </div>
      </div>
    </div>`;
}

function renderJoinGate() {
  const pushSupported = canPush() && CONFIG.pushReady !== false;
  const iosBrowserTab = isIosBrowser();
  const iosDevice = isIosDevice();
  appEl.innerHTML = `
    <div class="shell">
      <section class="join-gate">
        <span class="eyebrow">JOIN THE QUEUE</span>
        <h1>กรอกรหัสห้องคิว</h1>
        <p>
          สแกน QR จากโปสเตอร์ที่บูธ แล้วกรอกรหัส 5 ตัว
          ที่พิมพ์อยู่ข้าง QR Code
        </p>
        <form id="room-code-form" class="join-code-form" novalidate>
          <label class="sr-only" for="room-code-input">รหัสห้องคิว 5 ตัว</label>
          <input
            id="room-code-input"
            name="code"
            type="text"
            maxlength="5"
            inputmode="text"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            placeholder="A7K2P"
            aria-describedby="room-code-status"
          />
          <button class="btn btn--primary" type="submit">
            เข้าห้องคิว ${icon('arrow')}
          </button>
        </form>
        <p class="form-status" id="room-code-status" role="status"></p>
        <p class="join-gate__hint">
          รหัสห้องอยู่ในกรอบใต้ QR บนโปสเตอร์ — ตัวอย่าง <strong>8DLWL</strong>
        </p>
      </section>

      <div class="modal" id="join-intro-modal" hidden>
        <div class="modal__backdrop" data-intro-close></div>
        <div class="modal__dialog" role="dialog" aria-modal="true" aria-labelledby="join-intro-title">
          <button class="modal__close" type="button" data-intro-close aria-label="ปิด">×</button>
          <span class="modal__eyebrow">DON'T MISS YOUR TURN</span>
          <h2 id="join-intro-title">เปิดแจ้งเตือนก่อนเริ่มจอง</h2>
          <p>
            เมื่อถึงคิว ระบบจะเด้งแจ้งเตือนแม้คุณปิดหน้าเว็บไว้
            ตั้งค่าให้พร้อมตั้งแต่ตอนนี้
          </p>
          ${
            iosBrowserTab
              ? `<div class="modal__steps">
                  <strong>บน iPhone / iPad ต้องทำแบบนี้</strong>
                  <ol>
                    <li>กดปุ่มแชร์ของ Safari</li>
                    <li>เลือก “เพิ่มไปที่หน้าจอโฮม”</li>
                    <li>เปิดเว็บจากไอคอนที่เพิ่งเพิ่ม</li>
                    <li>กดเปิดแจ้งเตือนอีกครั้งในหน้าคิว</li>
                  </ol>
                </div>`
              : `<div class="modal__steps">
                  <strong>${iosDevice ? 'บน iPhone / iPad' : 'บน Android'}</strong>
                  <ol>
                    ${
                      iosDevice
                        ? `<li>กด “เปิดแจ้งเตือน” ด้านล่าง แล้วเลือกอนุญาต</li>
                           <li>ถ้าไม่เห็นปุ่ม ให้ปิดแอปแล้วเปิดจากไอคอนหน้าจอโฮม</li>`
                        : `<li>เปิดลิงก์นี้ด้วย Chrome ไม่ใช่ browser ใน LINE</li>
                           <li>กด “เปิดแจ้งเตือน” ด้านล่าง แล้วเลือกอนุญาต</li>
                           <li>หรือเพิ่มไปที่หน้าจอโฮมเพื่อเปิดใช้งานง่ายขึ้น</li>`
                    }
                  </ol>
                </div>`
          }
          <div class="modal__actions">
            ${
              pushSupported
                ? `<button class="btn btn--primary" type="button" id="join-intro-enable">
                    ${icon('bell')} เปิดแจ้งเตือน
                  </button>`
                : ''
            }
            <button class="btn btn--secondary" type="button" data-intro-close>
              ${pushSupported ? 'ไว้ก่อน' : 'เข้าใจแล้ว'}
            </button>
          </div>
          <p class="modal__status" id="join-intro-status" role="status"></p>
        </div>
      </div>
    </div>`;

  const form = document.getElementById('room-code-form');
  const input = document.getElementById('room-code-input');
  const status = document.getElementById('room-code-status');
  const introModal = document.getElementById('join-intro-modal');
  const introEnable = document.getElementById('join-intro-enable');
  const introStatus = document.getElementById('join-intro-status');

  const introSeen = () => {
    try {
      return sessionStorage.getItem('pb.notifyIntro') === '1';
    } catch {
      return false;
    }
  };
  const markIntro = (wanted) => {
    try {
      sessionStorage.setItem('pb.notifyIntro', '1');
      sessionStorage.setItem('pb.notifyWanted', wanted ? '1' : '0');
    } catch {
      /* no-op */
    }
  };

  const closeIntro = (wanted = false) => {
    if (!introModal || introModal.hidden) return;
    introModal.hidden = true;
    document.body.classList.remove('modal-open');
    markIntro(wanted);
    input.focus({ preventScroll: true });
  };

  const openIntro = () => {
    if (!introModal) return;
    appEl.classList.remove('page-enter');
    introModal.hidden = false;
    document.body.classList.add('modal-open');
    (introEnable || introModal.querySelector('[data-intro-close]'))?.focus();
  };

  if (!introSeen()) {
    if ('Notification' in window && Notification.permission === 'granted') {
      markIntro(true);
      input.focus({ preventScroll: true });
    } else {
      openIntro();
    }
  } else {
    input.focus({ preventScroll: true });
  }

  on(introModal, 'click', (event) => {
    if (event.target.closest('[data-intro-close]')) closeIntro(false);
  });

  on(document, 'keydown', (event) => {
    if (event.key === 'Escape' && !introModal.hidden) closeIntro(false);
  });

  if (introEnable) {
    on(introEnable, 'click', async () => {
      introEnable.disabled = true;
      introStatus.textContent = '';
      try {
        await requestPushPermission();
        closeIntro(true);
        showToast('เปิดแจ้งเตือนแล้ว · ระบบจะแจ้งเมื่อถึงคิว');
      } catch (error) {
        introStatus.textContent = error.message;
      } finally {
        introEnable.disabled = false;
      }
    });
  }

  on(input, 'input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    status.textContent = '';
    status.classList.remove('form-status--error');
  });

  on(form, 'submit', async (event) => {
    event.preventDefault();
    const code = input.value.trim().toUpperCase();
    if (code.length !== 5) {
      status.textContent = 'กรอกรหัสห้อง 5 ตัวอักษร';
      status.classList.add('form-status--error');
      input.focus();
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await api(`/api/rooms/${code}`);
      // Same browser, same room: reopen the ticket already saved on this device.
      const saved = getTicketForRoom(code);
      if (saved) {
        navigate(`/t/${saved.id}?t=${encodeURIComponent(saved.token)}`);
        return;
      }
      navigate(`/r/${code}`);
    } catch (error) {
      status.textContent = error.status === 404 ? 'ไม่พบห้องคิวนี้ ตรวจรหัสอีกครั้ง' : error.message;
      status.classList.add('form-status--error');
      input.focus();
    } finally {
      submit.disabled = false;
    }
  });
}

async function renderJoin(route, seq) {
  const code = route.code;
  const data = await api(`/api/rooms/${code}`);
  if (seq !== routeSeq) return;

  const savedTicket = getTicketForRoom(code);
  appEl.innerHTML = joinRoomMarkup(data, savedTicket);

  const form = document.getElementById('join-form');
  const nameInput = document.getElementById('guest-name');
  const nameError = document.getElementById('name-error');
  const yearError = document.getElementById('year-error');
  const statusLine = document.getElementById('join-status-line');
  const submit = document.getElementById('join-submit');
  const notifyInput = document.getElementById('notify');
  const closed = document.getElementById('join-closed');
  let roomData = data;

  const setRoom = (next) => {
    roomData = next;
    const open = next.room.status === 'open';
    const statusEl = document.getElementById('join-status');
    const waitingEl = document.getElementById('join-waiting');
    const avgEl = document.getElementById('join-avg');
    if (statusEl) {
      statusEl.innerHTML = open
        ? '<span class="status-pill status-pill--serving">เปิดรับคิว</span>'
        : '<span class="status-pill status-pill--skipped">ปิดรับคิวชั่วคราว</span>';
    }
    if (waitingEl) waitingEl.textContent = `มีคิวรอ ${next.stats.waiting} คน`;
    if (avgEl) avgEl.textContent = `เฉลี่ย ${next.stats.avgServiceMinutes} นาที / คิว`;
    if (closed) closed.hidden = open;
    if (submit) submit.disabled = !open;
  };

  if (!PREVIEW) {
    if (CONFIG.realtime === 'poll') {
      startPolling(async () => {
        const next = await api(`/api/rooms/${code}`);
        if (seq === routeSeq) setRoom(next);
      }, CONFIG.pollGuestMs || 5000);
    } else {
      openStream(`/api/rooms/${code}/stream`, {
        onState: (next) => {
          if (seq !== routeSeq) return;
          setRoom(next);
        }
      });
    }
  }

  on(nameInput, 'input', () => {
    nameError.hidden = true;
    nameInput.removeAttribute('aria-invalid');
    statusLine.textContent = '';
    statusLine.classList.remove('form-status--error');
  });

  on(document.getElementById('year-grid'), 'change', () => {
    yearError.hidden = true;
  });

  // First-visit notification explainer. It is intentionally dismissible and
  // never blocks booking; the actual browser permission is requested on tap.
  const notifyModal = document.getElementById('notify-modal');
  const notifyModalStatus = document.getElementById('notify-modal-status');
  const notifyEnable = document.getElementById('notify-enable');
  let notifyLastFocus = null;
  let introSeen = false;
  let introWanted = null;
  try {
    introSeen = sessionStorage.getItem('pb.notifyIntro') === '1';
    introWanted = sessionStorage.getItem('pb.notifyWanted');
  } catch {
    /* no-op */
  }
  if (introSeen && introWanted === '0') notifyInput.checked = false;

  const promptKey = `pb.notifyPrompt.${code}`;
  const wasPrompted = () => {
    try {
      return sessionStorage.getItem(promptKey) === '1';
    } catch {
      return false;
    }
  };
  const markPrompted = () => {
    try {
      sessionStorage.setItem(promptKey, '1');
    } catch {
      /* no-op */
    }
  };

  const closeNotifyModal = () => {
    if (!notifyModal || notifyModal.hidden) return;
    notifyModal.hidden = true;
    document.body.classList.remove('modal-open');
    markPrompted();
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      notifyInput.checked = false;
    }
    notifyLastFocus?.focus?.({ preventScroll: true });
  };

  const openNotifyModal = () => {
    if (!notifyModal) return;
    notifyLastFocus = document.activeElement;
    // A transformed ancestor would make position:fixed relative to the page.
    appEl.classList.remove('page-enter');
    notifyModal.hidden = false;
    document.body.classList.add('modal-open');
    (notifyEnable || notifyModal.querySelector('[data-action="notify-close"]'))?.focus();
  };

  if (notifyModal && !wasPrompted() && !introSeen) {
    if ('Notification' in window && Notification.permission === 'granted') {
      notifyInput.checked = true;
      markPrompted();
    } else {
      openNotifyModal();
    }
  }

  on(document, 'keydown', (event) => {
    if (event.key === 'Escape') closeNotifyModal();
  });

  on(notifyModal, 'click', (event) => {
    if (event.target.closest('[data-action="notify-close"]')) closeNotifyModal();
  });

  if (notifyEnable) {
    on(notifyEnable, 'click', async () => {
      notifyEnable.disabled = true;
      notifyModalStatus.textContent = '';
      try {
        await requestPushPermission();
        notifyInput.checked = true;
        markPrompted();
        notifyModal.hidden = true;
        document.body.classList.remove('modal-open');
        showToast('เปิดแจ้งเตือนแล้ว · ระบบจะแจ้งเมื่อถึงคิว');
      } catch (error) {
        notifyModalStatus.textContent = error.message;
      } finally {
        notifyEnable.disabled = false;
      }
    });
  }

  on(form, 'submit', async (event) => {
    event.preventDefault();
    if (roomData.room.status !== 'open') {
      showToast('ห้องนี้ปิดรับคิวแล้ว', 'error');
      return;
    }

    const name = nameInput.value.trim();
    const year = form.querySelector('input[name="year"]:checked')?.value;
    let valid = true;

    if (!name) {
      nameError.textContent = 'ใส่ชื่อที่ใช้เรียกคิวก่อนจอง';
      nameError.hidden = false;
      nameInput.setAttribute('aria-invalid', 'true');
      valid = false;
    }
    if (!year) {
      yearError.textContent = 'เลือกชั้นปีของคุณ';
      yearError.hidden = false;
      valid = false;
    }
    if (!valid) {
      (name ? document.querySelector('input[name="year"]') : nameInput)?.focus();
      return;
    }

    statusLine.textContent = '';
    statusLine.classList.remove('form-status--error');

    let wantsPush = false;
    if (notifyInput.checked && !notifyInput.disabled) {
      try {
        wantsPush = await requestPushPermission();
      } catch (error) {
        sessionStorage.setItem('pb.notice', error.message);
      }
    }

    const result = await withBusy(submit, () =>
      api(`/api/rooms/${code}/entries`, {
        method: 'POST',
        body: { name, year }
      })
    );
    if (!result) return;

    saveTicket(result.ticket, result.token, result.ticket.room, result.ticketUrl);

    if (wantsPush) {
      try {
        await ensurePush(result.ticket.entry.id, result.token);
      } catch (error) {
        sessionStorage.setItem('pb.notice', error.message);
      }
    }

    showToast(`จองคิวแล้ว · คิว ${pad(result.ticket.entry.number)}`);
    navigate(`/t/${result.ticket.entry.id}?t=${encodeURIComponent(result.token)}`);
  });
}

/* --------------------------------------------------------------------------
   Ticket
   -------------------------------------------------------------------------- */

function stepperMarkup(status) {
  const steps = ['จองคิว', 'ถึงคิว', 'แจ้งบูธ', 'ถ่ายรูป'];
  let active = 0;
  let done = false;
  if (status === 'called') active = 1;
  else if (status === 'coming') active = 2;
  else if (status === 'serving') active = 3;
  else if (status === 'done') {
    active = 3;
    done = true;
  } else if (status === 'skipped' || status === 'cancelled') {
    active = -1;
  }

  return `
    <div class="stepper" aria-label="สถานะคิว">
      ${steps
        .map((label, index) => {
          const isDone = done || (active > index && active !== -1);
          const isActive = !done && active === index;
          return `<div class="stepper__item ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}">
            <span>${label}</span>
          </div>`;
        })
        .join('')}
    </div>`;
}

function ticketStatusMarkup(data) {
  const entry = data.entry;
  const room = data.room;
  const ahead = Number(entry.ahead || 0);
  const eta = Number(entry.etaMinutes || 0);

  if (entry.status === 'waiting') {
    return `
      <div class="ticket__status">
        <h2>${ahead === 0 ? 'คุณคือคิวถัดไป' : `อีก ${ahead} คิวถึงคุณ`}</h2>
        <p>
          ${
            ahead === 0
              ? 'เตรียมตัวได้เลย เจ้าหน้าที่จะเรียกคิวคุณเป็นคนถัดไป'
              : `รอประมาณ ${eta} นาที ระบบจะแจ้งเตือนอีกครั้งเมื่อใกล้ถึงคิว`
          }
        </p>
        <div class="ticket__actions">
          <button class="btn btn--secondary btn--small" type="button" data-action="copy-ticket">
            ${icon('link')} คัดลอกลิงก์คิว
          </button>
          <button class="btn btn--ghost btn--small" type="button" data-action="cancel-ticket">
            ยกเลิกคิว
          </button>
        </div>
      </div>`;
  }

  if (entry.status === 'called') {
    return `
      <div class="ticket__status ticket__status--called">
        <h2>ถึงคิวคุณแล้ว!</h2>
        <p>
          กดยืนยันด้านล่าง แล้วไปที่บูธเพื่อแจ้งชื่อ <strong>${esc(entry.name)}</strong>
          ให้เจ้าหน้าที่รับคิว ระบบจะแจ้งเจ้าหน้าที่ว่าคุณกำลังไป
        </p>
        <div class="ticket__actions">
          <button class="btn btn--rose" type="button" data-action="coming">
            ${icon('check')} ยืนยัน · กำลังไปที่บูธ
          </button>
          <button class="btn btn--secondary btn--small" type="button" data-action="copy-ticket">
            ${icon('link')} คัดลอกลิงก์คิว
          </button>
          <button class="btn btn--ghost btn--small" type="button" data-action="cancel-ticket">
            ยกเลิกคิว
          </button>
        </div>
      </div>`;
  }

  if (entry.status === 'coming') {
    return `
      <div class="ticket__status">
        <h2>แจ้งแล้ว · กำลังรอที่บูธ</h2>
        <p>
          เจ้าหน้าที่เห็นสถานะของคุณแล้ว กรุณาแจ้งชื่อ <strong>${esc(entry.name)}</strong>
          ที่บูธ เพื่อให้เจ้าหน้าที่กดยืนยันรับคิว
        </p>
        <div class="ticket__actions">
          <button class="btn btn--secondary btn--small" type="button" data-action="copy-ticket">
            ${icon('link')} คัดลอกลิงก์คิว
          </button>
        </div>
      </div>`;
  }

  if (entry.status === 'serving') {
    return `
      <div class="ticket__status">
        <h2>เข้าบูธถ่ายรูปได้เลย</h2>
        <p>เจ้าหน้าที่รับคิวของคุณแล้ว แชะ ๆ ให้เต็มที่ แล้วเก็บโมเมนต์นี้ไว้ให้ดีนะ</p>
        <div class="ticket__actions">
          <button class="btn btn--secondary btn--small" type="button" data-action="copy-ticket">
            ${icon('link')} คัดลอกลิงก์คิว
          </button>
        </div>
      </div>`;
  }

  if (entry.status === 'done') {
    return `
      <div class="ticket__status">
        <h2>แชะ! ถ่ายรูปเสร็จแล้ว</h2>
        <p>ขอบคุณที่มาเก็บโมเมนต์กับเรา หวังว่ารูปจะออกมาถูกใจนะ</p>
        <div class="ticket__actions">
          ${
            room.status === 'open'
              ? `<a class="btn btn--primary btn--small" href="/r/${esc(room.code)}" data-link>${icon('camera')} จองคิวอีกครั้ง</a>`
              : ''
          }
          <a class="btn btn--secondary btn--small" href="/" data-link>กลับหน้าแรก</a>
        </div>
      </div>`;
  }

  if (entry.status === 'skipped') {
    return `
      <div class="ticket__status">
        <h2>คิวนี้ถูกข้าม</h2>
        <p>หากคุณยังอยู่ที่งาน กรุณาสอบถามเจ้าหน้าที่ที่บูธเพื่อขอรับคิวใหม่</p>
        <div class="ticket__actions">
          <a class="btn btn--primary btn--small" href="/r/${esc(room.code)}" data-link>จองคิวใหม่</a>
        </div>
      </div>`;
  }

  return `
    <div class="ticket__status">
      <h2>ยกเลิกคิวแล้ว</h2>
      <p>หากเปลี่ยนใจ สามารถสแกน QR ที่บูธเพื่อจองคิวใหม่ได้เลย</p>
      <div class="ticket__actions">
        <a class="btn btn--primary btn--small" href="/r/${esc(room.code)}" data-link>จองคิวใหม่</a>
      </div>
    </div>`;
}

function ticketStubMarkup(data) {
  const entry = data.entry;
  if (entry.status === 'waiting') {
    const ahead = Number(entry.ahead || 0);
    return `
      <span class="ticket__eta-label">${ahead === 0 ? 'ลำดับถัดไป' : 'รออีกประมาณ'}</span>
      <div class="ticket__eta-value">${ahead === 0 ? 'คิวถัดไป' : `${entry.etaMinutes}<small>นาที</small>`}</div>
      <div class="ticket__stub-note">อีก ${ahead} คิว · เวลารอเป็นค่าประมาณ</div>`;
  }
  if (entry.status === 'called') {
    return `
      <span class="ticket__eta-label">สถานะ</span>
      <div class="ticket__eta-value">ถึงคิว<small>กรุณาไปที่บูธ</small></div>
      <div class="ticket__stub-note">กดยืนยันในหน้าเว็บก่อนแจ้งชื่อที่บูธ</div>`;
  }
  if (entry.status === 'coming') {
    return `
      <span class="ticket__eta-label">สถานะ</span>
      <div class="ticket__eta-value">กำลังไป<small>รอเจ้าหน้าที่</small></div>
      <div class="ticket__stub-note">แจ้งชื่อที่บูธเพื่อให้เจ้าหน้าที่รับคิว</div>`;
  }
  if (entry.status === 'serving') {
    return `
      <span class="ticket__eta-label">สถานะ</span>
      <div class="ticket__eta-value">กำลังถ่าย<small>อยู่ในบูธ</small></div>
      <div class="ticket__stub-note">ใช้เวลาไม่นาน ขอให้สนุกนะ</div>`;
  }
  if (entry.status === 'done') {
    return `
      <span class="ticket__eta-label">เสร็จสิ้นเมื่อ</span>
      <div class="ticket__eta-value">${esc(fmtTime(entry.doneAt))}<small>ขอบคุณที่มาแชะ</small></div>
      <div class="ticket__stub-note">เก็บโมเมนต์นี้ไว้ให้ดีนะ</div>`;
  }
  return `
    <span class="ticket__eta-label">สถานะ</span>
    <div class="ticket__eta-value">ปิด<small>ไม่ใช้งานแล้ว</small></div>
    <div class="ticket__stub-note">จองคิวใหม่ได้ที่บูธ</div>`;
}

function ticketDriveMarkup(data) {
  const entry = data.entry;
  if (!['coming', 'serving', 'done'].includes(entry.status) || !CONFIG.photoDriveUrl) return '';
  const copy =
    entry.status === 'done'
      ? 'รูปภาพจะอยู่ในโฟลเดอร์นี้ — สแกนเพื่อเปิด Google Drive'
      : 'สแกน QR นี้ที่บูธเพื่อเปิดโฟลเดอร์รับรูปภาพ';
  return `
    <section class="drive-strip">
      <div class="drive-strip__copy">
        <span class="drive-strip__eyebrow">PHOTO DELIVERY</span>
        <h2>รับรูปภาพของคุณ</h2>
        <p>${esc(copy)}</p>
        <a class="btn btn--secondary btn--small" href="${esc(CONFIG.photoDriveUrl)}" target="_blank" rel="noopener">
          ${icon('external')} เปิด Google Drive
        </a>
      </div>
      <a class="drive-strip__qr" href="${esc(CONFIG.photoDriveUrl)}" target="_blank" rel="noopener" aria-label="เปิดโฟลเดอร์รูปภาพบน Google Drive">
        <img src="/api/photo-drive/qr.png?size=420" alt="QR Code เปิดโฟลเดอร์รูปภาพ Google Drive" />
      </a>
    </section>`;
}

function ticketMarkup(data) {
  const entry = data.entry;
  const room = data.room;
  return `
    <article class="ticket">
      <header class="ticket__band">
        <div class="ticket__band-row">
          <div>
            <div class="ticket__brand">FLASHÉ</div>
            <div class="ticket__room">${esc(room.name)}</div>
          </div>
          ${statusPill(entry.status)}
        </div>
      </header>
      <div class="ticket__body">
        <div class="ticket__main">
          <span class="ticket__label">คิวของคุณ</span>
          <div class="ticket__number-line">
            <span class="ticket__number">${pad(entry.number)}</span>
            <span class="ticket__number-sub">คิวที่</span>
          </div>
          <div class="ticket__person">
            <div>
              <strong>${esc(entry.name)}</strong>
              <span>${esc(entry.yearLabel)} · จองเมื่อ ${esc(fmtTime(entry.joinedAt))}</span>
            </div>
            <span class="room-code">${esc(room.code)}</span>
          </div>
          ${ticketStatusMarkup(data)}
          ${stepperMarkup(entry.status)}
        </div>
        <aside class="ticket__stub">
          ${ticketStubMarkup(data)}
        </aside>
      </div>
      ${ticketDriveMarkup(data)}
      <footer class="ticket__foot">
        <span>อัปเดตล่าสุด ${esc(fmtTime(new Date().toISOString()))} · ${esc(room.name)}</span>
        <div class="ticket__foot-actions">
          <button class="btn btn--ghost" type="button" data-action="refresh-ticket">${icon('refresh')} รีเฟรช</button>
        </div>
      </footer>
    </article>`;
}

function notifyCardMarkup(state) {
  if (!state.supported) {
    return `
      <div class="notify-card">
        <span class="notify-card__icon">${icon('bell')}</span>
        <div class="notify-card__body">
          <strong>ยังเปิดแจ้งเตือนไม่ได้</strong>
          <p>${esc(state.message)}</p>
        </div>
      </div>`;
  }

  if (state.permission === 'denied') {
    return `
      <div class="notify-card">
        <span class="notify-card__icon">${icon('bell')}</span>
        <div class="notify-card__body">
          <strong>การแจ้งเตือนถูกปิดอยู่</strong>
          <p>เปิดการแจ้งเตือนสำหรับเว็บนี้ในการตั้งค่าเบราว์เซอร์ แล้วกลับมาเปิดหน้านี้ใหม่</p>
        </div>
      </div>`;
  }

  if (state.subscribed) {
    return `
      <div class="notify-card notify-card--on">
        <span class="notify-card__icon">${icon('check')}</span>
        <div class="notify-card__body">
          <strong>เปิดแจ้งเตือนอยู่</strong>
          <p>ระบบจะเด้งแจ้งเตือนเมื่อถึงคิว แม้คุณไม่ได้เปิดหน้านี้ค้างไว้</p>
          ${state.iosHint ? '<p>บน iPhone ต้องเพิ่มเว็บนี้ไปที่หน้าจอโฮมก่อน</p>' : ''}
        </div>
      </div>`;
  }

  return `
    <div class="notify-card">
      <span class="notify-card__icon">${icon('bell')}</span>
      <div class="notify-card__body">
        <strong>เปิดแจ้งเตือนเมื่อถึงคิว</strong>
        <p>${state.iosHint ? 'บน iPhone ให้กดแชร์ → เพิ่มไปที่หน้าจอโฮมก่อน แล้วจึงเปิดแจ้งเตือน' : 'อนุญาตการแจ้งเตือนเพื่อรับข้อความแม้ปิดหน้าเว็บไว้'}</p>
        <button class="btn btn--primary btn--small" type="button" data-action="enable-push">
          ${icon('bell')} เปิดแจ้งเตือน
        </button>
      </div>
    </div>`;
}

async function getNotifyState() {
  if (PREVIEW) {
    return { supported: false, message: 'โหมดตัวอย่างสำหรับตรวจหน้าจอ' };
  }
  if (CONFIG.pushReady === false) {
    return {
      supported: false,
      message: 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า VAPID สำหรับการแจ้งเตือน'
    };
  }
  if (!canPush()) {
    return {
      supported: false,
      message: isIosBrowser()
        ? 'บน iPhone/iPad ให้กดแชร์ → เพิ่มไปที่หน้าจอโฮมก่อน แล้วเปิดแจ้งเตือนจากแอปที่เพิ่มไว้'
        : window.isSecureContext
          ? 'เบราว์เซอร์นี้ไม่รองรับ Web Push'
          : 'ต้องเปิดเว็บผ่าน HTTPS ก่อน จึงจะใช้การแจ้งเตือนได้'
    };
  }
  if (Notification.permission === 'denied') {
    return { supported: true, permission: 'denied', subscribed: false };
  }
  const registration = await registerServiceWorker();
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  return {
    supported: true,
    permission: Notification.permission,
    subscribed: Boolean(subscription),
    iosHint: isIosBrowser()
  };
}

function renderTicketShell(data) {
  return `
    <div class="shell shell--narrow">
      <section class="ticket-page">
        <header class="ticket-page__head">
          <div>
            <span class="eyebrow">YOUR QUEUE</span>
            <h1>คิวของคุณ</h1>
          </div>
          <span class="room-code">${esc(data.room.code)}</span>
        </header>
        <div id="ticket-live">${ticketMarkup(data)}</div>
        <div class="ticket-side">
          <div id="notify-slot"></div>
          <div class="ticket-help">
            <h2>ต้องการความช่วยเหลือ?</h2>
            <p>หากเลยคิวหรือมีปัญหาในการรับคิว กรุณาแจ้งเจ้าหน้าที่ที่บูธโดยตรง ระบบนี้ใช้ชื่อที่คุณกรอกเพื่อเรียกคิวเท่านั้น</p>
          </div>
        </div>
      </section>
    </div>`;
}

async function renderTicket(route, seq) {
  const params = new URLSearchParams(location.search);
  const saved = getTicketById(route.id);
  const token = params.get('t') || saved?.token || '';
  if (!token) {
    renderError('ลิงก์คิวนี้ไม่ครบถ้วน กรุณาเปิดลิงก์จากหน้าที่บันทึกไว้ หรือสแกน QR ใหม่', {
      href: '/',
      label: 'กลับหน้าแรก'
    });
    return;
  }

  let data = await api(`/api/entries/${route.id}?token=${encodeURIComponent(token)}`);
  if (seq !== routeSeq) return;

  if (!saved || saved.token !== token) {
    saveTicket(
      { entry: data.entry, room: data.room },
      token,
      data.room,
      data.ticketUrl || `${location.origin}/t/${route.id}?t=${encodeURIComponent(token)}`
    );
  }

  appEl.innerHTML = renderTicketShell(data);
  let ticketData = data;
  let lastStatus = data.entry.status;

  const notifySlot = document.getElementById('notify-slot');
  const updateNotify = async () => {
    if (!notifySlot) return;
    try {
      const state = await getNotifyState();
      notifySlot.innerHTML = notifyCardMarkup(state);
    } catch {
      notifySlot.innerHTML = notifyCardMarkup({
        supported: false,
        message: 'ตรวจสอบสถานะการแจ้งเตือนไม่สำเร็จ'
      });
    }
  };

  const paint = (next) => {
    if (!next?.entry) return;
    const oldStatus = lastStatus;
    ticketData = next;
    lastStatus = next.entry.status;
    document.getElementById('ticket-live').innerHTML = ticketMarkup(next);

    if (oldStatus !== next.entry.status) {
      if (next.entry.status === 'called') {
        showToast('ถึงคิวคุณแล้ว! กรุณายืนยันและไปที่บูธ');
        playChime('call');
        navigator.vibrate?.([120, 60, 120]);
      } else if (next.entry.status === 'serving') {
        showToast('เจ้าหน้าที่รับคิวแล้ว · เข้าบูธได้เลย');
        playChime('call');
        navigator.vibrate?.(120);
      } else if (next.entry.status === 'done') {
        showToast('ถ่ายรูปเสร็จแล้ว · ขอบคุณที่มาแชะ');
      }
    }
  };

  updateNotify();

  if (!PREVIEW && canPush() && Notification.permission === 'granted') {
    ensurePush(data.entry.id, token)
      .then(updateNotify)
      .catch(() => updateNotify());
  }

  const sessionNotice = sessionStorage.getItem('pb.notice');
  if (sessionNotice) {
    sessionStorage.removeItem('pb.notice');
    showToast(sessionNotice, 'error');
  }

  if (!PREVIEW) {
    if (CONFIG.realtime === 'poll') {
      startPolling(async () => {
        const next = await api(`/api/entries/${route.id}?token=${encodeURIComponent(token)}`);
        if (seq === routeSeq) paint(next);
      }, CONFIG.pollGuestMs || 5000);
    } else {
      openStream(`/api/entries/${route.id}/stream?token=${encodeURIComponent(token)}`, {
        onState: (next) => {
          if (seq === routeSeq) paint(next);
        }
      });
    }
  }

  const refreshTicket = async () => {
    try {
      const next = await api(`/api/entries/${route.id}?token=${encodeURIComponent(token)}`);
      paint(next);
    } catch (error) {
      showToast(error.message, 'error');
    }
  };

  on(appEl, 'click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;

    if (action === 'copy-ticket') {
      const url = `${location.origin}/t/${route.id}?t=${encodeURIComponent(token)}`;
      await copyText(url, 'คัดลอกลิงก์คิวแล้ว');
      return;
    }

    if (action === 'refresh-ticket') {
      await withBusy(button, refreshTicket);
      return;
    }

    if (action === 'coming') {
      await withBusy(button, async () => {
        const next = await api(`/api/entries/${route.id}/coming`, {
          method: 'POST',
          entryToken: token,
          body: {}
        });
        paint(next);
        showToast('แจ้งเจ้าหน้าที่แล้ว · กรุณาแจ้งชื่อที่บูธ');
        playChime('soft');
      });
      return;
    }

    if (action === 'cancel-ticket') {
      if (!window.confirm('ยกเลิกคิวนี้ใช่ไหม? หากเปลี่ยนใจต้องจองใหม่')) return;
      await withBusy(button, async () => {
        await api(`/api/entries/${route.id}/cancel`, {
          method: 'POST',
          entryToken: token,
          body: {}
        });
        await refreshTicket();
        showToast('ยกเลิกคิวแล้ว');
      });
      return;
    }

    if (action === 'enable-push') {
      await withBusy(button, async () => {
        await requestPushPermission();
        await ensurePush(ticketData.entry.id, token);
        await updateNotify();
        showToast('เปิดแจ้งเตือนแล้ว');
      });
    }
  });
}

/* --------------------------------------------------------------------------
   Printable poster
   -------------------------------------------------------------------------- */

async function renderPoster(route, seq) {
  const code = route.code;
  const data = await api(`/api/rooms/${code}`);
  if (seq !== routeSeq) return;

  document.body.classList.add('poster-mode');
  addCleanup(() => document.body.classList.remove('poster-mode'));
  document.title = `โปสเตอร์ QR · ${data.room.name}`;

  const hostHome = getHostKey(code) ? `/host/r/${code}` : '/';
  appEl.innerHTML = `
    <div class="poster-toolbar">
      <a class="poster-toolbar__back" href="${esc(hostHome)}" ${hostHome.startsWith('/host') ? 'data-link' : 'data-link'}>
        ${icon('arrowLeft')} กลับ
      </a>
      <div class="poster-toolbar__actions">
        <a class="btn btn--secondary btn--small" href="/api/rooms/${esc(code)}/qr.png?size=900" download="flashé-${esc(code)}-qr.png">
          ${icon('copy')} ดาวน์โหลด QR
        </a>
        <button class="btn btn--primary btn--small" type="button" id="print-poster">
          ${icon('print')} พิมพ์โปสเตอร์
        </button>
      </div>
    </div>

    ${
      data.room.status !== 'open'
        ? '<div class="shell shell--narrow"><div class="notice notice--rose" style="margin-bottom: 16px">ห้องนี้ปิดรับคิวชั่วคราวอยู่ — เปิดรับคิวก่อนให้ผู้ร่วมงานสแกน</div></div>'
        : ''
    }

    <div class="poster-stage">
      <article class="poster-sheet" aria-label="โปสเตอร์ QR สำหรับจองคิว ${esc(data.room.name)}">
        <div class="poster-sheet__inner">
          <span class="poster-corner poster-corner--tl" aria-hidden="true"></span>
          <span class="poster-corner poster-corner--tr" aria-hidden="true"></span>
          <span class="poster-corner poster-corner--bl" aria-hidden="true"></span>
          <span class="poster-corner poster-corner--br" aria-hidden="true"></span>

          <p class="poster-kicker">You are invited</p>
          <p class="poster-event">งานรับปริญญา · สาขาวิทยาศาสตร์ศึกษา มข.</p>
          <h1 class="poster-title">Photo<span>booth</span></h1>
          <p class="poster-thai">ขอเชิญร่วมแชะภาพ</p>

          <div class="poster-ornament" aria-hidden="true">${icon('spark')}</div>

          <p class="poster-room">
            ห้องคิว
            <strong>${esc(data.room.name)}</strong>
          </p>

          <p class="poster-code">
            รหัสห้อง
            <strong>${esc(code)}</strong>
          </p>

          <div class="poster-qr-wrap">
            <img
              src="/api/rooms/${esc(code)}/qr.png?size=900"
              alt="QR Code สำหรับเข้าสู่ระบบจองคิว"
              width="900"
              height="900"
            />
          </div>
          <p class="poster-scan">
            สแกน แล้วกรอกรหัสห้อง
            <small>SCAN, THEN ENTER THE ROOM CODE</small>
          </p>

          <div class="poster-steps">
            <div class="poster-step"><strong>01</strong>สแกน QR</div>
            <div class="poster-step"><strong>02</strong>กรอกรหัสห้อง</div>
            <div class="poster-step"><strong>03</strong>กรอกชื่อ + ชั้นปี</div>
          </div>

          <p class="poster-foot"><strong>FLASHÉ</strong> · PHOTOBOOTH · วิทย์ศึกษา มข.</p>
        </div>
      </article>
    </div>`;

  const printButton = document.getElementById('print-poster');
  on(printButton, 'click', () => window.print());
}

/* --------------------------------------------------------------------------
   Not found + boot
   -------------------------------------------------------------------------- */

function renderNotFound() {
  appEl.innerHTML = `
    <div class="shell">
      <section class="notfound">
        <div>
          <span class="eyebrow">FLASHÉ PHOTOBOOTH</span>
          <h1>ไม่พบหน้านี้</h1>
          <p>ลิงก์อาจพิมพ์ผิด หรือห้องคิวนี้ถูกปิดไปแล้ว</p>
          <a class="btn btn--primary" href="/" data-link>กลับหน้าแรก</a>
        </div>
      </section>
    </div>`;
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-link]');
  if (!link) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target === '_blank') return;
  const url = new URL(link.href, location.origin);
  if (url.origin !== location.origin) return;
  event.preventDefault();
  if (url.hash && url.pathname === location.pathname) {
    document.querySelector(url.hash)?.scrollIntoView({ behavior: 'smooth' });
    return;
  }
  navigate(`${url.pathname}${url.search}${url.hash}`);
});

window.addEventListener('popstate', render);
if (!PREVIEW) window.addEventListener('load', registerServiceWorker);
render();
