import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = process.cwd();
const shots = path.join(root, 'shots');
const base = process.env.BASE_URL || 'http://localhost:3000';
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync(shots, { recursive: true });

async function api(pathname, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (options.hostKey) headers['X-Host-Key'] = options.hostKey;
  if (options.entryToken) headers['X-Entry-Token'] = options.entryToken;
  const response = await fetch(`${base}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error || 'request failed'}`);
  return data;
}

const demo = { base };
let demoRoom;
try {
  demoRoom = await api('/api/rooms', {
    method: 'POST',
    body: { name: 'บูธรับปริญญา วิทย์ศึกษา', pin: '2468' }
  });
} catch (error) {
  console.error(`Cannot reach ${base}. Start the server with "npm start" first.`);
  console.error(error.message);
  process.exit(1);
}

const demoPeople = [
  ['มีน', 'grad'],
  ['เจได', 'y4'],
  ['เฟิร์น', 'alumni'],
  ['ปอ', 'y2'],
  ['ข้าวหอม', 'teacher']
];
const demoTickets = [];
for (const [name, year] of demoPeople) {
  demoTickets.push(
    await api(`/api/rooms/${demoRoom.room.code}/entries`, {
      method: 'POST',
      body: { name, year }
    })
  );
}
await api(`/api/host/rooms/${demoRoom.room.code}/call-next`, {
  method: 'POST',
  hostKey: demoRoom.hostKey,
  body: {}
});
await api(`/api/entries/${demoTickets[0].ticket.entry.id}/coming`, {
  method: 'POST',
  entryToken: demoTickets[0].token,
  body: {}
});
await api(`/api/host/rooms/${demoRoom.room.code}/entries/${demoTickets[0].ticket.entry.id}/arrive`, {
  method: 'POST',
  hostKey: demoRoom.hostKey,
  body: {}
});

demo.code = demoRoom.room.code;
demo.hostKey = demoRoom.hostKey;
demo.hostUrl = `${base}/host/r/${demo.code}?key=${encodeURIComponent(demo.hostKey)}`;
demo.joinUrl = `${base}/r/${demo.code}`;
demo.posterUrl = `${base}/poster/${demo.code}`;
demo.tickets = demoTickets.map((ticket) => ({
  number: ticket.ticket.entry.number,
  name: ticket.ticket.entry.name,
  url: ticket.ticketUrl
}));

const calledRoom = await api('/api/rooms', {
  method: 'POST',
  body: { name: 'ห้องทดสอบเรียกคิว', pin: '1357' }
});
const calledEntry = await api(`/api/rooms/${calledRoom.room.code}/entries`, {
  method: 'POST',
  body: { name: 'คะน้า', year: 'grad' }
});
await api(`/api/rooms/${calledRoom.room.code}/entries`, {
  method: 'POST',
  body: { name: 'ภู', year: 'y2' }
});
await api(`/api/host/rooms/${calledRoom.room.code}/call-next`, {
  method: 'POST',
  hostKey: calledRoom.hostKey,
  body: {}
});

try {
  const manifest = await fetch(`${demo.base}/manifest.webmanifest`).then((response) => response.json());
  console.log('pwa-start-url', manifest.start_url);
  if (manifest.start_url !== '/join') {
    console.error('pwa-start-url is not /join');
    process.exitCode = 1;
  }
} catch (error) {
  console.error('pwa manifest check failed:', error.message);
  process.exitCode = 1;
}

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  userDataDir: path.join(root, '.puppeteer-profile'),
  args: [
    '--no-sandbox',
    '--disable-gpu',
    '--disable-crash-reporter',
    '--disable-breakpad',
    '--disable-background-networking',
    '--hide-scrollbars',
    '--font-render-hinting=none'
  ]
});

const problems = [];

async function inspect(page, label) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerHeight: window.innerHeight,
    scrollHeight: document.documentElement.scrollHeight,
    title: document.title
  }));
  if (metrics.scrollWidth > metrics.innerWidth + 1) {
    problems.push(`${label}: horizontal overflow ${metrics.scrollWidth} > ${metrics.innerWidth}`);
  }
  console.log(label, JSON.stringify(metrics));
  return metrics;
}

async function view(label, url, width, height, options = {}) {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

  await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((resolve) => setTimeout(resolve, 900));
  if (options.dismissModal !== false) {
    await page.evaluate(() => {
      const notify = document.getElementById('notify-modal');
      if (notify && !notify.hidden) {
        notify.querySelector('[data-action="notify-close"]')?.click();
      }
      const intro = document.getElementById('join-intro-modal');
      if (intro && !intro.hidden) {
        intro.querySelector('[data-intro-close]')?.click();
      }
    });
  }
  await inspect(page, label);
  await page.screenshot({
    path: path.join(shots, `${label}.png`),
    fullPage: Boolean(options.fullPage)
  });
  if (consoleErrors.length) {
    problems.push(`${label}: console errors -> ${consoleErrors.join(' | ')}`);
  }
  return page;
}

