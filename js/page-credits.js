(function () {
  const API_BASE = window.APP_CONFIG?.API_BASE_URL || '';

  const PACKS = {
    10: {
      credits: 10,
      price: '$9.99',
      perReply: '$1.00/reply',
      checkoutConfigKey: 'CREDITS_10_CHECKOUT_URL'
    },
    25: {
      credits: 25,
      price: '$19.99',
      perReply: '$0.80/reply',
      checkoutConfigKey: 'CREDITS_25_CHECKOUT_URL'
    },
    250: {
      credits: 250,
      price: '$99.99',
      perReply: '$0.40/reply',
      checkoutConfigKey: 'CREDITS_250_CHECKOUT_URL'
    }
  };

  let selectedPack = 25;
  let locations = [];
  let selectedLocationId = '';

  const locationSelect = document.getElementById('credit-location-select');
  const balanceBadge = document.getElementById('current-credits-badge');
  const packCards = document.querySelectorAll('.pack-card');
  const autoTopupCheckbox = document.getElementById('auto-topup-checkbox');
  const autoTopupDesc = document.getElementById('auto-topup-desc');
  const buyCreditsBtn = document.getElementById('buy-credits-btn');
  const upgradePlanLink = document.getElementById('upgrade-plan-link');
  const backAutoReplyLink = document.getElementById('back-autoreply-link');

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

  function updatePackUI(packCount) {
    selectedPack = Number(packCount);

    packCards.forEach((card) => {
      const isSelected = Number(card.dataset.pack) === selectedPack;
      card.className = isSelected
        ? 'pack-card bg-white border-2 border-slate-900 rounded-2xl p-5 text-center shadow-sm relative transition'
        : 'pack-card bg-white border border-slate-200 rounded-2xl p-5 text-center hover:border-blue-400 transition';
    });

    const pack = PACKS[selectedPack];
    buyCreditsBtn.textContent = `Get ${pack.credits} credits • ${pack.price}`;

    if (autoTopupDesc) {
      autoTopupDesc.textContent = `We'll automatically charge ${pack.price} to your saved card for ${pack.credits} credits each time your balance drops to 3. Turn it off anytime. First order only: turning it on adds 25 bonus credits to this pack.`;
    }
  }

  function updateLocationBalanceUI() {
    const loc = locations.find((l) => l.locationId === selectedLocationId);
    const credits = loc?.replyCredits || 0;

    balanceBadge.textContent = `${credits} ${credits === 1 ? 'credit' : 'credits'}`;
    balanceBadge.className = credits > 0
      ? 'text-xl font-extrabold text-emerald-600'
      : 'text-xl font-extrabold text-rose-600';

    if (upgradePlanLink) {
      upgradePlanLink.href = selectedLocationId
        ? `upgrade-plan.html?locationId=${encodeURIComponent(selectedLocationId)}`
        : 'upgrade-plan.html';
    }
    if (backAutoReplyLink) {
      backAutoReplyLink.href = selectedLocationId
        ? `autoreply.html?locationId=${encodeURIComponent(selectedLocationId)}`
        : 'autoreply.html';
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
      if (!res.ok) throw new Error('Failed to load locations');

      const data = await res.json();
      locations = data.user?.locations || data.locations || [];

      if (!locations.length) {
        locationSelect.innerHTML = '<option value="">No Google Business locations found</option>';
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const queryLocId = params.get('locationId') || params.get('businessId');
      const matched = locations.find((l) => l.locationId === queryLocId);
      selectedLocationId = matched ? matched.locationId : locations[0].locationId;

      locationSelect.innerHTML = locations
        .map((loc) => {
          const selectedAttr = loc.locationId === selectedLocationId ? 'selected' : '';
          const label = loc.locationName || loc.locationId;
          return `<option value="${loc.locationId}" ${selectedAttr}>${label}</option>`;
        })
        .join('');

      updateLocationBalanceUI();
    } catch (err) {
      console.error('[page-credits] Load locations error:', err.message);
      locationSelect.innerHTML = '<option value="">Error loading locations</option>';
    }
  }

  async function handleBuyCredits() {
    const user = getStoredUser();
    const userId = user?._id || user?.id;

    if (!userId || !selectedLocationId) {
      alert('Please sign in and select a business location first.');
      return;
    }

    const pack = PACKS[selectedPack];
    const autoTopUp = Boolean(autoTopupCheckbox?.checked);
    const configuredCheckoutUrl = window.APP_CONFIG?.[pack.checkoutConfigKey];

    // If a Stripe/payment link is configured in js/config.js, redirect with context params
    if (configuredCheckoutUrl) {
      const checkoutUrl = new URL(configuredCheckoutUrl);
      checkoutUrl.searchParams.set('client_reference_id', `${userId}:${selectedLocationId}`);
      checkoutUrl.searchParams.set('userId', userId);
      checkoutUrl.searchParams.set('locationId', selectedLocationId);
      checkoutUrl.searchParams.set('credits', String(pack.credits));
      if (autoTopUp) checkoutUrl.searchParams.set('autoTopUp', '1');
      if (user.email) checkoutUrl.searchParams.set('prefilled_email', user.email);
      window.location.href = checkoutUrl.toString();
      return;
    }

    // Fallback direct credit top-up endpoint
    buyCreditsBtn.disabled = true;
    buyCreditsBtn.textContent = 'Processing...';

    try {
      const res = await fetch(`${API_BASE}/api/subscription/credits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          locationId: selectedLocationId,
          credits: pack.credits,
          autoTopUp
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Credit purchase endpoint not configured yet.');
      }

      const loc = locations.find((l) => l.locationId === selectedLocationId);
      if (loc) {
        loc.replyCredits = data.replyCredits ?? (loc.replyCredits || 0) + pack.credits;
      }

      updateLocationBalanceUI();
      alert(`Added ${pack.credits} credits to your location!`);
    } catch (err) {
      alert(err.message);
    } finally {
      buyCreditsBtn.disabled = false;
      updatePackUI(selectedPack);
    }
  }

  packCards.forEach((card) => {
    card.addEventListener('click', () => updatePackUI(card.dataset.pack));
  });

  if (locationSelect) {
    locationSelect.addEventListener('change', (e) => {
      selectedLocationId = e.target.value;
      updateLocationBalanceUI();
    });
  }

  if (buyCreditsBtn) {
    buyCreditsBtn.addEventListener('click', handleBuyCredits);
  }

  updatePackUI(25);
  initLocations();
})();
