// ══════════════════════════════════════════════════
//  charts.js — VoteChain Chart.js Wrappers
// ══════════════════════════════════════════════════

const COLORS = {
  accent:  '#00e5ff',
  accent2: '#7c3aed',
  green:   '#00e676',
  gold:    '#fbbf24',
  red:     '#ef4444',
  orange:  '#f97316',
  cyan2:   '#0891b2',
  purple2: '#9333ea',
};

const PALETTE = [COLORS.accent, COLORS.accent2, COLORS.green, COLORS.gold, COLORS.red, COLORS.orange];

function isDarkMode() {
  return document.documentElement.getAttribute('data-theme') !== 'light';
}

function getChartDefaults() {
  const dark = isDarkMode();
  return {
    textColor: dark ? 'rgba(240,244,255,0.6)' : 'rgba(10,13,26,0.6)',
    gridColor: dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)',
    bgCanvas:  dark ? '#0f1623' : '#ffffff',
  };
}

// ── Candidate Votes Bar Chart ───────────────────────
export function createVoteBarChart(canvasId, candidates) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();
  const maxVotes = Math.max(...candidates.map(c => c.voteCount));

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: candidates.map(c => c.name),
      datasets: [{
        label: 'Votes',
        data: candidates.map(c => c.voteCount),
        backgroundColor: candidates.map((_, i) => PALETTE[i % PALETTE.length] + '99'),
        borderColor: candidates.map((_, i) => PALETTE[i % PALETTE.length]),
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.parsed.y.toLocaleString()} votes (${((ctx.parsed.y / maxVotes) * 100).toFixed(1)}%)`,
          }
        }
      },
      scales: {
        x: { ticks: { color: d.textColor }, grid: { color: d.gridColor } },
        y: { ticks: { color: d.textColor }, grid: { color: d.gridColor }, beginAtZero: true },
      },
      animation: { duration: 1000, easing: 'easeOutQuart' }
    }
  });
}

// ── Doughnut Chart (vote share) ─────────────────────
export function createVoteDoughnut(canvasId, candidates) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();
  const total = candidates.reduce((s, c) => s + c.voteCount, 0);

  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: candidates.map(c => c.name),
      datasets: [{
        data: candidates.map(c => c.voteCount),
        backgroundColor: candidates.map((_, i) => PALETTE[i % PALETTE.length] + 'cc'),
        borderColor: candidates.map((_, i) => PALETTE[i % PALETTE.length]),
        borderWidth: 2,
        hoverOffset: 8,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      plugins: {
        legend: { position: 'bottom', labels: { color: d.textColor, padding: 16, font: { size: 12 } } },
        tooltip: {
          callbacks: {
            label: ctx => ` ${((ctx.parsed / total) * 100).toFixed(1)}% · ${ctx.parsed.toLocaleString()} votes`
          }
        }
      },
      animation: { duration: 1000, easing: 'easeOutBounce' }
    }
  });
}

// ── Live Turnout Line Chart ─────────────────────────
export function createTurnoutLineChart(canvasId) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();

  const hours = Array.from({length: 12}, (_, i) => `${8 + i}:00`);
  const turnoutData = [2, 5, 9, 15, 22, 31, 38, 42, 44, 45, 46, 47];

  const chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: hours,
      datasets: [{
        label: 'Voter Turnout (%)',
        data: turnoutData,
        borderColor: COLORS.accent,
        backgroundColor: 'rgba(0,229,255,0.08)',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointBackgroundColor: COLORS.accent,
        pointRadius: 4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: d.textColor } },
        tooltip: { callbacks: { label: ctx => ` Turnout: ${ctx.parsed.y}%` } }
      },
      scales: {
        x: { ticks: { color: d.textColor }, grid: { color: d.gridColor } },
        y: {
          ticks: { color: d.textColor, callback: v => v + '%' },
          grid: { color: d.gridColor },
          min: 0, max: 100
        }
      },
      animation: { duration: 1200 }
    }
  });

  return chart;
}

// ── Simulate Live Updates ───────────────────────────
export function simulateLiveUpdates(chart, interval = 3000) {
  if (!chart) return;
  let i = 0;
  return setInterval(() => {
    if (document.hidden) return;
    const datasets = chart.data.datasets;
    datasets.forEach(ds => {
      const last = ds.data[ds.data.length - 1];
      const newVal = Math.min(last + (Math.random() * 2 - 0.3), 100);
      ds.data.push(+newVal.toFixed(1));
      if (ds.data.length > 20) ds.data.shift();
    });
    chart.data.labels.push(`${++i}`);
    if (chart.data.labels.length > 20) chart.data.labels.shift();
    chart.update('quiet');
  }, interval);
}

// ── Vote Activity Timeline ──────────────────────────
export function createActivityChart(canvasId) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();

  const labels = Array.from({length: 24}, (_, i) => `${i}:00`);
  const data   = labels.map((_, i) => Math.floor(50 + Math.sin(i/3) * 40 + Math.random() * 30));

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Votes per Hour',
        data,
        backgroundColor: 'rgba(0,229,255,0.15)',
        borderColor: COLORS.accent,
        borderWidth: 1,
        borderRadius: 4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: d.textColor } } },
      scales: {
        x: { ticks: { color: d.textColor, maxTicksLimit: 8 }, grid: { display: false } },
        y: { ticks: { color: d.textColor }, grid: { color: d.gridColor }, beginAtZero: true }
      }
    }
  });
}

// ── Radar Chart (candidate comparison) ─────────────
export function createRadarChart(canvasId, candidates) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();

  return new Chart(ctx, {
    type: 'radar',
    data: {
      labels: ['Digital Policy', 'Healthcare', 'Economy', 'Environment', 'Security', 'Education'],
      datasets: candidates.slice(0, 3).map((c, i) => ({
        label: c.name,
        data: Array.from({length: 6}, () => 40 + Math.floor(Math.random() * 55)),
        borderColor: PALETTE[i],
        backgroundColor: PALETTE[i] + '22',
        borderWidth: 2,
        pointBackgroundColor: PALETTE[i],
      }))
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: d.textColor } } },
      scales: {
        r: {
          ticks: { color: d.textColor, backdropColor: 'transparent' },
          grid: { color: d.gridColor },
          pointLabels: { color: d.textColor, font: { size: 11 } },
          min: 0, max: 100
        }
      }
    }
  });
}

// ── Polling Center Popularity ───────────────────────
export function createCenterChart(canvasId) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();

  return new Chart(ctx, {
    type: 'horizontalBar',
    data: {
      labels: ['Town Hall A1', 'Community Center B2', 'School C3', 'Library D4', 'Stadium E5'],
      datasets: [{
        label: 'Voters Processed',
        data: [342, 289, 198, 156, 421],
        backgroundColor: PALETTE.slice(0, 5).map(c => c + '99'),
        borderColor: PALETTE.slice(0, 5),
        borderWidth: 1,
        borderRadius: 4,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: d.textColor }, grid: { color: d.gridColor } },
        y: { ticks: { color: d.textColor }, grid: { display: false } }
      }
    }
  });
}

// ── State-wise Turnout Map Data Chart ───────────────
export function createStateChart(canvasId) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const d = getChartDefaults();

  const states = ['Tamil Nadu', 'Maharashtra', 'UP', 'Gujarat', 'Rajasthan', 'Karnataka', 'Kerala'];
  const turnout = [68, 62, 55, 71, 59, 65, 74];
  const colors = turnout.map(v => v > 65 ? COLORS.green : v > 55 ? COLORS.gold : COLORS.red);

  return new Chart(ctx, {
    type: 'bar',
    data: {
      labels: states,
      datasets: [{
        label: 'Turnout %',
        data: turnout,
        backgroundColor: colors.map(c => c + '99'),
        borderColor: colors,
        borderWidth: 2,
        borderRadius: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` Turnout: ${ctx.parsed.y}%` } }
      },
      scales: {
        x: { ticks: { color: d.textColor, font: { size: 11 } }, grid: { display: false } },
        y: { ticks: { color: d.textColor, callback: v => v + '%' }, grid: { color: d.gridColor }, max: 100 }
      }
    }
  });
}

// ── Update charts on theme change ───────────────────
export function refreshChartsOnThemeChange() {
  document.getElementById('themeBtn')?.addEventListener('click', () => {
    setTimeout(() => Chart.instances && Object.values(Chart.instances).forEach(c => c.update()), 100);
  });
}