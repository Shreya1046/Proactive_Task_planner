const screens = [...document.querySelectorAll('.screen')];
const today = new Date();
const iso = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
let tasks = JSON.parse(localStorage.getItem('studyflow-tasks') || '[]');
let timetable = JSON.parse(localStorage.getItem('studyflow-timetable') || 'null');
let notifications = JSON.parse(localStorage.getItem('studyflow-notifications') || '[]');
if (localStorage.getItem('studyflow-notification-day') !== iso(today)) { notifications = []; localStorage.setItem('studyflow-notification-day', iso(today)); }
let selectedDate = iso(today), month = new Date(today.getFullYear(), today.getMonth(), 1);
const save = () => localStorage.setItem('studyflow-tasks', JSON.stringify(tasks));
const saveTimetable = () => localStorage.setItem('studyflow-timetable', JSON.stringify(timetable));
const saveNotifications = () => localStorage.setItem('studyflow-notifications', JSON.stringify(notifications));

function showScreen(name) { screens.forEach(s => s.classList.toggle('active', s.id === `screen-${name}`)); if (name === 'calendar') renderCalendar(); if (name === 'reports') renderReports(); }
document.querySelectorAll('[data-screen]').forEach(b => b.onclick = () => showScreen(b.dataset.screen));

function showToast(message) { const t = document.querySelector('#toast'); t.textContent = message; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
function addNotification(text) { notifications.unshift({ text, time: 'Just now' }); notifications = notifications.slice(0, 8); saveNotifications(); renderNotifications(); }
function renderNotifications() { const list = document.querySelector('#notification-list'); document.querySelector('#notification-count').textContent = notifications.length; document.querySelector('#notification-count').style.display = notifications.length ? 'grid' : 'none'; list.innerHTML = notifications.length ? notifications.map(n => `<div class="notification-item"><i></i><div>${n.text}<small>${n.time}</small></div></div>`).join('') : '<p>No new notifications</p>'; }
document.querySelector('#notification-button').onclick = e => { e.stopPropagation(); document.querySelector('#notification-panel').classList.toggle('open'); };
document.addEventListener('click', e => { if (!e.target.closest('#notification-panel') && !e.target.closest('#notification-button')) document.querySelector('#notification-panel').classList.remove('open'); });
document.querySelector('#menu-notifications').onclick = () => { showScreen('input'); document.querySelector('#notification-panel').classList.add('open'); };
document.querySelector('#menu-clear-notifications').onclick = () => { notifications = []; saveNotifications(); renderNotifications(); showToast('Notifications cleared'); };

const uploadBox = document.querySelector('#upload-box'), fileInput = document.querySelector('#file-input');
uploadBox.onclick = () => fileInput.click(); uploadBox.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); };
['dragenter', 'dragover'].forEach(event => uploadBox.addEventListener(event, e => { e.preventDefault(); uploadBox.classList.add('dragging'); }));
['dragleave', 'drop'].forEach(event => uploadBox.addEventListener(event, e => { e.preventDefault(); uploadBox.classList.remove('dragging'); }));
uploadBox.addEventListener('drop', e => { if (e.dataTransfer.files[0]) handleTimetableFile(e.dataTransfer.files[0]); });
fileInput.onchange = e => { if (e.target.files[0]) handleTimetableFile(e.target.files[0]); };

