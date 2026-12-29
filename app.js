'use strict';
/* Haus-Cockpit – Logik und Oberfläche. Daten nur lokal (localStorage). */
const KEY = 'haus-cockpit-v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Datum ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(parse(s));
// anker = Wunschtag im Monat (z. B. 31). So folgt auf den 28. Februar wieder der 31. März.
function addInterval(s, n, unit, anker) {
  const d = parse(s);
  if (unit === 'days') d.setDate(d.getDate() + n);
  else if (unit === 'weeks') d.setDate(d.getDate() + 7 * n);
  else {
    const months = unit === 'years' ? n * 12 : n, day = anker || d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + months);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return iso(d);
}
const fmt = (s, withYear = true) => parse(s).toLocaleDateString('de-DE',
  withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
const UNITS = { days: ['Tag', 'Tage'], weeks: ['Woche', 'Wochen'], months: ['Monat', 'Monate'], years: ['Jahr', 'Jahre'] };
const tagVon = s => parse(s).getDate();
const ICO = {
  wdh: '<path d="M4 11a8 8 0 0114-4l2 2M20 4v5h-5M20 13a8 8 0 01-14 4l-2-2M4 20v-5h5"/>',
  kal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>'
};
const ico = k => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`;
function everyText(t) {
  const { n, u } = t;
  if (n === 1) return { days: 'täglich', weeks: 'wöchentlich', months: 'monatlich', years: 'jährlich' }[u];
  return `alle ${n} ${UNITS[u][1]}`;
}

/* ---------- Daten ---------- */
const defaults = () => ({ v: 1, areas: DEFAULT_AREAS.map(a => ({ ...a })), tasks: [], history: [], settings: { soon: 14 }, lastBackup: null });
let S = load();
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && Array.isArray(raw.tasks) && Array.isArray(raw.areas)) return heil({ ...defaults(), ...raw, settings: { ...defaults().settings, ...(raw.settings || {}) } });
  } catch (e) { /* leer oder defekt */ }
  return defaults();
}
// Kaputte Einträge (altes Backup, halbe Datei) dürfen nicht die ganze App anhalten
function heil(s) {
  s.tasks = s.tasks.filter(t => t && typeof t === 'object');
  s.tasks.forEach(t => {
    t.title = String(t.title || 'Ohne Titel');
    if (!validDate(t.due)) t.due = today();
    if (!UNITS[t.u]) t.u = 'months';
    if (!(t.n >= 1)) t.n = 1;
    if (!['', 'pan', 'tinkerbell'].includes(t.wer || '')) t.wer = '';   // WER selbst ist hier noch nicht angelegt
  });
  s.history = (Array.isArray(s.history) ? s.history : []).filter(h => h && validDate(h.date));
  return s;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); window.Cloud && Cloud.queuePush(); } catch (e) { setTimeout(() => toast('Speichern nicht möglich (Speicher voll?)'), 0); } }
// Symbol ist freie Eingabe und landet im HTML: hier einmal entschärfen
const area = id => { const a = S.areas.find(a => a.id === id) || { id, name: 'Sonstiges', icon: '📌' }; return { ...a, icon: esc(a.icon) }; };
const task = id => S.tasks.find(t => t.id === id);
const status = t => { const d = diffDays(today(), t.due); return d < 0 ? 'over' : d <= S.settings.soon ? 'soon' : 'ok'; };
const byDue = (a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title, 'de');
function dueLabel(t) {
  const d = diffDays(today(), t.due);
  if (d < -1) return `seit ${-d} Tagen überfällig`;
  if (d === -1) return 'gestern fällig';
  if (d === 0) return 'heute fällig';
  if (d === 1) return 'morgen fällig';
  if (d <= 45) return `in ${d} Tagen`;
  return `am ${fmt(t.due)}`;
}
const ckAnteil = t => { const l = t.checklist || []; return l.length ? Math.round(l.filter(x => (t.ticked || {})[x]).length / l.length * 100) : 0; };
const progress = t => { const l = t.checklist || []; if (!l.length) return ''; const c = l.filter(x => (t.ticked || {})[x]).length; return `${c}/${l.length}`; };

/* ---------- Wer und was kostet es ---------- */
const WER = { '': ['Gemeinsam', '👥'], pan: ['Pan', '🪶'], tinkerbell: ['Tinkerbell', '🧚'] };
const wer = k => WER[k] || WER[''];
const ich = () => { const n = (window.Cloud ? Cloud.user() : '').split('@')[0].toLowerCase(); return WER[n] && n ? n : ''; };
const euro = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
// „1.250,50“, „89,5“ oder „89.50“ → Zahl; leer → undefined; Unsinn → NaN
function betrag(s) {
  s = String(s).replace(/[€\s]/g, ''); if (!s) return undefined;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
const feldWert = n => n == null ? '' : (n % 1 ? n.toFixed(2) : String(n)).replace('.', ',');
const jahrKosten = (jahr, test = () => true) => S.history.filter(h => h.kosten && h.date.startsWith(jahr) && test(h)).reduce((a, h) => a + h.kosten, 0);
// Erwartete Kosten im Jahr: Betrag je Mal × Häufigkeit
const proJahr = t => (t.kosten || 0) * ({ days: 365, weeks: 52, months: 12, years: 1 }[t.u] / t.n);

/* ---------- Aktionen ---------- */
let zuletztAb = '';
function complete(id, kosten) {
  const t = task(id); if (!t) return;
  if (zuletztAb === id) return;   // Doppeltippen erledigt nicht zweimal
  zuletztAb = id; setTimeout(() => { zuletztAb = ''; }, 900);
  const prev = { due: t.due, tag: t.tag, ticked: t.ticked, lastDone: t.lastDone };
  const entry = { id: uid(), taskId: t.id, title: t.title, area: t.area, date: today(), due: t.due };
  const k = kosten === undefined ? t.kosten : kosten; if (k) entry.kosten = k;
  if (ich()) entry.von = ich();
  let tag = t.tag || tagVon(t.due), next = addInterval(t.due, t.n, t.u, tag);
  if (diffDays(today(), next) <= 0) { tag = tagVon(today()); next = addInterval(today(), t.n, t.u); }
  t.due = next; t.tag = tag; t.ticked = {}; t.lastDone = today();
  S.history.unshift(entry); save(); render(); closeSheet();
  toast(`Erledigt${entry.kosten ? ` für ${euro(entry.kosten)}` : ''}. Nächster Termin: ${fmt(next)}`, 'Rückgängig', () => {
    Object.assign(t, prev); zuletztAb = ''; S.history = S.history.filter(h => h.id !== entry.id); save(); render();
  });
}
function icsText(list) {
  const esc2 = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Haus-Cockpit//DE', 'CALSCALE:GREGORIAN'];
  list.forEach(t => {
    const a = area(t.area), start = t.due.replace(/-/g, ''), end = addInterval(t.due, 1, 'days').replace(/-/g, '');
    const desc = [`Bereich: ${a.name}`, `Rhythmus: ${everyText(t)}`, t.notes || '', ...(t.checklist || []).map(x => '- ' + x)].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', `UID:${t.id}-${start}@haus-cockpit`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${esc2(a.icon + ' ' + t.title)}`, `DESCRIPTION:${esc2(desc)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Haus-Cockpit', 'TRIGGER:-PT15H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Haus-Cockpit', 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
async function saveFile(name, type, text) {
  try {
    const file = new File([text], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
const slug = s => s.toLowerCase().replace(/[äöüß]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[c])).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const toCalendar = t => saveFile(`${slug(t.title) || 'termin'}.ics`, 'text/calendar', icsText([t]));

/* ---------- UI-Grundlagen ---------- */
const ui = { tab: 'home', area: 'all', tplArea: 'all', such: '', wer: 'all', jahr: String(new Date().getFullYear()) };
let toastTimer;
function toast(msg, label, fn) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ''}`;
  el.classList.add('show');
  if (label) el.querySelector('button').onclick = () => { fn(); el.classList.remove('show'); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), label ? 7000 : 3000);
}
function openSheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').classList.add('open'); $('.sheet').scrollTop = 0; document.body.classList.add('noscroll'); }
function closeSheet() { $('#sheet').classList.remove('open'); document.body.classList.remove('noscroll'); render(); }
const sheetOpen = () => $('#sheet').classList.contains('open');

