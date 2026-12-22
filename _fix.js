const fs = require('fs');
const p = 'C:/Users/KiTE/Documents/StudentTaskManager/script.js';
let s = fs.readFileSync(p, 'utf8');
const old = "function renderWeeklyChart() {\n  const container = $('weekly-chart');\n  const days = [];";
const neu = "function renderWeeklyChart() {\n  renderWeeklyChartInto('weekly-chart');\n  renderWeeklyChartInto('dash-weekly-chart');\n}\n\nfunction renderWeeklyChartInto(containerId) {\n  const container = $(containerId);\n  if (!container) return;\n  const days = [];";
if (!s.includes(old)) { console.log('NOT FOUND'); process.exit(1); }
s = s.replace(old, neu);
fs.writeFileSync(p, s, 'utf8');
console.log('ok');
