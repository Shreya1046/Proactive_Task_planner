const screens = [...document.querySelectorAll('.screen')];
const today = new Date();
const iso = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
let tasks = JSON.parse(localStorage.getItem('studyflow-tasks') || '[]');
let notifications = JSON.parse(localStorage.getItem('studyflow-notifications') || '[]');
let selectedDate = iso(today);
let month = new Date(today.getFullYear(), today.getMonth(), 1);
const save = () => localStorage.setItem('studyflow-tasks', JSON.stringify(tasks));
const saveNotifications = () => localStorage.setItem('studyflow-notifications', JSON.stringify(notifications));

function showScreen(name) {
  screens.forEach(s => s.classList.toggle('active', s.id === `screen-${name}`));
  if (name === 'calendar') renderCalendar();
  if (name === 'reports') renderReports();
}
document.querySelectorAll('[data-screen]').forEach(b => b.onclick = () => showScreen(b.dataset.screen));

const dateInput = document.querySelector('#task-date');
dateInput.value = selectedDate;
document.querySelector('#manual-tab').onclick = () => {
  document.querySelector('#manual-form').classList.add('show');
  document.querySelector('#manual-tab').classList.add('selected');
  document.querySelector('#upload-tab').classList.remove('selected');
};
document.querySelector('#upload-tab').onclick = () => {
  document.querySelector('#manual-form').classList.remove('show');
  document.querySelector('#upload-tab').classList.add('selected');
  document.querySelector('#manual-tab').classList.remove('selected');
};
document.querySelector('#upload-box').onclick = () => document.querySelector('#file-input').click();
document.querySelector('#file-input').onchange = () => showToast('Document selected — timetable detected ✦');
document.querySelector('#extra-task').onclick = () => { document.querySelector('#manual-form').classList.add('show'); document.querySelector('#task-entry').focus(); };
document.querySelector('#save-details').onclick = () => {
  const input = document.querySelector('#task-entry');
  if (!input.value.trim()) return showToast('Add a task first, or save your study details ✦');
  const task = { id: Date.now(), name: input.value.trim(), date: dateInput.value || selectedDate, priority: document.querySelector('#task-priority').value, completed: false };
  tasks.push(task); notifications.unshift({ text: `New task added: ${task.name}`, time: 'Just now' }); notifications = notifications.slice(0, 6);
  save(); saveNotifications(); renderNotifications(); input.value = ''; showToast('Task added to calendar ✦');
};
document.querySelector('#cancel-task').onclick = () => { document.querySelector('#task-entry').value = ''; showToast('Changes cancelled'); };

function renderCalendar() {
  const y = month.getFullYear(), m = month.getMonth();
  document.querySelector('#month-label').textContent = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate(), cells = [];
  for (let i = first - 1; i >= 0; i--) cells.push({ day: prev - i, muted: true, date: iso(new Date(y, m - 1, prev - i)) });
  for (let d = 1; d <= days; d++) cells.push({ day: d, date: iso(new Date(y, m, d)) });
  while (cells.length < 42) { const d = cells.length - days - first + 1; cells.push({ day: d, muted: true, date: iso(new Date(y, m + 1, d)) }); }
  document.querySelector('#calendar-grid').innerHTML = cells.map(c => `<button class="${c.muted ? 'muted ' : ''}${c.date === iso(today) ? 'today ' : ''}${c.date === selectedDate ? 'selected ' : ''}${tasks.some(t => t.date === c.date) ? 'has-task' : ''}" data-date="${c.date}">${c.day}</button>`).join('');
  document.querySelectorAll('#calendar-grid button').forEach(b => b.onclick = () => { selectedDate = b.dataset.date; renderCalendar(); });
  renderDayTasks();
}
document.querySelectorAll('.calendar-top>button')[0].onclick = () => { month.setMonth(month.getMonth() - 1); renderCalendar(); };
document.querySelectorAll('.calendar-top>button')[1].onclick = () => { month.setMonth(month.getMonth() + 1); renderCalendar(); };

function renderDayTasks() {
  const list = tasks.filter(t => t.date === selectedDate), date = new Date(selectedDate + 'T12:00:00');
  document.querySelector('#selected-day-label').textContent = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' tasks';
  document.querySelector('#task-count').textContent = `${list.length} task${list.length === 1 ? '' : 's'}`;
  document.querySelector('#calendar-task-list').innerHTML = list.length ? list.map(t => `<div class="calendar-task ${t.completed ? 'complete' : ''}" data-id="${t.id}"><i class="complete-button" title="Mark complete"></i><span>${t.name}</span><em class="${t.priority.toLowerCase()}">${t.priority}</em><button class="delete-task" title="Delete task">⌫</button></div>`).join('') : '<div class="empty-tasks">No tasks yet. Add one from the + button.</div>';
  document.querySelectorAll('.complete-button').forEach(b => b.onclick = e => { e.stopPropagation(); const t = tasks.find(x => String(x.id) === b.parentElement.dataset.id); t.completed = !t.completed; save(); renderDayTasks(); renderReports(); });
  document.querySelectorAll('.delete-task').forEach(b => b.onclick = e => { e.stopPropagation(); tasks = tasks.filter(x => String(x.id) !== b.parentElement.dataset.id); save(); renderCalendar(); renderReports(); showToast('Task deleted'); });
}

