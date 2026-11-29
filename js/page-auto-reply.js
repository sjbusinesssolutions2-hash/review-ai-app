document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  function renderFromStorage() {
    const businessId = localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID);
    const storedName = localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME);
    const storedPlan = String(localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN) || 'free').toLowerCase();

    let matchedLoc = null;
    try {
      const rawUser = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
      if (rawUser) {
        const user = JSON.parse(rawUser);
        matchedLoc = (user.locations || []).find(l => (l.locationId || l._id) === businessId) || null;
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
    renderFromStorage();

    const businessId = localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID);
    if (!businessId) return;

    const pendingEl = document.getElementById('ar-pending-count');
    const creditsEl = document.getElementById('ar-credits-count');

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`
      );
      if (!res.ok) return;

      const data = await res.json();
      if (!data.success) return;

      if (pendingEl) {
        pendingEl.textContent = Number(data.progress?.pendingCount || 0).toLocaleString('en-IN');
      }
      if (creditsEl) {
        creditsEl.textContent = Number(data.location?.replyCredits || 0).toLocaleString('en-IN');
      }
    } catch (err) {
      console.error('Error loading auto-reply status:', err);
    }
  }

  window.addEventListener('sjbs_business_changed', loadAutoReplyStatus);
  setTimeout(loadAutoReplyStatus, 300);
});
