document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const state = {
    user: null,
    locations: [], // [{ id, name, accountLocationPath }]
    activeLocationId: localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || ''
  };

  const planNameEl = document.getElementById('settings-plan-name');
  const planBadgeEl = document.getElementById('settings-plan-badge');
  const planDescEl = document.getElementById('settings-plan-desc');
  const upgradeBtn = document.getElementById('settings-upgrade-btn');
  const manageBillingBtn = document.getElementById('settings-manage-billing');

  const exportDescEl = document.getElementById('settings-export-desc');
  const exportAllBtn = document.getElementById('settings-export-all-btn');
  const exportSelectedBtn = document.getElementById('settings-export-selected-btn');
  const selectedLocLabelEl = document.getElementById('settings-selected-loc-label');
  const exportStatusEl = document.getElementById('settings-export-status');

  const accountNameEl = document.getElementById('settings-account-name');
  const accountEmailEl = document.getElementById('settings-account-email');

  function setExportStatus(msg, isError = false) {
    if (!exportStatusEl) return;
    exportStatusEl.textContent = msg;
    exportStatusEl.className = `text-xs ${isError ? 'text-rose-600 font-medium' : 'text-slate-500'}`;
    exportStatusEl.classList.remove('hidden');
  }

  function downloadReviewsCSV(filename, rows) {
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function normalizeStar(val) {
    const map = { FIVE: 5, FOUR: 4, THREE: 3, TWO: 2, ONE: 1 };
    return map[String(val || '').toUpperCase()] || Number(val) || '';
  }

  async function fetchReviewsForLocation(loc) {
    const parentPath = encodeURIComponent(loc.accountLocationPath || loc.id);
    const res = await fetch(
      `${CONFIG.API_BASE_URL}/api/reviews?userId=${encodeURIComponent(userId)}&locationId=${parentPath}&t=${Date.now()}`,
      { headers: { 'Cache-Control': 'no-cache' } }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.reviews) ? data.reviews : [];
  }

  async function exportLocationsReviews(targetLocations, fileSuffix) {
    if (!targetLocations.length) {
      setExportStatus('No location available to export.', true);
      return;
    }

    setExportStatus(`Preparing CSV for ${targetLocations.length} ${targetLocations.length === 1 ? 'location' : 'locations'}...`);

    try {
      const rows = [[
        'Location',
        'Author',
        'Star Rating',
        'Review Text',
        'Created At',
        'Reply Text',
        'Replied At'
      ]];

      for (const loc of targetLocations) {
        const reviews = await fetchReviewsForLocation(loc);
        for (const r of reviews) {
          const author = r.reviewer?.displayName || r.authorName || r.reviewerName || 'Anonymous';
          const rating = normalizeStar(r.starRating ?? r.rating);
          const text = r.comment || r.reviewText || r.text || '';
          const createdAt = r.createTime || r.createdAt || '';
          const replyText = r.reviewReply?.comment || r.replyText || r.reply?.comment || '';
          const repliedAt = r.reviewReply?.updateTime || r.repliedAt || r.reply?.updateTime || '';

          rows.push([
            loc.name,
            author,
            rating,
            text,
            createdAt,
            replyText,
            repliedAt
          ]);
        }
      }

      const dateTag = new Date().toISOString().slice(0, 10);
      downloadReviewsCSV(`sjbs-reviews-${fileSuffix}-${dateTag}.csv`, rows);
      setExportStatus(`Exported ${Math.max(0, rows.length - 1)} reviews across ${targetLocations.length} ${targetLocations.length === 1 ? 'location' : 'locations'}.`);
    } catch (err) {
      console.error('Export reviews error:', err);
      setExportStatus('Could not export reviews right now. Please try again.', true);
    }
  }

  function renderAccountAndPlan() {
    const user = state.user || {};
    const name = user.name || user.displayName || localStorage.getItem('sjbs_user_name') || Auth.getUserName?.() || 'Account Owner';
    const email = user.email || localStorage.getItem('sjbs_user_email') || Auth.getUserEmail?.() || '—';

    if (accountNameEl) accountNameEl.textContent = name;
    if (accountEmailEl) accountEmailEl.textContent = email;

    const sub = user.subscription || {};
    const isPaid =
      Boolean(sub.isActive) ||
      ['pro', 'starter', 'growth', 'agency', 'active', 'paid'].includes(String(sub.plan || user.plan || '').toLowerCase());

    if (isPaid) {
      const label = sub.planName || sub.plan || user.plan || 'Pro plan';
      if (planNameEl) planNameEl.textContent = label;
      if (planBadgeEl) {
        planBadgeEl.textContent = 'Active';
        planBadgeEl.className = 'text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full';
      }
      if (planDescEl) {
        planDescEl.textContent = 'AI auto-replies, automated posting, analytics, and full CSV review exports are active.';
      }
      if (upgradeBtn) upgradeBtn.textContent = 'Change plan';
    } else {
      if (planNameEl) planNameEl.textContent = 'Base plan';
      if (planBadgeEl) {
        planBadgeEl.textContent = 'Free';
        planBadgeEl.className = 'text-[11px] font-semibold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full';
      }
      if (planDescEl) {
        planDescEl.textContent = 'Upgrade for AI replies, review exports, and more.';
      }
      if (upgradeBtn) upgradeBtn.textContent = 'Upgrade plan';
    }

    const totalLocs = state.locations.length;
    const selectedLoc =
      state.locations.find((l) => l.id === state.activeLocationId) || state.locations[0] || null;

    if (selectedLocLabelEl && selectedLoc) {
      selectedLocLabelEl.textContent = `Selected location only (${selectedLoc.name})`;
    }

    if (exportDescEl && totalLocs > 0) {
      const sampleName = selectedLoc ? selectedLoc.name : 'your selected location';
      exportDescEl.textContent = `Download every review from all ${totalLocs} ${totalLocs === 1 ? 'location' : 'locations'} as one CSV — ratings, text, author, replies, and a Location column. Or export only ${sampleName}.`;
    }
  }

  async function loadAccountAndLocations() {
    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/user?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (res.ok) {
        const data = await res.json();
        state.user = data.user || data;
        const rawLocs = state.user.locations || data.locations || [];
        state.locations = rawLocs.map((loc) => ({
          id: loc.locationId || loc.id || loc.name,
          name: loc.locationName || loc.name || 'Business Location',
          accountLocationPath: loc.accountLocationPath || ''
        }));
      }
    } catch (err) {
      console.warn('Settings profile fetch fallback:', err);
    }

    renderAccountAndPlan();
  }

  function bindEvents() {
    upgradeBtn?.addEventListener('click', () => {
      window.location.href = 'subscription.html';
    });

    manageBillingBtn?.addEventListener('click', () => {
      window.location.href = 'subscription.html';
    });

    exportAllBtn?.addEventListener('click', () => {
      exportLocationsReviews(state.locations, 'all-locations');
    });

    exportSelectedBtn?.addEventListener('click', () => {
      const selected =
        state.locations.find((l) => l.id === state.activeLocationId) || state.locations[0];
      const slug = selected ? selected.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'selected-location';
      exportLocationsReviews(selected ? [selected] : [], slug || 'selected-location');
    });

    window.addEventListener('sjbs_business_changed', (e) => {
      state.activeLocationId = e.detail?.locationId || localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || '';
      renderAccountAndPlan();
    });
  }

  bindEvents();
  setTimeout(loadAccountAndLocations, 200);
});
