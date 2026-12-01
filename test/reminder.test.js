'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../fables-core/fables.js');

const now = new Date(Date.UTC(2026, 10, 12, 23, 5, 9));
const ics = F.reminderIcs({ id: 'examplefables', name: 'ExampleFables', url: 'https://example.org/ex/', description: 'Which number breaks the pattern?', startDate: '2026-11-13', now });
const lines = ics.split('\r\n');

test('the calendar reminder is a daily event at 8:00 local time, linking to the game', () => {
  for (const l of ['DTSTART:20261113T080000', 'DTEND:20261113T081000', 'RRULE:FREQ=DAILY', 'DTSTAMP:20261112T230509Z', 'URL:https://example.org/ex/', "SUMMARY:Today's ExampleFables puzzle"]) {
    assert.ok(lines.includes(l), l);
  }
});

test('the calendar file uses CRLF, balanced blocks, folded lines and escaped text', () => {
  assert.ok(ics.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(ics));
  for (const block of ['VCALENDAR', 'VEVENT', 'VALARM']) {
    assert.equal(lines.filter((l) => l === `BEGIN:${block}`).length, 1);
    assert.equal(lines.filter((l) => l === `END:${block}`).length, 1);
  }
  for (const line of lines) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  const url = `https://example.org/${'a'.repeat(120)}/`;
  const long = F.reminderIcs({ id: 'x', name: 'X', url, description: 'One, two; three', startDate: '2026-11-13', now });
  assert.ok(long.replace(/\r\n /g, '').includes(`URL:${url}`));
  assert.ok(long.replace(/\r\n /g, '').includes('One\\, two\\; three'));
  const noon = F.reminderIcs({ id: 'x', name: 'X', url, startDate: '2026-11-13', time: '12:30', now });
  assert.ok(noon.includes('DTSTART:20261113T123000') && noon.includes('DTEND:20261113T124000'));
});
