document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const PLANS = {
    monthly: { amountInr: 2499, priceLabel: '₹2,499', period: '/mo', note: 'billed monthly' },
    yearly: { amountInr: 23988, priceLabel: '₹1,999', period: '/month', note: 'billed ₹23,988 annually' }
  };

  let billingCycle = 'monthly';

  const toggleMonthlyBtn = document.getElementById('up-toggle-monthly');
  const toggleYearlyBtn = document.getElementById('up-toggle-yearly');
  const priceEl = document.getElementById('up-pro-price');
  const periodEl = document.getElementById('up-pro-period');
  const noteEl = document.getElementById('up-pro-note');
  const getProBtn = document.getElementById('up-get-pro-btn');
  const baseCard = document.getElementById('up-base-card');
  const baseBadge = document.getElementById('up-base-badge');
  const baseBtn = document.getElementById('up-base-btn');
  const proCard = document.getElementById('up-pro-card');
  const proBadge = document.getElementById('up-pro-badge');
  const locSubtitle = document.getElementById('up-selected-location');

  function getActiveBusinessId() {
    return (
      localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) ||
      localStorage.getItem('sjbs_selected_business_id') ||
      ''
    );
  }

  function setCycle(cycle) {
    billingCycle = cycle;
    const isYearly = cycle === 'yearly';

    toggleMonthlyBtn.className = isYearly
      ? 'px-5 py-2 rounded-full text-sm font-semibold text-slate-600 hover:text-slate-900 transition'
      : 'px-5 py-2 rounded-full text-sm font-semibold bg-white text-slate-900 shadow-sm transition';

    toggleYearlyBtn.className = isYearly
      ? 'px-5 py-2 rounded-full text-sm font-semibold bg-white text-slate-900 shadow-sm transition'
      : 'px-5 py-2 rounded-full text-sm font-semibold text-slate-600 hover:text-slate-900 transition';

    const p = PLANS[cycle];
    priceEl.textContent = p.priceLabel;
    periodEl.textContent = p.period;
    noteEl.textContent = p.note;
  }

  async function syncLocationPlan() {
    const businessId = getActiveBusinessId();
    if (!businessId) {
      if (locSubtitle) locSubtitle.textContent = 'Select a business location from the sidebar first.';
      return;
    }

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!data.success) return;

      const locName = data.location?.locationName || '';
      const isPro = String(data.location?.subscriptionStatus || 'free').toLowerCase() === 'pro';

      if (locSubtitle && locName) {
        locSubtitle.textContent = `${locName} · Reply from your dashboard, automate AI replies, and never miss a review.`;
      }

      if (isPro) {
        baseCard.className = 'bg-white border border-slate-200 rounded-2xl p-6 shadow-sm transition';
        baseBadge.classList.add('hidden');
        baseBtn.textContent = 'Free tier';

        proCard.className = 'bg-white border-2 border-blue-600 rounded-2xl p-6 shadow-sm relative transition';
        proBadge.classList.remove('hidden');
        getProBtn.textContent = 'PRO Active';
        getProBtn.disabled = true;
        getProBtn.className = 'w-full py-3.5 rounded-xl font-semibold text-sm bg-emerald-600 text-white cursor-default';
      } else {
        baseCard.className = 'bg-white border-2 border-blue-600 rounded-2xl p-6 shadow-sm transition';
        baseBadge.classList.remove('hidden');
        baseBtn.textContent = 'Current plan';

        proCard.className = 'bg-white border border-slate-200 rounded-2xl p-6 shadow-sm relative transition';
        proBadge.classList.add('hidden');
        getProBtn.textContent = 'Get PRO';
        getProBtn.disabled = false;
        getProBtn.className = 'w-full py-3.5 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white shadow-sm transition';
      }
    } catch (_) {}
  }

  getProBtn.addEventListener('click', async () => {
    const businessId = getActiveBusinessId();
    if (!businessId) {
      alert('Please select a business location from the sidebar first.');
      return;
    }

    const plan = PLANS[billingCycle];
    getProBtn.disabled = true;
    getProBtn.textContent = 'Activating PRO...';

    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/api/subscription/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          locationId: businessId,
          plan: 'pro',
          billingCycle,
          amountInr: plan.amountInr,
          subscribedAt: new Date().toISOString()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to activate PRO');

      await syncLocationPlan();
      alert('PRO activated for new reviews on this location.');
    } catch (err) {
      alert(err.message);
      await syncLocationPlan();
    }
  });

  toggleMonthlyBtn.addEventListener('click', () => setCycle('monthly'));
  toggleYearlyBtn.addEventListener('click', () => setCycle('yearly'));

  setCycle('monthly');
  window.addEventListener('sjbs_business_changed', syncLocationPlan);
  setTimeout(syncLocationPlan, 250);
});
