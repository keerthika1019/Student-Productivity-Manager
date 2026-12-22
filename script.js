/*
  script.js — Student Productivity Management System (StudyFlow)
  Purpose: all app logic (data, migration, CRUD, filters, calendar, timetable,
  notes, progress, settings, rendering). Stores data in localStorage.
  Preserves the original basic task-manager features and upgrades them.
*/

/* ===========================
   STORAGE & DATA MIGRATION
   =========================== */
const APP_KEY = 'spms_data';
const OLD_KEY = 'student-task-manager-tasks'; // from the original version

function uid(prefix) {
  // Create a unique ID (used for tasks, subjects, notes, sessions).
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return prefix + '-' + window.crypto.randomUUID();
  }
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function defaultData() {
  return {
    tasks: [],
    subjects: [],
    timetable: [],
    notes: [],
    settings: { theme: 'light' }
  };
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function normalizeTask(t) {
  // Accepts both old-format and new-format task objects safely.
  if (!t || typeof t !== 'object') return null;
  const title = typeof t.title === 'string' ? t.title.trim()
    : (typeof t.text === 'string' ? t.text.trim() : '');
  if (!title) return null;
  const statusRaw = typeof t.status === 'string' ? t.status : (t.completed ? 'Completed' : 'Pending');
  const status = ['Pending', 'In Progress', 'Completed'].indexOf(statusRaw) !== -1 ? statusRaw : 'Pending';
  const priority = ['High', 'Medium', 'Low'].indexOf(t.priority) !== -1 ? t.priority : 'Medium';
  const dueDate = isValidDateStr(t.dueDate) ? t.dueDate : '';
  const createdAt = typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString();
  const completedAt = typeof t.completedAt === 'string' ? t.completedAt : (status === 'Completed' ? createdAt : '');
  return {
    id: typeof t.id === 'string' ? t.id : uid('task'),
    title: title,
    description: typeof t.description === 'string' ? t.description : '',
    subjectId: typeof t.subjectId === 'string' ? t.subjectId : '',
    dueDate: dueDate,
    priority: priority,
    status: status,
    createdAt: createdAt,
    completedAt: completedAt
  };
}

function normalizeSubject(s) {
  if (!s || typeof s !== 'object' || typeof s.name !== 'string' || !s.name.trim()) return null;
  const allowed = ['blue','green','amber','red','purple','teal'];
  return {
    id: typeof s.id === 'string' ? s.id : uid('sub'),
    name: s.name.trim(),
    color: allowed.indexOf(s.color) !== -1 ? s.color : 'blue'
  };
}

function normalizeSession(s) {
  if (!s || typeof s !== 'object') return null;
  const day = typeof s.day === 'string' ? s.day : '';
  const subject = typeof s.subject === 'string' ? s.subject.trim() : '';
  const start = isValidTimeStr(s.startTime) ? s.startTime : '';
  const end = isValidTimeStr(s.endTime) ? s.endTime : '';
  const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  if (!subject || days.indexOf(day) === -1 || !start || !end) return null;
  return { id: typeof s.id === 'string' ? s.id : uid('tt'), day, subject, startTime: start, endTime: end };
}

function normalizeNote(n) {
  if (!n || typeof n !== 'object') return null;
  const title = typeof n.title === 'string' ? n.title.trim() : '';
  if (!title && typeof n.content !== 'string') return null;
  const now = new Date().toISOString();
  return {
    id: typeof n.id === 'string' ? n.id : uid('note'),
    title: title || 'Untitled Note',
    subjectId: typeof n.subjectId === 'string' ? n.subjectId : '',
    content: typeof n.content === 'string' ? n.content : '',
    createdAt: typeof n.createdAt === 'string' ? n.createdAt : now,
    updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt : now
  };
}

function loadData() {
  const fresh = defaultData();
  const raw = localStorage.getItem(APP_KEY);
  if (raw) {
    const parsed = safeParse(raw);
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.tasks)) fresh.tasks = parsed.tasks.map(normalizeTask).filter(Boolean);
      if (Array.isArray(parsed.subjects)) fresh.subjects = parsed.subjects.map(normalizeSubject).filter(Boolean);
      if (Array.isArray(parsed.timetable)) fresh.timetable = parsed.timetable.map(normalizeSession).filter(Boolean);
      if (Array.isArray(parsed.notes)) fresh.notes = parsed.notes.map(normalizeNote).filter(Boolean);
      if (parsed.settings && typeof parsed.settings === 'object' && parsed.settings.theme === 'dark') {
        fresh.settings.theme = 'dark';
      }
      // Ensure task subject references exist; keep them but they will show as "Unknown/None" if missing.
      return fresh;
    }
  }

  // Migration: import old basic tasks so existing user data is not lost.
  const oldRaw = localStorage.getItem(OLD_KEY);
  if (oldRaw) {
    const oldParsed = safeParse(oldRaw);
    if (Array.isArray(oldParsed)) {
      fresh.tasks = oldParsed.map(function (t) {
        return normalizeTask({
          id: t && t.id,
          title: t && t.text,
          description: '',
          subjectId: '',
          dueDate: '',
          priority: 'Medium',
          status: t && t.completed ? 'Completed' : 'Pending',
          createdAt: t && t.createdAt,
          completedAt: t && t.completed ? (t.createdAt || new Date().toISOString()) : ''
        });
      }).filter(Boolean);
      // Save migrated data into the new key.
      localStorage.setItem(APP_KEY, JSON.stringify(fresh));
    }
  }
  return fresh;
}

function saveData() {
  localStorage.setItem(APP_KEY, JSON.stringify(state));
}

/* ===========================
   STATE
   =========================== */
let state = loadData();
let activePage = 'dashboard';
let calendarMonth = new Date().getMonth();
let calendarYear = new Date().getFullYear();
let selectedCalendarDate = toDateStr(new Date());
let editingTaskId = null;
let editingSubjectId = null;
let editingSessionId = null;
let activeNoteId = null;
let noteAutosaveTimer = null;
let toastTimer = null;
let confirmResolver = null;

/* ===========================
   UTILITIES
   =========================== */
function $(id) { return document.getElementById(id); }

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidDateStr(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return false;
  // round-trip check prevents impossible dates like 2026-02-31
  return toDateStr(d) === value;
}

function isValidTimeStr(value) {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value);
}

function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function todayStr() { return toDateStr(new Date()); }

function parseLocalDate(dateStr) {
  // Parse YYYY-MM-DD as a local date (avoids timezone shifts).
  return new Date(dateStr + 'T00:00:00');
}