function setUploadStatus(text) { document.querySelector('#upload-status').textContent = text; }
function cleanText(text) { return text.replace(/\u0000/g, ' ').replace(/\s+/g, ' ').trim(); }
function parseTimetableText(raw) {
  const rows = [], lines = raw.split(/\r?\n|;/).map(cleanText).filter(Boolean);
  const timePattern = /(\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*(?:-|–|—|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i;
  const dayPattern = /\b(mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/ig;
  for (const line of lines) {
    const match = line.match(timePattern); if (!match) continue;
    let subject = line.replace(match[0], '').replace(/[|,:;]+/g, ' ').replace(dayPattern, ' ').replace(/\s+/g, ' ').trim();
    if (!subject || /^(time|subject|period|class)$/i.test(subject) || /\b(lunch|break|recess|interval|free period|tea break)\b/i.test(subject)) continue;
    const dayMatches = [...line.matchAll(dayPattern)].map(m => m[0].slice(0, 3).toLowerCase());
    const days = dayMatches.length ? dayMatches.join(', ') : 'Daily';
    if (!rows.some(r => r.subject.toLowerCase() === subject.toLowerCase() && r.time === match[1])) rows.push({ subject, time: match[1], days, note: '' });
  }
  const unique = new Map();
  rows.forEach(row => { const key = row.subject.toLowerCase().replace(/\s+/g, ' ').trim(); if (!unique.has(key)) unique.set(key, row); else { const current = unique.get(key); current.days = current.days === 'Daily' || row.days === 'Daily' ? 'Daily' : `${current.days}, ${row.days}`; } });
  const parsed = [...unique.values()]; parsed.forEach(row => { if (row.days !== 'Daily') row.occurrences = row.days.split(',').map(day => ({ day: day.trim(), time: row.time })); }); return parsed;
}
async function loadScript(src, globalName) { if (window[globalName]) return window[globalName]; await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = src; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); }); return window[globalName]; }
async function extractText(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'txt') return file.text();
  if (ext === 'docx') { const mammoth = await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js', 'mammoth'); return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value; }
  if (ext === 'pptx') { const JSZip = await loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'JSZip'); const zip = await JSZip.loadAsync(await file.arrayBuffer()); const xml = []; for (const key of Object.keys(zip.files).filter(k => /^ppt\/slides\/slide\d+\.xml$/.test(k))) xml.push(await zip.files[key].async('text')); return xml.join('\n').replace(/<a:t[^>]*>(.*?)<\/a:t>/g, '$1'); }
  if (ext === 'pdf') { const pdfjs = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs'); const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise; let text = ''; for (let i = 1; i <= doc.numPages; i++) { const page = await doc.getPage(i); const content = await page.getTextContent(); text += content.items.map(x => x.str).join(' ') + '\n'; } return text; }
  if (['png', 'jpg', 'jpeg'].includes(ext)) { const Tesseract = await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'Tesseract'); const result = await Tesseract.recognize(file, 'eng', { logger: m => { if (m.status === 'recognizing text') setUploadStatus(`Reading timetable ${Math.round(m.progress * 100)}%`); } }); return result.data.text; }
  return file.text();
}
function normalizeTime(value) { return value.replace(/[|]/g, 'I').replace(/[—–−]/g, '-').replace(/\s+/g, ' ').replace(/(\d)\s*[-]\s*(\d)/g, '$1-$2').trim(); }
async function extractImageTimetable(file) {
  console.info('[StudyFlow] Starting image timetable OCR:', file.name, file.type, `${Math.round(file.size / 1024)} KB`);
  const Tesseract = await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'Tesseract');
  const result = await Tesseract.recognize(file, 'eng', { logger: m => { if (m.status === 'recognizing text') setUploadStatus(`Reading timetable ${Math.round(m.progress * 100)}%`); } });
  const words = (result.data.words || []).filter(w => w.text && Number(w.confidence ?? 100) > 25).map(w => ({ text: cleanText(w.text), x: (w.bbox.x0 + w.bbox.x1) / 2, y: (w.bbox.y0 + w.bbox.y1) / 2 }));
  if (!words.length) return [];
  const width = Math.max(...words.map(w => w.x)) * 1.05, rowGroups = [];
  words.sort((a, b) => a.y - b.y).forEach(word => { let row = rowGroups.find(r => Math.abs(r.y - word.y) < 42); if (!row) { row = { y: word.y, words: [] }; rowGroups.push(row); } row.words.push(word); row.y = row.words.reduce((sum, w) => sum + w.y, 0) / row.words.length; });
  const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']; const subjectMap = new Map();
  rowGroups.forEach(row => {
    const timeText = row.words.filter(w => w.x < width / 6).sort((a, b) => a.x - b.x).map(w => w.text).join(' ');
    const timeMatch = timeText.match(/\d{1,2}:?\d{0,2}\s*(?:am|pm)?\s*[-]\s*\d{1,2}:?\d{0,2}\s*(?:am|pm)?/i);
    if (!timeMatch) return;
    for (let col = 1; col <= 5; col++) {
      const cell = row.words.filter(w => Math.floor((w.x / width) * 6) === col).sort((a, b) => a.x - b.x).map(w => w.text).join(' ').replace(/\s+/g, ' ').trim();
      if (!cell || /lunch|break|recess|interval|free period|tea break/i.test(cell)) continue;
      const key = cell.toLowerCase(); let entry = subjectMap.get(key);
      if (!entry) { entry = { subject: cell, time: normalizeTime(timeMatch[0]), days: dayNames[col - 1], note: '', occurrences: [] }; subjectMap.set(key, entry); }
      const occurrence = { day: dayNames[col - 1], time: normalizeTime(timeMatch[0]) };
      if (!entry.occurrences.some(o => o.day === occurrence.day && o.time === occurrence.time)) entry.occurrences.push(occurrence);
      entry.days = [...new Set(entry.occurrences.map(o => o.day.slice(0, 3)))].join(', ');
    }
  });
  const entries = [...subjectMap.values()]; console.info('[StudyFlow] OCR timetable rows:', entries); return entries;
}
async function handleTimetableFile(file) {
  setUploadStatus(`Reading ${file.name}…`);
  try {
    const ext = file.name.split('.').pop().toLowerCase();
    const entries = ['png', 'jpg', 'jpeg'].includes(ext) ? await extractImageTimetable(file) : parseTimetableText(await extractText(file)); console.info('[StudyFlow] Parsed timetable subjects:', entries.length, entries);
    if (!entries.length) { setUploadStatus('No subject/time rows detected. Use a clearer timetable or TXT export.'); return; }
    const fileData = file.size <= 1500000 ? await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => resolve(null); reader.readAsDataURL(file); }) : null;
    timetable = { name: file.name, type: file.type, size: file.size, fileData, uploadedAt: new Date().toISOString(), entries };
    tasks = tasks.filter(t => t.source !== 'timetable');
    generateTimetableSlots(); saveTimetable(); save(); renderTimetable(); renderCalendar();
    addNotification(`Timetable replaced: ${entries.length} subject slots created`); setUploadStatus(`${entries.length} subjects detected · old timetable replaced`); showToast('Timetable slots updated ✦');
  } catch (error) { console.error(error); setUploadStatus('Could not read this file. Check the format and try again.'); }
}
function dayMatches(days, date) { if (!days || days === 'Daily') return true; const short = date.toLocaleDateString(undefined, { weekday: 'short' }).toLowerCase(); return days.split(',').some(d => short.startsWith(d.trim().slice(0, 3).toLowerCase())); }
function generateTimetableSlots() { if (!timetable) return; const start = new Date(today); tasks = tasks.filter(t => t.source !== 'timetable'); for (let offset = 0; offset < 60; offset++) { const date = new Date(start); date.setDate(start.getDate() + offset); timetable.entries.forEach(e => { if (!e.note || !e.note.trim()) return; const occurrences = e.occurrences?.length ? e.occurrences : [{ day: e.days, time: e.time }]; occurrences.forEach((occurrence, index) => { const matchesDay = occurrence.day === 'Daily' || date.toLocaleDateString(undefined, { weekday: 'long' }).toLowerCase().startsWith(occurrence.day.slice(0, 3).toLowerCase()); if (matchesDay) tasks.push({ id: `tt-${date.getTime()}-${e.subject}-${index}`, name: `${e.subject}: ${e.note.trim()}`, date: iso(date), time: occurrence.time, priority: 'Medium', completed: false, source: 'timetable', note: e.note }); }); }); } }
function renderTimetable() { const card = document.querySelector('#timetable-card'), rows = document.querySelector('#timetable-rows'); if (!timetable) { card.hidden = true; return; } card.hidden = false; document.querySelector('#timetable-name').textContent = timetable.name; rows.innerHTML = timetable.entries.map((e, i) => `<div class="timetable-row" data-index="${i}"><input class="subject-name" value="${e.subject}" aria-label="Subject name"><input class="slot-time" value="${e.time}" aria-label="Subject time"><span class="slot-days">${e.days}</span></div>`).join(''); renderStudyInputs(); }
function renderStudyInputs() { const list = document.querySelector('#study-list'); if (!timetable) { list.innerHTML = ''; return; } list.innerHTML = timetable.entries.map(e => `<label><b>${e.subject}</b><input data-subject="${e.subject}" value="${e.note || ''}" placeholder="What did you study?"><span>✦</span></label>`).join(''); }