/* ---------- Bausteine ---------- */
/* Fortschritt: Anteil der Frist, der schon vergangen ist (0 = gerade erledigt, 1 = fällig/überfällig) */
const IV_DAYS = { days: 1, weeks: 7, months: 30.4, years: 365 };
function progressOf(t) {
  const total = Math.max(1, (t.n || 1) * (IV_DAYS[t.u] || 30));
  const left = diffDays(today(), t.due);
  return Math.max(0, Math.min(1, 1 - left / total));
}
function cdnBadge(t) {
  const d = diffDays(today(), t.due), s = status(t);
  if (d < 0) return `<div class="cdn s-over"><b>${-d}</b><span>${d === -1 ? 'Tag' : 'Tage'} über</span></div>`;
  if (d === 0) return `<div class="cdn s-soon wort"><b>heute</b></div>`;
  return `<div class="cdn s-${s}"><b>${d}</b><span>${d === 1 ? 'Tag' : 'Tage'}</span></div>`;
}
const bar = t => `<div class="pbar" aria-hidden="true"><i style="width:${Math.round(progressOf(t) * 100)}%"></i></div>`;

// Aufschieben ohne „erledigt“: der gewohnte Monatstag (t.tag) bleibt für die nächste Runde erhalten
function schieben(id, tage) {
  const t = task(id); if (!t) return;
  const prev = { due: t.due, tag: t.tag };
  t.tag = t.tag || tagVon(t.due);
  t.due = addInterval(diffDays(today(), t.due) < 0 ? today() : t.due, tage, 'days');
  save(); closeSheet();
  toast(`Verschoben auf ${fmt(t.due)}`, 'Rückgängig', () => { Object.assign(t, prev); save(); render(); });
}
function taskCard(t) {
  const s = status(t), a = area(t.area), p = progress(t);
  return `<div class="card s-${s}" data-act="open" data-id="${t.id}">
    <button class="check" data-act="done" data-id="${t.id}" aria-label="Erledigt: ${esc(t.title)}">✓</button>
    <div class="cbody"><div class="ct">${esc(t.title)}</div>
      <div class="cm"><span class="due">${dueLabel(t)}</span><span class="chip">${a.icon} ${esc(a.name)}</span>${t.wer ? `<span class="chip wer-${t.wer}">${wer(t.wer)[1]} ${wer(t.wer)[0]}</span>` : ''}${t.kosten ? `<span class="chip">${euro(t.kosten)}</span>` : ''}${p ? `<span class="chip">☑︎ ${p}</span>` : ''}</div>
      ${bar(t)}</div>
    ${cdnBadge(t)}
  </div>`;
}
const chips = (cur, act) => `<div class="chips">${[{ id: 'all', name: 'Alle', icon: '' }, ...S.areas].map(a =>
  `<button class="fchip ${cur === a.id ? 'on' : ''}" data-act="${act}" data-id="${esc(a.id)}">${esc(a.icon)} ${esc(a.name)}</button>`).join('')}</div>`;
const section = (cls, title, count, body) => body ? `<section><h2 class="sec"><i class="dot ${cls}"></i>${title}<em>${count}</em></h2>${body}</section>` : '';

/* Alle Fälligkeiten (auch wiederkehrende) je Tag für einen Zeitraum */
function occurrences(from, to) {
  const map = {};
  S.tasks.forEach(t => {
    let d = t.due, guard = 0; const tag = t.tag || tagVon(t.due);
    while (d < from && guard++ < 20000) d = addInterval(d, t.n, t.u, tag);
    while (d <= to && guard++ < 40000) { (map[d] = map[d] || []).push(t); d = addInterval(d, t.n, t.u, tag); }
  });
  return map;
}
const monthStart = s => { const d = parse(s); return iso(new Date(d.getFullYear(), d.getMonth(), 1)); };
const shiftMonth = (s, k) => { const d = parse(s); return iso(new Date(d.getFullYear(), d.getMonth() + k, 1)); };