function formatDate(dateStr) {
  if (!isValidDateStr(dateStr)) return 'No due date';
  return parseLocalDate(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateLong(dateStr) {
  if (!isValidDateStr(dateStr)) return 'No date';
  return parseLocalDate(dateStr).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

function formatTime(timeStr) {
  if (!isValidTimeStr(timeStr)) return '';
  const parts = timeStr.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function daysFromToday(dateStr) {
  const today = parseLocalDate(todayStr());
  const target = parseLocalDate(dateStr);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function relativeDueLabel(dateStr) {
  if (!isValidDateStr(dateStr)) return 'No due date';
  const diff = daysFromToday(dateStr);
  if (diff === 0) return 'Due today';
  if (diff === 1) return 'Due tomorrow';
  if (diff === -1) return '1 day overdue';
  if (diff < 0) return Math.abs(diff) + ' days overdue';
  return 'Due in ' + diff + ' days';
}

function isOverdue(task) {
  return task.status !== 'Completed' && isValidDateStr(task.dueDate) && task.dueDate < todayStr();
}

function isDueSoon(task, days) {
  if (task.status === 'Completed' || !isValidDateStr(task.dueDate)) return false;
  const diff = daysFromToday(task.dueDate);
  return diff >= 0 && diff <= days;
}

function getSubjectById(id) {
  return state.subjects.find(function (s) { return s.id === id; }) || null;
}

function subjectName(id) {
  const s = getSubjectById(id);
  return s ? s.name : 'No subject';
}

function subjectColor(id) {
  const s = getSubjectById(id);
  return s ? s.color : 'blue';
}

function compareDueAsc(a, b) {
  // Tasks without due dates go to the end.
  if (!a.dueDate && !b.dueDate) return new Date(b.createdAt) - new Date(a.createdAt);
  if (!a.dueDate) return 1;
  if (!b.dueDate) return -1;
  return a.dueDate.localeCompare(b.dueDate);
}

function showToast(message, type) {
  const el = $('toast');
  el.textContent = message;
  el.className = 'toast is-visible ' + (type === 'error' ? 'toast--error' : 'toast--success');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 2600);
}

function setFeedback(id, message, isSuccess) {
  const el = $(id);
  if (!el) return;
  el.textContent = message || '';
  el.className = 'form-feedback' + (isSuccess ? ' is-success' : '');
}

function clearFeedback(id) { setFeedback(id, '', false); }

function setFieldInvalid(input, invalid) {
  if (!input) return;
  if (invalid) input.classList.add('is-invalid');
  else input.classList.remove('is-invalid');
}/* ===========================
   THEME
   =========================== */
function applyTheme(theme) {
  const dark = theme === 'dark';
  document.body.classList.toggle('dark-mode', dark);
  const toggle = $('theme-toggle');
  if (toggle) {
    toggle.classList.toggle('is-on', dark);
    toggle.setAttribute('aria-checked', dark ? 'true' : 'false');
  }
  const icon = $('topbar-theme-icon');
  const text = $('topbar-theme-text');
  if (icon) icon.innerHTML = dark ? '&#9788;' : '&#9790;';
  if (text) text.textContent = dark ? 'Light mode' : 'Dark mode';
}

function toggleTheme() {
  state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
  applyTheme(state.settings.theme);
  saveData();
}

/* ===========================
   NAVIGATION / PAGES
   =========================== */
const PAGE_TITLES = {
  dashboard: 'Dashboard',
  tasks: 'Tasks',
  subjects: 'Subjects',
  calendar: 'Calendar',
  timetable: 'Timetable',
  notes: 'Notes',
  progress: 'Progress',
  settings: 'Settings'
};

function showPage(pageName) {
  activePage = PAGE_TITLES[pageName] ? pageName : 'dashboard';
  document.querySelectorAll('.page').forEach(function (p) {
    p.classList.toggle('is-active', p.id === 'page-' + activePage);
  });
  document.querySelectorAll('.nav-item[data-page]').forEach(function (btn) {
    const isActive = btn.getAttribute('data-page') === activePage;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
  $('page-title').textContent = PAGE_TITLES[activePage];
  closeSidebar();
  renderActivePage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderActivePage() {
  // Always keep dashboard stats fresh since it's the landing view,
  // but render the active page in detail.
  renderDashboard();
  if (activePage === 'tasks') renderTasks();
  if (activePage === 'subjects') renderSubjects();
  if (activePage === 'calendar') renderCalendar();
  if (activePage === 'timetable') renderTimetable();
  if (activePage === 'notes') renderNotes();
  if (activePage === 'progress') renderProgress();
  if (activePage === 'settings') renderSettings();
}

function renderAll() {
  refreshSubjectSelects();
  renderDashboard();
  renderTasks();
  renderSubjects();
  renderCalendar();
  renderTimetable();
  renderNotes();
  renderProgress();
  renderSettings();
}

/* Mobile sidebar */
function openSidebar() {
  $('sidebar').classList.add('is-open');
  $('sidebar-overlay').classList.add('is-visible');
  $('mobile-menu-btn').setAttribute('aria-expanded', 'true');
}
function closeSidebar() {
  $('sidebar').classList.remove('is-open');
  $('sidebar-overlay').classList.remove('is-visible');
  $('mobile-menu-btn').setAttribute('aria-expanded', 'false');
}

/* ===========================
   MODALS
   =========================== */
function openModal(id) {
  const el = $(id);
  if (!el) return;
  el.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  const el = $(id);
  if (!el) return;
  el.classList.remove('is-open');
  // Only unlock scroll if no other modal is open.
  if (!document.querySelector('.modal-overlay.is-open')) {
    document.body.style.overflow = '';
  }
}
function setupModalOverlayClose(overlayId, closeFn) {
  const overlay = $(overlayId);
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) closeFn();
  });
}

/* Confirm modal (promise-based) */
function showConfirm(message, options) {
  const opts = options || {};
  $('confirm-modal-title').textContent = opts.title || 'Confirm';
  $('confirm-modal-message').textContent = message;
  const okBtn = $('confirm-ok-btn');
  okBtn.textContent = opts.okText || 'Delete';
  okBtn.className = 'btn ' + (opts.okClass || 'btn--danger');
  openModal('confirm-modal');
  return new Promise(function (resolve) {
    confirmResolver = resolve;
  });
}
function resolveConfirm(value) {
  closeModal('confirm-modal');
  if (confirmResolver) {
    confirmResolver(value);
    confirmResolver = null;
  }
}

/* ===========================
   DATE HEADER
   =========================== */
function renderTopDate() {
  $('topbar-date').textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });
}
/* ===========================
   TASKS
   =========================== */
function refreshSubjectSelects() {
  // Task filter select
  const filter = $('filter-subject');
  const prevFilter = filter.value || 'all';
  filter.innerHTML = '<option value="all">All subjects</option>';
  state.subjects.forEach(function (s) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    filter.appendChild(opt);
  });
  filter.value = Array.from(filter.options).some(function (o) { return o.value === prevFilter; }) ? prevFilter : 'all';

  // Task form subject select
  const taskSubject = $('task-subject');
  const prevTask = taskSubject.value;
  taskSubject.innerHTML = '<option value="">No subject</option>';
  state.subjects.forEach(function (s) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    taskSubject.appendChild(opt);
  });
  if (prevTask && state.subjects.some(function (s) { return s.id === prevTask; })) {
    taskSubject.value = prevTask;
  }

  // Note subject select
  const noteSubject = $('note-subject');
  const prevNote = noteSubject.value;
  noteSubject.innerHTML = '<option value="">No subject</option>';
  state.subjects.forEach(function (s) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.name;
    noteSubject.appendChild(opt);
  });
  if (prevNote && state.subjects.some(function (s) { return s.id === prevNote; })) {
    noteSubject.value = prevNote;
  }
}

function openTaskModal(taskId, presetDate) {
  editingTaskId = taskId || null;
  clearFeedback('task-form-feedback');
  $('task-title').classList.remove('is-invalid');
  refreshSubjectSelects();

  if (editingTaskId) {
    const task = state.tasks.find(function (t) { return t.id === editingTaskId; });
    if (!task) { showToast('Task not found.', 'error'); return; }
    $('task-modal-title').textContent = 'Edit Task';
    $('task-id').value = task.id;
    $('task-title').value = task.title;
    $('task-desc').value = task.description || '';
    $('task-subject').value = task.subjectId && getSubjectById(task.subjectId) ? task.subjectId : '';
    $('task-due').value = task.dueDate || '';
    $('task-priority').value = task.priority;
    $('task-status').value = task.status;
  } else {
    $('task-modal-title').textContent = 'Add Task';
    $('task-id').value = '';
    $('task-form').reset();
    $('task-priority').value = 'Medium';
    $('task-status').value = 'Pending';
    $('task-due').value = presetDate && isValidDateStr(presetDate) ? presetDate : '';
  }
  openModal('task-modal');
  setTimeout(function () { $('task-title').focus(); }, 60);
}

function closeTaskModal() {
  closeModal('task-modal');
  editingTaskId = null;
  clearFeedback('task-form-feedback');
  $('task-title').classList.remove('is-invalid');
}