function addExtraRow(value = '', date = selectedDate) { const row = document.createElement('div'); row.className = 'extra-row'; row.innerHTML = `<input class="extra-task-input" value="${value}" placeholder="e.g. Submit assignment"><label class="extra-date"><span>Due</span><input type="date" class="extra-task-date" value="${date}"></label><button class="remove-extra" type="button" aria-label="Remove extra task">×</button>`; row.querySelector('.remove-extra').onclick = () => row.remove(); document.querySelector('#extra-tasks-list').appendChild(row); }
document.querySelector('#add-extra-task').onclick = () => addExtraRow(); addExtraRow();
document.querySelector('#save-details').onclick = () => {
  if (timetable) { const notes = [...document.querySelectorAll('.study-list input')].map(input => input.value); const rows = [...document.querySelectorAll('.timetable-row')]; timetable.entries = rows.map((row, i) => ({ ...timetable.entries[i], subject: row.querySelector('.subject-name').value.trim() || timetable.entries[i].subject, time: row.querySelector('.slot-time').value.trim() || timetable.entries[i].time, note: notes[i] || '' })); generateTimetableSlots(); saveTimetable(); }
  const extras = [...document.querySelectorAll('.extra-row')].map(row => ({ name: row.querySelector('.extra-task-input').value.trim(), date: row.querySelector('.extra-task-date').value || selectedDate })).filter(task => task.name); extras.forEach(task => tasks.push({ id: Date.now() + Math.random(), name: task.name, date: task.date, priority: 'Medium', completed: false, source: 'manual' }));
  if (extras.length) addNotification(`${extras.length} task${extras.length === 1 ? '' : 's'} added to your calendar`); save(); renderCalendar(); renderReports(); showToast('All changes saved to your calendar ✦');
};
document.querySelector('#cancel-task').onclick = () => { document.querySelector('#extra-tasks-list').innerHTML = ''; addExtraRow(); showToast('Unsaved task inputs cleared'); };