function viewCalendar() {
  if (!ui.cal) ui.cal = monthStart(today());
  if (!ui.day) ui.day = today();
  const first = parse(ui.cal), last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const occ = occurrences(iso(first), iso(last));
  const offset = (first.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push('<span></span>');
  for (let day = 1; day <= last.getDate(); day++) {
    const key = iso(new Date(first.getFullYear(), first.getMonth(), day));
    const list = occ[key] || [];
    const st = list.reduce((acc, t) => { const d = diffDays(today(), key); const s = d < 0 ? 'over' : d <= S.settings.soon ? 'soon' : 'ok'; return acc === 'over' || s === 'over' ? 'over' : acc === 'soon' || s === 'soon' ? 'soon' : 'ok'; }, 'ok');
    const dots = list.length ? `<span class="dots">${list.slice(0, 3).map(() => `<i class="${st}"></i>`).join('')}</span>` : '';
    cells.push(`<button class="day ${key === today() ? 'today' : ''} ${key === ui.day ? 'sel' : ''} ${list.length ? 'has' : ''}" data-act="calday" data-id="${key}" aria-label="${fmt(key)}">${day}${dots}</button>`);
  }
  const dayList = (occ[ui.day] || occurrences(ui.day, ui.day)[ui.day] || []).map(t => `<div class="row" data-act="open" data-id="${t.id}"><div class="cbody"><div class="ct">${esc(t.title)}</div><div class="cm"><span class="chip">${area(t.area).icon} ${esc(area(t.area).name)}</span></div></div></div>`).join('');
  const head = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => `<span class="wd">${x}</span>`).join('');
  const mname = first.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  return `<section class="panel calendar">
      <div class="calhead"><button class="x" data-act="calmove" data-id="-1" aria-label="Vormonat">‹</button><b>${mname}</b><button class="x" data-act="calmove" data-id="1" aria-label="Nächster Monat">›</button></div>
      <div class="grid">${head}${cells.join('')}</div>
      <div class="dayhead">${fmt(ui.day)}</div>
      ${dayList || '<p class="hint">An diesem Tag ist nichts fällig.</p>'}
    </section>`;
}