function saveTaskFromForm(e) {
  e.preventDefault();
  clearFeedback('task-form-feedback');

  const title = $('task-title').value.trim();
  const description = $('task-desc').value.trim();
  const subjectId = $('task-subject').value;
  const dueDate = $('task-due').value;
  const priority = $('task-priority').value;
  const status = $('task-status').value;

  let ok = true;
  if (!title) {
    setFieldInvalid($('task-title'), true);
    setFeedback('task-form-feedback', 'Please enter a task title.');
    ok = false;
  } else {
    setFieldInvalid($('task-title'), false);
  }
  if (dueDate && !isValidDateStr(dueDate)) {
    setFeedback('task-form-feedback', 'Please enter a valid due date.');
    ok = false;
  }
  if (!ok) return;

  const validPriority = ['High','Medium','Low'].indexOf(priority) !== -1 ? priority : 'Medium';
  const validStatus = ['Pending','In Progress','Completed'].indexOf(status) !== -1 ? status : 'Pending';
  const validSubject = subjectId && getSubjectById(subjectId) ? subjectId : '';

  if (editingTaskId) {
    const task = state.tasks.find(function (t) { return t.id === editingTaskId; });
    if (!task) { showToast('Task not found.', 'error'); return; }
    const wasCompleted = task.status === 'Completed';
    task.title = title;
    task.description = description;
    task.subjectId = validSubject;
    task.dueDate = dueDate || '';
    task.priority = validPriority;
    task.status = validStatus;
    if (validStatus === 'Completed' && !wasCompleted) task.completedAt = new Date().toISOString();
    if (validStatus !== 'Completed') task.completedAt = '';
    showToast('Task updated.', 'success');
  } else {
    state.tasks.unshift({
      id: uid('task'),
      title: title,
      description: description,
      subjectId: validSubject,
      dueDate: dueDate || '',
      priority: validPriority,
      status: validStatus,
      createdAt: new Date().toISOString(),
      completedAt: validStatus === 'Completed' ? new Date().toISOString() : ''
    });
    showToast('Task added.', 'success');
  }

  saveData();
  closeTaskModal();
  refreshSubjectSelects();
  renderAll();
}

function toggleTaskComplete(id) {
  const task = state.tasks.find(function (t) { return t.id === id; });
  if (!task) return;
  if (task.status === 'Completed') {
    task.status = 'Pending';
    task.completedAt = '';
  } else {
    task.status = 'Completed';
    task.completedAt = new Date().toISOString();
  }
  saveData();
  renderAll();
}

async function deleteTask(id) {
  const task = state.tasks.find(function (t) { return t.id === id; });
  if (!task) return;
  const ok = await showConfirm('Delete "' + task.title + '"? This cannot be undone.', { title: 'Delete Task', okText: 'Delete Task' });
  if (!ok) return;
  state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
  saveData();
  renderAll();
  showToast('Task deleted.', 'success');
}