function renderCalendar() { const y = month.getFullYear(), m = month.getMonth(); document.querySelector('#month-label').textContent = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate(), cells = []; for (let i = first - 1; i >= 0; i--) cells.push({ day: prev - i, muted: true, date: iso(new Date(y, m - 1, prev - i)) }); for (let d = 1; d <= days; d++) cells.push({ day: d, date: iso(new Date(y, m, d)) }); while (cells.length < 42) { const d = cells.length - days - first + 1; cells.push({ day: d, muted: true, date: iso(new Date(y, m + 1, d)) }); } document.querySelector('#calendar-grid').innerHTML = cells.map(c => `<button class="${c.muted ? 'muted ' : ''}${c.date === iso(today) ? 'today ' : ''}${c.date === selectedDate ? 'selected ' : ''}${tasks.some(t => t.date === c.date) ? 'has-task' : ''}" data-date="${c.date}">${c.day}</button>`).join(''); document.querySelectorAll('#calendar-grid button').forEach(b => b.onclick = () => { selectedDate = b.dataset.date; renderCalendar(); }); renderDayTasks(); }
document.querySelector('#prev-month').onclick = () => { month.setMonth(month.getMonth() - 1); renderCalendar(); }; document.querySelector('#next-month').onclick = () => { month.setMonth(month.getMonth() + 1); renderCalendar(); };
function renderDayTasks() { const list = tasks.filter(t => t.date === selectedDate), date = new Date(selectedDate + 'T12:00:00'); document.querySelector('#selected-day-label').textContent = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' tasks'; document.querySelector('#task-count').textContent = `${list.length} task${list.length === 1 ? '' : 's'}`; document.querySelector('#calendar-task-list').innerHTML = list.length ? list.map(t => `<div class="calendar-task ${t.completed ? 'complete' : ''}" data-id="${t.id}"><i class="complete-button"></i><span>${t.name}</span><em>${t.time || t.priority}</em><button class="delete-task" title="Delete task">⌫</button></div>`).join('') : '<div class="empty-tasks">No tasks yet. Add one from the input section.</div>'; document.querySelectorAll('.complete-button').forEach(b => b.onclick = () => { const t = tasks.find(x => String(x.id) === b.parentElement.dataset.id); t.completed = !t.completed; save(); renderDayTasks(); renderReports(); }); document.querySelectorAll('.delete-task').forEach(b => b.onclick = () => { tasks = tasks.filter(x => String(x.id) !== b.parentElement.dataset.id); save(); renderCalendar(); renderReports(); showToast('Task removed'); }); }