const orb = document.querySelector('#voice-orb'), toggle = document.querySelector('#voice-toggle');
function voice(on) { orb.classList.toggle('active', on); document.querySelector('#voice-state').textContent = on ? 'Listening...' : 'Tap to speak'; document.querySelector('#voice-help').textContent = on ? 'Speak now' : 'Voice is off'; toggle.textContent = on ? 'Turn voice off' : 'Turn voice on'; }
orb.onclick = () => { voice(!orb.classList.contains('active')); showToast(orb.classList.contains('active') ? 'Listening for your command ✦' : 'Voice assistant paused'); };
toggle.onclick = () => orb.onclick();

document.querySelectorAll('[data-report]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-report]').forEach(x => x.classList.remove('selected')); b.classList.add('selected'); document.querySelector('#progress-range').textContent = b.dataset.report === 'overall' ? 'All time' : b.dataset.report === 'monthly' ? 'This month' : b.dataset.report === 'category' ? 'By category' : 'This week'; renderReports(b.dataset.report); });
function renderReports(mode = 'weekly') {
  let visible = tasks;
  if (mode === 'weekly') { const start = new Date(today); start.setDate(today.getDate() - 6); visible = tasks.filter(t => new Date(t.date + 'T12:00:00') >= start); }
  if (mode === 'monthly') visible = tasks.filter(t => new Date(t.date + 'T12:00:00').getMonth() === today.getMonth());
  const total = visible.length, done = visible.filter(t => t.completed).length, pending = total - done, rate = total ? Math.round(done / total * 100) : 0;
  document.querySelector('#completed-count').textContent = done; document.querySelector('#pending-count').textContent = pending; document.querySelector('#done-number').textContent = done; document.querySelector('#pending-number').textContent = pending; document.querySelector('#total-number').textContent = total; document.querySelector('#completion-rate').textContent = rate + '%';
  document.querySelector('#report-donut').style.background = `conic-gradient(#ef5796 0 ${rate}%,#f8d8e6 ${rate}% 100%)`;
  document.querySelector('#heatmap').innerHTML = Array.from({ length: 140 }, (_, i) => { const d = new Date(today.getFullYear(), today.getMonth(), 1); d.setDate(d.getDate() + i); const n = tasks.filter(t => t.date === iso(d)).length; return `<i class="${n === 1 ? 'l1' : n === 2 ? 'l2' : n > 2 ? 'l3' : ''}"></i>`; }).join('');
  const counts = Array(7).fill(0); visible.forEach(t => counts[new Date(t.date + 'T12:00:00').getDay()]++); const max = Math.max(...counts, 1); document.querySelector('#report-bars').innerHTML = counts.map((n, i) => `<i class="${i === today.getDay() ? 'today-bar' : ''}" style="height:${n ? Math.max(16, n / max * 100) : 8}%" title="${n} task(s)"></i>`).join('');
  let upcoming = tasks.filter(t => new Date(t.date + 'T12:00:00') >= new Date(today.toDateString())).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  if (mode === 'category') { const groups = {}; tasks.forEach(t => groups[t.priority] = (groups[t.priority] || 0) + 1); upcoming = Object.entries(groups).map(([priority, count]) => ({ name: `${priority} priority`, date: `${count} task${count === 1 ? '' : 's'}` })); }
  document.querySelector('#next-tasks').innerHTML = upcoming.length ? upcoming.map(t => `<div class="next-task"><i></i><span>${t.name}</span><small>${t.date.includes('-') ? t.date.slice(5).replace('-', '/') : t.date}</small></div>`).join('') : '<div class="empty-tasks">No upcoming tasks yet.</div>';
}
function showToast(msg) { const t = document.querySelector('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); }
function renderNotifications() {
  const list = document.querySelector('#notification-list');
  document.querySelector('#notification-count').textContent = notifications.length;
  document.querySelector('#notification-count').style.display = notifications.length ? 'grid' : 'none';
  list.innerHTML = notifications.length ? notifications.map(n => `<div class="notification-item"><i></i><div>${n.text}<small>${n.time}</small></div></div>`).join('') : '<p>No new notifications</p>';
}
document.querySelector('#notification-button').onclick = e => { e.stopPropagation(); document.querySelector('#notification-panel').classList.toggle('open'); };
document.addEventListener('click', e => { if (!e.target.closest('#notification-panel') && !e.target.closest('#notification-button')) document.querySelector('#notification-panel').classList.remove('open'); });
renderNotifications(); renderCalendar(); renderReports();