function getFilteredTasks() {
  const q = $('task-search').value.trim().toLowerCase();
  const status = $('filter-status').value;
  const priority = $('filter-priority').value;
  const subject = $('filter-subject').value;

  return state.tasks.filter(function (t) {
    if (q) {
      const hay = (t.title + ' ' + (t.description || '')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    if (status !== 'all' && t.status !== status) return false;
    if (priority !== 'all' && t.priority !== priority) return false;
    if (subject !== 'all' && t.subjectId !== subject) return false;
    return true;
  }).sort(compareDueAsc);
}

function renderTasks() {
  const tbody = $('tasks-tbody');
  const empty = $('tasks-empty');
  const rows = getFilteredTasks();
  $('tasks-count-pill').textContent = rows.length + (rows.length === 1 ? ' task' : ' tasks');

  if (rows.length === 0) {
    tbody.innerHTML = '';
    empty.classList.add('is-visible');
    return;
  }

  empty.classList.remove('is-visible');
  tbody.innerHTML = rows.map(function (t) {
    const overdue = isOverdue(t);
    const subject = getSubjectById(t.subjectId);
    const subjectLabel = subject ? '<span class="subject-chip"><span class="subject-chip__dot subject-chip__dot--' + escapeHTML(subject.color) + '"></span>' + escapeHTML(subject.name) + '</span>' : '<span class="muted-note" style="margin:0">None</span>';
    const dueLabel = isValidDateStr(t.dueDate) ? formatDate(t.dueDate) : 'No due date';
    const dueClass = overdue ? 'date-badge date-badge--overdue' : (isDueSoon(t, 2) ? 'date-badge date-badge--soon' : 'date-badge');
    const dueExtra = overdue ? '<span class="status-badge status-badge--pending" style="margin-left:6px;background:var(--danger-soft);color:var(--danger);">Overdue</span>' : '';
    const priorityClass = t.priority === 'High' ? 'priority-badge priority-badge--high' : (t.priority === 'Low' ? 'priority-badge priority-badge--low' : 'priority-badge priority-badge--medium');
    const statusClass = t.status === 'Completed' ? 'status-badge status-badge--completed' : (t.status === 'In Progress' ? 'status-badge status-badge--progress' : 'status-badge status-badge--pending');
    const checked = t.status === 'Completed' ? 'checked' : '';
    const desc = t.description ? '<span class="task-desc-cell">' + escapeHTML(t.description) + '</span>' : '';

    return '<tr>' +
      '<td class="col-check">' +
        '<label class="check-wrap" title="Mark as completed">' +
          '<input type="checkbox" data-action="toggle-task" data-id="' + escapeHTML(t.id) + '" ' + checked + '>' +
          '<span class="check-ui" aria-hidden="true"></span>' +
        '</label>' +
      '</td>' +
      '<td><div class="task-title-cell">' + escapeHTML(t.title) + '</div>' + desc + '</td>' +
      '<td>' + subjectLabel + '</td>' +
      '<td><span class="' + dueClass + '">' + escapeHTML(dueLabel) + '</span>' + dueExtra + '</td>' +
      '<td><span class="' + priorityClass + '">' + escapeHTML(t.priority) + '</span></td>' +
      '<td><span class="' + statusClass + '">' + escapeHTML(t.status) + '</span></td>' +
      '<td class="col-actions"><div class="table-actions">' +
        '<button class="action-btn" type="button" data-action="edit-task" data-id="' + escapeHTML(t.id) + '">Edit</button>' +
        '<button class="action-btn action-btn--danger" type="button" data-action="delete-task" data-id="' + escapeHTML(t.id) + '">Delete</button>' +
      '</div></td>' +
    '</tr>';
  }).join('');
}

function clearTaskFilters() {
  $('task-search').value = '';
  $('filter-status').value = 'all';
  $('filter-priority').value = 'all';
  $('filter-subject').value = 'all';
  renderTasks();
}
/* ===========================
   SUBJECTS
   =========================== */
function openSubjectModal(subjectId) {
  editingSubjectId = subjectId || null;
  clearFeedback('subject-form-feedback');
  $('subject-name').classList.remove('is-invalid');

  if (editingSubjectId) {
    const sub = getSubjectById(editingSubjectId);
    if (!sub) { showToast('Subject not found.', 'error'); return; }
    $('subject-modal-title').textContent = 'Edit Subject';
    $('subject-id').value = sub.id;
    $('subject-name').value = sub.name;
    $('subject-color').value = sub.color;
  } else {
    $('subject-modal-title').textContent = 'Add Subject';
    $('subject-id').value = '';
    $('subject-form').reset();
    $('subject-color').value = 'blue';
  }
  openModal('subject-modal');
  setTimeout(function () { $('subject-name').focus(); }, 60);
}

function closeSubjectModal() {
  closeModal('subject-modal');
  editingSubjectId = null;
  clearFeedback('subject-form-feedback');
  $('subject-name').classList.remove('is-invalid');
}

function saveSubjectFromForm(e) {
  e.preventDefault();
  clearFeedback('subject-form-feedback');
  const name = $('subject-name').value.trim();
  const color = $('subject-color').value;
  const allowed = ['blue','green','amber','red','purple','teal'];

  if (!name) {
    setFieldInvalid($('subject-name'), true);
    setFeedback('subject-form-feedback', 'Please enter a subject name.');
    return;
  }
  setFieldInvalid($('subject-name'), false);

  // Prevent duplicate names (case-insensitive), excluding the one being edited.
  const duplicate = state.subjects.some(function (s) {
    return s.name.toLowerCase() === name.toLowerCase() && s.id !== editingSubjectId;
  });
  if (duplicate) {
    setFieldInvalid($('subject-name'), true);
    setFeedback('subject-form-feedback', 'A subject with this name already exists.');
    return;
  }

  if (editingSubjectId) {
    const sub = getSubjectById(editingSubjectId);
    if (!sub) { showToast('Subject not found.', 'error'); return; }
    sub.name = name;
    sub.color = allowed.indexOf(color) !== -1 ? color : 'blue';
    showToast('Subject updated.', 'success');
  } else {
    state.subjects.push({
      id: uid('sub'),
      name: name,
      color: allowed.indexOf(color) !== -1 ? color : 'blue'
    });
    showToast('Subject added.', 'success');
  }

  saveData();
  closeSubjectModal();
  refreshSubjectSelects();
  renderAll();
}

async function deleteSubject(id) {
  const sub = getSubjectById(id);
  if (!sub) return;
  const count = state.tasks.filter(function (t) { return t.subjectId === id; }).length;
  const msg = 'Delete "' + sub.name + '"?' + (count ? ' ' + count + ' task(s) will remain but lose this subject link.' : '');
  const ok = await showConfirm(msg, { title: 'Delete Subject', okText: 'Delete Subject' });
  if (!ok) return;
  state.subjects = state.subjects.filter(function (s) { return s.id !== id; });
  // Unlink tasks and notes (keep them, per "do not remove working features/data").
  state.tasks.forEach(function (t) { if (t.subjectId === id) t.subjectId = ''; });
  state.notes.forEach(function (n) { if (n.subjectId === id) n.subjectId = ''; });
  saveData();
  refreshSubjectSelects();
  renderAll();
  showToast('Subject deleted.', 'success');
}

function renderSubjects() {
  const grid = $('subjects-grid');
  const empty = $('subjects-empty');

  if (state.subjects.length === 0) {
    grid.innerHTML = '';
    empty.classList.add('is-visible');
    return;
  }
  empty.classList.remove('is-visible');

  grid.innerHTML = state.subjects.map(function (s) {
    const tasks = state.tasks.filter(function (t) { return t.subjectId === s.id; });
    const total = tasks.length;
    const completed = tasks.filter(function (t) { return t.status === 'Completed'; }).length;
    const pending = total - completed;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return '<div class="subject-card">' +
      '<div class="subject-card__top">' +
        '<div class="subject-card__name-wrap">' +
          '<span class="subject-card__dot subject-card__dot--' + escapeHTML(s.color) + '"></span>' +
          '<div style="min-width:0">' +
            '<p class="subject-card__name">' + escapeHTML(s.name) + '</p>' +
            '<p class="subject-card__count">' + total + (total === 1 ? ' task' : ' tasks') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="subject-card__actions">' +
          '<button class="action-btn" type="button" data-action="edit-subject" data-id="' + escapeHTML(s.id) + '">Edit</button>' +
          '<button class="action-btn action-btn--danger" type="button" data-action="delete-subject" data-id="' + escapeHTML(s.id) + '">Delete</button>' +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="subject-card__progress-label"><span>Completion</span><strong>' + pct + '%</strong></div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
      '</div>' +
      '<div class="subject-card__stats">' +
        '<span>Completed<strong>' + completed + '</strong></span>' +
        '<span>Pending<strong>' + pending + '</strong></span>' +
      '</div>' +
    '</div>';
  }).join('');
}
/* ===========================
   DASHBOARD
   =========================== */
function renderDashboard() {
  const total = state.tasks.length;
  const completed = state.tasks.filter(function (t) { return t.status === 'Completed'; }).length;
  const inProgress = state.tasks.filter(function (t) { return t.status === 'In Progress'; }).length;
  const pending = state.tasks.filter(function (t) { return t.status === 'Pending'; }).length;
  const overdue = state.tasks.filter(function (t) { return isOverdue(t); }).length;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

  $('dash-total').textContent = total;
  $('dash-completed').textContent = completed;
  $('dash-pending').textContent = pending + inProgress; // "open" tasks
  $('dash-overdue').textContent = overdue;
  $('dash-percent').textContent = pct + '%';
  $('dash-percent-pill').textContent = pct + '%';
  $('dash-progress-bar').style.width = pct + '%';
  $('dash-progress-ring').style.setProperty('--pct', String(pct));
  $('dash-legend-completed').textContent = completed;
  $('dash-legend-progress').textContent = inProgress;
  $('dash-legend-pending').textContent = pending;
  $('dash-legend-overdue').textContent = overdue;
  $('dash-progress-note').textContent = total === 0
    ? 'Add tasks to start tracking your progress.'
    : completed + ' of ' + total + ' task' + (total === 1 ? '' : 's') + ' completed.';

  // Status chart (relative to total tasks, min denominator 1)
  const denom = total || 1;
  setBar('chart-pending-val', 'chart-pending-bar', pending, denom);
  setBar('chart-progress-val', 'chart-progress-bar', inProgress, denom);
  setBar('chart-completed-val', 'chart-completed-bar', completed, denom);
  setBar('chart-overdue-val', 'chart-overdue-bar', overdue, denom);

  // Upcoming deadlines (next 7 days incl today, not completed), sorted by date
  const upcoming = state.tasks
    .filter(function (t) { return t.status !== 'Completed' && isValidDateStr(t.dueDate) && isDueSoon(t, 7); })
    .sort(compareDueAsc)
    .slice(0, 6);
  $('dash-upcoming-count').textContent = upcoming.length;
  renderSimpleTaskList('dash-upcoming-list', 'dash-upcoming-empty', upcoming, function (t) {
    return { meta: subjectName(t.subjectId) + ' �?' + relativeDueLabel(t.dueDate), side: formatDate(t.dueDate), sideClass: isDueSoon(t, 1) ? 'date-badge date-badge--soon' : 'date-badge' };
  });

  // Overdue
  const overdueTasks = state.tasks.filter(isOverdue).sort(compareDueAsc).slice(0, 5);
  renderSimpleTaskList('dash-overdue-list', 'dash-overdue-empty', overdueTasks, function (t) {
    return { meta: subjectName(t.subjectId) + ' �?' + relativeDueLabel(t.dueDate), side: formatDate(t.dueDate), sideClass: 'date-badge date-badge--overdue' };
  });

  // Due soon (next 3 days)
  const soonTasks = state.tasks.filter(function (t) { return isDueSoon(t, 3); }).sort(compareDueAsc).slice(0, 5);
  renderSimpleTaskList('dash-soon-list', 'dash-soon-empty', soonTasks, function (t) {
    return { meta: subjectName(t.subjectId) + ' �?' + relativeDueLabel(t.dueDate), side: formatDate(t.dueDate), sideClass: 'date-badge date-badge--soon' };
  });
}

function setBar(valId, barId, value, total) {
  $(valId).textContent = value;
  const pct = total === 0 ? 0 : Math.round((value / total) * 100);
  $(barId).style.width = pct + '%';
}

function renderSimpleTaskList(listId, emptyId, tasks, metaFn) {
  const list = $(listId);
  const empty = $(emptyId);
  if (!tasks.length) {
    list.innerHTML = '';
    empty.classList.add('is-visible');
    return;
  }
  empty.classList.remove('is-visible');
  list.innerHTML = tasks.map(function (t) {
    const info = metaFn(t);
    return '<li class="simple-list__item">' +
      '<div class="simple-list__main">' +
        '<p class="simple-list__title">' + escapeHTML(t.title) + '</p>' +
        '<p class="simple-list__meta">' + escapeHTML(info.meta) + '</p>' +
      '</div>' +
      '<div class="simple-list__side"><span class="' + (info.sideClass || 'date-badge') + '">' + escapeHTML(info.side) + '</span></div>' +
    '</li>';
  }).join('');
}
/* ===========================
   CALENDAR
   =========================== */
function renderCalendar() {
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  $('cal-month-label').textContent = monthNames[calendarMonth] + ' ' + calendarYear;

  const grid = $('calendar-grid');
  const firstDay = new Date(calendarYear, calendarMonth, 1);
  const lastDay = new Date(calendarYear, calendarMonth + 1, 0);
  const startDow = firstDay.getDay(); // 0=Sun
  const daysInMonth = lastDay.getDate();
  const prevLast = new Date(calendarYear, calendarMonth, 0).getDate();

  const cells = [];
  // Previous month padding
  for (let i = startDow - 1; i >= 0; i--) {
    const day = prevLast - i;
    const d = new Date(calendarYear, calendarMonth - 1, day);
    cells.push({ date: d, outside: true });
  }
  // Current month
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: new Date(calendarYear, calendarMonth, day), outside: false });
  }
  // Next month padding to fill 6 rows (42 cells) for stable layout
  const total = Math.ceil(cells.length / 7) * 7;
  let nextDay = 1;
  while (cells.length < total) {
    cells.push({ date: new Date(calendarYear, calendarMonth + 1, nextDay++), outside: true });
  }

  const today = todayStr();
  // If selected date is not in current month view, keep it but highlight when visible.
  grid.innerHTML = cells.map(function (cell) {
    const dateStr = toDateStr(cell.date);
    const dayTasks = state.tasks.filter(function (t) { return t.dueDate === dateStr; });
    const hasOverdue = dayTasks.some(function (t) { return isOverdue(t); });
    const allDone = dayTasks.length > 0 && dayTasks.every(function (t) { return t.status === 'Completed'; });
    const classes = ['cal-cell'];
    if (cell.outside) classes.push('is-outside');
    if (dateStr === today) classes.push('is-today');
    if (dateStr === selectedCalendarDate) classes.push('is-selected');

    let indicators = '';
    if (dayTasks.length > 0) {
      const dots = dayTasks.slice(0, 4).map(function (t) {
        const dotClass = t.status === 'Completed' ? 'cal-dot cal-dot--done' : (isOverdue(t) ? 'cal-dot cal-dot--overdue' : 'cal-dot');
        return '<span class="' + dotClass + '"></span>';
      }).join('');
      const extra = dayTasks.length > 4 ? '<span class="cal-cell__count">+' + (dayTasks.length - 4) + '</span>' : '';
      indicators = '<div class="cal-cell__dots">' + dots + extra + '</div>';
    } else {
      // spacer to keep height consistent
      indicators = '<div class="cal-cell__dots" aria-hidden="true"></div>';
    }

    const label = cell.date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) + (dayTasks.length ? ', ' + dayTasks.length + ' task(s)' : '');
    return '<button type="button" class="' + classes.join(' ') + '" data-action="select-date" data-date="' + dateStr + '" aria-label="' + escapeHTML(label) + '">' +
      '<span class="cal-cell__day">' + cell.date.getDate() + '</span>' +
      indicators +
    '</button>';
  }).join('');

  renderCalendarDayDetails();
}

