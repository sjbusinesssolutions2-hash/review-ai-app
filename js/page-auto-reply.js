document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  function getActiveBusinessId() {
    return (
      localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) ||
      localStorage.getItem('sjbs_selected_business_id') ||
      ''
    );
  }

  function updateActionLinks(businessId) {
    const query = businessId ? `?locationId=${encodeURIComponent(businessId)}` : '';

    const buyCreditsLink = document.getElementById('ar-buy-credits-link');
    if (buyCreditsLink) {
      buyCreditsLink.href = `credits.html${query}`;
    }

    const upgradePlanLink = document.getElementById('ar-upgrade-plan-link');
    if (upgradePlanLink) {
      upgradePlanLink.href = `upgrade-plan.html${query}`;
    }
  }

  function renderLocationCard() {
    const businessId = getActiveBusinessId();
    updateActionLinks(businessId);

    const storedName = localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME) || '';
    const storedPlan = String(localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN) || 'free').toLowerCase();

    let matchedLoc = null;
    try {
      const rawUser = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
      if (rawUser) {
        const user = JSON.parse(rawUser);
        matchedLoc = (user.locations || []).find(
          (l) => (l.locationId || l._id) === businessId || l.accountLocationPath?.includes(businessId)
        ) || null;
      }
    } catch (_) {}

    const name = matchedLoc?.locationName || storedName || 'No Location Selected';
    const plan = String(matchedLoc?.subscriptionStatus || storedPlan || 'free').toLowerCase();
    const isPro = plan === 'pro' || plan === 'active';
    const credits = Number(matchedLoc?.replyCredits || 0);

    const subtitleEl = document.getElementById('ar-business-name');
    const titleEl = document.getElementById('ar-business-title');
    const badgeEl = document.getElementById('ar-plan-badge');
    const creditsEl = document.getElementById('ar-credits-count');

    if (subtitleEl) subtitleEl.textContent = businessId ? name : 'Select a location from the sidebar';
    if (titleEl) titleEl.textContent = name;
    if (creditsEl) creditsEl.textContent = credits.toLocaleString('en-IN');

    if (badgeEl) {
      if (isPro) {
        badgeEl.textContent = 'Pro';
        badgeEl.className = 'text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700';
      } else {
        badgeEl.textContent = 'Free';
        badgeEl.className = 'text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600';
      }
    }
  }

  async function loadAutoReplyStatus() {
    renderLocationCard();

    const businessId = getActiveBusinessId();
    if (!businessId) return;

    const pendingEl = document.getElementById('ar-pending-count');
    const creditsEl = document.getElementById('ar-credits-count');
    const titleEl = document.getElementById('ar-business-title');
    const subtitleEl = document.getElementById('ar-business-name');
    const badgeEl = document.getElementById('ar-plan-badge');

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) return;

      const data = await res.json();
      if (!data.success) return;

      const resolvedLocationId = data.location?.locationId || businessId;
      updateActionLinks(resolvedLocationId);

      const locName = data.location?.locationName;
      if (locName && titleEl) titleEl.textContent = locName;
      if (locName && subtitleEl) subtitleEl.textContent = locName;

      if (pendingEl) {
        pendingEl.textContent = Number(data.progress?.pendingCount || 0).toLocaleString('en-IN');
      }
      if (creditsEl) {
        creditsEl.textContent = Number(data.location?.replyCredits || 0).toLocaleString('en-IN');
      }

      if (badgeEl) {
        const isPro = String(data.location?.subscriptionStatus || 'free').toLowerCase() === 'pro';
        badgeEl.textContent = isPro ? 'Pro' : 'Free';
        badgeEl.className = isPro
          ? 'text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700'
          : 'text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600';
      }
    } catch (err) {
      console.error('Error loading auto-reply status:', err);
    }
  }

  window.addEventListener('sjbs_business_changed', loadAutoReplyStatus);
  setTimeout(loadAutoReplyStatus, 300);
});
