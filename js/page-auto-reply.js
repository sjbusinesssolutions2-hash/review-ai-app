document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const PACKS = {
    10: { credits: 10, amountInr: 799, priceLabel: '₹799' },
    25: { credits: 25, amountInr: 1599, priceLabel: '₹1,599' },
    250: { credits: 250, amountInr: 7999, priceLabel: '₹7,999' }
  };

  let selectedPack = 25;

  const modal = document.getElementById('credits-modal');
  const openModalBtn = document.getElementById('ar-open-credits-modal-btn');
  const closeModalBtn = document.getElementById('close-credits-modal-btn');
  const packCards = document.querySelectorAll('.ar-pack-card');
  const modalBuyBtn = document.getElementById('modal-buy-credits-btn');
  const autoReplyToggle = document.getElementById('ar-enabled-toggle');

  function getActiveBusinessId() {
    return (
      localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) ||
      localStorage.getItem('sjbs_selected_business_id') ||
      ''
    );
  }

  function getStoredUserObj() {
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function updatePackSelection(packNum) {
    selectedPack = Number(packNum);
    packCards.forEach((card) => {
      const active = Number(card.dataset.pack) === selectedPack;
      card.className = active
        ? 'ar-pack-card border-2 border-slate-900 rounded-2xl p-3 sm:p-4 text-center shadow-xs relative transition'
        : 'ar-pack-card border border-slate-200 rounded-2xl p-3 sm:p-4 text-center hover:border-slate-400 transition';
    });

    const pack = PACKS[selectedPack];
    if (modalBuyBtn) {
      modalBuyBtn.textContent = `Get ${pack.credits} credits · ${pack.priceLabel}`;
    }
  }

  function openCreditsModal() {
    if (!getActiveBusinessId()) {
      alert('Please select a business location from the sidebar first.');
      return;
    }
    updatePackSelection(selectedPack);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function closeCreditsModal() {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  function renderLocationCard() {
    const businessId = getActiveBusinessId();
    const storedName = localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME) || '';
    const storedPlan = String(localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN) || 'free').toLowerCase();

    const user = getStoredUserObj();
    const matchedLoc = (user?.locations || []).find(
      (l) => (l.locationId || l._id) === businessId || l.accountLocationPath?.includes(businessId)
    ) || null;

    const name = matchedLoc?.locationName || storedName || 'No Location Selected';
    const plan = String(matchedLoc?.subscriptionStatus || storedPlan || 'free').toLowerCase();
    const isPro = plan === 'pro' || plan === 'active';
    const credits = Number(matchedLoc?.replyCredits || 0);

    const subtitleEl = document.getElementById('ar-business-name');
    const titleEl = document.getElementById('ar-business-title');
    const badgeEl = document.getElementById('ar-plan-badge');
    const creditsEl = document.getElementById('ar-credits-count');

    if (subtitleEl) {
      subtitleEl.textContent = businessId
        ? `${name} · Automatically reply to every review the moment they come in.`
        : 'Select a location from the sidebar to manage auto-replies.';
    }
    if (titleEl) titleEl.textContent = name;
    if (creditsEl) creditsEl.textContent = credits.toLocaleString('en-IN');

    if (badgeEl) {
      badgeEl.classList.toggle('hidden', !isPro);
      badgeEl.textContent = 'Pro';
    }
  }

  async function loadAutoReplyStatus() {
    renderLocationCard();

    const businessId = getActiveBusinessId();
    if (!businessId) return;

    const pendingEl = document.getElementById('ar-pending-count');
    const creditsEl = document.getElementById('ar-credits-count');
    const creditsLabelEl = document.getElementById('ar-credits-label');
    const barTrack = document.getElementById('ar-credits-bar-track');
    const barFill = document.getElementById('ar-credits-bar-fill');
    const helperEl = document.getElementById('ar-credits-helper');
    const etaEl = document.getElementById('ar-eta-text');
    const titleEl = document.getElementById('ar-business-title');
    const subtitleEl = document.getElementById('ar-business-name');
    const badgeEl = document.getElementById('ar-plan-badge');
    const postedEl = document.getElementById('ar-posted-count');
    const dotEl = document.getElementById('ar-status-dot');
    const toggleHeadingEl = document.getElementById('ar-toggle-heading');
    const toggleSubtextEl = document.getElementById('ar-toggle-subtext');

    try {
      const res = await fetch(
        `${CONFIG.API_BASE_URL}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      if (!res.ok) return;

      const data = await res.json();
      if (!data.success) return;

      const loc = data.location || {};
      const prog = data.progress || {};
      const locName = loc.locationName || '';
      const isPro = String(loc.subscriptionStatus || 'free').toLowerCase() === 'pro';
      const credits = Number(loc.replyCredits || 0);
      const pending = Number(prog.pendingCount || 0);
      const replied = Number(prog.totalReplied || 0);
      const enabled = loc.autoReplyEnabled !== false;

      if (locName && titleEl) titleEl.textContent = locName;
      if (locName && subtitleEl) {
        subtitleEl.textContent = `${locName} · Automatically reply to every review the moment they come in.`;
      }

      if (autoReplyToggle) autoReplyToggle.checked = enabled;
      if (dotEl) {
        dotEl.className = enabled
          ? 'mt-1.5 h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0'
          : 'mt-1.5 h-2.5 w-2.5 rounded-full bg-slate-400 shrink-0';
      }
      if (toggleHeadingEl) {
        toggleHeadingEl.textContent = enabled ? 'Auto-reply is on' : 'Auto-reply is off';
      }
      if (toggleSubtextEl) {
        toggleSubtextEl.textContent = enabled
          ? 'Replying automatically to eligible reviews.'
          : 'Turn it on to reply to new reviews automatically.';
      }

      if (badgeEl) {
        badgeEl.classList.toggle('hidden', !isPro);
        badgeEl.textContent = 'Pro';
      }

      if (credits > 0) {
        if (creditsEl) {
          creditsEl.textContent = credits.toLocaleString('en-IN');
          creditsEl.className = 'text-3xl font-extrabold text-slate-900';
        }
        if (creditsLabelEl) creditsLabelEl.textContent = 'credits remaining';
        if (barTrack) barTrack.className = 'w-full h-2 bg-blue-100 rounded-full overflow-hidden mt-3.5';
        if (barFill) {
          barFill.className = 'h-full bg-blue-600 rounded-full transition-all duration-300';
          barFill.style.width = `${Math.min(100, Math.max(10, Math.round((credits / 25) * 100)))}%`;
        }
        if (helperEl) {
          helperEl.textContent = 'Credits active for unreplied reviews.';
          helperEl.className = 'text-xs font-medium text-slate-500 mt-2.5';
        }
      } else if (isPro) {
        if (creditsEl) {
          creditsEl.textContent = 'PRO';
          creditsEl.className = 'text-3xl font-extrabold text-emerald-600';
        }
        if (creditsLabelEl) creditsLabelEl.textContent = 'active for new incoming reviews';
        if (barTrack) barTrack.className = 'w-full h-2 bg-emerald-100 rounded-full overflow-hidden mt-3.5';
        if (barFill) {
          barFill.className = 'h-full bg-emerald-500 rounded-full transition-all duration-300';
          barFill.style.width = '100%';
        }
        if (helperEl) {
          helperEl.textContent = 'Need to reply to older reviews too? Buy a credit pack.';
          helperEl.className = 'text-xs font-medium text-slate-600 mt-2.5';
        }
      } else {
        if (creditsEl) {
          creditsEl.textContent = '0';
          creditsEl.className = 'text-3xl font-extrabold text-rose-600';
        }
        if (creditsLabelEl) creditsLabelEl.textContent = 'credits · out of credits';
        if (barTrack) barTrack.className = 'w-full h-2 bg-rose-100 rounded-full overflow-hidden mt-3.5';
        if (barFill) {
          barFill.className = 'h-full bg-rose-600 rounded-full transition-all duration-300';
          barFill.style.width = '4%';
        }
        if (helperEl) {
          helperEl.textContent = 'Auto-replies are paused — buy credits to resume.';
          helperEl.className = 'text-xs font-semibold text-rose-600 mt-2.5';
        }
      }

      if (pendingEl) pendingEl.textContent = pending.toLocaleString('en-IN');
      if (etaEl) etaEl.textContent = pending > 0 ? `Est. ~${prog.etaMinutes || 1} min` : 'Ready';
      if (postedEl) postedEl.textContent = `${replied.toLocaleString('en-IN')} auto-replies posted`;
    } catch (err) {
      console.error('Error loading auto-reply status:', err);
    }
  }

  async function handleBuyCredits() {
    const businessId = getActiveBusinessId();
    if (!businessId) {
      alert('Please select a business location from the sidebar first.');
      return;
    }

    if (typeof window.Razorpay !== 'function') {
      alert('Razorpay checkout script failed to load. Check your connection.');
      return;
    }

    const pack = PACKS[selectedPack];
    const user = getStoredUserObj();
    modalBuyBtn.disabled = true;
    modalBuyBtn.textContent = 'Opening Razorpay...';

    try {
      const orderRes = await fetch(`${CONFIG.API_BASE_URL}/api/subscription/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          locationId: businessId,
          kind: 'credits',
          credits: pack.credits
        })
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        throw new Error(orderData.error || 'Could not create payment order');
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.order.amount,
        currency: 'INR',
        name: 'SJbs.AI',
        description: `${pack.credits} Reply Credits`,
        order_id: orderData.order.id,
        prefill: {
          name: user?.name || '',
          email: user?.email || ''
        },
        theme: { color: '#0f172a' },
        handler: async function (response) {
          try {
            const verifyRes = await fetch(`${CONFIG.API_BASE_URL}/api/subscription/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId,
                locationId: businessId,
                kind: 'credits',
                credits: pack.credits,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              })
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.error || 'Payment verification failed');
            }

            closeCreditsModal();
            await loadAutoReplyStatus();
            alert(`Added ${pack.credits} credits!`);
          } catch (err) {
            alert(err.message);
          } finally {
            modalBuyBtn.disabled = false;
            updatePackSelection(selectedPack);
          }
        },
        modal: {
          ondismiss: function () {
            modalBuyBtn.disabled = false;
            updatePackSelection(selectedPack);
          }
        }
      });

      rzp.open();
    } catch (err) {
      alert(err.message);
      modalBuyBtn.disabled = false;
      updatePackSelection(selectedPack);
    }
  }

  if (openModalBtn) openModalBtn.addEventListener('click', openCreditsModal);
  if (closeModalBtn) closeModalBtn.addEventListener('click', closeCreditsModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeCreditsModal();
    });
  }

  packCards.forEach((card) => {
    card.addEventListener('click', () => updatePackSelection(card.dataset.pack));
  });

  if (modalBuyBtn) modalBuyBtn.addEventListener('click', handleBuyCredits);

  if (autoReplyToggle) {
    autoReplyToggle.addEventListener('change', async () => {
      const businessId = getActiveBusinessId();
      if (!businessId) return;
      const nextVal = autoReplyToggle.checked;
      try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/api/auto-reply/toggle/${encodeURIComponent(businessId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, autoReplyEnabled: nextVal })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update toggle');
        await loadAutoReplyStatus();
      } catch (err) {
        autoReplyToggle.checked = !nextVal;
        alert(err.message);
      }
    });
  }

  updatePackSelection(25);
  window.addEventListener('sjbs_business_changed', loadAutoReplyStatus);
  setTimeout(loadAutoReplyStatus, 250);
});
