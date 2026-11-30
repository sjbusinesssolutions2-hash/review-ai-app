document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const FILTER_STORAGE_KEY = 'sjbs_analytics_filters_v2';
  const PAGE_SIZE = 20;

  const state = {
    locations: [], // [{ id, name, reviews: [{ starRating, createTime, replyTime }] }]
    selectedLocationIds: new Set(),
    cmpPreset: 'mtd',
    cmpStart: '',
    cmpEnd: '',
    cmpMode: 'prev_period',
    cmpSearch: '',
    cmpSort: 'reviews_desc',
    cmpPage: 1,
    trendGranularity: 'monthly',
    trendRange: '12m',
    trendLocSearch: '',
    bdMetric: 'reviews',
    bdGranularity: 'monthly',
    bdRange: '12m'
  };

  // DOM Refs
  const subtitleEl = document.getElementById('analytics-subtitle');
  const syncStatusEl = document.getElementById('analytics-sync-status');
  const refreshBtn = document.getElementById('analytics-refresh-btn');

  const cmpSelectedCountEl = document.getElementById('cmp-selected-count');
  const cmpPresetEl = document.getElementById('cmp-preset');
  const cmpStartEl = document.getElementById('cmp-start-date');
  const cmpEndEl = document.getElementById('cmp-end-date');
  const cmpModeEl = document.getElementById('cmp-mode');
  const cmpPrevHintEl = document.getElementById('cmp-prev-range-hint');
  const cmpBannerEl = document.getElementById('cmp-banner-label');
  const cmpSearchEl = document.getElementById('cmp-table-search');
  const cmpSortEl = document.getElementById('cmp-table-sort');
  const cmpTbodyEl = document.getElementById('cmp-location-tbody');
  const cmpPageInfoEl = document.getElementById('cmp-page-info');
  const cmpPrevPageBtn = document.getElementById('cmp-prev-page');
  const cmpNextPageBtn = document.getElementById('cmp-next-page');

  const trendRangeEl = document.getElementById('trend-range');
  const trendBarsEl = document.getElementById('trend-chart-bars');
  const trendInfoEl = document.getElementById('trend-selected-info');
  const trendLocCounterEl = document.getElementById('trend-loc-counter');
  const trendLocSearchEl = document.getElementById('trend-loc-search');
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

  function syncRangeOptions(selectEl, granularity, currentVal) {
    if (!selectEl) return;
    if (granularity === 'yearly') {
      selectEl.innerHTML = `
        <option value="12m">Last 3 years</option>
        <option value="6m">Last 2 years</option>
        <option value="all">All time (5 yrs)</option>
      `;
    } else {
      selectEl.innerHTML = `
        <option value="12m">Last 12 months</option>
        <option value="6m">Last 6 months</option>
        <option value="all">All time</option>
      `;
    }
    selectEl.value = currentVal || '12m';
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
        syncRangeOptions(trendRangeEl, state.trendGranularity, state.trendRange);
        syncRangeOptions(bdRangeEl, state.bdGranularity, state.bdRange);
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

      syncRangeOptions(trendRangeEl, state.trendGranularity, state.trendRange);
      syncRangeOptions(bdRangeEl, state.bdGranularity, state.bdRange);

      document.querySelectorAll('[data-trend-granularity]').forEach((b) => {
        b.className =
          b.dataset.trendGranularity === state.trendGranularity
            ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
            : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
      });

      document.querySelectorAll('[data-bd-metric]').forEach((b) => {
        b.className =
          b.dataset.bdMetric === state.bdMetric
            ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
            : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
      });

      document.querySelectorAll('[data-bd-granularity]').forEach((b) => {
        b.className =
          b.dataset.bdGranularity === state.bdGranularity
            ? 'px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
            : 'px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
      });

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
    localStorage.setItem(
      FILTER_STORAGE_KEY,
      JSON.stringify({
        cmpPreset: state.cmpPreset,
        cmpStart: state.cmpStart,
        cmpEnd: state.cmpEnd,
        cmpMode: state.cmpMode,
        trendGranularity: state.trendGranularity,
        trendRange: state.trendRange,
        bdMetric: state.bdMetric,
        bdGranularity: state.bdGranularity,
        bdRange: state.bdRange
      })
    );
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

    let revCount = 0;
    let repliedOfPeriod = 0;
    let ratingSum = 0;
    let fiveStarCount = 0;
    let repCount = 0;

    for (const r of reviews) {
      if (r.createTime) {
        const t = new Date(r.createTime).getTime();
        if (!Number.isNaN(t) && t >= sMs && t <= eMs) {
          revCount++;
          const stars = Number(r.starRating) || 0;
          ratingSum += stars;
          if (stars === 5) fiveStarCount++;
          if (r.replyTime) repliedOfPeriod++;
        }
      }
      if (r.replyTime) {
        const rt = new Date(r.replyTime).getTime();
        if (!Number.isNaN(rt) && rt >= sMs && rt <= eMs) {
          repCount++;
        }
      }
    }

    const replyRate = revCount > 0 ? Math.round((repliedOfPeriod / revCount) * 100) : null;
    const avgRating = revCount > 0 ? ratingSum / revCount : null;

    return { revCount, repCount, replyRate, avgRating, fiveStarCount };
  }

  function formatDeltaHTML(cur, prev, isRating = false) {
    if (cur === null || prev === null) return `<span class="text-slate-400">—</span>`;
    if (prev === 0 && cur === 0) return `<span class="text-slate-400">0%</span>`;
    if (prev === 0 && cur > 0) return `<span class="text-emerald-600">↑100%</span>`;

    const diff = isRating ? Number((cur - prev).toFixed(1)) : Math.round(((cur - prev) / prev) * 100);
    if (diff > 0) return `<span class="text-emerald-600">↑${isRating ? diff.toFixed(1) : `${diff}%`}</span>`;
    if (diff < 0) return `<span class="text-rose-600">↓${isRating ? Math.abs(diff).toFixed(1) : `${Math.abs(diff)}%`}</span>`;
    return `<span class="text-slate-400">0%</span>`;
  }

  function getSelectedLocations() {
    return state.locations.filter((l) => state.selectedLocationIds.has(l.id));
  }

  function renderCompareSection() {
    const { curStart, curEnd, prevStart, prevEnd } = getPeriodRanges();
    const curLabel = `${formatShortDate(curStart)} – ${formatShortDate(curEnd)}`;
    const prevLabel = `${formatShortDate(prevStart)} – ${formatShortDate(prevEnd)}`;
    const modeText = state.cmpMode === 'prev_year' ? 'previous year' : 'previous period';

    const activeLocs = getSelectedLocations();
    if (cmpSelectedCountEl) {
      cmpSelectedCountEl.textContent = `${activeLocs.length} of ${state.locations.length} locations`;
    }
    if (cmpPrevHintEl) cmpPrevHintEl.textContent = prevLabel;
    if (cmpBannerEl) cmpBannerEl.textContent = `${curLabel} vs ${prevLabel} · ${modeText}`;

    // Aggregate across all selected locations
    let totCurRev = 0, totPrevRev = 0;
    let totCurRep = 0, totPrevRep = 0;
    let totCurFive = 0, totPrevFive = 0;
    let curRatingWeighted = 0, prevRatingWeighted = 0;
    let curRateSum = 0, curRateCount = 0;
    let prevRateSum = 0, prevRateCount = 0;

    const locationRows = activeLocs.map((loc) => {
      const c = computeWindowMetrics(loc.reviews, curStart, curEnd);
      const p = computeWindowMetrics(loc.reviews, prevStart, prevEnd);

      totCurRev += c.revCount;
      totPrevRev += p.revCount;
      totCurRep += c.repCount;
      totPrevRep += p.repCount;
      totCurFive += c.fiveStarCount;
      totPrevFive += p.fiveStarCount;

      if (c.avgRating !== null) curRatingWeighted += c.avgRating * c.revCount;
      if (p.avgRating !== null) prevRatingWeighted += p.avgRating * p.revCount;
      if (c.replyRate !== null) { curRateSum += c.replyRate; curRateCount++; }
      if (p.replyRate !== null) { prevRateSum += p.replyRate; prevRateCount++; }

      return { loc, c, p };
    });

    const aggCurRate = curRateCount > 0 ? Math.round(curRateSum / curRateCount) : null;
    const aggPrevRate = prevRateCount > 0 ? Math.round(prevRateSum / prevRateCount) : null;
    const aggCurRating = totCurRev > 0 ? curRatingWeighted / totCurRev : null;
    const aggPrevRating = totPrevRev > 0 ? prevRatingWeighted / totPrevRev : null;

    document.getElementById('kpi-reviews-val').textContent = totCurRev.toLocaleString('en-IN');
    document.getElementById('kpi-reviews-delta').innerHTML = formatDeltaHTML(totCurRev, totPrevRev);
    document.getElementById('kpi-reviews-prev').textContent = `vs. ${totPrevRev.toLocaleString('en-IN')} ${modeText}`;

    document.getElementById('kpi-replies-val').textContent = totCurRep.toLocaleString('en-IN');
    document.getElementById('kpi-replies-delta').innerHTML = formatDeltaHTML(totCurRep, totPrevRep);
    document.getElementById('kpi-replies-prev').textContent = `vs. ${totPrevRep.toLocaleString('en-IN')} ${modeText}`;

    document.getElementById('kpi-rate-val').textContent = aggCurRate !== null ? `${aggCurRate}%` : '—';
    document.getElementById('kpi-rate-delta').innerHTML = formatDeltaHTML(aggCurRate, aggPrevRate);
    document.getElementById('kpi-rate-prev').textContent = `vs. ${aggPrevRate !== null ? `${aggPrevRate}%` : '—'} ${modeText}`;

    document.getElementById('kpi-rating-val').textContent = aggCurRating !== null ? aggCurRating.toFixed(1) : '—';
    document.getElementById('kpi-rating-delta').innerHTML = formatDeltaHTML(aggCurRating, aggPrevRating, true);
    document.getElementById('kpi-rating-prev').textContent = `vs. ${aggPrevRating !== null ? aggPrevRating.toFixed(1) : '—'} ${modeText}`;

    document.getElementById('kpi-five-val').textContent = totCurFive.toLocaleString('en-IN');
    document.getElementById('kpi-five-delta').innerHTML = formatDeltaHTML(totCurFive, totPrevFive);
    document.getElementById('kpi-five-prev').textContent = `vs. ${totPrevFive.toLocaleString('en-IN')} ${modeText}`;

    // Filter + Sort + Paginate Location Table
    if (!cmpTbodyEl) return;
    const query = state.cmpSearch.trim().toLowerCase();
    let filtered = query
      ? locationRows.filter((r) => r.loc.name.toLowerCase().includes(query))
      : locationRows;

    filtered.sort((a, b) => {
      if (state.cmpSort === 'reviews_asc') return a.c.revCount - b.c.revCount;
      if (state.cmpSort === 'rate_desc') return (b.c.replyRate ?? -1) - (a.c.replyRate ?? -1);
      if (state.cmpSort === 'rate_asc') return (a.c.replyRate ?? 999) - (b.c.replyRate ?? 999);
      if (state.cmpSort === 'rating_desc') return (b.c.avgRating ?? -1) - (a.c.avgRating ?? -1);
      if (state.cmpSort === 'name_asc') return a.loc.name.localeCompare(b.loc.name);
      return b.c.revCount - a.c.revCount;
    });

    const totalRows = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
    if (state.cmpPage > totalPages) state.cmpPage = totalPages;

    const startIdx = (state.cmpPage - 1) * PAGE_SIZE;
    const pageSlice = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    if (cmpPageInfoEl) {
      cmpPageInfoEl.textContent =
        totalRows === 0
          ? 'Showing 0 locations'
          : `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, totalRows)} of ${totalRows}`;
    }
    if (cmpPrevPageBtn) cmpPrevPageBtn.disabled = state.cmpPage <= 1;
    if (cmpNextPageBtn) cmpNextPageBtn.disabled = state.cmpPage >= totalPages;

    if (pageSlice.length === 0) {
      cmpTbodyEl.innerHTML = `<tr><td colspan="5" class="py-6 px-4 text-center text-xs text-slate-400">No matching locations found.</td></tr>`;
      return;
    }

    cmpTbodyEl.innerHTML = pageSlice
      .map(({ loc, c, p }) => `
        <tr class="hover:bg-slate-50/70">
          <td class="py-3.5 px-4 font-semibold text-slate-900">${loc.name}</td>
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
      `)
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
        label: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        start: d.getTime(),
        end: end.getTime()
      });
    }
    return buckets;
  }

  function renderLocationCheckboxes() {
    if (!trendLocListEl) return;
    if (trendLocCounterEl) trendLocCounterEl.textContent = `${state.selectedLocationIds.size} of ${state.locations.length}`;

    const q = state.trendLocSearch.trim().toLowerCase();
    const visibleLocs = q
      ? state.locations.filter((l) => l.name.toLowerCase().includes(q))
      : state.locations;

    trendLocListEl.innerHTML = visibleLocs
      .map((loc) => {
        const checked = state.selectedLocationIds.has(loc.id) ? 'checked' : '';
        return `
          <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer select-none truncate">
            <input type="checkbox" data-loc-check="${loc.id}" ${checked} class="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0">
            <span class="truncate">${loc.name}</span>
          </label>
        `;
      })
      .join('');

    trendLocListEl.querySelectorAll('[data-loc-check]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const id = e.target.dataset.locCheck;
        if (e.target.checked) state.selectedLocationIds.add(id);
        else state.selectedLocationIds.delete(id);
        state.cmpPage = 1;
        renderAllSections();
      });
    });
  }

  function renderTrendsSection() {
    if (!trendBarsEl) return;

    const buckets = buildTimeBuckets(state.trendGranularity, state.trendRange);
    const activeLocs = getSelectedLocations();

    const series = buckets.map((b) => {
      let revCount = 0;
      let repCount = 0;

      for (const loc of activeLocs) {
        for (const r of loc.reviews) {
          if (r.createTime) {
            const t = new Date(r.createTime).getTime();
            if (!Number.isNaN(t) && t >= b.start && t <= b.end) revCount++;
          }
          if (r.replyTime) {
            const rt = new Date(r.replyTime).getTime();
            if (!Number.isNaN(rt) && rt >= b.start && rt <= b.end) repCount++;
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
        if (trendInfoEl) {
          trendInfoEl.innerHTML = `<strong class="text-slate-900">${btn.dataset.bucketLabel}</strong> · Reviews: <strong class="text-blue-600">${btn.dataset.bucketRev}</strong> · Replies: <strong class="text-emerald-600">${btn.dataset.bucketRep}</strong>`;
        }
      });
    });

    renderLocationCheckboxes();
  }

  function renderBreakdownSection() {
    if (!bdTheadEl || !bdTbodyEl || !bdTfootEl) return;

    const buckets = buildTimeBuckets(state.bdGranularity, state.bdRange);
    const activeLocs = getSelectedLocations();
    const periodColLabel = state.bdGranularity === 'yearly' ? 'YEAR' : 'MONTH';

    // Show Top 5 locations by total reviews as columns + Franchise Total so 450 locations never overflow horizontally
    const topLocs = [...activeLocs]
      .sort((a, b) => b.reviews.length - a.reviews.length)
      .slice(0, 5);

    bdTheadEl.innerHTML = `
      <tr class="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        <th class="py-3 px-4">${periodColLabel}</th>
        ${topLocs.map((l) => `<th class="py-3 px-4 text-right truncate max-w-[140px]">${l.name}</th>`).join('')}
        <th class="py-3 px-4 text-right text-blue-700">ALL SELECTED (${activeLocs.length})</th>
      </tr>
    `;

    const rowsData = buckets.map((b) => {
      const start = new Date(b.start);
      const end = new Date(b.end);

      const topVals = topLocs.map((loc) => {
        const m = computeWindowMetrics(loc.reviews, start, end);
        if (state.bdMetric === 'replies') return m.repCount;
        if (state.bdMetric === 'rating') return m.avgRating;
        return m.revCount;
      });

      let allVal = 0;
      if (state.bdMetric === 'rating') {
        let sum = 0, cnt = 0;
        for (const loc of activeLocs) {
          const m = computeWindowMetrics(loc.reviews, start, end);
          if (m.avgRating !== null) { sum += m.avgRating * m.revCount; cnt += m.revCount; }
        }
        allVal = cnt > 0 ? sum / cnt : null;
      } else {
        for (const loc of activeLocs) {
          const m = computeWindowMetrics(loc.reviews, start, end);
          allVal += state.bdMetric === 'replies' ? m.repCount : m.revCount;
        }
      }

      return { label: b.label, topVals, allVal };
    });

    const maxAll = Math.max(1, ...rowsData.map((r) => (typeof r.allVal === 'number' ? r.allVal : 0)));

    bdTbodyEl.innerHTML = rowsData
      .map((row) => {
        const pct = typeof row.allVal === 'number' && row.allVal > 0 ? Math.min(100, Math.round((row.allVal / maxAll) * 100)) : 0;
        return `
          <tr>
            <td class="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">${row.label}</td>
            ${row.topVals
              .map((val) => {
                const display = state.bdMetric === 'rating' ? (val !== null ? val.toFixed(1) : '—') : val || 0;
                return `<td class="py-3 px-4 text-right text-slate-700">${display}</td>`;
              })
              .join('')}
            <td class="py-3 px-4 text-right font-bold text-slate-900 relative">
              <div class="absolute inset-y-1 right-0 bg-blue-100/80 rounded-l-md pointer-events-none" style="width: ${pct}%"></div>
              <span class="relative z-10">${state.bdMetric === 'rating' ? (row.allVal !== null ? row.allVal.toFixed(1) : '—') : row.allVal}</span>
            </td>
          </tr>
        `;
      })
      .join('');

    const topColTotals = topLocs.map((_, idx) => {
      const vals = rowsData.map((r) => r.topVals[idx]).filter((v) => v !== null);
      if (state.bdMetric === 'rating') {
        return vals.length > 0 ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
      }
      return vals.reduce((a, b) => a + b, 0);
    });

    const grandTotal =
      state.bdMetric === 'rating'
        ? (() => {
            const valid = rowsData.map((r) => r.allVal).filter((v) => v !== null);
            return valid.length > 0 ? (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1) : '—';
          })()
        : rowsData.reduce((a, r) => a + (r.allVal || 0), 0);

    bdTfootEl.innerHTML = `
      <tr>
        <td class="py-3.5 px-4">Grand Total</td>
        ${topColTotals.map((t) => `<td class="py-3.5 px-4 text-right">${t}</td>`).join('')}
        <td class="py-3.5 px-4 text-right text-blue-700">${grandTotal}</td>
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

  function exportCompareAllLocationsCSV() {
    const { curStart, curEnd, prevStart, prevEnd } = getPeriodRanges();
    const activeLocs = getSelectedLocations();
    const rows = [[
      'Location Name',
      'Location ID',
      'Current Reviews',
      'Previous Reviews',
      'Current Replies',
      'Previous Replies',
      'Current Reply Rate (%)',
      'Current Avg Rating'
    ]];

    for (const loc of activeLocs) {
      const c = computeWindowMetrics(loc.reviews, curStart, curEnd);
      const p = computeWindowMetrics(loc.reviews, prevStart, prevEnd);
      rows.push([
        loc.name,
        loc.id,
        c.revCount,
        p.revCount,
        c.repCount,
        p.repCount,
        c.replyRate ?? '',
        c.avgRating !== null ? c.avgRating.toFixed(1) : ''
      ]);
    }
    downloadCSV(`sjbs-franchise-comparison-${state.cmpStart}-to-${state.cmpEnd}.csv`, rows);
  }

  function exportTrendsCSV() {
    const buckets = buildTimeBuckets(state.trendGranularity, state.trendRange);
    const activeLocs = getSelectedLocations();
    const rows = [['Period', 'Total Reviews', 'Total Replies']];

    for (const b of buckets) {
      let rev = 0, rep = 0;
      for (const loc of activeLocs) {
        const m = computeWindowMetrics(loc.reviews, new Date(b.start), new Date(b.end));
        rev += m.revCount;
        rep += m.repCount;
      }
      rows.push([b.label, rev, rep]);
    }
    downloadCSV(`sjbs-franchise-trends-${state.trendGranularity}.csv`, rows);
  }

  function exportBreakdownCSV() {
    const buckets = buildTimeBuckets(state.bdGranularity, state.bdRange);
    const activeLocs = getSelectedLocations();
    const rows = [['Period', ...activeLocs.map((l) => l.name), 'Franchise Total']];

    for (const b of buckets) {
      const start = new Date(b.start);
      const end = new Date(b.end);
      const perLoc = activeLocs.map((loc) => {
        const m = computeWindowMetrics(loc.reviews, start, end);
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
    downloadCSV(`sjbs-franchise-breakdown-${state.bdMetric}.csv`, rows);
  }

  function renderAllSections() {
    renderCompareSection();
    renderTrendsSection();
    renderBreakdownSection();
  }

  function bindEvents() {
    refreshBtn?.addEventListener('click', () => loadFranchiseAnalytics(true));

    cmpPresetEl?.addEventListener('change', (e) => {
      state.cmpPreset = e.target.value;
      applyPresetDates(state.cmpPreset);
      renderCompareSection();
    });
    cmpStartEl?.addEventListener('change', (e) => {
      state.cmpStart = e.target.value;
      state.cmpPreset = 'custom';
      if (cmpPresetEl) cmpPresetEl.value = 'custom';
      renderCompareSection();
    });
    cmpEndEl?.addEventListener('change', (e) => {
      state.cmpEnd = e.target.value;
      state.cmpPreset = 'custom';
      if (cmpPresetEl) cmpPresetEl.value = 'custom';
      renderCompareSection();
    });
    cmpModeEl?.addEventListener('change', (e) => {
      state.cmpMode = e.target.value;
      renderCompareSection();
    });

    cmpSearchEl?.addEventListener('input', (e) => {
      state.cmpSearch = e.target.value;
      state.cmpPage = 1;
      renderCompareSection();
    });
    cmpSortEl?.addEventListener('change', (e) => {
      state.cmpSort = e.target.value;
      state.cmpPage = 1;
      renderCompareSection();
    });
    cmpPrevPageBtn?.addEventListener('click', () => {
      if (state.cmpPage > 1) {
        state.cmpPage--;
        renderCompareSection();
      }
    });
    cmpNextPageBtn?.addEventListener('click', () => {
      state.cmpPage++;
      renderCompareSection();
    });

    document.getElementById('cmp-save-filters')?.addEventListener('click', (e) => saveFilters(e.currentTarget));
    document.getElementById('trend-save-filters')?.addEventListener('click', (e) => saveFilters(e.currentTarget));
    document.getElementById('bd-save-filters')?.addEventListener('click', (e) => saveFilters(e.currentTarget));

    document.getElementById('cmp-export-btn')?.addEventListener('click', exportCompareAllLocationsCSV);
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
        syncRangeOptions(trendRangeEl, state.trendGranularity, state.trendRange);
        renderTrendsSection();
      });
    });

    trendRangeEl?.addEventListener('change', (e) => {
      state.trendRange = e.target.value;
      renderTrendsSection();
    });

    trendLocSearchEl?.addEventListener('input', (e) => {
      state.trendLocSearch = e.target.value;
      renderLocationCheckboxes();
    });

    document.getElementById('trend-select-all')?.addEventListener('click', () => {
      state.locations.forEach((l) => state.selectedLocationIds.add(l.id));
      state.cmpPage = 1;
      renderAllSections();
    });

    document.getElementById('trend-clear-all')?.addEventListener('click', () => {
      state.selectedLocationIds.clear();
      state.cmpPage = 1;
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
        syncRangeOptions(bdRangeEl, state.bdGranularity, state.bdRange);
        renderBreakdownSection();
      });
    });

    bdRangeEl?.addEventListener('change', (e) => {
      state.bdRange = e.target.value;
      renderBreakdownSection();
    });
  }

  async function loadFranchiseAnalytics(forceRefresh = false) {
    if (syncStatusEl) syncStatusEl.textContent = 'Syncing all locations...';
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/analytics/franchise?userId=${encodeURIComponent(userId)}&refresh=${forceRefresh}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) throw new Error('Failed to load franchise analytics');

      const data = await res.json();
      state.locations = Array.isArray(data.locations) ? data.locations : [];

      // Select all locations by default so franchise owner sees everything in one place
      state.selectedLocationIds = new Set(state.locations.map((l) => l.id));

      if (subtitleEl) {
        subtitleEl.textContent = `Aggregated performance across ${state.locations.length} connected ${state.locations.length === 1 ? 'location' : 'locations'}.`;
      }
      if (syncStatusEl) {
        const timeStr = data.syncedAt
          ? new Date(data.syncedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
          : 'now';
        syncStatusEl.textContent = `Synced ${timeStr}`;
      }

      renderAllSections();
    } catch (err) {
      console.error('Franchise analytics error:', err);
      if (syncStatusEl) syncStatusEl.textContent = 'Sync failed';
    } finally {
      if (refreshBtn) refreshBtn.disabled = false;
    }
  }

  loadSavedFilters();
  bindEvents();
  setTimeout(() => loadFranchiseAnalytics(false), 250);
});
