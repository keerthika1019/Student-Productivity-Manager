@'
import sys
path = r"C:\Users\KiTE\Documents\StudentTaskManager\index.html"
html = r"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Student Productivity Management System</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar__brand">
        <div class="brand-mark" aria-hidden="true"><span class="brand-mark__icon">&#9670;</span></div>
        <div>
          <p class="brand-name">StudyFlow</p>
          <p class="brand-tag">Productivity System</p>
        </div>
      </div>
      <nav class="sidebar__nav" aria-label="Main navigation">
        <p class="nav-section-label">Menu</p>
        <button class="nav-item is-active" data-page="dashboard"><span class="nav-item__icon" aria-hidden="true">&#9632;</span><span class="nav-item__text">Dashboard</span></button>
        <button class="nav-item" data-page="tasks"><span class="nav-item__icon" aria-hidden="true">&#10003;</span><span class="nav-item__text">Tasks</span></button>
        <button class="nav-item" data-page="subjects"><span class="nav-item__icon" aria-hidden="true">&#9733;</span><span class="nav-item__text">Subjects</span></button>
        <button class="nav-item" data-page="calendar"><span class="nav-item__icon" aria-hidden="true">&#9634;</span><span class="nav-item__text">Calendar</span></button>
        <button class="nav-item" data-page="timetable"><span class="nav-item__icon" aria-hidden="true">&#9719;</span><span class="nav-item__text">Timetable</span></button>
        <button class="nav-item" data-page="notes"><span class="nav-item__icon" aria-hidden="true">&#9998;</span><span class="nav-item__text">Notes</span></button>
        <button class="nav-item" data-page="progress"><span class="nav-item__icon" aria-hidden="true">&#9650;</span><span class="nav-item__text">Progress</span></button>
        <button class="nav-item" data-page="settings"><span class="nav-item__icon" aria-hidden="true">&#9881;</span><span class="nav-item__text">Settings</span></button>
      </nav>
      <div class="sidebar__footer">
        <div class="sidebar-profile">
          <div class="sidebar-profile__avatar" aria-hidden="true">S</div>
          <div class="sidebar-profile__info">
            <p class="sidebar-profile__name">Student</p>
            <p class="sidebar-profile__meta">Local workspace</p>
          </div>
        </div>
      </div>
    </aside>
    <div class="sidebar-overlay" id="sidebar-overlay" aria-hidden="true"></div>
    <div class="main-wrap">
      <header class="topbar">
        <div class="topbar__left">
          <button class="icon-btn mobile-menu-btn" id="mobile-menu-btn" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false"><span></span><span></span><span></span></button>
          <div>
            <p class="topbar__eyebrow">Student Productivity Management System</p>
            <h1 class="topbar__title" id="page-title">Dashboard</h1>
          </div>
        </div>
        <div class="topbar__right">
          <div class="topbar__date" id="topbar-date"></div>
          <button class="btn btn--ghost btn--small topbar__theme-btn" id="topbar-theme-btn" type="button" aria-label="Toggle theme">
            <span id="topbar-theme-icon" aria-hidden="true">&#9790;</span>
            <span class="topbar__theme-text" id="topbar-theme-text">Dark mode</span>
          </button>
        </div>
      </header>
      <div id="toast" class="toast" role="status" aria-live="polite" aria-atomic="true"></div>
      <main class="main-content">

        <section class="page is-active" id="page-dashboard">
          <div class="page-header">
            <div>
              <h2 class="page-heading">Overview</h2>
              <p class="page-subheading">Your productivity snapshot at a glance.</p>
            </div>
          </div>
          <div class="stats-grid">
            <div class="stat-card"><div class="stat-card__top"><p class="stat-card__label">Total Tasks</p><span class="stat-card__badge stat-card__badge--blue">All</span></div><p class="stat-card__value" id="dash-total">0</p><p class="stat-card__note">Tasks in your workspace</p></div>
            <div class="stat-card"><div class="stat-card__top"><p class="stat-card__label">Completed</p><span class="stat-card__badge stat-card__badge--green">Done</span></div><p class="stat-card__value stat-card__value--green" id="dash-completed">0</p><p class="stat-card__note">Tasks finished</p></div>
            <div class="stat-card"><div class="stat-card__top"><p class="stat-card__label">Pending</p><span class="stat-card__badge stat-card__badge--amber">Open</span></div><p class="stat-card__value stat-card__value--amber" id="dash-pending">0</p><p class="stat-card__note">Tasks still to do</p></div>
            <div class="stat-card"><div class="stat-card__top"><p class="stat-card__label">Overdue</p><span class="stat-card__badge stat-card__badge--red">Alert</span></div><p class="stat-card__value stat-card__value--red" id="dash-overdue">0</p><p class="stat-card__note">Past due date</p></div>
          </div>
          <div class="dashboard-grid">
            <div class="card">
              <div class="card__header"><div><h3 class="card__title">Task Completion</h3><p class="card__subtitle">How much of your work is done</p></div><span class="pill pill--blue" id="dash-percent-pill">0%</span></div>
              <div class="progress-ring-wrap">
                <div class="progress-ring" id="dash-progress-ring" style="--pct:0;"><div class="progress-ring__inner"><span class="progress-ring__value" id="dash-percent">0%</span><span class="progress-ring__label">Complete</span></div></div>
                <div class="progress-legend">
                  <div class="legend-item"><span class="legend-dot legend-dot--green"></span><span>Completed</span><strong id="dash-legend-completed">0</strong></div>
                  <div class="legend-item"><span class="legend-dot legend-dot--amber"></span><span>In Progress</span><strong id="dash-legend-progress">0</strong></div>
                  <div class="legend-item"><span class="legend-dot legend-dot--blue"></span><span>Pending</span><strong id="dash-legend-pending">0</strong></div>
                  <div class="legend-item"><span class="legend-dot legend-dot--red"></span><span>Overdue</span><strong id="dash-legend-overdue">0</strong></div>
                </div>
              </div>
              <div class="bar-track bar-track--lg" aria-label="Completion progress"><div class="bar-fill" id="dash-progress-bar" style="width:0%"></div></div>
              <p class="muted-note" id="dash-progress-note">Complete tasks to see your progress grow.</p>
            </div>
            <div class="card">
              <div class="card__header"><div><h3 class="card__title">Upcoming Deadlines</h3><p class="card__subtitle">Tasks due soon</p></div><span class="pill pill--neutral" id="dash-upcoming-count">0</span></div>
              <ul class="simple-list" id="dash-upcoming-list"></ul>
              <p class="empty-inline" id="dash-upcoming-empty">No upcoming deadlines. You're all clear!</p>
            </div>
          </div>
          <div class="dashboard-grid">
            <div class="card">
              <div class="card__header"><div><h3 class="card__title">Reminders</h3><p class="card__subtitle">Overdue and due-soon assignments</p></div></div>
              <div class="reminder-group"><p class="reminder-group__title reminder-group__title--red">Overdue</p><ul class="simple-list" id="dash-overdue-list"></ul><p class="empty-inline" id="dash-overdue-empty">No overdue tasks.</p></div>
              <div class="reminder-group"><p class="reminder-group__title reminder-group__title--amber">Due in the next 3 days</p><ul class="simple-list" id="dash-soon-list"></ul><p class="empty-inline" id="dash-soon-empty">Nothing due in the next 3 days.</p></div>
            </div>
            <div class="card">
              <div class="card__header"><div><h3 class="card__title">Weekly Productivity</h3><p class="card__subtitle">Tasks completed in the last 7 days</p></div></div>
              <div class="weekly-chart" id="dash-weekly-chart"></div>
              <p class="muted-note">Based on tasks marked as completed.</p>
            </div>
          </div>
          <div class="card">
            <div class="card__header"><div><h3 class="card__title">Status Breakdown</h3><p class="card__subtitle">Tasks by current status</p></div></div>
            <div class="chart-bars" id="dash-status-chart">
              <div class="chart-bar-row"><div class="chart-bar-row__label"><span>Pending</span><span id="chart-pending-val">0</span></div><div class="bar-track"><div class="bar-fill bar-fill--blue" id="chart-pending-bar" style="width:0%"></div></div></div>
              <div class="chart-bar-row"><div class="chart-bar-row__label"><span>In Progress</span><span id="chart-progress-val">0</span></div><div class="bar-track"><div class="bar-fill bar-fill--amber" id="chart-progress-bar" style="width:0%"></div></div></div>
              <div class="chart-bar-row"><div class="chart-bar-row__label"><span>Completed</span><span id="chart-completed-val">0</span></div><div class="bar-track"><div class="bar-fill bar-fill--green" id="chart-completed-bar" style="width:0%"></div></div></div>
              <div class="chart-bar-row"><div class="chart-bar-row__label"><span>Overdue</span><span id="chart-overdue-val">0</span></div><div class="bar-track"><div class="bar-fill bar-fill--red" id="chart-overdue-bar" style="width:0%"></div></div></div>
            </div>
            <p class="muted-note">Overdue counts tasks past their due date that are not completed.</p>
          </div>
        </section>
"""
open(path, "w", encoding="utf-8").write(html)
print("part1")
