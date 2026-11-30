(function () {
  const API_BASE = window.APP_CONFIG?.API_BASE_URL || '';

  const PLANS = {
    monthly: {
      amount: '$35',
      period: '/mo',
      subtext: 'billed monthly',
      checkoutConfigKey: 'PRO_MONTHLY_CHECKOUT_URL'
    },
    yearly: {
      amount: '$29',
      period: '/month',
      subtext: 'billed $348 annually',
      checkoutConfigKey: 'PRO_YEARLY_CHECKOUT_URL'
    }
  };

  let billingCycle = 'monthly';
  let locations = [];
  let selectedLocationId = '';

  const locationSelect = document.getElementById('upgrade-location-select');
  const toggleMonthlyBtn = document.getElementById('toggle-monthly');
  const toggleYearlyBtn = document.getElementById('toggle-yearly');

  const baseCard = document.getElementById('base-card');
  const baseCurrentBadge = document.getElementById('base-current-badge');
  const basePlanBtn = document.getElementById('base-plan-btn');

  const proCard = document.getElementById('pro-card');
  const proActiveBadge = document.getElementById('pro-active-badge');
  const proPriceAmount = document.getElementById('pro-price-amount');
  const proPricePeriod = document.getElementById('pro-price-period');
  const proBillingSubtext = document.getElementById('pro-billing-subtext');
  const getProBtn = document.getElementById('get-pro-btn');
  const creditsPageLink = document.getElementById('credits-page-link');

  function getStoredUser() {
    if (window.Auth && typeof window.Auth.getUser === 'function') {
      return window.Auth.getUser();
    }
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch (_) {
      return null;
    }
  }

  function updateBillingUI(cycle) {
    billingCycle = cycle;
    const isYearly = cycle === 'yearly';

    toggleMonthlyBtn.className = isYearly
      ? 'px-5 py-2 rounded-full text-sm font-semibold text-slate-600 hover:text-slate-900 transition'
      : 'px-5 py-2 rounded-full text-sm font-semibold bg-white text-slate-900 shadow-sm transition';

    toggleYearlyBtn.className = isYearly
      ? 'px-5 py-2 rounded-full text-sm font-semibold bg-white text-slate-900 shadow-sm transition'
      : 'px-5 py-2 rounded-full text-sm font-semibold text-slate-600 hover:text-slate-900 transition';

    const plan = PLANS[cycle];
    proPriceAmount.textContent = plan.amount;
    proPricePeriod.textContent = plan.period;
    proBillingSubtext.textContent = plan.subtext;
  }

  function updateLocationPlanUI() {
    const activeLoc = locations.find((l) => l.locationId === selectedLocationId);
    const isPro = activeLoc?.subscriptionStatus === 'pro';

    if (creditsPageLink) {
      creditsPageLink.href = selectedLocationId
        ? `credits.html?locationId=${encodeURIComponent(selectedLocationId)}`
        : 'credits.html';
    }

    if (isPro) {
      baseCard.className = 'bg-white border border-slate-200 rounded-2xl p-6 shadow-sm transition';
      baseCurrentBadge.classList.add('hidden');
      basePlanBtn.textContent = 'Free tier';

      proCard.className = 'bg-white border-2 border-blue-600 rounded-2xl p-6 shadow-sm relative transition';
      proActiveBadge.classList.remove('hidden');
      getProBtn.textContent = 'PRO Active on this Location';
      getProBtn.disabled = true;
      getProBtn.className = 'w-full py-3.5 rounded-xl font-semibold text-sm bg-emerald-600 text-white cursor-default';
    } else {
      baseCard.className = 'bg-white border-2 border-blue-600 rounded-2xl p-6 shadow-sm transition';
      baseCurrentBadge.classList.remove('hidden');
      basePlanBtn.textContent = 'Current plan';

      proCard.className = 'bg-white border border-slate-200 rounded-2xl p-6 shadow-sm relative transition';
      proActiveBadge.classList.add('hidden');
      getProBtn.textContent = 'Get PRO';
      getProBtn.disabled = false;
      getProBtn.className = 'w-full py-3.5 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white shadow-sm transition';
    }
  }

  async function initLocations() {
    const user = getStoredUser();
    const userId = user?._id || user?.id;

    if (!userId) {
      locationSelect.innerHTML = '<option value="">Sign in to view locations</option>';
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/user/${encodeURIComponent(userId)}`);
      if (!res.ok) throw new Error('Could not load user locations');

      const data = await res.json();
      locations = data.user?.locations || data.locations || [];

      if (!locations.length) {
        locationSelect.innerHTML = '<option value="">No Google Business locations found</option>';
        return;
      }

      const urlParams = new URLSearchParams(window.location.search);
      const queryLocId = urlParams.get('locationId') || urlParams.get('businessId');
      const matched = locations.find((l) => l.locationId === queryLocId);
      selectedLocationId = matched ? matched.locationId : locations[0].locationId;

      locationSelect.innerHTML = locations
        .map((loc) => {
          const selectedAttr = loc.locationId === selectedLocationId ? 'selected' : '';
          const label = loc.locationName || loc.locationId;
          return `<option value="${loc.locationId}" ${selectedAttr}>${label}</option>`;
        })
        .join('');

      updateLocationPlanUI();
    } catch (err) {
      console.error('[page-upgrade-plan] Load locations error:', err.message);
      locationSelect.innerHTML = '<option value="">Error loading locations</option>';
    }
  }

  async function handleUpgradeClick() {
    const user = getStoredUser();
    const userId = user?._id || user?.id;

    if (!userId || !selectedLocationId) {
      alert('Please sign in and select a business location first.');
      return;
    }

    const plan = PLANS[billingCycle];
    const configuredCheckoutUrl = window.APP_CONFIG?.[plan.checkoutConfigKey];

    // If a Stripe/payment link is configured in js/config.js, redirect with context params
    if (configuredCheckoutUrl) {
      const checkoutUrl = new URL(configuredCheckoutUrl);
      checkoutUrl.searchParams.set('client_reference_id', `${userId}:${selectedLocationId}`);
      checkoutUrl.searchParams.set('userId', userId);
      checkoutUrl.searchParams.set('locationId', selectedLocationId);
      checkoutUrl.searchParams.set('billing', billingCycle);
      if (user.email) checkoutUrl.searchParams.set('prefilled_email', user.email);
      window.location.href = checkoutUrl.toString();
      return;
    }

    // Fallback direct activation endpoint (sets subscriptionStatus = 'pro' and subscribedAt = now)
    getProBtn.disabled = true;
    getProBtn.textContent = 'Activating PRO...';

    try {
      const res = await fetch(`${API_BASE}/api/subscription/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          locationId: selectedLocationId,
          plan: 'pro',
          billingCycle,
          subscribedAt: new Date().toISOString()
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Subscription activation endpoint not configured yet.');
      }

      const loc = locations.find((l) => l.locationId === selectedLocationId);
      if (loc) {
        loc.subscriptionStatus = 'pro';
        loc.subscribedAt = data.subscribedAt || new Date().toISOString();
      }

      updateLocationPlanUI();
      alert('PRO activated! Auto-reply will respond to all new reviews from this moment forward.');
    } catch (err) {
      alert(err.message);
      updateLocationPlanUI();
    }
  }

  if (toggleMonthlyBtn) {
    toggleMonthlyBtn.addEventListener('click', () => updateBillingUI('monthly'));
  }
  if (toggleYearlyBtn) {
    toggleYearlyBtn.addEventListener('click', () => updateBillingUI('yearly'));
  }
  if (locationSelect) {
    locationSelect.addEventListener('change', (e) => {
      selectedLocationId = e.target.value;
      updateLocationPlanUI();
    });
  }
  if (getProBtn) {
    getProBtn.addEventListener('click', handleUpgradeClick);
  }

  updateBillingUI('monthly');
  initLocations();
})();