try {
  const homeUrl = `${demo.base}/`;
  await view('ui-home-1440', homeUrl, 1440, 1000);
  await view('ui-home-1024', homeUrl, 1024, 900);
  await view('ui-home-768', homeUrl, 768, 1024);
  await view('ui-home-390', homeUrl, 390, 844);
  await view('ui-home-390-full', homeUrl, 390, 844, { fullPage: true });
  await view('ui-home-320', homeUrl, 320, 700);

  const swPage = await browser.newPage();
  await swPage.goto(homeUrl, { waitUntil: 'networkidle0' });
  const swState = await swPage.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported';
    try {
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000))
      ]);
      return registration.active?.state || 'no-active-worker';
    } catch (error) {
      return `error: ${error.message}`;
    }
  });
  console.log('service-worker', swState);
  if (swState !== 'activated') problems.push(`service-worker: ${swState}`);
  await swPage.close();

  const gatePage = await browser.newPage();
  gatePage.setDefaultTimeout(20000);
  await gatePage.goto(`${demo.base}/join?preview=1`, { waitUntil: 'networkidle0' });
  await gatePage.evaluate(() => {
    const intro = document.getElementById('join-intro-modal');
    if (intro && !intro.hidden) {
      intro.querySelector('[data-intro-close]')?.click();
    }
  });
  await gatePage.type('#room-code-input', demo.code);
  await gatePage.click('#room-code-form button[type="submit"]');
  await gatePage.waitForFunction(() => location.pathname.startsWith('/r/'), {
    timeout: 20000
  });
  const gatePath = await gatePage.evaluate(() => location.pathname);
  console.log('browser-join-gate', gatePath);
  if (gatePath !== `/r/${demo.code}`) problems.push('browser-join-gate: wrong room path');
  await gatePage.close();

  const createPage = await browser.newPage();
  createPage.setDefaultTimeout(20000);
  await createPage.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  const createErrors = [];
  createPage.on('pageerror', (error) => createErrors.push(error.message));
  createPage.on('console', (message) => {
    if (message.type() === 'error') createErrors.push(message.text());
  });
  await createPage.goto(`${demo.base}/host`, { waitUntil: 'networkidle0' });
  await createPage.type('#room-name', 'ห้องสร้างจากหน้าเว็บ');
  await createPage.click('#create-room-form button[type="submit"]');
  await createPage.waitForSelector('#pin-setup-modal:not([hidden])');
  await createPage.screenshot({ path: path.join(shots, 'ui-host-pin-setup-1280.png') });
  await createPage.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await new Promise((resolve) => setTimeout(resolve, 350));
  await createPage.screenshot({ path: path.join(shots, 'ui-host-pin-setup-390.png') });
  await createPage.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  for (const digit of ['8', '6', '4', '2']) {
    await createPage.click(`[data-pin="${digit}"]`);
  }
  await createPage.click('#pin-setup-next');
  for (const digit of ['8', '6', '4', '2']) {
    await createPage.click(`[data-pin="${digit}"]`);
  }
  await createPage.click('#pin-setup-next');
  await createPage.waitForFunction(() => location.pathname.startsWith('/host/r/'), {
    timeout: 20000
  });
  await createPage.waitForSelector('#host-current');
  const createdPath = await createPage.evaluate(() => location.pathname);
  console.log('browser-create-room', createdPath);
  if (!/^\/host\/r\/[A-Z0-9]{5}$/.test(createdPath)) {
    problems.push('browser-create-room: did not navigate to a room dashboard');
  }
  await createPage.screenshot({ path: path.join(shots, 'ui-host-created-1280.png') });
  if (createErrors.length) problems.push(`browser-create-room: ${createErrors.join(' | ')}`);

  const recoveryPage = await browser.newPage();
  recoveryPage.setDefaultTimeout(20000);
  await recoveryPage.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  const recoveryErrors = [];
  recoveryPage.on('pageerror', (error) => recoveryErrors.push(error.message));
  recoveryPage.on('console', (message) => {
    if (message.type() === 'error') recoveryErrors.push(message.text());
  });
  await recoveryPage.goto(`${demo.base}/host`, { waitUntil: 'networkidle0' });
  await recoveryPage.type('#recover-code', createdPath.split('/').pop());
  await recoveryPage.type('#recover-pin', '8642');
  await recoveryPage.click('#recover-form button[type="submit"]');
  await recoveryPage.waitForFunction(
    (expected) => location.pathname === expected,
    { timeout: 20000 },
    createdPath
  );
  await recoveryPage.waitForSelector('#host-current');
  console.log('browser-recover-room', createdPath);
  await recoveryPage.screenshot({ path: path.join(shots, 'ui-host-recovered-1280.png') });
  if (recoveryErrors.length) problems.push(`browser-recover-room: ${recoveryErrors.join(' | ')}`);
  await recoveryPage.close();

  await createPage.close();

  await view('ui-join-gate-390', `${demo.base}/join?preview=1`, 390, 844);
  await view('ui-join-gate-1440', `${demo.base}/join?preview=1`, 1440, 1000);
  await view('ui-join-intro-modal-390', `${demo.base}/join?preview=1`, 390, 844, {
    dismissModal: false
  });
  await view('ui-join-1440', `${demo.joinUrl}?preview=1`, 1440, 1000);
  await view('ui-join-390', `${demo.joinUrl}?preview=1`, 390, 844);
  await view('ui-join-390-full', `${demo.joinUrl}?preview=1`, 390, 844, { fullPage: true });
  await view('ui-join-320', `${demo.joinUrl}?preview=1`, 320, 700);
  await view('ui-join-notify-modal-390', `${demo.joinUrl}?preview=1`, 390, 844, {
    dismissModal: false
  });

  await view('ui-host-1440', `${demo.hostUrl}&preview=1`, 1440, 1100);
  await view('ui-host-768', `${demo.hostUrl}&preview=1`, 768, 1024);
  await view('ui-host-390', `${demo.hostUrl}&preview=1`, 390, 844);
  await view('ui-host-390-full', `${demo.hostUrl}&preview=1`, 390, 844, { fullPage: true });
  await view('ui-host-320', `${demo.hostUrl}&preview=1`, 320, 700);

  await view('ui-ticket-1440', `${demo.tickets[1].url}&preview=1`, 1440, 1100);
  await view('ui-ticket-768', `${demo.tickets[1].url}&preview=1`, 768, 1024);
  await view('ui-ticket-390', `${demo.tickets[1].url}&preview=1`, 390, 844);
  await view('ui-ticket-390-full', `${demo.tickets[1].url}&preview=1`, 390, 844, { fullPage: true });
  await view('ui-ticket-320', `${demo.tickets[1].url}&preview=1`, 320, 700);

  await view('ui-ticket-called-1440', `${calledEntry.ticketUrl}&preview=1`, 1440, 1100);
  await view('ui-ticket-called-390', `${calledEntry.ticketUrl}&preview=1`, 390, 844);
  await view('ui-ticket-called-390-full', `${calledEntry.ticketUrl}&preview=1`, 390, 844, { fullPage: true });

  await api(`/api/entries/${calledEntry.ticket.entry.id}/coming`, {
    method: 'POST',
    entryToken: calledEntry.token,
    body: {}
  });
  await view('ui-ticket-coming-390', `${calledEntry.ticketUrl}&preview=1`, 390, 844);
  await view('ui-ticket-coming-390-full', `${calledEntry.ticketUrl}&preview=1`, 390, 844, {
    fullPage: true
  });
  await view('ui-ticket-coming-320', `${calledEntry.ticketUrl}&preview=1`, 320, 700);

  await view('ui-poster-1200', `${demo.posterUrl}?preview=1`, 1200, 1400);

  const printPage = await browser.newPage();
  await printPage.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });
  await printPage.goto(`${demo.posterUrl}?preview=1`, { waitUntil: 'networkidle0' });
  await printPage.evaluate(() => document.fonts.ready);
  await printPage.emulateMediaType('print');
  await new Promise((resolve) => setTimeout(resolve, 600));
  const printMetrics = await printPage.evaluate(() => {
    const sheet = document.querySelector('.poster-sheet');
    return {
      clientHeight: sheet?.clientHeight,
      scrollHeight: sheet?.scrollHeight,
      clientWidth: sheet?.clientWidth,
      scrollWidth: sheet?.scrollWidth
    };
  });
  console.log('print-poster', JSON.stringify(printMetrics));
  if (printMetrics.scrollHeight > printMetrics.clientHeight + 2) {
    problems.push('print-poster: content is taller than the A4 sheet');
  }
  await printPage.screenshot({ path: path.join(shots, 'ui-poster-print.png'), fullPage: false });
  await printPage.close();

  // Host console interaction: call, receive, finish and move to the next queue.
  const hostPage = await browser.newPage();
  hostPage.setDefaultTimeout(20000);
  await hostPage.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 1 });
  const hostErrors = [];
  hostPage.on('pageerror', (error) => hostErrors.push(error.message));
  hostPage.on('console', (message) => {
    if (message.type() === 'error') hostErrors.push(message.text());
  });
  await hostPage.goto(
    `${demo.base}/host/r/${calledRoom.room.code}?key=${encodeURIComponent(calledRoom.hostKey)}`,
    { waitUntil: 'domcontentloaded' }
  );
  await hostPage.waitForSelector('#host-pin');
  await hostPage.screenshot({ path: path.join(shots, 'ui-host-pin-gate-1440.png') });
  await hostPage.type('#host-pin', '1357');
  await hostPage.click('#pin-form button[type="submit"]');
  await hostPage.waitForSelector('[data-action="arrive"]');
  await hostPage.click('[data-action="arrive"]');
  await hostPage.waitForSelector('[data-action="done"]');
  await hostPage.click('[data-action="done"]');
  await hostPage.waitForFunction(() => {
    const number = document.querySelector('.current-card__number');
    return number && number.textContent.trim() === '02';
  });
  const hostAfter = await hostPage.evaluate(() => ({
    current: document.querySelector('.current-card__number')?.textContent.trim(),
    status: document.querySelector('.current-card--live .status-pill')?.textContent.trim(),
    waiting: document.querySelector('#stat-waiting')?.textContent.trim()
  }));
  console.log('browser-host-flow', JSON.stringify(hostAfter));
  if (hostAfter.current !== '02') problems.push('browser-host-flow: next queue did not become current');
  await hostPage.screenshot({ path: path.join(shots, 'ui-host-after-done-1440.png') });
  if (hostErrors.length) problems.push(`browser-host-flow: ${hostErrors.join(' | ')}`);
  await hostPage.close();

  // Real browser flow: book a new queue without requesting notifications.
  const flow = await browser.newPage();
  flow.setDefaultTimeout(20000);
  await flow.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  const flowErrors = [];
  flow.on('pageerror', (error) => flowErrors.push(error.message));
  flow.on('console', (message) => {
    if (message.type() === 'error') flowErrors.push(message.text());
  });
  await flow.goto(`${demo.joinUrl}?preview=1`, { waitUntil: 'networkidle0' });
  await flow.evaluate(() => document.fonts.ready);
  await flow.evaluate(() => {
    const modal = document.getElementById('notify-modal');
    if (modal && !modal.hidden) {
      modal.querySelector('[data-action="notify-close"]')?.click();
    }
  });
  await flow.type('#guest-name', 'ทดสอบระบบ');
  await flow.click('.year-option:nth-child(5)');
  await flow.click('#notify');
  await flow.click('#join-submit');
  await flow.waitForFunction(() => location.pathname.startsWith('/t/'), { timeout: 20000 });
  await flow.waitForSelector('.ticket__number');
  const booked = await flow.evaluate(() => ({
    path: location.pathname,
    number: document.querySelector('.ticket__number')?.textContent?.trim(),
    name: document.querySelector('.ticket__person strong')?.textContent?.trim(),
    status: document.querySelector('.status-pill')?.textContent?.trim(),
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));
  console.log('browser-flow', JSON.stringify(booked));
  if (booked.name !== 'ทดสอบระบบ') problems.push('browser-flow: booked name not rendered');
  if (booked.scrollWidth > booked.innerWidth + 1) problems.push('browser-flow: horizontal overflow');
  await flow.screenshot({ path: path.join(shots, 'ui-booked-390.png'), fullPage: false });
  if (flowErrors.length) problems.push(`browser-flow: ${flowErrors.join(' | ')}`);

  const savedGate = await browser.newPage();
  savedGate.setDefaultTimeout(20000);
  await savedGate.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  await savedGate.goto(`${demo.base}/join?preview=1`, { waitUntil: 'networkidle0' });
  await savedGate.evaluate(() => {
    const intro = document.getElementById('join-intro-modal');
    if (intro && !intro.hidden) {
      intro.querySelector('[data-intro-close]')?.click();
    }
  });
  await savedGate.type('#room-code-input', demo.code);
  await savedGate.click('#room-code-form button[type="submit"]');
  await savedGate.waitForFunction(() => location.pathname.startsWith('/t/'), {
    timeout: 20000
  });
  await savedGate.waitForSelector('.ticket__person strong');
  const savedPath = await savedGate.evaluate(() => ({
    path: location.pathname,
    name: document.querySelector('.ticket__person strong')?.textContent?.trim()
  }));
  console.log('browser-saved-ticket', JSON.stringify(savedPath));
  if (savedPath.name !== 'ทดสอบระบบ') {
    problems.push('browser-saved-ticket: saved ticket was not reopened');
  }
  await savedGate.close();

  await flow.close();
} finally {
  await browser.close();
}

if (problems.length) {
  console.error('\nPROBLEMS:\n' + problems.map((problem) => `- ${problem}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('\nUI CHECK: OK');
}
