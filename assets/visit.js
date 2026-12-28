/* visit.js — open/closed indicator, computed in the shop's own timezone.
 * Hours come from the theme setting as lines like "Mon to Fri 09:00 - 17:30". */

const TZ = 'America/Edmonton';
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Parse "Mon to Fri 09:00 - 17:30" / "Sat 10:30 - 18:30" into day -> [open, close] minutes. */
export function parseHours(text) {
  const table = {};
  for (const raw of String(text).split('\n')) {
    const line = raw.trim().toLowerCase();
    if (!line) continue;
    const time = line.match(/(\d{1,2}):(\d{2})\s*[-to]+\s*(\d{1,2}):(\d{2})/);
    if (!time) continue;
    const open = Number(time[1]) * 60 + Number(time[2]);
    const close = Number(time[3]) * 60 + Number(time[4]);
    const names = line.slice(0, time.index).match(/mon|tue|wed|thu|fri|sat|sun/g) || [];
    if (!names.length) continue;
    if (names.length === 2 && /\bto\b|-/.test(line.slice(0, time.index))) {
      let i = DAYS.indexOf(names[0]);
      const end = DAYS.indexOf(names[1]);
      for (let n = 0; n < 7; n += 1) {           // walk forward, wrapping the week
        table[DAYS[i]] = [open, close];
        if (i === end) break;
        i = (i + 1) % 7;
      }
    } else {
      for (const d of names) table[d] = [open, close];
    }
  }
  return table;
}

/** Minutes since midnight and weekday index, in the shop's timezone. */
function nowThere(date = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  });
  const parts = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  // Map the weekday name straight to an index. Parsing it into a Date silently
  // ignores the name and returns that date's own weekday instead.
  const day = DAYS.indexOf(String(parts.weekday).slice(0, 3).toLowerCase());
  return {
    minutes: hour * 60 + Number(parts.minute),
    day: day === -1 ? DAYS[date.getUTCDay()] : DAYS[day],
  };
}

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function status(text, date = new Date()) {
  const table = parseHours(text);
  const { minutes, day } = nowThere(date);
  const today = table[day];
  if (today && minutes >= today[0] && minutes < today[1]) {
    return { open: true, text: `Open now, until ${hhmm(today[1])}` };
  }
  if (today && minutes < today[0]) {
    return { open: false, text: `Closed, opens ${hhmm(today[0])}` };
  }
  // Next day that has hours at all
  for (let i = 1; i <= 7; i += 1) {
    const d = DAYS[(DAYS.indexOf(day) + i) % 7];
    if (table[d]) {
      const label = d[0].toUpperCase() + d.slice(1);
      return { open: false, text: `Closed, opens ${label} ${hhmm(table[d][0])}` };
    }
  }
  return { open: false, text: 'Closed' };
}

/** Does one printed hours line ("Mon to Fri 09:00 - 17:30") cover `day`? */
export function coversDay(line, day) {
  const text = String(line).toLowerCase();
  const names = text.match(/mon|tue|wed|thu|fri|sat|sun/g) || [];
  if (!names.length) return false;
  if (names.length === 2 && /\bto\b|–|-/.test(text.slice(0, text.indexOf(names[1])))) {
    let i = DAYS.indexOf(names[0]);
    const end = DAYS.indexOf(names[1]);
    for (let n = 0; n < 7; n += 1) {           // walk forward, wrapping the week
      if (DAYS[i] === day) return true;
      if (i === end) break;
      i = (i + 1) % 7;
    }
    return false;
  }
  return names.includes(day);
}

function paint() {
  for (const el of document.querySelectorAll('[data-open-now]')) {
    const s = status(el.dataset.hours || '');
    const slot = el.querySelector('[data-open-now-text]');
    if (slot) slot.textContent = s.text;
    el.classList.toggle('is-open', s.open);
    el.hidden = false;
  }

  /* Pick out today in any printed list of hours, so the visitor does not have to
     work out which line applies to them. */
  const { day } = nowThere();
  for (const li of document.querySelectorAll('[data-hours-list] [data-hours-line]')) {
    const today = coversDay(li.textContent, day);
    li.classList.toggle('is-today', today);
    if (today) li.setAttribute('aria-current', 'date');
    else li.removeAttribute('aria-current');
  }
}

/* Guarded so parseHours and status can be imported and checked outside a browser. */
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', paint, { once: true });
  } else { paint(); }

  /* Re-check each minute so the badge flips without a reload. */
  setInterval(paint, 60_000);
}
