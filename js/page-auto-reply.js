document.addEventListener('DOMContentLoaded', () => {
  const API_BASE = (window.CONFIG && CONFIG.API_BASE_URL) || '';

  function getSelectedBusinessId() {
    const key = (window.CONFIG && CONFIG.STORAGE_KEYS && CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || 'sjbs_selected_business_id';
    return localStorage.getItem(key) || localStorage.getItem('sjbs_selected_business_id');
  }

  function readSelectedBusiness() {
    const bizId = getSelectedBusinessId();
    const storedName = localStorage.getItem((window.CONFIG && CONFIG.STORAGE_KEYS && CONFIG.STORAGE_KEYS.BUSINESS_NAME) || 'sjbs_business_name');
    const storedPlan = localStorage.getItem((window.CONFIG && CONFIG.STORAGE_KEYS && CONFIG.STORAGE_KEYS.BUSINESS_PLAN) || 'sjbs_business_plan');

    let matchedLoc = null;
    try {
      const rawUser = localStorage.getItem((window.CONFIG && CONFIG.STORAGE_KEYS && CONFIG.STORAGE_KEYS.USER_DATA) || 'user');
      if (rawUser) {
        const user = JSON.parse(rawUser);
        const locs = user.locations || [];
        matchedLoc = locs.find(l => (l.locationId || l._id) === bizId) || null;
      }
    } catch (_) {}

    const name = matchedLoc?.locationName || matchedLoc?.name || storedName || 'No Location Selected';
    const rawPlan = String(matchedLoc?.subscriptionStatus || storedPlan || 'free').toLowerCase();
    const isPro = rawPlan === 'pro' || rawPlan === 'active';
    const credits = Number(matchedLoc?.replyCredits || 0);

    return { bizId, name, isPro, rawPlan, credits };
  }

  function renderPlanBadge(isPro, rawPlan) {
    const badge = document.getElementById('ar-plan-badge');
    if (!badge) return;

    if (isPro) {
      badge.textContent = 'Pro';
      badge.className = 'text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700';
    } else {
      badge.textContent = rawPlan === 'free' ? 'Free' : rawPlan.toUpperCase();
      badge.className = 'text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600';
    }
  }

  function renderBusinessState() {
    const { bizId, name, isPro, rawPlan, credits } = readSelectedBusiness();
    const subtitleEl = document.getElementById('ar-business-name');
    const titleEl = document.getElementById('ar-business-title');
    const creditsEl = document.getElementById('ar-credits-count');

    if (subtitleEl) subtitleEl.textContent = bizId ? name : 'Select a location from the sidebar';
    if (titleEl) titleEl.textContent = name;
    if (creditsEl) creditsEl.textContent = credits.toLocaleString('en-IN');
    renderPlanBadge(isPro, rawPlan);
  }

  async function refreshAutoReply() {
    renderBusinessState();

    const bizId = getSelectedBusinessId();
    const userId = window.Auth && typeof Auth.getUserId === 'function'
      ? Auth.getUserId()
      : localStorage.getItem('userId');

    if (!bizId || !userId || !API_BASE) return;

    const pendingEl = document.getElementById('ar-pending-count');
    const creditsEl = document.getElementById('ar-credits-count');
    const subtitleEl = document.getElementById('ar-business-name');

    try {
      const res = await fetch(
        `${API_BASE}/api/auto-reply/status/${encodeURIComponent(bizId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (subtitleEl) subtitleEl.textContent = `Sync error (${res.status}): ${data.error || 'Check server route'}`;
        return;
      }

      const locName = data.location?.locationName || readSelectedBusiness().name;
      const titleEl = document.getElementById('ar-business-title');
      if (titleEl && locName) titleEl.textContent = locName;
      if (subtitleEl && locName) subtitleEl.textContent = locName;

      if (pendingEl) {
        pendingEl.textContent = Number(data.progress?.pendingCount || 0).toLocaleString('en-IN');
      }
      if (creditsEl) {
        creditsEl.textContent = Number(data.location?.replyCredits || 0).toLocaleString('en-IN');
      }

      const rawPlan = String(data.location?.subscriptionStatus || 'free').toLowerCase();
      const isPro = rawPlan === 'pro' || rawPlan === 'active';
      renderPlanBadge(isPro, rawPlan);
    } catch (err) {
      if (subtitleEl) subtitleEl.textContent = `Network error: ${err.message}`;
    }
  }

  window.addEventListener('sjbs_business_changed', refreshAutoReply);
  window.addEventListener('businessChanged', refreshAutoReply);

  setTimeout(refreshAutoReply, 250);
  setInterval(refreshAutoReply, 15000);
});
