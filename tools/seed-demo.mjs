import fs from 'node:fs';

const base = process.env.BASE_URL || 'http://localhost:3000';

async function api(path, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (options.hostKey) headers['X-Host-Key'] = options.hostKey;
  if (options.entryToken) headers['X-Entry-Token'] = options.entryToken;
  const response = await fetch(`${base}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error || 'request failed'}`);
  return data;
}

const room = await api('/api/rooms', {
  method: 'POST',
  body: { name: 'บูธรับปริญญา วิทย์ศึกษา', pin: '2468' }
});

const people = [
  ['มีน', 'grad'],
  ['เจได', 'y4'],
  ['เฟิร์น', 'alumni'],
  ['ปอ', 'y2'],
  ['ข้าวหอม', 'teacher']
];

const tickets = [];
for (const [name, year] of people) {
  tickets.push(
    await api(`/api/rooms/${room.room.code}/entries`, {
      method: 'POST',
      body: { name, year }
    })
  );
}

await api(`/api/host/rooms/${room.room.code}/call-next`, {
  method: 'POST',
  hostKey: room.hostKey,
  body: {}
});
await api(`/api/entries/${tickets[0].ticket.entry.id}/coming`, {
  method: 'POST',
  entryToken: tickets[0].token,
  body: {}
});
await api(`/api/host/rooms/${room.room.code}/entries/${tickets[0].ticket.entry.id}/arrive`, {
  method: 'POST',
  hostKey: room.hostKey,
  body: {}
});

const output = {
  base,
  code: room.room.code,
  hostKey: room.hostKey,
  hostUrl: `${base}/host/r/${room.room.code}?key=${encodeURIComponent(room.hostKey)}`,
  joinUrl: room.joinUrl,
  posterUrl: `${base}/poster/${room.room.code}`,
  tickets: tickets.map((ticket) => ({
    number: ticket.ticket.entry.number,
    name: ticket.ticket.entry.name,
    status: ticket.ticket.entry.status,
    url: ticket.ticketUrl
  }))
};

const serialized = JSON.stringify(output, null, 2);
fs.writeFileSync(new URL('../demo.json', import.meta.url), serialized, 'utf8');
console.log(serialized);