function renderCalendarDayDetails() {
  const dateStr = selectedCalendarDate;
  const isValid = isValidDateStr(dateStr);
  const label = isValid ? formatDateLong(dateStr) : 'Select a date';
  $('cal-detail-title').textContent = label;
  $('cal-detail-subtitle').textContent = isValid ? 'Tasks due on this day' : 'Pick a day to see tasks.';

  const list = $('cal-day-list');
  const empty = $('cal-day-empty');
  const tasks = state.tasks.filter(function (t) { return t.dueDate === dateStr; }).sort(compareDueAsc);

  if (!tasks.length) {
    list.innerHTML = '';
    empty.classList.add('is-visible');
    empty.textContent = isValid ? 'No tasks due on this date.' : 'Select a date to view tasks.';
    return;
  }
  empty.classList.remove('is-visible');
  list.innerHTML = tasks.map(function (t) {
    const overdue = isOverdue(t);
    const statusClass = t.status === 'Completed' ? 'status-badge status-badge--completed' : (t.status === 'In Progress' ? 'status-badge status-badge--progress' : 'status-badge status-badge--pending');
    const metaParts = [subjectName(t.subjectId), t.priority + ' priority'];
    if (overdue) metaParts.push('Overdue');
    return '<li class="task-list__item">' +
      '<div class="task-list__main">' +
        '<p class="task-list__title">' + escapeHTML(t.title) + '</p>' +
        '<p class="task-list__meta"><span class="' + statusClass + '">' + escapeHTML(t.status) + '</span><span>' + escapeHTML(metaParts.join(' · ')) + '</span></p>' +
      '</div>' +
      '<div class="task-list__actions">' +
        '<button class="action-btn" type="button" data-action="edit-task" data-id="' + escapeHTML(t.id) + '">Edit</button>' +
      '</div>' +
    '</li>';
  }).join('');
}

function goToCalendarMonth(delta) {
  const d = new Date(calendarYear, calendarMonth + delta, 1);
  calendarMonth = d.getMonth();
  calendarYear = d.getFullYear();
  renderCalendar();
}

function goToCalendarToday() {
  const now = new Date();
  calendarMonth = now.getMonth();
  calendarYear = now.getFullYear();
  selectedCalendarDate = toDateStr(now);
  renderCalendar();
}

function selectCalendarDate(dateStr) {
  if (!isValidDateStr(dateStr)) return;
  selectedCalendarDate = dateStr;
  const d = parseLocalDate(dateStr);
  calendarMonth = d.getMonth();
  calendarYear = d.getFullYear();
  renderCalendar();
}
/* ===========================
   TIMETABLE
   =========================== */
const WEEK_DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

function openSessionModal(sessionId, presetDay) {
  editingSessionId = sessionId || null;
  clearFeedback('session-form-feedback');
  $('session-subject').classList.remove('is-invalid');
  $('session-start').classList.remove('is-invalid');
  $('session-end').classList.remove('is-invalid');
  refreshTimetableSubjectSelect();

  if (editingSessionId) {
    const s = state.timetable.find(function (x) { return x.id === editingSessionId; });
    if (!s) { showToast('Session not found.', 'error'); return; }
    $('session-modal-title').textContent = 'Edit Study Session';
    $('session-id').value = s.id;
    $('session-day').value = s.day;
    setTimetableSubjectValue(s.subject);
    $('session-start').value = s.startTime;
    $('session-end').value = s.endTime;
  } else {
    $('session-modal-title').textContent = 'Add Study Session';
    $('session-id').value = '';
    $('session-form').reset();
    $('session-day').value = WEEK_DAYS.indexOf(presetDay) !== -1 ? presetDay : guessTodayDay();
    $('session-start').value = '09:00';
    $('session-end').value = '10:00';
    // Default subject selection
    const sel = $('session-subject');
    if (sel.options.length > 1) sel.selectedIndex = 1;
  }
  openModal('session-modal');
  setTimeout(function () { $('session-subject').focus(); }, 60);
}

function guessTodayDay() {
  const map = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  return map[new Date().getDay()];
}

function refreshTimetableSubjectSelect() {
  const sel = $('session-subject');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">Select a subject</option>';
  state.subjects.forEach(function (s) {
    const opt = document.createElement('option');
    opt.value = s.name;
    opt.textContent = s.name;
    sel.appendChild(opt);
  });
  // Keep a custom value if editing a session whose subject was removed/typed.
  if (prev && !Array.from(sel.options).some(function (o) { return o.value === prev; })) {
    const custom = document.createElement('option');
    custom.value = prev;
    custom.textContent = prev;
    sel.appendChild(custom);
  }
  if (prev) sel.value = prev;
}

function setTimetableSubjectValue(name) {
  const sel = $('session-subject');
  refreshTimetableSubjectSelect();
  if (!name) { sel.value = ''; return; }
  if (!Array.from(sel.options).some(function (o) { return o.value === name; })) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    sel.appendChild(opt);
  }
  sel.value = name;
}

function closeSessionModal() {
  closeModal('session-modal');
  editingSessionId = null;
  clearFeedback('session-form-feedback');
  $('session-subject').classList.remove('is-invalid');
  $('session-start').classList.remove('is-invalid');
  $('session-end').classList.remove('is-invalid');
}

