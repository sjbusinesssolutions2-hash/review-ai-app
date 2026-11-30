document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const state = {
    allLocations: [], // [{ id, name, reviews: [{ starRating, createTime, replyTime }] }]
    scope: 'all',     // 'all' | 'active'
    weeklyReports: [],
    activeModalReport: null
  };

  const scopeEl = document.getElementById('reports-scope');
  const locBadgeEl = document.getElementById('reports-loc-badge');
  const startDateEl = document.getElementById('rep-start-date');
  const endDateEl = document.getElementById('rep-end-date');
  const downloadCsvBtn = document.getElementById('rep-download-csv');
  const printPdfBtn = document.getElementById('rep-print-pdf');
  const archiveCountEl = document.getElementById('reports-archive-count');
  const listContainerEl = document.getElementById('reports-list-container');

  const modalOverlayEl = document.getElementById('report-modal-overlay');
  const modalTitleEl = document.getElementById('modal-report-title');
  const modalSubtitleEl = document.getElementById('modal-report-subtitle');
  const modalBodyEl = document.getElementById('modal-report-body');
  const modalCsvBtn = document.getElementById('modal-report-csv');
  const modalCloseBtn = document.getElementById('modal-report-close');

  function toISODate(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatShortDate(d) {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatCompactRange(start, end) {
    const s = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const e = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${s} – ${e}`;
  }

  function initDefaultDates() {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(end);
    start.setDate(end.getDate() - 29);
    if (startDateEl) startDateEl.value = toISODate(start);
    if (endDateEl) endDateEl.value = toISODate(end);
  }

  function getScopedLocations() {
    if (state.scope === 'active') {
      const activeId = localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID);
      const match = state.allLocations.filter((l) => l.id === activeId);
      return match.length > 0 ? match : state.allLocations.slice(0, 1);
    }
    return state.allLocations;
  }

  function computeWindowStats(locations, start, end) {
    const sMs = start.getTime();
    const eMs = end.getTime();

    let totalReviews = 0;
    let totalReplies = 0;
    let repliedInWindow = 0;
    let ratingSum = 0;
    let fiveStars = 0;
    let lowStars = 0;

    const perLocation = locations.map((loc) => {
      let locRev = 0;
      let locRep = 0;
      let locRepliedOfRev = 0;
      let locRatingSum = 0;

      for (const r of loc.reviews) {
        if (r.createTime) {
          const t = new Date(r.createTime).getTime();
          if (!Number.isNaN(t) && t >= sMs && t <= eMs) {
            locRev++;
            totalReviews++;
            const stars = Number(r.starRating) || 0;
            locRatingSum += stars;
            ratingSum += stars;
            if (stars === 5) fiveStars++;
            if (stars <= 3) lowStars++;
            if (r.replyTime) {
              locRepliedOfRev++;
              repliedInWindow++;
            }
          }
        }
        if (r.replyTime) {
          const rt = new Date(r.replyTime).getTime();
          if (!Number.isNaN(rt) && rt >= sMs && rt <= eMs) {
            locRep++;
            totalReplies++;
          }
        }
      }

      return {
        id: loc.id,
        name: loc.name,
        reviews: locRev,
        replies: locRep,
        replyRate: locRev > 0 ? Math.round((locRepliedOfRev / locRev) * 100) : null,
        avgRating: locRev > 0 ? (locRatingSum / locRev).toFixed(1) : '—'
      };
    });

    const avgRating = totalReviews > 0 ? (ratingSum / totalReviews).toFixed(1) : '—';
    const replyRate = totalReviews > 0 ? `${Math.round((repliedInWindow / totalReviews) * 100)}%` : '—';

    return {
      totalReviews,
      totalReplies,
      replyRate,
      avgRating,
      fiveStars,
      lowStars,
      perLocation
    };
  }

  function buildWeeklyBuckets(weeksCount = 12) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Align to Monday–Sunday completed weeks
    const dayOfWeek = today.getDay(); // 0=Sun, 1=Mon...
    const daysSinceMonday = (dayOfWeek + 6) % 7;
    const currentWeekMonday = new Date(today);
    currentWeekMonday.setDate(today.getDate() - daysSinceMonday);

    const weeks = [];
    for (let w = 1; w <= weeksCount; w++) {
      const start = new Date(currentWeekMonday);
      start.setDate(currentWeekMonday.getDate() - w * 7);
      start.setHours(0, 0, 0, 0);

      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);

      weeks.push({
        id: `week-${w}`,
        label: formatCompactRange(start, end),
        start,
        end
      });
    }
    return weeks;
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

  function exportReportToCSV(titleSlug, start, end, stats) {
    const rows = [
      ['Report Period', `${toISODate(start)} to ${toISODate(end)}`],
      ['Total Reviews', stats.totalReviews, 'Total Replies', stats.totalReplies, 'Avg Rating', stats.avgRating, 'Reply Rate', stats.replyRate],
      [],
      ['Location Name', 'Location ID', 'New Reviews', 'Replies Posted', 'Reply Rate (%)', 'Avg Rating']
    ];

    for (const loc of stats.perLocation) {
      rows.push([
        loc.name,
        loc.id,
        loc.reviews,
        loc.replies,
        loc.replyRate !== null ? loc.replyRate : '',
        loc.avgRating
      ]);
    }
    downloadCSV(`sjbs-report-${titleSlug}.csv`, rows);
  }

  function openReportModal(report) {
    if (!modalOverlayEl || !modalBodyEl) return;
    state.activeModalReport = report;

    if (modalTitleEl) modalTitleEl.textContent = `Weekly Performance · ${report.label}`;
    if (modalSubtitleEl) {
      modalSubtitleEl.textContent = `${report.stats.perLocation.length} ${report.stats.perLocation.length === 1 ? 'location' : 'locations'} included`;
    }

    const activeRows = [...report.stats.perLocation].sort((a, b) => b.reviews - a.reviews);

    modalBodyEl.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <div class="text-[11px] font-medium text-slate-500">New Reviews</div>
          <div class="text-xl font-extrabold text-slate-900 mt-1">${report.stats.totalReviews}</div>
        </div>
        <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <div class="text-[11px] font-medium text-slate-500">Replies Posted</div>
          <div class="text-xl font-extrabold text-slate-900 mt-1">${report.stats.totalReplies}</div>
        </div>
        <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <div class="text-[11px] font-medium text-slate-500">Reply Rate</div>
          <div class="text-xl font-extrabold text-slate-900 mt-1">${report.stats.replyRate}</div>
        </div>
        <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <div class="text-[11px] font-medium text-slate-500">Avg Rating</div>
          <div class="text-xl font-extrabold text-slate-900 mt-1">${report.stats.avgRating}</div>
        </div>
      </div>

      <div class="border border-slate-200 rounded-xl overflow-x-auto">
        <table class="w-full text-left border-collapse min-w-[420px]">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th class="py-2.5 px-3.5">Location</th>
              <th class="py-2.5 px-3.5 text-right">Reviews</th>
              <th class="py-2.5 px-3.5 text-right">Replies</th>
              <th class="py-2.5 px-3.5 text-right">Rate</th>
              <th class="py-2.5 px-3.5 text-right">Rating</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-xs">
            ${activeRows
              .map(
                (r) => `
              <tr>
                <td class="py-2.5 px-3.5 font-semibold text-slate-900">${r.name}</td>
                <td class="py-2.5 px-3.5 text-right text-slate-700">${r.reviews}</td>
                <td class="py-2.5 px-3.5 text-right text-slate-700">${r.replies}</td>
                <td class="py-2.5 px-3.5 text-right text-slate-700">${r.replyRate !== null ? `${r.replyRate}%` : '—'}</td>
                <td class="py-2.5 px-3.5 text-right font-bold text-slate-900">${r.avgRating}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    modalOverlayEl.classList.remove('hidden');
    modalOverlayEl.classList.add('flex');
  }

  function closeReportModal() {
    if (!modalOverlayEl) return;
    modalOverlayEl.classList.add('hidden');
    modalOverlayEl.classList.remove('flex');
  }

  function renderReports() {
    const locations = getScopedLocations();
    if (locBadgeEl) {
      locBadgeEl.textContent = `${locations.length} ${locations.length === 1 ? 'location' : 'locations'}`;
    }

    if (!listContainerEl) return;

    if (locations.length === 0) {
      listContainerEl.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-xs">
          <h3 class="text-base font-bold text-slate-900">No reports yet</h3>
          <p class="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            Your weekly performance reports land here automatically — the first one arrives after a full week of reviews and replies.
          </p>
        </div>
      `;
      return;
    }

    const weeks = buildWeeklyBuckets(12);
    state.weeklyReports = weeks.map((w) => ({
      ...w,
      stats: computeWindowStats(locations, w.start, w.end)
    }));

    const hasAnyActivity = state.weeklyReports.some(
      (r) => r.stats.totalReviews > 0 || r.stats.totalReplies > 0
    );

    if (!hasAnyActivity) {
      listContainerEl.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-xs">
          <h3 class="text-base font-bold text-slate-900">No reports yet</h3>
          <p class="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            Your weekly performance reports land here automatically — the first one arrives after a full week of reviews and replies.
          </p>
        </div>
      `;
      return;
    }

    if (archiveCountEl) {
      archiveCountEl.textContent = `${state.weeklyReports.length} weekly snapshots`;
    }

    listContainerEl.innerHTML = state.weeklyReports
      .map((rep, idx) => {
        const { totalReviews, totalReplies, avgRating, replyRate } = rep.stats;
        const isQuiet = totalReviews === 0 && totalReplies === 0;
        return `
          <div class="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-start gap-3.5">
              <div class="w-10 h-10 rounded-xl ${isQuiet ? 'bg-slate-100 text-slate-400' : 'bg-blue-50 text-blue-600'} flex items-center justify-center shrink-0">
                <i class="fa-regular fa-file-lines text-base"></i>
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-sm sm:text-base font-bold text-slate-900">${rep.label}</h3>
                  ${idx === 0 ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">Latest</span>' : ''}
                </div>
                <p class="text-xs text-slate-500 mt-1">
                  <strong class="text-slate-800">${totalReviews}</strong> ${totalReviews === 1 ? 'review' : 'reviews'} ·
                  <strong class="text-slate-800">${totalReplies}</strong> ${totalReplies === 1 ? 'reply' : 'replies'} ·
                  Reply rate: <strong class="text-slate-800">${replyRate}</strong> ·
                  Rating: <strong class="text-slate-800">${avgRating}</strong>
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <button type="button" data-view-week="${rep.id}" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition">
                View
              </button>
              <button type="button" data-csv-week="${rep.id}" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition" title="Download CSV">
                <i class="fa-solid fa-download"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    listContainerEl.querySelectorAll('[data-view-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rep = state.weeklyReports.find((r) => r.id === btn.dataset.viewWeek);
        if (rep) openReportModal(rep);
      });
    });

    listContainerEl.querySelectorAll('[data-csv-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rep = state.weeklyReports.find((r) => r.id === btn.dataset.csvWeek);
        if (rep) {
          exportReportToCSV(toISODate(rep.start), rep.start, rep.end, rep.stats);
        }
      });
    });
  }

  function bindEvents() {
    scopeEl?.addEventListener('change', (e) => {
      state.scope = e.target.value;
      renderReports();
    });

    downloadCsvBtn?.addEventListener('click', () => {
      const sParts = (startDateEl?.value || toISODate(new Date())).split('-').map(Number);
      const eParts = (endDateEl?.value || toISODate(new Date())).split('-').map(Number);
      const start = new Date(sParts[0], sParts[1] - 1, sParts[2], 0, 0, 0, 0);
      const end = new Date(eParts[0], eParts[1] - 1, eParts[2], 23, 59, 59, 999);
      const stats = computeWindowStats(getScopedLocations(), start, end);
      exportReportToCSV(`${toISODate(start)}-to-${toISODate(end)}`, start, end, stats);
    });

    printPdfBtn?.addEventListener('click', () => window.print());

    modalCloseBtn?.addEventListener('click', closeReportModal);
    modalOverlayEl?.addEventListener('click', (e) => {
      if (e.target === modalOverlayEl) closeReportModal();
    });

    modalCsvBtn?.addEventListener('click', () => {
      const rep = state.activeModalReport;
      if (rep) exportReportToCSV(toISODate(rep.start), rep.start, rep.end, rep.stats);
    });

    window.addEventListener('sjbs_business_changed', () => {
      if (state.scope === 'active') renderReports();
    });
  }

  async function initReports() {
    initDefaultDates();
    bindEvents();

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/analytics/franchise?userId=${encodeURIComponent(userId)}&refresh=false&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) throw new Error('Failed to fetch report data');
      const data = await res.json();
      state.allLocations = Array.isArray(data.locations) ? data.locations : [];
      renderReports();
    } catch (err) {
      console.error('Reports load error:', err);
      renderReports();
    }
  }

  setTimeout(initReports, 250);
});