/* ---------- Ansichten ---------- */
// Nächste 7 Tage als Text, zum Teilen mit der Familie
function wocheText() {
  const zeilen = S.tasks.filter(t => diffDays(today(), t.due) >= 0 && diffDays(today(), t.due) <= 7).sort(byDue)
    .map(t => `• ${fmt(t.due)}: ${t.title}${t.wer ? ' (' + WER[t.wer][0] + ')' : ''}`);
  const alt = S.tasks.filter(t => diffDays(today(), t.due) < 0).sort(byDue)
    .map(t => `• ${t.title}${t.wer ? ' (' + WER[t.wer][0] + ')' : ''}, ${dueLabel(t)}`);
  return (alt.length ? `Noch offen:\n${alt.join('\n')}\n\n` : '') + `Diese Woche im Haus:\n` + (zeilen.length ? zeilen.join('\n') : 'Nichts Neues fällig.');
}
// Erledigt im laufenden Monat, als kleine Zeile oben
/* Diesen Monat: Erledigtes und was bis Monatsende noch kommt. Warum: Ein angefangener Balken zieht zum Weitermachen, „1 erledigt“ allein sagt nicht, wie viel fehlt. */
function monatStand() {
  const ym = today().slice(0, 7), zu = monatErledigt(), offen = S.tasks.filter(t => t.due.slice(0, 7) <= ym).length;
  return { zu, offen, alle: zu + offen, pct: zu + offen ? Math.round(zu / (zu + offen) * 100) : 0 };
}
function standKarte(over, soon) {
  const heute = soon.filter(t => t.due === today()).length, bald = soon.length - heute, dran = over.length + heute, m = monatStand();
  const teile = [over.length && `<span class="w-over">${over.length} überfällig</span>`, heute && `<span class="w-soon">${heute} heute fällig</span>`, bald && `<span>${bald} bald fällig</span>`].filter(Boolean).join('');
  const balken = m.alle ? `<div class="mbar" role="img" aria-label="${m.zu} von ${m.alle} Aufgaben in diesem Monat erledigt"><i style="width:${m.pct}%"></i></div>
    <p class="mtext"><b>${m.zu} von ${m.alle}</b> diesen Monat erledigt</p>` : '';
  return `<div class="stand${dran ? '' : ' frei'}">
    <div class="stand-kopf">${dran ? '' : '<svg class="gross-haken" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><path d="M15 24.5l6.5 6.5L33.5 18" pathLength="1"/></svg>'}
      <div><b class="stand-titel">${dran ? (dran === 1 ? 'Eine Aufgabe ist dran' : dran + ' Aufgaben sind dran') : m.zu ? 'Alles geschafft' : 'Gerade ist nichts dran'}</b>${teile ? `<div class="stand-worte">${teile}</div>` : '<div class="stand-worte"><span>Nichts wird in nächster Zeit fällig</span></div>'}</div></div>
    ${balken}</div>`;
}
/* Kurzer Haken auf dem Knopf, bevor das Fenster zugeht. Gespeichert ist da schon. */
function fertigZu(knopf) {
  const F = window.Feinschliff;
  if (!F || !knopf) return closeSheet();
  $('#sheet').classList.add('fertig');
  F.ring(knopf).haken(200);
  setTimeout(() => { $('#sheet').classList.remove('fertig'); if (knopf.isConnected && sheetOpen()) closeSheet(); }, 620);
}
const zumVerlauf = von => { const z = $('.tabbar [data-tab=verlauf]'); if (von && z) window.Feinschliff?.bogen(von, z, { inhalt: '<span class="flug">✓</span>' }); };
function monatErledigt() {
  const ym = today().slice(0, 7);
  return S.history.filter(h => h.date && h.date.startsWith(ym)).length;
}
function viewHome() {
  const all = S.tasks.map(t => ({ t, s: status(t) }));
  const over = all.filter(x => x.s === 'over').map(x => x.t).sort(byDue);
  const soon = all.filter(x => x.s === 'soon').map(x => x.t).sort(byDue);
  const ok = all.filter(x => x.s === 'ok').length;
  const since = addInterval(today(), -30, 'days');
  const done = S.history.filter(h => h.date >= since).slice(0, 8);
  if (!S.tasks.length) return `<div class="empty"><div class="big">🧭</div><h2>Willkommen im <span class="nobr">Haus-Cockpit</span></h2>
    <p>Hier siehst du, wie viele Tage es noch bis zum nächsten Termin ist. Starte mit einer Vorlage oder lege eine eigene Aufgabe an.</p>
    <button class="btn primary" data-act="tab" data-id="vorlagen">Vorlagen ansehen</button>
    <button class="btn" data-act="new">Eigene Aufgabe anlegen</button></div>`;
  const next = S.tasks.filter(t => diffDays(today(), t.due) >= 0).sort(byDue)[0];
  const tageBis = next ? diffDays(today(), next.due) : 0;
  const nextHero = next ? `<button class="hero" data-act="open" data-id="${next.id}">
      <div class="hbig${tageBis ? '' : ' hheute'}">${tageBis ? `<b>${tageBis}</b><span>${tageBis === 1 ? 'Tag' : 'Tage'}</span>` : '<b>Heute</b>'}</div>
      <div class="hbody"><div class="hk">Nächster Termin</div><div class="hm">${esc(next.title)}</div><div class="hs">${fmt(next.due)} · ${area(next.area).icon} ${esc(area(next.area).name)}</div>${bar(next)}</div>
    </button>` : '';
  const top = standKarte(over, soon);
  const doneHtml = done.map(h => `<div class="row done"><span class="tick">✓</span><div class="cbody"><div class="ct">${esc(h.title)}</div><div class="cm"><span class="due">${fmt(h.date, false)}</span><span class="chip">${area(h.area).icon} ${esc(area(h.area).name)}</span></div></div></div>`).join('');
  // Überfälliges zuerst: Das ist das Einzige, was sofort etwas von dir will
  return top + section('r', 'Überfällig', over.length, over.map(taskCard).join('')) + nextHero + viewCalendar()
    + section('y', 'Bald fällig', soon.length, soon.map(taskCard).join(''))
    + section('g', 'Zuletzt erledigt', done.length, done.length ? doneHtml + `<button class="link" data-act="tab" data-id="verlauf">Gesamter Verlauf</button>` : '')
    + `<button class="link" data-act="wochetext">📤 Diese Woche als Text teilen</button>`
    + (ok ? `<button class="link" data-act="tab" data-id="aufgaben">${ok === 1 ? '1 Aufgabe ist' : ok + ' Aufgaben sind'} später fällig. Alle anzeigen</button>` : '');
}
function viewTasks() {
  const list = S.tasks.filter(t => (ui.area === 'all' || t.area === ui.area) && (ui.wer === 'all' || (t.wer || '') === ui.wer)).sort(byDue);
  const z = k => S.tasks.filter(t => k === 'all' || (t.wer || '') === k).length;
  const personen = `<div class="personen" role="group" aria-label="Wer ist zuständig">${[['all', 'Alle'], ...Object.entries(WER).map(([k, [n]]) => [k, n])].map(([k, n]) =>
    `<button class="${ui.wer === k ? 'on' : ''}" aria-pressed="${ui.wer === k}" data-act="fwer" data-id="${k}"><b>${z(k)}</b><span>${n}</span></button>`).join('')}</div>`;
  let body = '';
  if (!list.length) body = `<div class="empty small"><p>Hier gibt es keine Aufgaben.</p><button class="btn primary" data-act="new">Aufgabe anlegen</button></div>`;
  else body = list.map(taskCard).join('');
  return personen + chips(ui.area, 'farea') + body;
}
const passt = t => !ui.such || [t.title, t.tip, ...(t.list || [])].join(' ').toLowerCase().includes(ui.such.trim().toLowerCase());
function viewTemplates() {
  return `<p class="hint">Typische Aufgaben zum Übernehmen. Du kannst alles vor dem Speichern anpassen.</p>
    <input id="tpl-such" type="search" placeholder="Vorlage suchen, z. B. Reifen" aria-label="Vorlage suchen" value="${esc(ui.such)}">`
    + chips(ui.tplArea, 'tarea') + `<div id="tpl-liste">${tplListe()}</div>`;
}
function tplListe() {
  const list = TEMPLATES.map((t, i) => ({ ...t, i })).filter(t => (ui.tplArea === 'all' || t.a === ui.tplArea) && passt(t));
  if (!list.length) return `<div class="empty small"><p>Keine Vorlage passt dazu.</p><button class="btn primary" data-act="new">Eigene Aufgabe anlegen</button></div>`;
  return list.map(t => {
    const a = area(t.a), have = S.tasks.some(x => x.title === t.title);
    return `<div class="tpl"><div class="tt">${esc(t.title)}</div>
      <div class="cm"><span class="chip">${a.icon} ${esc(a.name)}</span><span class="chip">${ico('wdh')}${everyText(t)}</span>${t.list ? `<span class="chip">☑︎ ${t.list.length}</span>` : ''}${have ? '<span class="chip ok">✓ übernommen</span>' : ''}</div>
      ${t.tip ? `<p class="tip">${esc(t.tip)}</p>` : ''}
      <button class="btn small ${have ? '' : 'primary'}" data-act="adopt" data-id="${t.i}">${have ? 'Nochmal übernehmen' : 'Übernehmen'}</button></div>`;
  }).join('');
}
function viewHistory() {
  if (!S.history.length) return `<div class="empty small"><div class="big">🕘</div><p>Noch nichts erledigt. Sobald du eine Aufgabe abhakst, erscheint sie hier.</p></div>`;
  let out = viewCosts(), month = '';
  S.history.forEach(h => {
    const m = parse(h.date).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    if (m !== month) { month = m; out += `<h2 class="sec plain">${m}</h2>`; }
    const a = area(h.area);
    out += `<div class="row done"><span class="tick">✓</span><div class="cbody" data-act="hist" data-id="${h.id}" role="button" tabindex="0"><div class="ct">${esc(h.title)}</div><div class="cm"><span class="due">${fmt(h.date)}</span><span class="chip">${a.icon} ${esc(a.name)}</span>${h.von ? `<span class="chip">${wer(h.von)[1]} ${wer(h.von)[0]}</span>` : ''}</div></div>
      ${h.kosten ? `<b class="geld">${euro(h.kosten)}</b>` : ''}
      <button class="x" data-act="delhist" data-id="${h.id}" aria-label="Eintrag löschen">×</button></div>`;
  });
  return out;
}
/* Jahressumme oben im Verlauf, mit Aufteilung nach Bereich */
function viewCosts() {
  const jahre = [...new Set([String(new Date().getFullYear()), ...S.history.filter(h => h.kosten).map(h => h.date.slice(0, 4))])].sort().reverse();
  if (!jahre.includes(ui.jahr)) ui.jahr = jahre[0];
  const summe = jahrKosten(ui.jahr), vor = jahrKosten(String(+ui.jahr - 1)), plan = S.tasks.reduce((a, t) => a + proJahr(t), 0);
  const ids = [...new Set(S.history.filter(h => h.kosten && h.date.startsWith(ui.jahr)).map(h => area(h.area).id))];
  const teile = ids.map(id => ({ a: area(id), k: jahrKosten(ui.jahr, h => h.area === id) })).sort((x, y) => y.k - x.k);
  return `<section class="panel kosten"><div class="kkopf"><h2>Kosten ${ui.jahr}</h2>${jahre.length > 1 ? `<select id="f-jahr" aria-label="Jahr">${jahre.map(j => `<option ${j === ui.jahr ? 'selected' : ''}>${j}</option>`).join('')}</select>` : ''}</div>
    <div class="ksumme">${euro(summe)}</div>
    ${vor ? `<p class="hint">${+ui.jahr - 1} waren es ${euro(vor)}.</p>` : ''}
    ${teile.map(x => `<div class="kzeile"><span>${x.a.icon} ${esc(x.a.name)}</span><b>${euro(x.k)}</b><i style="width:${Math.max(3, Math.round(x.k / teile[0].k * 100))}%"></i></div>`).join('')}
    ${summe ? '' : '<p class="hint">Trag bei einer Aufgabe ein, was sie kostet, oder tippe unten auf einen Eintrag.</p>'}
    ${plan ? `<p class="hint">Nach Plan sind es im Jahr rund ${euro(Math.round(plan))}.</p>` : ''}</section>`;
}
function openHist(id) {
  const h = S.history.find(x => x.id === id); if (!h) return;
  openSheet(`<h2 class="sh-title">${esc(h.title)}</h2><form id="hform" data-id="${id}" autocomplete="off">
    <label class="lbl" for="h-date">Erledigt am</label><input id="h-date" type="date" max="${today()}" required value="${h.date}">
    <label class="lbl" for="h-kosten">Kosten in Euro</label><input id="h-kosten" inputmode="decimal" placeholder="z. B. 89,50" value="${feldWert(h.kosten)}">
    <label class="lbl" for="h-von">Erledigt von</label><select id="h-von">${Object.entries(WER).map(([k, [n]]) => `<option value="${k}" ${k === (h.von || '') ? 'selected' : ''}>${k ? n : 'Gemeinsam oder offen'}</option>`).join('')}</select>
    <button class="btn primary big" type="submit">Speichern</button><button class="link" type="button" data-act="close">Abbrechen</button></form>`);
}
function submitHist(f) {
  const h = S.history.find(x => x.id === f.dataset.id), k = betrag($('#h-kosten').value), d = $('#h-date').value;
  if (Number.isNaN(k)) return toast('Bitte einen Betrag wie 89,50 eingeben');
  if (!validDate(d)) return toast('Bitte ein gültiges Datum wählen');
  if (k) h.kosten = k; else delete h.kosten;
  if ($('#h-von').value) h.von = $('#h-von').value; else delete h.von;
  h.date = d; S.history.sort((a, b) => b.date.localeCompare(a.date));
  save(); fertigZu(f.querySelector('[type=submit]')); toast('Gespeichert');
}
function viewMore() {
  const lb = S.lastBackup ? `Letztes Backup: ${fmt(iso(new Date(S.lastBackup)))}` : 'Noch kein Backup erstellt';
  return `<section class="panel"><h2>Backup</h2><p class="hint">Deine Daten liegen in eurer privaten Cloud und auf diesem Gerät. Ein Backup als Datei ist trotzdem sinnvoll. ${lb}.</p>
    <button class="btn primary" data-act="export">Backup exportieren</button><button class="btn" data-act="import">Backup importieren</button>
    <input type="file" id="file" accept="application/json,.json" hidden></section>
  <section class="panel push-panel"><h2>Erinnerungen</h2><p class="hint">Hinweise aufs Handy, wenn es etwas Neues gibt.</p><div id="push-slot"></div></section>
  <section class="panel"><h2>Kalender</h2><p class="hint">Alle Aufgaben mit ihrem nächsten Termin als Kalenderdatei (.ics) für den iPhone-Kalender.</p>
    <button class="btn" data-act="icsall">Alle Termine exportieren</button></section>
  <section class="panel"><h2>Einstellungen</h2><label class="lbl">Als „bald fällig“ zeigen ab</label>
    <div class="seg">${[7, 14, 30].map(d => `<button class="${S.settings.soon === d ? 'on' : ''}" data-act="soon" data-id="${d}">${d} Tage</button>`).join('')}</div>
    <button class="btn" data-act="areas">Bereiche verwalten</button></section>
  <section class="panel"><h2>Wer bist du?</h2><p class="hint">Die Daten gehören eurer Gruppe und werden zwischen den Geräten der Gruppe abgeglichen. Wähle, wer auf diesem Gerät tippt.</p>
    <select id="ich-wahl">${Object.keys(WER).filter(k => k).map(k => `<option value="${k}" ${ich() === k ? 'selected' : ''}>${WER[k][0]}</option>`).join('')}</select></section>
  <section class="panel"><h2>Daten</h2><button class="btn danger" data-act="reset">Alle Daten löschen</button>
    <p class="hint">Haus-Cockpit · Version ${APP_VERSION}. Kein Tracking. Daten nur in eurer Gruppe.</p></section>`;
}
const APP_VERSION = '1.3';
const TITLES = { home: ['Haus-Cockpit', 'Dein Überblick'], aufgaben: ['Aufgaben', 'Nach Bereich'], vorlagen: ['Vorlagen', 'Typische Aufgaben'], verlauf: ['Verlauf', 'Was erledigt ist und was es kostet'], mehr: ['Mehr', 'Backup & Einstellungen'] };
// Zahl überfälliger Aufgaben am App-Symbol (wo das iPhone/Android es unterstützt)
function updateBadge() {
  if (!('setAppBadge' in navigator)) return;
  const n = S.tasks.filter(t => diffDays(today(), t.due) < 0).length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
let lastTab = null;
function render() {
  updateBadge();
  // Beim Wechsel des Reiters bauen sich die Einträge gestaffelt auf (nicht bei jedem Neuzeichnen)
  const fresh = lastTab !== ui.tab; lastTab = ui.tab;
  const [t, s] = TITLES[ui.tab];
  $('#title').textContent = t; $('#subtitle').textContent = s;
  $('#view').innerHTML = { home: viewHome, aufgaben: viewTasks, vorlagen: viewTemplates, verlauf: viewHistory, mehr: viewMore }[ui.tab]();
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('#fab').style.display = ['home', 'aufgaben'].includes(ui.tab) ? '' : 'none';
  if (fresh) {
    const v = $('#view');
    v.querySelectorAll(':scope > *, :scope > section > .card').forEach((n, i) => n.style.setProperty('--i', Math.min(i, 12)));
    v.classList.remove('intro'); void v.offsetWidth; v.classList.add('intro');
    clearTimeout(render.t); render.t = setTimeout(() => v.classList.remove('intro'), 900);
  }
}

/* ---------- Detail & Formular ---------- */
function openDetail(id) {
  const t = task(id); if (!t) return;
  const a = area(t.area), s = status(t), last = S.history.find(h => h.taskId === id);
  const list = (t.checklist || []).map((x, i) => `<label class="ck"><input type="checkbox" data-act="tick" data-id="${id}" data-i="${i}" ${(t.ticked || {})[x] ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('');
  openSheet(`<div class="sh-head"><span class="chip">${a.icon} ${esc(a.name)}</span><span class="chip">${ico('wdh')}${everyText(t)}</span><span class="chip">${wer(t.wer)[1]} ${wer(t.wer)[0]}</span></div>
    <h2 class="sh-title">${esc(t.title)}</h2>
    <div class="duebox s-${s}"><b>${dueLabel(t)}</b><span>${fmt(t.due)}</span></div>
    ${t.notes ? `<p class="notes">${esc(t.notes)}</p>` : ''}
    ${list ? `<h3 class="sub">Checkliste <span id="ck-stand">${progress(t)}</span></h3><div class="mbar ckbar" aria-hidden="true"><i id="ck-bar" style="width:${ckAnteil(t)}%"></i></div><div class="cklist">${list}</div>` : ''}
    ${last ? `<p class="hint">Zuletzt erledigt: ${fmt(last.date)}${last.von ? ` von ${wer(last.von)[0]}` : ''}${last.kosten ? ` für ${euro(last.kosten)}` : ''}</p>` : ''}
    ${jahrKosten(today().slice(0, 4), h => h.taskId === id) ? `<p class="hint">Dieses Jahr zusammen: ${euro(jahrKosten(today().slice(0, 4), h => h.taskId === id))}</p>` : ''}
    <label class="lbl" for="d-kosten">Was hat es gekostet? (freiwillig)</label><input id="d-kosten" inputmode="decimal" placeholder="z. B. 89,50" value="${feldWert(t.kosten)}">
    <button class="btn primary big" data-act="donekosten" data-id="${id}">✓ Erledigt, nächsten Termin setzen</button>
    <div class="btnrow"><button class="btn" data-act="schieben" data-id="${id}" data-tage="7">+1 Woche</button><button class="btn" data-act="schieben" data-id="${id}" data-tage="30">+30 Tage</button></div>
    <div class="btnrow"><button class="btn" data-act="cal" data-id="${id}">${ico('kal')}In Kalender</button><button class="btn" data-act="edit" data-id="${id}">Bearbeiten</button></div>
    <button class="link" data-act="close">Schließen</button>`);
}
function nextMonthDate(m) {
  const now = new Date(), cur = now.getMonth() + 1;
  if (!m || m === cur) return iso(now);
  return iso(new Date(m < cur ? now.getFullYear() + 1 : now.getFullYear(), m - 1, 1));
}
function openForm(t, isNew) {
  const areas = S.areas.map(a => `<option value="${esc(a.id)}" ${a.id === t.area ? 'selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('');
  const units = Object.entries(UNITS).map(([k, v]) => `<option value="${k}" ${k === t.u ? 'selected' : ''}>${v[1]}</option>`).join('');
  openSheet(`<h2 class="sh-title">${isNew ? 'Neue Aufgabe' : 'Aufgabe bearbeiten'}</h2>
    <form id="form" data-id="${isNew ? '' : t.id}" autocomplete="off">
    <label class="lbl" for="f-title">Titel</label><input id="f-title" required maxlength="80" value="${esc(t.title)}" placeholder="z. B. Rauchmelder testen">
    <label class="lbl" for="f-area">Bereich</label><select id="f-area">${areas}</select>
    <label class="lbl">Wer kümmert sich?</label><div class="seg wahl">${Object.entries(WER).map(([k, [n, i]]) => `<button type="button" class="${k === (t.wer || '') ? 'on' : ''}" data-act="fwahl" data-id="${k}">${i} ${n}</button>`).join('')}</div>
    <label class="lbl">Wiederholung: alle</label><div class="two"><input id="f-n" type="number" inputmode="numeric" min="1" max="99" value="${t.n}"><select id="f-u">${units}</select></div>
    <label class="lbl" for="f-due">Nächster Termin</label><input id="f-due" type="date" required value="${t.due}">
    <label class="lbl" for="f-kosten">Kosten je Mal in Euro (optional)</label><input id="f-kosten" inputmode="decimal" placeholder="z. B. 89,50" value="${feldWert(t.kosten)}">
    <label class="lbl" for="f-list">Checkliste (ein Punkt pro Zeile, optional)</label><textarea id="f-list" rows="4">${esc((t.checklist || []).join('\n'))}</textarea>
    <label class="lbl" for="f-notes">Notiz (optional)</label><textarea id="f-notes" rows="3">${esc(t.notes || '')}</textarea>
    <button class="btn primary big" type="submit">Speichern</button>
    ${isNew ? '' : `<button class="btn danger" type="button" data-act="del" data-id="${t.id}">Aufgabe löschen</button>`}
    <button class="link" type="button" data-act="close">Abbrechen</button></form>`);
}
function submitForm(f) {
  const title = $('#f-title').value.trim(), n = Math.max(1, Math.min(99, parseInt($('#f-n').value, 10) || 1)), due = $('#f-due').value;
  if (!title) return toast('Bitte einen Titel eingeben');
  if (!validDate(due)) return toast('Bitte einen gültigen Termin wählen');
  const kosten = betrag($('#f-kosten').value);
  if (Number.isNaN(kosten)) return toast('Bitte einen Betrag wie 89,50 eingeben');
  const checklist = $('#f-list').value.split('\n').map(x => x.trim()).filter(Boolean);
  const data = { title, area: $('#f-area').value, n, u: $('#f-u').value, due, checklist, notes: $('#f-notes').value.trim(), wer: $('.wahl .on').dataset.id, kosten };
  const id = f.dataset.id, monatlich = u => u === 'months' || u === 'years', bisher = id && task(id);
  // Wunschtag behalten, solange der Termin nicht angefasst wurde
  data.tag = bisher && bisher.tag && bisher.due === due && monatlich(bisher.u) && monatlich(data.u) ? bisher.tag : tagVon(due);
  if (id) { const t = task(id); const old = t.ticked || {}; Object.assign(t, data); t.ticked = Object.fromEntries(checklist.filter(x => old[x]).map(x => [x, true])); }
  else S.tasks.push({ id: uid(), ticked: {}, created: today(), ...data });
  save(); fertigZu(f.querySelector('[type=submit]')); toast(id ? 'Gespeichert' : 'Aufgabe angelegt');
}
function openAreas() {
  const rows = S.areas.map(a => `<div class="arow" data-id="${a.id}"><input class="ai" maxlength="8" value="${esc(a.icon)}" aria-label="Symbol"><input class="an" maxlength="24" value="${esc(a.name)}" aria-label="Name">
    <button class="x" data-act="delarea" data-id="${a.id}" aria-label="Bereich löschen">×</button></div>`).join('');
  openSheet(`<h2 class="sh-title">Bereiche</h2><p class="hint">Symbol (Emoji) und Name. Ein Bereich kann nur gelöscht werden, wenn er keine Aufgaben enthält.</p>
    <div id="arows">${rows}</div><button class="btn" data-act="addarea">+ Bereich hinzufügen</button>
    <button class="btn primary big" data-act="savearea">Speichern</button><button class="link" data-act="close">Abbrechen</button>`);
}
function readAreas() {
  return [...document.querySelectorAll('#arows .arow')].map(r => ({ id: r.dataset.id, icon: r.querySelector('.ai').value.trim() || '📌', name: r.querySelector('.an').value.trim() }));
}

/* ---------- Ereignisse ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  switch (act) {
    case 'tab': ui.tab = id; render(); window.scrollTo(0, 0); break;
    case 'calmove': ui.cal = shiftMonth(ui.cal, +id); ui.day = monthStart(today()) === ui.cal ? today() : ui.cal; render(); break;   // unter dem Kalender nie ein Tag aus einem anderen Monat
    case 'calday': ui.day = id; render(); break;
    case 'new': openForm({ title: '', area: ui.area !== 'all' ? ui.area : S.areas[0].id, n: 1, u: 'months', due: today(), checklist: [], notes: '' }, true); break;
    case 'open': openDetail(id); break;
    case 'done': {
      e.stopPropagation();
      // Erfolgsanimation am Haken bzw. an der Karte, dann erst abschließen
      const card = el.closest('.card');
      if (card && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (card.classList.contains('doing')) break;
        card.classList.add('doing'); if (navigator.vibrate) navigator.vibrate(12);
        zumVerlauf(el);
        setTimeout(() => complete(id), 380);
      } else complete(id);
      break;
    }
    case 'donekosten': {
      const k = betrag($('#d-kosten').value);
      if (Number.isNaN(k)) return toast('Bitte einen Betrag wie 89,50 eingeben');
      zumVerlauf(el); complete(id, k || 0); break;
    }
    case 'fwer': ui.wer = id; render(); break;
    case 'wochetext': {
      const txt = wocheText();
      if (navigator.share) navigator.share({ text: txt }).catch(() => {});
      else navigator.clipboard.writeText(txt).then(() => toast('In die Zwischenablage kopiert')).catch(() => {});
      break;
    }
    case 'fwahl': el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); break;
    case 'hist': openHist(id); break;
    case 'edit': openForm(task(id), false); break;
    case 'del': if (confirm('Aufgabe wirklich löschen? Der Verlauf bleibt erhalten.')) { S.tasks = S.tasks.filter(t => t.id !== id); save(); closeSheet(); toast('Aufgabe gelöscht'); } break;
    case 'cal': toCalendar(task(id)); break;
    case 'schieben': schieben(id, +el.dataset.tage); break;
    case 'close': closeSheet(); break;
    case 'farea': ui.area = id; render(); break;
    case 'tarea': ui.tplArea = id; render(); break;
    case 'adopt': {
      const t = TEMPLATES[+id];
      openForm({ title: t.title, area: S.areas.some(a => a.id === t.a) ? t.a : S.areas[0].id, n: t.n, u: t.u, due: nextMonthDate(t.m), checklist: t.list || [], notes: t.tip || '' }, true); break;
    }
    case 'delhist': {
      const i = S.history.findIndex(h => h.id === id); if (i < 0) break;
      const [gone] = S.history.splice(i, 1); save(); render();
      toast('Eintrag gelöscht', 'Rückgängig', () => { S.history.splice(Math.min(i, S.history.length), 0, gone); save(); render(); });
      break;
    }
    case 'soon': S.settings.soon = +id; save(); render(); break;
    case 'export': {
      const am = new Date().toISOString();   // erst merken, wenn die Datei wirklich gesichert wurde
      saveFile(`haus-cockpit-backup-${today()}.json`, 'application/json', JSON.stringify({ app: 'haus-cockpit', exported: am, data: { ...S, lastBackup: am } }, null, 2)).then(ok => { if (ok) { S.lastBackup = am; save(); if (!sheetOpen()) render(); } }); break;
    }
    case 'import': $('#file').click(); break;
    case 'icsall': if (!S.tasks.length) return toast('Noch keine Aufgaben vorhanden'); saveFile('haus-cockpit-termine.ics', 'text/calendar', icsText([...S.tasks].sort(byDue))); break;
    case 'reset': if (confirm('Wirklich ALLE Daten löschen? Die Gruppe verlässt du dabei. Gelöscht wird nur auf diesem Gerät, die anderen behalten alles. Das kann nicht rückgängig gemacht werden. Erstelle vorher ein Backup.')) { window.gruppeVergessen?.(); localStorage.removeItem(KEY); S = defaults(); save(); render(); toast('Alle Daten gelöscht'); } break;
    case 'areas': openAreas(); break;
    case 'addarea': {
      const r = document.createElement('div'); r.className = 'arow'; r.dataset.id = 'a' + uid();
      r.innerHTML = '<input class="ai" maxlength="8" value="📌" aria-label="Symbol"><input class="an" maxlength="24" placeholder="Name" aria-label="Name"><button class="x" data-act="delarea" aria-label="Entfernen">×</button>';
      $('#arows').appendChild(r); r.querySelector('.an').focus(); break;
    }
    case 'delarea': {
      const row = el.closest('.arow');
      if (S.tasks.some(t => t.area === row.dataset.id)) return toast('Bereich enthält noch Aufgaben');
      row.remove(); break;
    }
    case 'savearea': {
      const list = readAreas().filter(a => a.name);
      if (!list.length) return toast('Mindestens ein Bereich nötig');
      const ids = new Set(list.map(a => a.id));
      if (S.tasks.some(t => !ids.has(t.area))) return toast('Ein Bereich mit Aufgaben fehlt');
      S.areas = list; if (!ids.has(ui.area)) ui.area = 'all'; if (!ids.has(ui.tplArea)) ui.tplArea = 'all'; save(); fertigZu(el); toast('Bereiche gespeichert'); break;
    }
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset && el.dataset.act === 'tick') {
    const t = task(el.dataset.id), item = t.checklist[+el.dataset.i];
    t.ticked = t.ticked || {}; if (el.checked) t.ticked[item] = true; else delete t.ticked[item]; save();
    const stand = $('#ck-stand'); if (stand) stand.textContent = progress(t);
    const cb = $('#ck-bar'); if (cb) { cb.style.width = ckAnteil(t) + '%'; cb.parentNode.classList.toggle('voll', ckAnteil(t) === 100); }
  }
  if (el.id === 'f-jahr') { ui.jahr = el.value; render(); }
  if (el.id === 'file' && el.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const obj = JSON.parse(r.result), d = obj.data || obj;
        if (!Array.isArray(d.tasks) || !Array.isArray(d.areas) || !Array.isArray(d.history || [])) throw 0;
        if (!confirm(`Backup mit ${d.tasks.length} Aufgaben laden? Die aktuellen Daten werden ersetzt.`)) return;
        S = heil({ ...defaults(), ...d, settings: { ...defaults().settings, ...(d.settings || {}) } }); save(); render(); toast('Backup geladen');
      } catch (err) { toast('Diese Datei ist kein gültiges Backup'); }
    };
    r.readAsText(el.files[0]); el.value = '';
  }
});
document.addEventListener('input', e => { if (e.target.id === 'tpl-such') { ui.such = e.target.value; $('#tpl-liste').innerHTML = tplListe(); } });
document.addEventListener('submit', e => { if ($('#sheet').classList.contains('fertig')) return e.preventDefault(); if (e.target.id === 'form') { e.preventDefault(); submitForm(e.target); } if (e.target.id === 'hform') { e.preventDefault(); submitHist(e.target); } });
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => { ui.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }));
$('#fab').addEventListener('click', () => openForm({ title: '', area: ui.area !== 'all' ? ui.area : S.areas[0].id, n: 1, u: 'months', due: today(), checklist: [], notes: '' }, true));
$('#sheet .backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.cbody[data-act]')) e.target.click(); if (e.key === 'Escape' && sheetOpen()) closeSheet(); });
let standTag = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const alt = standTag; standTag = today();
  if (alt !== standTag) {   // über Nacht offen: Kalender und Kostenjahr mitnehmen, wenn sie auf „heute“ standen
    if (ui.day === alt) ui.day = standTag;
    if (ui.cal === monthStart(alt)) ui.cal = monthStart(standTag);
    if (ui.jahr === alt.slice(0, 4)) ui.jahr = standTag.slice(0, 4);
  }
  if (!sheetOpen()) render();
});

// Push-Knopf (push.js) schwebt nicht über Karten, sondern steht unter „Mehr“ → Erinnerungen
let pushBtn = null;
function parkPush() {
  const b = document.querySelector('[data-push-knopf]');
  if (b) pushBtn = b;
  if (!pushBtn) return;
  if (!pushBtn.isConnected && !pushBtn.parentElement) { pushBtn = null; return; }   // von push.js entfernt
  const slot = document.getElementById('push-slot');
  if (slot && pushBtn.parentElement !== slot) slot.append(pushBtn);
}
new MutationObserver(parkPush).observe(document.body, { childList: true, subtree: true });

render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
// Automatische Aktualisierung: beim Öffnen nach einer neuen Version suchen; wird sie übernommen, einmal neu laden.
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
  // Beim ersten Öffnen aus Jarvis steuert dessen Service Worker die Seite, das ist kein Update dieser App
  const steuert = navigator.serviceWorker.controller;
  const hadController = !!steuert && steuert.scriptURL === new URL('sw.js', document.baseURI).href;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').then((reg) => reg.update()).catch(() => {});
}