function saveSessionFromForm(e) {
  e.preventDefault();
  clearFeedback('session-form-feedback');
  const day = $('session-day').value;
  const subject = $('session-subject').value.trim();
  const startTime = $('session-start').value;
  const endTime = $('session-end').value;

  let ok = true;
  if (!subject) { setFieldInvalid($('session-subject'), true); ok = false; } else { setFieldInvalid($('session-subject'), false); }
  if (!isValidTimeStr(startTime)) { setFieldInvalid($('session-start'), true); ok = false; } else { setFieldInvalid($('session-start'), false); }
  if (!isValidTimeStr(endTime)) { setFieldInvalid($('session-end'), true); ok = false; } else { setFieldInvalid($('session-end'), false); }
  if (!ok) { setFeedback('session-form-feedback', 'Please fill in subject, start time, and end time.'); return; }
  if (WEEK_DAYS.indexOf(day) === -1) { setFeedback('session-form-feedback', 'Please select a valid day.'); return; }
  if (endTime <= startTime) {
    setFieldInvalid($('session-end'), true);
    setFeedback('session-form-feedback', 'End time must be after start time.');
    return;
  }

  if (editingSessionId) {
    const s = state.timetable.find(function (x) { return x.id === editingSessionId; });
    if (!s) { showToast('Session not found.', 'error'); return; }
    s.day = day;
    s.subject = subject;
    s.startTime = startTime;
    s.endTime = endTime;
    showToast('Session updated.', 'success');
  } else {
    state.timetable.push({ id: uid('tt'), day: day, subject: subject, startTime: startTime, endTime: endTime });
    showToast('Session added.', 'success');
  }
  saveData();
  closeSessionModal();
  renderTimetable();
}

async function deleteSession(id) {
  const s = state.timetable.find(function (x) { return x.id === id; });
  if (!s) return;
  const ok = await showConfirm('Delete this study session (' + s.subject + ')?', { title: 'Delete Session', okText: 'Delete Session' });
  if (!ok) return;
  state.timetable = state.timetable.filter(function (x) { return x.id !== id; });
  saveData();
  renderTimetable();
  showToast('Session deleted.', 'success');
}

function renderTimetable() {
  const grid = $('timetable-grid');
  grid.innerHTML = WEEK_DAYS.map(function (day) {
    const sessions = state.timetable
      .filter(function (s) { return s.day === day; })
      .sort(function (a, b) { return a.startTime.localeCompare(b.startTime); });
    const body = sessions.length ? sessions.map(function (s) {
      return '<div class="session-card">' +
        '<p class="session-card__subject">' + escapeHTML(s.subject) + '</p>' +
        '<p class="session-card__time">' + escapeHTML(formatTime(s.startTime)) + ' - ' + escapeHTML(formatTime(s.endTime)) + '</p>' +
        '<div class="session-card__actions">' +
          '<button class="action-btn" type="button" data-action="edit-session" data-id="' + escapeHTML(s.id) + '">Edit</button>' +
          '<button class="action-btn action-btn--danger" type="button" data-action="delete-session" data-id="' + escapeHTML(s.id) + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('') : '<p class="timetable-empty">No sessions</p>';

    return '<div class="timetable-day">' +
      '<div class="timetable-day__header">' +
        '<span class="timetable-day__name">' + day.slice(0, 3) + '</span>' +
        '<span class="timetable-day__count">' + sessions.length + '</span>' +
      '</div>' +
      '<div class="timetable-day__body">' + body + '</div>' +
    '</div>';
  }).join('');
}
/* ===========================
   NOTES
   =========================== */
function getFilteredNotes() {
  const q = $('note-search').value.trim().toLowerCase();
  return state.notes
    .filter(function (n) {
      if (!q) return true;
      const hay = (n.title + ' ' + n.content).toLowerCase();
      return hay.indexOf(q) !== -1;
    })
    .sort(function (a, b) { return new Date(b.updatedAt) - new Date(a.updatedAt); });
}

function renderNotes() {
  refreshSubjectSelects();
  const list = $('notes-list');
  const empty = $('notes-empty');
  const notes = getFilteredNotes();
  $('notes-count-pill').textContent = state.notes.length;

  if (notes.length === 0) {
    list.innerHTML = '';
    empty.classList.add('is-visible');
    empty.textContent = state.notes.length === 0 ? 'No notes yet. Create one to get started.' : 'No notes match your search.';
  } else {
    empty.classList.remove('is-visible');
    list.innerHTML = notes.map(function (n) {
      const active = n.id === activeNoteId ? ' is-active' : '';
      const preview = (n.content || '').trim() || 'No content yet.';
      const date = formatDate((n.updatedAt || n.createdAt || '').slice(0, 10));
      const sub = getSubjectById(n.subjectId);
      const subHtml = sub ? '<span class="subject-chip note-list-item__subject"><span class="subject-chip__dot subject-chip__dot--' + escapeHTML(sub.color) + '"></span>' + escapeHTML(sub.name) + '</span>' : '<span class="note-list-item__subject muted-note" style="margin:0">No subject</span>';
      return '<li class="note-list-item' + active + '" data-action="select-note" data-id="' + escapeHTML(n.id) + '">' +
        '<div class="note-list-item__top">' +
          '<p class="note-list-item__title">' + escapeHTML(n.title || 'Untitled Note') + '</p>' +
          '<span class="note-list-item__date">' + escapeHTML(date) + '</span>' +
        '</div>' +
        '<p class="note-list-item__preview">' + escapeHTML(preview) + '</p>' +
        subHtml +
      '</li>';
    }).join('');
  }

  renderNoteEditor();
}

function renderNoteEditor() {
  const editor = $('note-editor');
  const placeholder = $('note-editor-placeholder');
  const deleteBtn = $('btn-delete-note');
  const note = state.notes.find(function (n) { return n.id === activeNoteId; });

  if (!note) {
    editor.classList.add('is-hidden');
    placeholder.classList.add('is-visible');
    deleteBtn.disabled = true;
    deleteBtn.style.opacity = '0.5';
    $('note-editor-subtitle').textContent = 'Create or select a note.';
    $('note-meta').textContent = 'No note selected.';
    clearFeedback('note-feedback');
    return;
  }

  deleteBtn.disabled = false;
  deleteBtn.style.opacity = '';
  editor.classList.remove('is-hidden');
  placeholder.classList.remove('is-visible');
  $('note-editor-subtitle').textContent = 'Editing note';
  $('note-title').value = note.title;
  $('note-subject').value = note.subjectId && getSubjectById(note.subjectId) ? note.subjectId : '';
  $('note-content').value = note.content;
  $('note-meta').textContent = 'Last updated: ' + new Date(note.updatedAt).toLocaleString();
  clearFeedback('note-feedback');
}

function openNewNote() {
  // Create immediately so it feels like a real app note.
  const note = {
    id: uid('note'),
    title: 'Untitled Note',
    subjectId: '',
    content: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  state.notes.unshift(note);
  activeNoteId = note.id;
  saveData();
  renderNotes();
  $('note-title').focus();
  $('note-title').select();
  showToast('Note created.', 'success');
}

function selectNote(id) {
  activeNoteId = id;
  renderNotes();
}

function saveActiveNote(showMessage) {
  const note = state.notes.find(function (n) { return n.id === activeNoteId; });
  if (!note) {
    if (showMessage) showToast('Select or create a note first.', 'error');
    return;
  }
  const title = $('note-title').value.trim();
  if (!title) {
    setFieldInvalid($('note-title'), true);
    setFeedback('note-feedback', 'Please enter a note title.');
    if (showMessage) $('note-title').focus();
    return;
  }
  setFieldInvalid($('note-title'), false);
  note.title = title;
  note.subjectId = $('note-subject').value && getSubjectById($('note-subject').value) ? $('note-subject').value : '';
  note.content = $('note-content').value;
  note.updatedAt = new Date().toISOString();
  saveData();
  clearFeedback('note-feedback');
  $('note-meta').textContent = 'Last updated: ' + new Date(note.updatedAt).toLocaleString();
  renderNotesListOnly();
  if (showMessage) showToast('Note saved.', 'success');
}

function renderNotesListOnly() {
  // Re-render the list without clobbering editor focus/values.
  const list = $('notes-list');
  const empty = $('notes-empty');
  const notes = getFilteredNotes();
  $('notes-count-pill').textContent = state.notes.length;
  if (notes.length === 0) {
    list.innerHTML = '';
    empty.classList.add('is-visible');
    return;
  }
  empty.classList.remove('is-visible');
  list.innerHTML = notes.map(function (n) {
    const active = n.id === activeNoteId ? ' is-active' : '';
    const preview = (n.content || '').trim() || 'No content yet.';
    const date = formatDate((n.updatedAt || n.createdAt || '').slice(0, 10));
    const sub = getSubjectById(n.subjectId);
    const subHtml = sub ? '<span class="subject-chip note-list-item__subject"><span class="subject-chip__dot subject-chip__dot--' + escapeHTML(sub.color) + '"></span>' + escapeHTML(sub.name) + '</span>' : '<span class="note-list-item__subject muted-note" style="margin:0">No subject</span>';
    return '<li class="note-list-item' + active + '" data-action="select-note" data-id="' + escapeHTML(n.id) + '">' +
      '<div class="note-list-item__top">' +
        '<p class="note-list-item__title">' + escapeHTML(n.title || 'Untitled Note') + '</p>' +
        '<span class="note-list-item__date">' + escapeHTML(date) + '</span>' +
      '</div>' +
      '<p class="note-list-item__preview">' + escapeHTML(preview) + '</p>' +
      subHtml +
    '</li>';
  }).join('');
}

function queueNoteAutosave() {
  clearTimeout(noteAutosaveTimer);
  noteAutosaveTimer = setTimeout(function () { saveActiveNote(false); }, 700);
}

async function deleteActiveNote() {
  const note = state.notes.find(function (n) { return n.id === activeNoteId; });
  if (!note) { showToast('No note selected.', 'error'); return; }
  const ok = await showConfirm('Delete "' + note.title + '"?', { title: 'Delete Note', okText: 'Delete Note' });
  if (!ok) return;
  state.notes = state.notes.filter(function (n) { return n.id !== activeNoteId; });
  activeNoteId = state.notes.length ? state.notes[0].id : null;
  saveData();
  renderNotes();
  showToast('Note deleted.', 'success');
}
/* ===========================
   PROGRESS
   =========================== */
function renderProgress() {
  const total = state.tasks.length;
  const completed = state.tasks.filter(function (t) { return t.status === 'Completed'; }).length;
  const active = total - completed;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

  $('prog-overall').textContent = pct + '%';
  $('prog-overall-note').textContent = completed + ' of ' + total + ' task' + (total === 1 ? '' : 's') + ' completed';
  $('prog-completed').textContent = completed;
  $('prog-pending').textContent = active;
  $('prog-percent-pill').textContent = pct + '%';
  $('prog-ring-val').textContent = pct + '%';
  $('prog-ring').style.setProperty('--pct', String(pct));
  $('prog-bar').style.width = pct + '%';
  $('prog-bar-note').textContent = total === 0 ? 'Add tasks to start tracking progress.' : (active === 0 ? 'All tasks completed. Great work!' : active + ' task' + (active === 1 ? '' : 's') + ' still in progress.');

  renderWeeklyChart();
  renderSubjectProgress();
}

function renderWeeklyChart() {
  renderWeeklyChartInto('weekly-chart');
  renderWeeklyChartInto('dash-weekly-chart');
}

function renderWeeklyChartInto(containerId) {
  const container = $(containerId);
  if (!container) return;
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0,0,0,0);
    const key = toDateStr(d);
    const label = d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3);
    const count = state.tasks.filter(function (t) {
      return t.status === 'Completed' && typeof t.completedAt === 'string' && t.completedAt.slice(0, 10) === key;
    }).length;
    days.push({ label: label, count: count });
  }
  const max = Math.max(1, ...days.map(function (d) { return d.count; }));
  container.innerHTML = days.map(function (d) {
    const h = d.count === 0 ? 0 : Math.max(6, Math.round((d.count / max) * 100));
    return '<div class="weekly-bar-col">' +
      '<span class="weekly-bar-col__value">' + d.count + '</span>' +
      '<div class="weekly-bar-col__track" aria-label="' + escapeHTML(d.label) + ': ' + d.count + ' completed">' +
        '<div class="weekly-bar-col__fill" style="height:' + h + '%"></div>' +
      '</div>' +
      '<span class="weekly-bar-col__label">' + escapeHTML(d.label) + '</span>' +
    '</div>';
  }).join('');
}

