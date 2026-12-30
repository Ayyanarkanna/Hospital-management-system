/* ==========================================================================
   MediCare HMS - Pure Vanilla JS SVG Charts (Zero External Dependencies)
   ========================================================================== */

const Charts = {
  /**
   * Bar Chart (e.g. Monthly Revenue)
   */
  barChart(containerId, items, { valueKey = 'value', labelKey = 'label', color = '#0284c7', formatValue = (v) => v } = {}) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!items || items.length === 0) {
      el.innerHTML = `<div class="empty-state" style="padding:50px 10px;"><h4>No chart data yet</h4><p>Data will appear once records exist in MySQL.</p></div>`;
      return;
    }

    const width = 560;
    const height = 240;
    const pad = { top: 24, right: 16, bottom: 42, left: 58 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = Math.max(...items.map((d) => Number(d[valueKey]) || 0), 1);
    const niceMax = maxVal * 1.15;
    const barGap = plotW / items.length;
    const barW = Math.min(46, barGap * 0.58);

    let grid = '';
    for (let i = 0; i <= 4; i += 1) {
      const y = pad.top + plotH - (plotH * i) / 4;
      const tickVal = (niceMax * i) / 4;
      const shortVal = tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}k` : Math.round(tickVal);
      grid += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4 4"/>
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${shortVal}</text>
      `;
    }

    const bars = items
      .map((d, i) => {
        const val = Number(d[valueKey]) || 0;
        const h = (val / niceMax) * plotH;
        const x = pad.left + i * barGap + (barGap - barW) / 2;
        const y = pad.top + plotH - h;
        const label = String(d[labelKey] || '');
        return `
          <g>
            <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, h)}" rx="6" fill="url(#barGrad-${containerId})">
              <title>${label}: ${formatValue(val)}</title>
            </rect>
            <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}</text>
            <text x="${x + barW / 2}" y="${height - 16}" text-anchor="middle" font-size="11" fill="#475569">${label}</text>
          </g>
        `;
      })
      .join('');

    el.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;">
        <defs>
          <linearGradient id="barGrad-${containerId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}"/>
            <stop offset="100%" stop-color="#0d9488"/>
          </linearGradient>
        </defs>
        ${grid}
        ${bars}
      </svg>
    `;
  },

  /**
   * Line / Area Chart (e.g. Patient Registrations)
   */
  lineChart(containerId, items, { valueKey = 'count', labelKey = 'label', color = '#0d9488' } = {}) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!items || items.length === 0) {
      el.innerHTML = `<div class="empty-state" style="padding:50px 10px;"><h4>No registration data yet</h4></div>`;
      return;
    }

    const width = 560;
    const height = 220;
    const pad = { top: 24, right: 24, bottom: 40, left: 42 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = Math.max(...items.map((d) => Number(d[valueKey]) || 0), 1);
    const niceMax = Math.ceil(maxVal * 1.25);

    const coords = items.map((d, i) => {
      const val = Number(d[valueKey]) || 0;
      const x = items.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (items.length - 1)) * plotW;
      const y = pad.top + plotH - (val / niceMax) * plotH;
      return { x, y, val, label: String(d[labelKey] || '') };
    });

    let grid = '';
    for (let i = 0; i <= 4; i += 1) {
      const y = pad.top + plotH - (plotH * i) / 4;
      const tick = Math.round((niceMax * i) / 4);
      grid += `
        <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4 4"/>
        <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${tick}</text>
      `;
    }

    const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaD = `${pathD} L ${coords[coords.length - 1].x} ${pad.top + plotH} L ${coords[0].x} ${pad.top + plotH} Z`;

    const dots = coords
      .map(
        (c) => `
      <circle cx="${c.x}" cy="${c.y}" r="5" fill="#fff" stroke="${color}" stroke-width="2.5">
        <title>${c.label}: ${c.val} patient(s)</title>
      </circle>
      <text x="${c.x}" y="${c.y - 10}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${c.val}</text>
      <text x="${c.x}" y="${height - 14}" text-anchor="middle" font-size="11" fill="#475569">${c.label}</text>
    `
      )
      .join('');

    el.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;">
        <defs>
          <linearGradient id="areaGrad-${containerId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${grid}
        <path d="${areaD}" fill="url(#areaGrad-${containerId})"/>
        <path d="${pathD}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        ${dots}
      </svg>
    `;
  },

  /**
   * Donut Chart (e.g. Appointment Status Breakdown)
   */
  donutChart(containerId, items) {
    const el = document.getElementById(containerId);
    if (!el) return;

    const palette = {
      Scheduled: '#0284c7',
      Confirmed: '#0d9488',
      Completed: '#059669',
      Cancelled: '#e11d48',
    };

    const total = (items || []).reduce((sum, x) => sum + (Number(x.count) || 0), 0);
    if (total === 0) {
      el.innerHTML = `<div class="empty-state" style="padding:50px 10px;"><h4>No appointments yet</h4></div>`;
      return;
    }

    const r = 68;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const segments = items
      .map((item) => {
        const val = Number(item.count) || 0;
        const pct = val / total;
        const dash = pct * circ;
        const color = palette[item.status] || '#64748b';
        const seg = `
          <circle cx="95" cy="95" r="${r}" fill="none" stroke="${color}" stroke-width="26"
            stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}"
            transform="rotate(-90 95 95)">
            <title>${item.status}: ${val} (${Math.round(pct * 100)}%)</title>
          </circle>`;
        offset += dash;
        return seg;
      })
      .join('');

    const legend = items
      .map((item) => {
        const color = palette[item.status] || '#64748b';
        return `<div class="legend-item"><span class="legend-dot" style="background:${color}"></span>${UI.escapeHtml(item.status)} (<strong>${item.count}</strong>)</div>`;
      })
      .join('');

    el.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <svg viewBox="0 0 190 190" style="width:190px;height:190px;">
          <circle cx="95" cy="95" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="26"/>
          ${segments}
          <text x="95" y="92" text-anchor="middle" font-size="24" font-weight="800" fill="#0f172a">${total}</text>
          <text x="95" y="112" text-anchor="middle" font-size="11" fill="#64748b" font-weight="600">TOTAL</text>
        </svg>
        <div class="chart-legend">${legend}</div>
      </div>
    `;
  },
};

window.Charts = Charts;