const orb = document.querySelector('#voice-orb'), toggle = document.querySelector('#voice-toggle'); function voice(on) { orb.classList.toggle('active', on); document.querySelector('#voice-state').textContent = on ? 'Listening...' : 'Tap to speak'; document.querySelector('#voice-help').textContent = on ? 'Speak now' : 'Voice is off'; toggle.textContent = on ? 'Turn voice off' : 'Turn voice on'; } orb.onclick = () => { voice(!orb.classList.contains('active')); showToast(orb.classList.contains('active') ? 'Listening for your command ✦' : 'Voice assistant paused'); }; toggle.onclick = () => orb.onclick();
function renderReports() { const total = tasks.length, done = tasks.filter(t => t.completed).length, pending = total - done, rate = total ? Math.round(done / total * 100) : 0; document.querySelector('#completed-count').textContent = done; document.querySelector('#pending-count').textContent = pending; document.querySelector('#done-number').textContent = done; document.querySelector('#pending-number').textContent = pending; document.querySelector('#total-number').textContent = total; document.querySelector('#completion-rate').textContent = rate + '%'; document.querySelector('#report-donut').style.background = `conic-gradient(#ef5796 0 ${rate}%,#f8d8e6 ${rate}% 100%)`; const counts = Array(7).fill(0); tasks.forEach(t => counts[new Date(t.date + 'T12:00:00').getDay()]++); const max = Math.max(...counts, 1); document.querySelector('#report-bars').innerHTML = counts.map((n, i) => `<i class="${i === today.getDay() ? 'today-bar' : ''}" style="height:${n ? Math.max(16, n / max * 100) : 8}%"></i>`).join(''); const upcoming = tasks.filter(t => new Date(t.date + 'T12:00:00') >= new Date(today.toDateString())).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4); document.querySelector('#next-tasks').innerHTML = upcoming.length ? upcoming.map(t => `<div class="next-task"><i></i><span>${t.name}</span><small>${t.date.slice(5).replace('-', '/')}</small></div>`).join('') : '<div class="empty-tasks">No upcoming tasks yet.</div>'; }
renderNotifications(); renderTimetable(); renderCalendar(); renderReports();