function renderSubjectProgress() {
  const list = $('subject-progress-list');
  const empty = $('subject-progress-empty');
  if (state.subjects.length === 0) {
    list.innerHTML = '';
    empty.classList.add('is-visible');
    return;
  }
  empty.classList.remove('is-visible');
  list.innerHTML = state.subjects.map(function (s) {
    const tasks = state.tasks.filter(function (t) { return t.subjectId === s.id; });
    const total = tasks.length;
    const completed = tasks.filter(function (t) { return t.status === 'Completed'; }).length;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return '<div class="subject-progress-item">' +
      '<div>' +
        '<div class="subject-progress-item__name">' +
          '<span class="subject-chip__dot subject-chip__dot--' + escapeHTML(s.color) + '"></span>' +
          '<span>' + escapeHTML(s.name) + '</span>' +
        '</div>' +
        '<span class="subject-progress-item__meta">' + completed + ' / ' + total + ' completed</span>' +
      '</div>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="subject-progress-item__pct">' + pct + '%</div>' +
    '</div>';
  }).join('');
}
/* ===========================
   SETTINGS (export/import/clear)
   =========================== */
function renderSettings() {
  // Theme toggle reflects actual state.
  applyTheme(state.settings.theme);
}

function exportData() {
  try {
    const payload = {
      app: 'StudyFlow',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = toDateStr(new Date());
    a.href = url;
    a.download = 'studyflow-backup-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Data exported.', 'success');
  } catch (err) {
    showToast('Export failed.', 'error');
  }
}

function importDataFromFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    try {
      const parsed = safeParse(String(ev.target.result || ''));
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid file');
      const incoming = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

      // Validate and normalize. We accept partial data (e.g. just tasks).
      const next = defaultData();
      if (Array.isArray(incoming.tasks)) next.tasks = incoming.tasks.map(normalizeTask).filter(Boolean);
      if (Array.isArray(incoming.subjects)) next.subjects = incoming.subjects.map(normalizeSubject).filter(Boolean);
      if (Array.isArray(incoming.timetable)) next.timetable = incoming.timetable.map(normalizeSession).filter(Boolean);
      if (Array.isArray(incoming.notes)) next.notes = incoming.notes.map(normalizeNote).filter(Boolean);
      if (incoming.settings && incoming.settings.theme === 'dark') next.settings.theme = 'dark';

      // Basic sanity: must have expected top-level shape in some form
      const hasAny = Array.isArray(incoming.tasks) || Array.isArray(incoming.subjects) || Array.isArray(incoming.timetable) || Array.isArray(incoming.notes) || (incoming.settings && typeof incoming.settings === 'object');
      if (!hasAny) throw new Error('No recognizable data');

      state = next;
      // Make sure references to missing subjects don't break UI (they are handled gracefully).
      activeNoteId = state.notes.length ? state.notes[0].id : null;
      saveData();
      refreshSubjectSelects();
      renderAll();
      applyTheme(state.settings.theme);
      showToast('Data imported successfully.', 'success');
    } catch (err) {
      showToast('Import failed. Please choose a valid backup file.', 'error');
    } finally {
      $('import-file').value = '';
    }
  };
  reader.readAsText(file);
}

async function clearAllData() {
  const ok = await showConfirm('This will permanently delete all tasks, subjects, notes, timetable sessions, and settings from this browser.', {
    title: 'Clear All Data',
    okText: 'Clear Everything',
    okClass: 'btn--danger'
  });
  if (!ok) return;
  state = defaultData();
  activeNoteId = null;
  editingTaskId = null;
  editingSubjectId = null;
  editingSessionId = null;
  saveData();
  refreshSubjectSelects();
  renderAll();
  applyTheme(state.settings.theme);
  showToast('All data cleared.', 'success');
}
/* ===========================
   EVENT WIRING
   =========================== */
