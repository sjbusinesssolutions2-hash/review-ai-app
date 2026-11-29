document.addEventListener('DOMContentLoaded', () => {
  const API_BASE = (window.CONFIG && CONFIG.API_BASE_URL) || '';

  function getUserId() {
    if (window.Auth && typeof Auth.getUserId === 'function') {
      return Auth.getUserId();
    }
    return localStorage.getItem('userId');
  }

  function getActiveBusinessId() {
    const activeKey = (window.CONFIG && CONFIG.STORAGE_KEYS && CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || 'sjbs_selected_business_id';
    return localStorage.getItem(activeKey) || localStorage.getItem('sjbs_selected_business_id');
  }

  let currentEnabled = true;
  let pollTimer = null;

  function formatEta(minutes) {
    if (!minutes || minutes <= 0) return 'Queue clear';
    if (minutes < 60) return `~${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remMins = minutes % 60;
    if (hours < 24) return `~${hours}h ${remMins}m`;
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `~${days}d ${remHours}h`;
  }

  function renderToggle(enabled) {
    currentEnabled = enabled;
    const btn = document.getElementById('toggle-autoreply-btn');
    const knob = document.getElementById('toggle-autoreply-knob');
    if (!btn || !knob) return;

    if (enabled) {
      btn.classList.remove('bg-slate-700');
      btn.classList.add('bg-emerald-600');
      knob.classList.remove('translate-x-1');
      knob.classList.add('translate-x-6');
    } else {
      btn.classList.remove('bg-emerald-600');
      btn.classList.add('bg-slate-700');
      knob.classList.remove('translate-x-6');
      knob.classList.add('translate-x-1');
    }
  }

  function renderRecentJobs(jobs) {
    const container = document.getElementById('recent-jobs-list');
    if (!container) return;

    if (!jobs || jobs.length === 0) {
      container.innerHTML = `<div class="p-6 text-sm text-slate-400 text-center">No reviews processed in the queue yet.</div>`;
      return;
    }

    container.innerHTML = jobs
      .map((job) => {
        const stars = '★'.repeat(job.starRating || 5) + '☆'.repeat(Math.max(0, 5 - (job.starRating || 5)));
        const badge =
          job.source === 'live'
            ? `<span class="text-[11px] px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">Pro Live</span>`
            : `<span class="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">Credit Backfill</span>`;
        const timeStr = job.processedAt ? new Date(job.processedAt).toLocaleString('en-IN') : '';

        return `
          <div class="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <span class="font-medium text-white text-sm">${job.reviewerName || 'Customer'}</span>
                <span class="text-amber-400 text-xs tracking-tight">${stars}</span>
                ${badge}
              </div>
              <p class="text-xs text-slate-400 line-clamp-1">${job.comment || 'Rating-only review'}</p>
            </div>
            <span class="text-xs text-slate-500 shrink-0">${timeStr}</span>
          </div>
        `;
      })
      .join('');
  }

  async function loadStatus() {
    const userId = getUserId();
    const businessId = getActiveBusinessId();
    if (!userId || !businessId) return;

    try {
      const res = await fetch(
        `${API_BASE}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      const data = await res.json();
      if (!data.success) return;

      const { location, progress, recentJobs } = data;

      document.getElementById('active-location-label').textContent = location.locationName || businessId;

      const planBadge = document.getElementById('plan-badge');
      if (location.subscriptionStatus === 'pro') {
        planBadge.textContent = 'PRO PLAN';
        planBadge.className = 'px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30';
      } else {
        planBadge.textContent = 'FREE PLAN (CREDITS)';
        planBadge.className = 'px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-800 text-slate-300';
      }

      renderToggle(location.autoReplyEnabled);

      document.getElementById('stat-credits').textContent = (location.replyCredits || 0).toLocaleString('en-IN');
      document.getElementById('stat-replied').textContent = (progress.totalReplied || 0).toLocaleString('en-IN');
      document.getElementById('stat-scanned').textContent = `${(progress.totalScanned || 0).toLocaleString('en-IN')} reviews scanned`;
      document.getElementById('stat-pending').textContent = (progress.pendingCount || 0).toLocaleString('en-IN');
      document.getElementById('stat-eta').textContent = `ETA: ${formatEta(progress.etaMinutes)}`;

      document.getElementById('stat-cutoff').textContent = location.subscribedAt
        ? new Date(location.subscribedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : 'Not Subscribed';

      const totalWork = (progress.totalReplied || 0) + (progress.pendingCount || 0);
      const pct = totalWork > 0 ? Math.min(100, Math.round(((progress.totalReplied || 0) / totalWork) * 100)) : 0;

      document.getElementById('backfill-progress-bar').style.width = `${pct}%`;
      document.getElementById('progress-ratio-text').textContent =
        `${(progress.totalReplied || 0).toLocaleString('en-IN')} / ${totalWork.toLocaleString('en-IN')} queued reviews completed`;
      document.getElementById('progress-percent-text').textContent = `${pct}%`;

      const scanPill = document.getElementById('scan-status-pill');
      scanPill.textContent = progress.scanCompleted ? 'Full Scan Complete' : 'Scanning Pages...';

      renderRecentJobs(recentJobs);
    } catch (err) {
      console.error('Failed to load auto-reply status:', err);
    }
  }

  document.getElementById('toggle-autoreply-btn')?.addEventListener('click', async () => {
    const userId = getUserId();
    const businessId = getActiveBusinessId();
    if (!userId || !businessId) return;

    const nextState = !currentEnabled;
    renderToggle(nextState);
    try {
      await fetch(`${API_BASE}/api/auto-reply/toggle/${encodeURIComponent(businessId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, autoReplyEnabled: nextState })
      });
    } catch (err) {
      renderToggle(!nextState);
    }
  });

  document.getElementById('refresh-status-btn')?.addEventListener('click', loadStatus);

  // Reload whenever the user switches locations in the top dropdown
  window.addEventListener('sjbs_business_changed', loadStatus);

  // Wait briefly for Navigation.init() to set active business on first load
  setTimeout(loadStatus, 400);
  pollTimer = setInterval(loadStatus, 15000);
});
