document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const businessNameEl = document.getElementById('mp-business-name');
  const subtitleEl = document.getElementById('mp-location-subtitle');
  const badgeEl = document.getElementById('mp-status-badge');
  const planTitleEl = document.getElementById('mp-plan-title');
  const planDescEl = document.getElementById('mp-plan-desc');
  const creditsEl = document.getElementById('mp-credits-value');
  const subscribedAtEl = document.getElementById('mp-subscribed-at');
  const cancelledRowEl = document.getElementById('mp-cancelled-row');
  const cancelledAtEl = document.getElementById('mp-cancelled-at');
  const cancelSectionEl = document.getElementById('mp-cancel-section');
  const openCancelBtn = document.getElementById('mp-open-cancel-btn');
  const cancelModal = document.getElementById('cancel-confirm-modal');
  const dismissCancelBtn = document.getElementById('mp-dismiss-cancel-btn');
  const confirmCancelBtn = document.getElementById('mp-confirm-cancel-btn');
  const modalCopyEl = document.getElementById('mp-cancel-modal-copy');

  function getActiveBusinessId() {
    return (
      localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) ||
      localStorage.getItem('sjbs_selected_business_id') ||
      ''
    );
  }

  function formatDate(val) {
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function renderPlanDetails(loc) {
    const name = loc?.locationName || localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME) || 'No Location Selected';
    const status = String(loc?.subscriptionStatus || 'free').toLowerCase();
    const isPro = status === 'pro';
    const isScheduledCancel = Boolean(loc?.cancelAtPeriodEnd);
    const isCancelled = status === 'cancelled';
    const credits = Number(loc?.replyCredits || 0);
    const periodEndText = formatDate(loc?.currentPeriodEnd);

    if (businessNameEl) businessNameEl.textContent = name;
    if (subtitleEl) {
      subtitleEl.textContent = `Subscription & billing details for ${name}.`;
    }
    if (creditsEl) {
      creditsEl.textContent = `${credits.toLocaleString('en-IN')} ${credits === 1 ? 'credit' : 'credits'}`;
    }
    if (subscribedAtEl) subscribedAtEl.textContent = formatDate(loc?.subscribedAt);

    if (cancelledRowEl && cancelledAtEl) {
      if (isPro && isScheduledCancel) {
        cancelledRowEl.classList.remove('hidden');
        cancelledRowEl.innerHTML = `Ends on: <strong class="text-amber-600">${periodEndText}</strong>`;
      } else if (isCancelled) {
        cancelledRowEl.classList.remove('hidden');
        cancelledRowEl.innerHTML = `Ended on: <strong class="text-rose-600">${formatDate(loc?.cancelledAt)}</strong>`;
      } else if (isPro && loc?.currentPeriodEnd) {
        cancelledRowEl.classList.remove('hidden');
        cancelledRowEl.innerHTML = `Next billing date: <strong class="text-slate-800">${periodEndText}</strong>`;
      } else {
        cancelledRowEl.classList.add('hidden');
      }
    }

    if (badgeEl) {
      if (isPro && isScheduledCancel) {
        badgeEl.textContent = 'Cancels at Period End';
        badgeEl.className = 'text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-800';
      } else if (isPro) {
        badgeEl.textContent = 'PRO Active';
        badgeEl.className = 'text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-700';
      } else if (isCancelled) {
        badgeEl.textContent = 'Cancelled';
        badgeEl.className = 'text-xs font-bold px-3 py-1 rounded-full bg-rose-100 text-rose-700';
      } else {
        badgeEl.textContent = 'Free';
        badgeEl.className = 'text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-600';
      }
    }

    if (planTitleEl) {
      planTitleEl.textContent = isPro ? 'SJbs.AI PRO' : isCancelled ? 'PRO Ended' : 'Base (Free)';
    }
    if (planDescEl) {
      planDescEl.textContent = isPro && isScheduledCancel
        ? `PRO benefits continue until ${periodEndText}. Auto-renewal is stopped.`
        : isPro
          ? 'Automated replies active for new incoming reviews.'
          : isCancelled
            ? 'PRO auto-replies ended. Re-subscribe anytime to resume.'
            : 'Manual replies & credit-based auto-replies.';
    }

    if (cancelSectionEl) {
      cancelSectionEl.classList.toggle('hidden', !isPro || isScheduledCancel);
    }
    if (modalCopyEl) {
      modalCopyEl.textContent = `Your PRO benefits on ${name} will continue until ${periodEndText}, and no further renewal charges will be made. Unused reply credits will stay in your balance.`;
    }
  }

  async function loadPlanDetails() {
    const businessId = getActiveBusinessId();
    if (!businessId) {
      if (businessNameEl) businessNameEl.textContent = 'Select a location from the sidebar';
      if (cancelSectionEl) cancelSectionEl.classList.add('hidden');
      return;
    }

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && data.location) {
        renderPlanDetails(data.location);
      }
    } catch (err) {
      console.error('Error loading plan details:', err);
    }
  }

  function openModal() {
    if (!cancelModal) return;
    cancelModal.classList.remove('hidden');
    cancelModal.classList.add('flex');
  }

  function closeModal() {
    if (!cancelModal) return;
    cancelModal.classList.add('hidden');
    cancelModal.classList.remove('flex');
  }

  if (openCancelBtn) openCancelBtn.addEventListener('click', openModal);
  if (dismissCancelBtn) dismissCancelBtn.addEventListener('click', closeModal);
  if (cancelModal) {
    cancelModal.addEventListener('click', (e) => {
      if (e.target === cancelModal) closeModal();
    });
  }

  if (confirmCancelBtn) {
    confirmCancelBtn.addEventListener('click', async () => {
      const businessId = getActiveBusinessId();
      if (!businessId) return;

      confirmCancelBtn.disabled = true;
      confirmCancelBtn.textContent = 'Cancelling...';

      try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/api/subscription/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, locationId: businessId })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Could not cancel subscription');
        }

        closeModal();
        await loadPlanDetails();
        alert('Auto-renewal stopped. Your PRO benefits remain active until the end of your current billing period.');
      } catch (err) {
        alert(err.message);
      } finally {
        confirmCancelBtn.disabled = false;
        confirmCancelBtn.textContent = 'Yes, cancel plan';
      }
    });
  }

  window.addEventListener('sjbs_business_changed', loadPlanDetails);
  setTimeout(loadPlanDetails, 250);
});