function bindEvents() {
  // Sidebar navigation
  document.querySelectorAll('.nav-item[data-page]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showPage(btn.getAttribute('data-page'));
    });
  });

  // Mobile sidebar
  $('mobile-menu-btn').addEventListener('click', function () {
    if ($('sidebar').classList.contains('is-open')) closeSidebar(); else openSidebar();
  });
  $('sidebar-overlay').addEventListener('click', closeSidebar);

  // Topbar theme button
  $('topbar-theme-btn').addEventListener('click', toggleTheme);

  // Task controls
  $('btn-add-task').addEventListener('click', function () { openTaskModal(null); });
  $('task-form').addEventListener('submit', saveTaskFromForm);
  $('task-modal-close').addEventListener('click', closeTaskModal);
  $('task-cancel-btn').addEventListener('click', closeTaskModal);
  setupModalOverlayClose('task-modal', closeTaskModal);
  $('task-title').addEventListener('input', function () { setFieldInvalid($('task-title'), false); });

  $('task-search').addEventListener('input', renderTasks);
  $('filter-status').addEventListener('change', renderTasks);
  $('filter-priority').addEventListener('change', renderTasks);
  $('filter-subject').addEventListener('change', renderTasks);
  $('btn-clear-filters').addEventListener('click', clearTaskFilters);

  // Delegate task table actions
  $('tasks-tbody').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');
    if (action === 'edit-task') openTaskModal(id);
    if (action === 'delete-task') deleteTask(id);
  });
  $('tasks-tbody').addEventListener('change', function (e) {
    const input = e.target.closest('[data-action="toggle-task"]');
    if (input) toggleTaskComplete(input.getAttribute('data-id'));
  });

  // Subjects
  $('btn-add-subject').addEventListener('click', function () { openSubjectModal(null); });
  $('btn-add-subject-empty').addEventListener('click', function () { openSubjectModal(null); });
  $('subject-form').addEventListener('submit', saveSubjectFromForm);
  $('subject-modal-close').addEventListener('click', closeSubjectModal);
  $('subject-cancel-btn').addEventListener('click', closeSubjectModal);
  setupModalOverlayClose('subject-modal', closeSubjectModal);
  $('subject-name').addEventListener('input', function () { setFieldInvalid($('subject-name'), false); });

  $('subjects-grid').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');
    if (action === 'edit-subject') openSubjectModal(id);
    if (action === 'delete-subject') deleteSubject(id);
  });

  // Calendar
  $('cal-prev').addEventListener('click', function () { goToCalendarMonth(-1); });
  $('cal-next').addEventListener('click', function () { goToCalendarMonth(1); });
  $('cal-today-btn').addEventListener('click', goToCalendarToday);
  $('cal-add-task-btn').addEventListener('click', function () { openTaskModal(null, selectedCalendarDate); });
  $('calendar-grid').addEventListener('click', function (e) {
    const cell = e.target.closest('[data-action="select-date"]');
    if (cell) selectCalendarDate(cell.getAttribute('data-date'));
  });
  $('cal-day-list').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action="edit-task"]');
    if (btn) openTaskModal(btn.getAttribute('data-id'));
  });

  // Timetable
  $('btn-add-session').addEventListener('click', function () { openSessionModal(null); });
  $('session-form').addEventListener('submit', saveSessionFromForm);
  $('session-modal-close').addEventListener('click', closeSessionModal);
  $('session-cancel-btn').addEventListener('click', closeSessionModal);
  setupModalOverlayClose('session-modal', closeSessionModal);
  $('session-subject').addEventListener('input', function () { setFieldInvalid($('session-subject'), false); });
  $('timetable-grid').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const id = btn.getAttribute('data-id');
    if (action === 'edit-session') openSessionModal(id);
    if (action === 'delete-session') deleteSession(id);
  });

  // Notes
  $('btn-add-note').addEventListener('click', openNewNote);
  $('btn-save-note').addEventListener('click', function () { saveActiveNote(true); });
  $('btn-delete-note').addEventListener('click', deleteActiveNote);
  $('note-search').addEventListener('input', renderNotes);
  $('notes-list').addEventListener('click', function (e) {
    const item = e.target.closest('[data-action="select-note"]');
    if (!item) return;
    const id = item.getAttribute('data-id');
    if (id === activeNoteId) return;
    // Save current note quietly before switching
    if (activeNoteId) saveActiveNote(false);
    selectNote(id);
  });
  $('note-title').addEventListener('input', function () {
    setFieldInvalid($('note-title'), false);
    queueNoteAutosave();
  });
  $('note-content').addEventListener('input', queueNoteAutosave);
  $('note-subject').addEventListener('change', function () { saveActiveNote(false); });

  // Settings
  $('theme-toggle').addEventListener('click', toggleTheme);
  $('btn-export').addEventListener('click', exportData);
  $('btn-import').addEventListener('click', function () { $('import-file').click(); });
  $('import-file').addEventListener('change', function (e) {
    const file = e.target.files && e.target.files[0];
    importDataFromFile(file);
  });
  $('btn-clear-data').addEventListener('click', clearAllData);

  // Confirm modal
  $('confirm-modal-close').addEventListener('click', function () { resolveConfirm(false); });
  $('confirm-cancel-btn').addEventListener('click', function () { resolveConfirm(false); });
  $('confirm-ok-btn').addEventListener('click', function () { resolveConfirm(true); });
  setupModalOverlayClose('confirm-modal', function () { resolveConfirm(false); });

  // Global keyboard handling
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if ($('confirm-modal').classList.contains('is-open')) { resolveConfirm(false); return; }
      if ($('session-modal').classList.contains('is-open')) { closeSessionModal(); return; }
      if ($('subject-modal').classList.contains('is-open')) { closeSubjectModal(); return; }
      if ($('task-modal').classList.contains('is-open')) { closeTaskModal(); return; }
      if ($('sidebar').classList.contains('is-open')) { closeSidebar(); return; }
    }
  });
}

/* ===========================
   INIT
   =========================== */
function init() {
  // Seed a couple of helpful defaults only when there is no data at all (fresh install).
  // Do NOT seed if user already had data (including migrated data).
  seedIfEmpty();

  applyTheme(state.settings.theme);
  renderTopDate();
  refreshSubjectSelects();
  bindEvents();
  renderAll();
  showPage('dashboard');
}

function seedIfEmpty() {
  const hasAnything = state.tasks.length || state.subjects.length || state.notes.length || state.timetable.length;
  const hadOldData = !!localStorage.getItem(OLD_KEY);
  if (hasAnything || hadOldData) return;

  // Create gentle starter content so pages are not blank on first open.
  const subMath = { id: uid('sub'), name: 'Mathematics', color: 'blue' };
  const subEng = { id: uid('sub'), name: 'English', color: 'green' };
  const subSci = { id: uid('sub'), name: 'Science', color: 'purple' };
  state.subjects = [subMath, subEng, subSci];

  const today = new Date();
  const d1 = new Date(today); d1.setDate(d1.getDate() + 1);
  const d2 = new Date(today); d2.setDate(d2.getDate() + 3);
  const d3 = new Date(today); d3.setDate(d3.getDate() - 1);
  state.tasks = [
    { id: uid('task'), title: 'Complete algebra exercise', description: 'Chapter 4, questions 1-10', subjectId: subMath.id, dueDate: toDateStr(d1), priority: 'High', status: 'In Progress', createdAt: new Date().toISOString(), completedAt: '' },
    { id: uid('task'), title: 'Read English essay', description: 'Prepare notes for class discussion', subjectId: subEng.id, dueDate: toDateStr(d2), priority: 'Medium', status: 'Pending', createdAt: new Date().toISOString(), completedAt: '' },
    { id: uid('task'), title: 'Science lab report', description: 'Summarize experiment results', subjectId: subSci.id, dueDate: toDateStr(d3), priority: 'High', status: 'Pending', createdAt: new Date().toISOString(), completedAt: '' },
    { id: uid('task'), title: 'Review class notes', description: 'Quick review of this week\'s topics', subjectId: subMath.id, dueDate: toDateStr(today), priority: 'Low', status: 'Completed', createdAt: new Date().toISOString(), completedAt: new Date().toISOString() }
  ];

  state.timetable = [
    { id: uid('tt'), day: 'Monday', subject: 'Mathematics', startTime: '09:00', endTime: '10:30' },
    { id: uid('tt'), day: 'Wednesday', subject: 'English', startTime: '11:00', endTime: '12:00' },
    { id: uid('tt'), day: 'Friday', subject: 'Science', startTime: '14:00', endTime: '15:30' }
  ];

  state.notes = [
    { id: uid('note'), title: 'Study goals', subjectId: '', content: 'Focus on algebra this week. Finish the lab report before Friday.', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
  ];
  activeNoteId = state.notes[0].id;
  saveData();
}

document.addEventListener('DOMContentLoaded', init);
