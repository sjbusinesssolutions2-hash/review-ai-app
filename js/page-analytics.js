document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const FILTER_STORAGE_KEY = 'sjbs_analytics_filters_v1';

  const state = {
    locations: [], // [{ id, name, reviews: [] }]
    selectedLocationIds: new Set(),
    cmpPreset: 'mtd',
    cmpStart: '',
    cmpEnd: '',
    cmpMode: 'prev_period',
    trendGranularity: 'monthly',
    trendRange: '12m',
    bdMetric: 'reviews',
    bdGranularity: 'monthly',
    bdRange: '12m'
  };

  // DOM Refs
  const cmpPresetEl = document.getElementById('cmp-preset');
  const cmpStartEl = document.getElementById('cmp-start-date');
  const cmpEndEl = document.getElementById('cmp-end-date');
  const cmpModeEl = document.getElementById('cmp-mode');
  const cmpPrevHintEl = document.getElementById('cmp-prev-range-hint');
  const cmpBannerEl = document.getElementById('cmp-banner-label');
  const cmpTbodyEl = document.getElementById('cmp-location-tbody');

  const trendRangeEl = document.getElementById('trend-range');
  const trendBarsEl = document.getElementById('trend-chart-bars');
  const trendInfoEl = document.getElementById('trend-selected-info');
  const trendLocListEl = document.getElementById('trend-locations-list');

  const bdRangeEl = document.getElementById('bd-range');
  const bdTheadEl = document.getElementById('bd-thead');
  const bdTbodyEl = document.getElementById('bd-tbody');
  const bdTfootEl = document.getElementById('bd-tfoot');

  function toISODate(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatShortDate(d) {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function applyPresetDates(preset) {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start = new Date(end);

    if (preset === 'mtd') {
      start = new Date(end.getFullYear(), end.getMonth(), 1);
    } else if (preset === '30d') {
      start.setDate(end.getDate() - 29);
    } else if (preset === '90d') {
      start.setDate(end.getDate() - 89);
    } else if (preset === '12m') {
      start = new Date(end.getFullYear(), end.getMonth() - 11, 1);
    } else {
      return;
    }

    state.cmpStart = toISODate(start);
    state.cmpEnd = toISODate(end);
    if (cmpStartEl) cmpStartEl.value = state.cmpStart;
    if (cmpEndEl) cmpEndEl.value = state.cmpEnd;
  }

  function loadSavedFilters() {
    try {
      const raw = localStorage.getItem(FILTER_STORAGE_KEY);
      if (!raw) {
        applyPresetDates('mtd');
        return;
      }
      const saved = JSON.parse(raw);
      Object.assign(state, {
        cmpPreset: saved.cmpPreset || 'mtd',
        cmpStart: saved.cmpStart || '',
        cmpEnd: saved.cmpEnd || '',
        cmpMode: saved.cmpMode || 'prev_period',
        trendGranularity: saved.trendGranularity || 'monthly',
        trendRange: saved.trendRange || '12m',
        bdMetric: saved.bdMetric || 'reviews',
        bdGranularity: saved.bdGranularity || 'monthly',
        bdRange: saved.bdRange || '12m'
      });

      if (cmpPresetEl) cmpPresetEl.value = state.cmpPreset;
      if (cmpModeEl) cmpModeEl.value = state.cmpMode;
      if (trendRangeEl) trendRangeEl.value = state.trendRange;
      if (bdRangeEl) bdRangeEl.value = state.bdRange;

      if (state.cmpPreset !== 'custom' || !state.cmpStart || !state.cmpEnd) {
        applyPresetDates(state.cmpPreset);
      } else {
        if (cmpStartEl) cmpStartEl.value = state.cmpStart;
        if (cmpEndEl) cmpEndEl.value = state.cmpEnd;
      }
    } catch (_) {
      applyPresetDates('mtd');
    }
  }

  function saveFilters(btnEl) {
    const payload = {
      cmpPreset: state.cmpPreset,
      cmpStart: state.cmpStart,
      cmpEnd: state.cmpEnd,
      cmpMode: state.cmpMode,
      trendGranularity: state.trendGranularity,
      trendRange: state.trendRange,
      bdMetric: state.bdMetric,
      bdGranularity: state.bdGranularity,
      bdRange: state.bdRange
    };
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(payload));
    if (btnEl) {
      const orig = btnEl.innerHTML;
      btnEl.innerHTML = `<i class="fa-solid fa-check text-emerald-600 text-[11px]"></i> <span>Saved</span>`;
      setTimeout(() => {
        btnEl.innerHTML = orig;
      }, 1400);
    }
  }

  function getPeriodRanges() {
    const sParts = (state.cmpStart || toISODate(new Date())).split('-').map(Number);
    const eParts = (state.cmpEnd || toISODate(new Date())).split('-').map(Number);

    const curStart = new Date(sParts[0], sParts[1] - 1, sParts[2], 0, 0, 0, 0);
    const curEnd = new Date(eParts[0], eParts[1] - 1, eParts[2], 23, 59, 59, 999);

    let prevStart;
    let prevEnd;

    if (state.cmpMode === 'prev_year') {
      prevStart = new Date(curStart.getFullYear() - 1, curStart.getMonth(), curStart.getDate(), 0, 0, 0, 0);
      prevEnd = new Date(curEnd.getFullYear() - 1, curEnd.getMonth(), curEnd.getDate(), 23, 59, 59, 999);
    } else {
      const spanMs = Math.max(86400000, curEnd.getTime() - curStart.getTime() + 1);
      prevEnd = new Date(curStart.getTime() - 1);
      prevStart = new Date(prevEnd.getTime() - spanMs + 1);
      prevStart.setHours(0, 0, 0, 0);
    }

    return { curStart, curEnd, prevStart, prevEnd };
  }

  function computeWindowMetrics(reviews, start, end) {
    const sMs = start.getTime();
    const eMs = end.getTime();

    const inRangeReviews = reviews.filter((r) => {
      const raw = r.createTime || r.updateTime;
      if (!raw) return false;
      const t = new Date(raw).getTime();
      return !Number.isNaN(t) && t >= sMs && t <= eMs;
    });

    const inRangeReplies = reviews.filter((r) => {
      if (!r.reply) return false;
      const raw = r.replyTime || r.updateTime || r.createTime;
      if (!raw) return false;
      const t = new Date(raw).getTime();
      return !Number.isNaN(t) && t >= sMs && t <= eMs;
    });

    const revCount = inRangeReviews.length;
    const repCount = inRangeReplies.length;
    const repliedOfPeriod = inRangeReviews.filter((r) => Boolean(r.reply)).length;
    const replyRate = revCount > 0 ? Math.round((repliedOfPeriod / revCount) * 100) : null;
    const avgRating =
      revCount > 0
        ? inRangeReviews.reduce((acc, r) => acc + (Number(r.starRating) || 0), 0) / revCount
        : null;
    const fiveStarCount = inRangeReviews.filter((r) => Number(r.starRating) === 5).length;

    return { revCount, repCount, replyRate, avgRating, fiveStarCount };
  }

  function formatDeltaHTML(cur, prev, isRating = false) {
    if (cur === null || prev === null) return `<span class="text-slate-400">—</span>`;
    if (prev === 0 && cur === 0) return `<span class="text-slate-400">0%</span>`;
    if (prev === 0 && cur > 0) return `<span class="text-emerald-600">↑100%</span>`;

    const diff = isRating ? Number((cur - prev).toFixed(1)) : Math.round(((cur - prev) / prev) * 100);
    if (diff > 0) {
      return `<span class="text-emerald-600">↑${isRating ? diff.toFixed(1) : `${diff}%`}</span>`;
    }
    if (diff < 0) {
      return `<span class="text-rose-600">↓${isRating ? Math.abs(diff).toFixed(1) : `${Math.abs(diff)}%`}</span>`;
    }
    return `<span class="text-slate-400">0%</span>`;
  }

  function renderCompareSection() {
    const { curStart, curEnd, prevStart, prevEnd } = getPeriodRanges();
    const curLabel = `${formatShortDate(curStart)} – ${formatShortDate(curEnd)}`;
    const prevLabel = `${formatShortDate(prevStart)} – ${formatShortDate(prevEnd)}`;
    const modeText = state.cmpMode === 'prev_year' ? 'previous year' : 'previous period';

    if (cmpPrevHintEl) cmpPrevHintEl.textContent = prevLabel;
    if (cmpBannerEl) cmpBannerEl.textContent = `${curLabel} vs ${prevLabel} · ${modeText}`;

    const activeLocs = state.locations.filter((l) => state.selectedLocationIds.has(l.id));
    const allCurReviews = activeLocs.flatMap((l) => l.reviews);

    const curM = computeWindowMetrics(allCurReviews, curStart, curEnd);
    const prevM = computeWindowMetrics(allCurReviews, prevStart, prevEnd);

    // Populate KPI Cards
    document.getElementById('kpi-reviews-val').textContent = curM.revCount;
    document.getElementById('kpi-reviews-delta').innerHTML = formatDeltaHTML(curM.revCount, prevM.revCount);
    document.getElementById('kpi-reviews-prev').textContent = `vs. ${prevM.revCount} ${modeText}`;

    document.getElementById('kpi-replies-val').textContent = curM.repCount;
    document.getElementById('kpi-replies-delta').innerHTML = formatDeltaHTML(curM.repCount, prevM.repCount);
    document.getElementById('kpi-replies-prev').textContent = `vs. ${prevM.repCount} ${modeText}`;

    document.getElementById('kpi-rate-val').textContent = curM.replyRate !== null ? `${curM.replyRate}%` : '—';
    document.getElementById('kpi-rate-delta').innerHTML = formatDeltaHTML(curM.replyRate, prevM.replyRate);
    document.getElementById('kpi-rate-prev').textContent = `vs. ${prevM.replyRate !== null ? `${prevM.replyRate}%` : '—'} ${modeText}`;

    document.getElementById('kpi-rating-val').textContent = curM.avgRating !== null ? curM.avgRating.toFixed(1) : '—';
    document.getElementById('kpi-rating-delta').innerHTML = formatDeltaHTML(curM.avgRating, prevM.avgRating, true);
    document.getElementById('kpi-rating-prev').textContent = `vs. ${prevM.avgRating !== null ? prevM.avgRating.toFixed(1) : '—'} ${modeText}`;

    document.getElementById('kpi-five-val').textContent = curM.fiveStarCount;
    document.getElementById('kpi-five-delta').innerHTML = formatDeltaHTML(curM.fiveStarCount, prevM.fiveStarCount);
    document.getElementById('kpi-five-prev').textContent = `vs. ${prevM.fiveStarCount} ${modeText}`;

    // Location Comparison Rows
    if (!cmpTbodyEl) return;
    if (activeLocs.length === 0) {
      cmpTbodyEl.innerHTML = `<tr><td colspan="5" class="py-6 px-4 text-center text-xs text-slate-400">Select at least one location below to compare metrics.</td></tr>`;
      return;
    }

    cmpTbodyEl.innerHTML = activeLocs
      .map((loc) => {
        const c = computeWindowMetrics(loc.reviews, curStart, curEnd);
        const p = computeWindowMetrics(loc.reviews, prevStart, prevEnd);
        return `
          <tr class="hover:bg-slate-50/70">
            <td class="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">${loc.name}</td>
            <td class="py-3.5 px-4 whitespace-nowrap">
              <div class="text-slate-700 font-medium">${p.revCount} → <strong class="text-slate-900">${c.revCount}</strong></div>
              <div class="text-[11px] font-bold">${formatDeltaHTML(c.revCount, p.revCount)}</div>
            </td>
            <td class="py-3.5 px-4 whitespace-nowrap">
              <div class="text-slate-700 font-medium">${p.repCount} → <strong class="text-slate-900">${c.repCount}</strong></div>
              <div class="text-[11px] font-bold">${formatDeltaHTML(c.repCount, p.repCount)}</div>
            </td>
            <td class="py-3.5 px-4 whitespace-nowrap">
              <div class="text-slate-700 font-medium">${p.replyRate !== null ? `${p.replyRate}%` : '—'} → <strong class="text-slate-900">${c.replyRate !== null ? `${c.replyRate}%` : '—'}</strong></div>
              <div class="text-[11px] font-bold">${formatDeltaHTML(c.replyRate, p.replyRate)}</div>
            </td>
            <td class="py-3.5 px-4 whitespace-nowrap">
              <div class="text-slate-700 font-medium">${p.avgRating !== null ? p.avgRating.toFixed(1) : '—'} → <strong class="text-slate-900">${c.avgRating !== null ? c.avgRating.toFixed(1) : '—'}</strong></div>
              <div class="text-[11px] font-bold">${formatDeltaHTML(c.avgRating, p.avgRating, true)}</div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function buildTimeBuckets(granularity, range) {
    const now = new Date();
    const buckets = [];

    if (granularity === 'yearly') {
      const currentYear = now.getFullYear();
      const yearsBack = range === '6m' ? 1 : range === '12m' ? 2 : 4;
      for (let y = currentYear - yearsBack; y <= currentYear; y++) {
        buckets.push({
          key: String(y),
          label: String(y),
          start: new Date(y, 0, 1, 0, 0, 0, 0).getTime(),
          end: new Date(y, 11, 31, 23, 59, 59, 999).getTime()
        });
      }
      return buckets;
    }

    const monthsCount = range === '6m' ? 6 : range === '12m' ? 12 : 24;
    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        start: d.getTime(),
        end: end.getTime()
      });
    }
    return buckets;
  }

  function renderTrendsSection() {
    if (!trendBarsEl) return;

    const buckets = buildTimeBuckets(state.trendGranularity, state.trendRange);
    const activeLocs = state.locations.filter((l) => state.selectedLocationIds.has(l.id));
    const reviews = activeLocs.flatMap((l) => l.reviews);

    const series = buckets.map((b) => {
      let revCount = 0;
      let repCount = 0;

      for (const r of reviews) {
        const ct = r.createTime || r.updateTime;
        if (ct) {
          const t = new Date(ct).getTime();
          if (!Number.isNaN(t) && t >= b.start && t <= b.end) revCount++;
        }
        if (r.reply) {
          const rt = r.replyTime || r.updateTime || r.createTime;
          if (rt) {
            const t = new Date(rt).getTime();
            if (!Number.isNaN(t) && t >= b.start && t <= b.end) repCount++;
          }
        }
      }
      return { ...b, revCount, repCount };
    });

    const maxVal = Math.max(1, ...series.map((s) => Math.max(s.revCount, s.repCount)));

    trendBarsEl.innerHTML = series
      .map((s) => {
        const revH = s.revCount > 0 ? Math.max(16, Math.round((s.revCount / maxVal) * 140)) : 2;
        const repH = s.repCount > 0 ? Math.max(16, Math.round((s.repCount / maxVal) * 140)) : 2;
        return `
          <button type="button"
            data-bucket-label="${s.label}"
            data-bucket-rev="${s.revCount}"
            data-bucket-rep="${s.repCount}"
            class="trend-bar-col flex-1 min-w-[64px] flex flex-col items-center justify-end h-full group focus:outline-none">
            <div class="flex items-end gap-1.5 h-36 px-2 rounded-t-lg group-hover:bg-blue-50/60 transition">
              <div class="flex flex-col items-center">
                <span class="text-[10px] font-bold text-slate-600 mb-0.5">${s.revCount > 0 ? s.revCount : ''}</span>
                <div class="w-4 rounded-t-sm bg-blue-500 transition-all" style="height: ${revH}px"></div>
              </div>
              <div class="flex flex-col items-center">
                <span class="text-[10px] font-bold text-emerald-700 mb-0.5">${s.repCount > 0 ? s.repCount : ''}</span>
                <div class="w-4 rounded-t-sm bg-emerald-500 transition-all" style="height: ${repH}px"></div>
              </div>
            </div>
            <span class="text-[11px] font-medium text-slate-500 mt-2 whitespace-nowrap">${s.label}</span>
          </button>
        `;
      })
      .join('');

    trendBarsEl.querySelectorAll('.trend-bar-col').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lbl = btn.dataset.bucketLabel;
        const rev = btn.dataset.bucketRev;
        const rep = btn.dataset.bucketRep;
        if (trendInfoEl) {
          trendInfoEl.innerHTML = `<strong class="text-slate-900">${lbl}</strong> · Reviews: <strong class="text-blue-600">${rev}</strong> · Replies: <strong class="text-emerald-600">${rep}</strong>`;
        }
      });
    });

    // Render location checkboxes
    if (trendLocListEl) {
      trendLocListEl.innerHTML = state.locations
        .map((loc) => {
          const checked = state.selectedLocationIds.has(loc.id) ? 'checked' : '';
          return `
            <label class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer select-none">
              <input type="checkbox" data-loc-check="${loc.id}" ${checked} class="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500">
              <span>${loc.name}</span>
            </label>
          `;
        })
        .join('');

      trendLocListEl.querySelectorAll('[data-loc-check]').forEach((cb) => {
        cb.addEventListener('change', (e) => {
          const id = e.target.dataset.locCheck;
          if (e.target.checked) state.selectedLocationIds.add(id);
          else state.selectedLocationIds.delete(id);
          renderAllSections();
        });
      });
    }
  }

  function renderBreakdownSection() {
    if (!bdTheadEl || !bdTbodyEl || !bdTfootEl) return;

    const buckets = buildTimeBuckets(state.bdGranularity, state.bdRange);
    const activeLocs = state.locations.filter((l) => state.selectedLocationIds.has(l.id));
    const periodColLabel = state.bdGranularity === 'yearly' ? 'YEAR' : 'MONTH';

    bdTheadEl.innerHTML = `
      <tr class="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        <th class="py-3 px-4">${periodColLabel}</th>
        ${activeLocs.map((l) => `<th class="py-3 px-4 text-right">${l.name}</th>`).join('')}
        <th class="py-3 px-4 text-right">TOTAL</th>
      </tr>
    `;

    const rowsData = buckets.map((b) => {
      const perLoc = activeLocs.map((loc) => {
        const m = computeWindowMetrics(loc.reviews, new Date(b.start), new Date(b.end));
        if (state.bdMetric === 'replies') return m.repCount;
        if (state.bdMetric === 'rating') return m.avgRating;
        return m.revCount;
      });

      let rowTotal = 0;
      if (state.bdMetric === 'rating') {
        const valid = perLoc.filter((v) => v !== null);
        rowTotal = valid.length > 0 ? valid.reduce((a, c) => a + c, 0) / valid.length : null;
      } else {
        rowTotal = perLoc.reduce((a, c) => a + (c || 0), 0);
      }

      return { label: b.label, perLoc, rowTotal };
    });

    const maxRowVal = Math.max(
      1,
      ...rowsData.map((r) => (typeof r.rowTotal === 'number' ? r.rowTotal : 0))
    );

    bdTbodyEl.innerHTML = rowsData
      .map((row) => {
        const pct =
          typeof row.rowTotal === 'number' && row.rowTotal > 0
            ? Math.min(100, Math.round((row.rowTotal / maxRowVal) * 100))
            : 0;

        return `
          <tr>
            <td class="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">${row.label}</td>
            ${row.perLoc
              .map((val) => {
                const display =
                  state.bdMetric === 'rating'
                    ? val !== null
                      ? val.toFixed(1)
                      : '—'
                    : val || 0;
                return `
                  <td class="py-3 px-4 text-right font-semibold text-slate-800 relative">
                    <div class="absolute inset-y-1 right-0 bg-blue-100/75 rounded-l-md pointer-events-none" style="width: ${pct}%"></div>
                    <span class="relative z-10">${display}</span>
                  </td>
                `;
              })
              .join('')}
            <td class="py-3 px-4 text-right font-bold text-slate-900">
              ${
                state.bdMetric === 'rating'
                  ? row.rowTotal !== null
                    ? row.rowTotal.toFixed(1)
                    : '—'
                  : row.rowTotal
              }
            </td>
          </tr>
        `;
      })
      .join('');

    // Grand Total Footer
    const colTotals = activeLocs.map((_, idx) => {
      const vals = rowsData.map((r) => r.perLoc[idx]).filter((v) => v !== null);
      if (state.bdMetric === 'rating') {
        return vals.length > 0 ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
      }
      return vals.reduce((a, b) => a + b, 0);
    });

    const grandTotal =
      state.bdMetric === 'rating'
        ? (() => {
            const valid = rowsData.map((r) => r.rowTotal).filter((v) => v !== null);
            return valid.length > 0 ? (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1) : '—';
          })()
        : rowsData.reduce((a, r) => a + (r.rowTotal || 0), 0);

    bdTfootEl.innerHTML = `
      <tr>
        <td class="py-3.5 px-4">Grand Total</td>
        ${colTotals.map((t) => `<td class="py-3.5 px-4 text-right">${t}</td>`).join('')}
        <td class="py-3.5 px-4 text-right">${grandTotal}</td>
      </tr>
    `;
  }

  function downloadCSV(filename, rows) {
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportTrendsCSV() {
    const buckets = buildTimeBuckets(state.trendGranularity, state.trendRange);
    const activeLocs = state.locations.filter((l) => state.selectedLocationIds.has(l.id));
    const reviews = activeLocs.flatMap((l) => l.reviews);

    const rows = [['Period', 'Reviews', 'Replies']];
    for (const b of buckets) {
      const m = computeWindowMetrics(reviews, new Date(b.start), new Date(b.end));
      rows.push([b.label, m.revCount, m.repCount]);
    }
    downloadCSV(`sjbs-trends-${state.trendGranularity}.csv`, rows);
  }

  function exportBreakdownCSV() {
    const buckets = buildTimeBuckets(state.bdGranularity, state.bdRange);
    const activeLocs = state.locations.filter((l) => state.selectedLocationIds.has(l.id));
    const rows = [['Period', ...activeLocs.map((l) => l.name), 'Total']];

    for (const b of buckets) {
      const perLoc = activeLocs.map((loc) => {
        const m = computeWindowMetrics(loc.reviews, new Date(b.start), new Date(b.end));
        if (state.bdMetric === 'replies') return m.repCount;
        if (state.bdMetric === 'rating') return m.avgRating !== null ? m.avgRating.toFixed(1) : '';
        return m.revCount;
      });
      const total =
        state.bdMetric === 'rating'
          ? ''
          : perLoc.reduce((a, c) => a + (Number(c) || 0), 0);
      rows.push([b.label, ...perLoc, total]);
    }
    downloadCSV(`sjbs-breakdown-${state.bdMetric}.csv`, rows);
  }

  function renderAllSections() {
    renderCompareSection();
    renderTrendsSection();
    renderBreakdownSection();
  }

  function bindEvents() {
    if (cmpPresetEl) {
      cmpPresetEl.addEventListener('change', (e) => {
        state.cmpPreset = e.target.value;
        applyPresetDates(state.cmpPreset);
        renderCompareSection();
      });
    }
    if (cmpStartEl) {
      cmpStartEl.addEventListener('change', (e) => {
        state.cmpStart = e.target.value;
        state.cmpPreset = 'custom';
        if (cmpPresetEl) cmpPresetEl.value = 'custom';
        renderCompareSection();
      });
    }
    if (cmpEndEl) {
      cmpEndEl.addEventListener('change', (e) => {
        state.cmpEnd = e.target.value;
        state.cmpPreset = 'custom';
        if (cmpPresetEl) cmpPresetEl.value = 'custom';
        renderCompareSection();
      });
    }
    if (cmpModeEl) {
      cmpModeEl.addEventListener('change', (e) => {
        state.cmpMode = e.target.value;
        renderCompareSection();
      });
    }

    document.getElementById('cmp-save-filters')?.addEventListener('click', (e) => saveFilters(e.currentTarget));
    document.getElementById('trend-save-filters')?.addEventListener('click', (e) => saveFilters(e.currentTarget));
    document.getElementById('bd-save-filters')?.addEventListener('click', (e) => saveFilters(e.currentTarget));

    document.getElementById('trend-export-btn')?.addEventListener('click', exportTrendsCSV);
    document.getElementById('bd-export-btn')?.addEventListener('click', exportBreakdownCSV);

    document.querySelectorAll('[data-trend-granularity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.trendGranularity = btn.dataset.trendGranularity;
        document.querySelectorAll('[data-trend-granularity]').forEach((b) => {
          b.className =
            b.dataset.trendGranularity === state.trendGranularity
              ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
              : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
        });
        renderTrendsSection();
      });
    });

    if (trendRangeEl) {
      trendRangeEl.addEventListener('change', (e) => {
        state.trendRange = e.target.value;
        renderTrendsSection();
      });
    }

    document.getElementById('trend-select-all')?.addEventListener('click', () => {
      state.locations.forEach((l) => state.selectedLocationIds.add(l.id));
      renderAllSections();
    });

    document.getElementById('trend-clear-all')?.addEventListener('click', () => {
      state.selectedLocationIds.clear();
      renderAllSections();
    });

    document.querySelectorAll('[data-bd-metric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bdMetric = btn.dataset.bdMetric;
        document.querySelectorAll('[data-bd-metric]').forEach((b) => {
          b.className =
            b.dataset.bdMetric === state.bdMetric
              ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
              : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
        });
        renderBreakdownSection();
      });
    });

    document.querySelectorAll('[data-bd-granularity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bdGranularity = btn.dataset.bdGranularity;
        document.querySelectorAll('[data-bd-granularity]').forEach((b) => {
          b.className =
            b.dataset.bdGranularity === state.bdGranularity
              ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
              : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
        });
        renderBreakdownSection();
      });
    });

    if (bdRangeEl) {
      bdRangeEl.addEventListener('change', (e) => {
        state.bdRange = e.target.value;
        renderBreakdownSection();
      });
    }

    window.addEventListener('sjbs_business_changed', () => {
      const activeId = localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID);
      if (activeId && state.locations.some((l) => l.id === activeId)) {
        state.selectedLocationIds = new Set([activeId]);
        renderAllSections();
      }
    });
  }

  async function initAnalytics() {
    loadSavedFilters();
    bindEvents();

    try {
      const bizRes = await fetch(`${CONFIG.API_BASE_URL}/api/businesses?userId=${encodeURIComponent(userId)}`);
      const businesses = bizRes.ok ? await bizRes.json() : [];

      const activeId = localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID);

      const loadedLocations = await Promise.all(
        (businesses || []).map(async (biz) => {
          try {
            const revRes = await fetch(
              `${CONFIG.API_BASE_URL}/api/reviews/all?userId=${encodeURIComponent(userId)}&businessId=${encodeURIComponent(biz.id)}&t=${Date.now()}`,
              { headers: { 'Cache-Control': 'no-cache' } }
            );
            const revData = revRes.ok ? await revRes.json() : { reviews: [] };
            return {
              id: biz.id,
              name: biz.name || 'Business Location',
              reviews: Array.isArray(revData.reviews) ? revData.reviews : []
            };
          } catch (_) {
            return { id: biz.id, name: biz.name || 'Business Location', reviews: [] };
          }
        })
      );

      state.locations = loadedLocations;

      if (activeId && loadedLocations.some((l) => l.id === activeId)) {
        state.selectedLocationIds = new Set([activeId]);
      } else {
        loadedLocations.forEach((l) => state.selectedLocationIds.add(l.id));
      }

      renderAllSections();
    } catch (err) {
      console.error('Error loading analytics:', err);
    }
  }

  setTimeout(initAnalytics, 250);
});
