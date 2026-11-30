document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const state = {
    user: null,
    locations: [], // [{ id, name, subscriptionStatus, billingCycle, currentPeriodEnd, cancelAtPeriodEnd }]
    activeLocationId: localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || '',
    isPro: false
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

  async function fetchReviewsForLocation(loc) {
    // Matches routes/reviews.js: GET /api/reviews/all?userId=...&businessId=...
    const res = await fetch(
      `${CONFIG.API_BASE_URL}/api/reviews/all?userId=${encodeURIComponent(userId)}&businessId=${encodeURIComponent(loc.id)}&t=${Date.now()}`,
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
        'Reply Text',
        'Updated At'
      ]];

      for (const loc of targetLocations) {
        const reviews = await fetchReviewsForLocation(loc);
        for (const r of reviews) {
          rows.push([
            loc.name,
            r.reviewerName || 'Google User',
            r.starRating ?? '',
            r.comment || '',
            r.reply || '',
            r.updateTime || ''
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

  async function refreshLocationStatus(locId) {
    if (!locId) return;
    try {
      // Matches routes/subscription.js: GET /api/subscription/status?userId=...&locationId=...
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/subscription/status?userId=${encodeURIComponent(userId)}&locationId=${encodeURIComponent(locId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && data.location) {
        const idx = state.locations.findIndex((l) => l.id === data.location.locationId);
        if (idx !== -1) {
          state.locations[idx] = {
            ...state.locations[idx],
            name: data.location.locationName || state.locations[idx].name,
            subscriptionStatus: data.location.subscriptionStatus || state.locations[idx].subscriptionStatus,
            billingCycle: data.location.billingCycle || '',
            currentPeriodEnd: data.location.currentPeriodEnd || null,
            cancelAtPeriodEnd: Boolean(data.location.cancelAtPeriodEnd)
          };
        }
      }
    } catch (err) {
      console.warn('Subscription status check fallback:', err);
    }
  }

  function renderAccountAndPlan() {
    const user = state.user || {};
    const name = user.name || user.displayName || localStorage.getItem(CONFIG.STORAGE_KEYS.USER_NAME) || 'Account Owner';
    const email = user.email || '—';

    if (accountNameEl) accountNameEl.textContent = name;
    if (accountEmailEl) accountEmailEl.textContent = email;

    const selectedLoc =
      state.locations.find((l) => l.id === state.activeLocationId) || state.locations[0] || null;

    const status = String(
      selectedLoc?.subscriptionStatus ||
      localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN) ||
      user.subscriptionStatus ||
      'free'
    ).toLowerCase();

    state.isPro = status === 'pro' || status === 'active';

    if (state.isPro) {
      const cycleText = selectedLoc?.billingCycle ? ` (${selectedLoc.billingCycle})` : '';
      if (planNameEl) planNameEl.textContent = `Pro plan${cycleText}`;
      if (planBadgeEl) {
        planBadgeEl.textContent = selectedLoc?.cancelAtPeriodEnd ? 'Cancelling at period end' : 'Active';
        planBadgeEl.className = 'text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full';
      }
      if (planDescEl) {
        planDescEl.textContent = selectedLoc
          ? `Active on ${selectedLoc.name}. Manage billing, renewal cycle, or cancellation.`
          : 'Your Pro subscription is active. Manage billing or renewal details.';
      }
      if (upgradeBtn) upgradeBtn.textContent = 'Manage plan';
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
      // Matches Auth.fetchCurrentUser(): GET /api/user/me?userId=...
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/user/me?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.user) {
          state.user = data.user;
          localStorage.setItem(CONFIG.STORAGE_KEYS.USER_DATA, JSON.stringify(data.user));
        }
      }
    } catch (err) {
      console.warn('Settings /api/user/me fetch fallback:', err);
    }

    if (!state.user) {
      try {
        const cached = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
        if (cached) state.user = JSON.parse(cached);
      } catch (_) {}
    }

    const rawLocs = state.user?.locations || [];
    state.locations = rawLocs.map((loc) => ({
      id: loc.locationId || loc._id,
      name: loc.locationName || loc.name || 'Business Location',
      subscriptionStatus: loc.subscriptionStatus || state.user?.subscriptionStatus || 'free',
      billingCycle: loc.billingCycle || '',
      currentPeriodEnd: loc.currentPeriodEnd || null,
      cancelAtPeriodEnd: Boolean(loc.cancelAtPeriodEnd)
    }));

    if (!state.activeLocationId && state.locations.length > 0) {
      state.activeLocationId = state.locations[0].id;
    }

    const activeLoc =
      state.locations.find((l) => l.id === state.activeLocationId) || state.locations[0];
    if (activeLoc) {
      await refreshLocationStatus(activeLoc.id);
    }

    renderAccountAndPlan();
  }

  function bindEvents() {
    const goToPlanPage = () => {
      window.location.href = state.isPro ? 'manage-plan.html' : 'upgrade-plan.html';
    };

    upgradeBtn?.addEventListener('click', goToPlanPage);
    manageBillingBtn?.addEventListener('click', goToPlanPage);

    exportAllBtn?.addEventListener('click', () => {
      exportLocationsReviews(state.locations, 'all-locations');
    });

    exportSelectedBtn?.addEventListener('click', () => {
      const selected =
        state.locations.find((l) => l.id === state.activeLocationId) || state.locations[0];
      const slug = selected
        ? selected.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        : 'selected-location';
      exportLocationsReviews(selected ? [selected] : [], slug || 'selected-location');
    });

    window.addEventListener('sjbs_business_changed', async (e) => {
      state.activeLocationId =
        e.detail?.businessId ||
        e.detail?.locationId ||
        localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) ||
        '';
      await refreshLocationStatus(state.activeLocationId);
      renderAccountAndPlan();
    });
  }

  bindEvents();
  setTimeout(loadAccountAndLocations, 200);
});
