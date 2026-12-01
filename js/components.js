// js/components.js

async function loadComponent(targetId, filePath) {
  const container = document.getElementById(targetId);
  if (!container) return;
  try {
    const res = await fetch(`${filePath}?t=${Date.now()}`);
    if (res.ok) {
      container.innerHTML = await res.text();
    }
  } catch (err) {
    console.error(`Error loading ${filePath}:`, err);
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initHeaderEvents() {
  const hBtn = document.getElementById('hamburger-btn');
  const sBar = document.getElementById('app-sidebar');
  const sOverlay = document.getElementById('sidebar-overlay');

  function toggleS() {
    if (!sBar || !sOverlay) return;
    const isOpen = sBar.classList.contains('sidebar-open');
    if (isOpen) {
      sBar.classList.remove('sidebar-open');
      sBar.classList.add('sidebar-closed');
      sOverlay.classList.remove('overlay-visible');
      sOverlay.classList.add('overlay-hidden');
    } else {
      sBar.classList.remove('sidebar-closed');
      sBar.classList.add('sidebar-open');
      sOverlay.classList.remove('overlay-hidden');
      sOverlay.classList.add('overlay-visible');
    }
  }

  if (hBtn) hBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleS(); });
  if (sOverlay) sOverlay.addEventListener('click', toggleS);

  const uBtn = document.getElementById('user-menu-btn');
  const uPop = document.getElementById('user-menu-popup');
  if (uBtn && uPop) {
    uBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      uPop.classList.toggle('hidden');
    });
  }

  const bBtn = document.getElementById('business-dropdown-btn');
  const bPop = document.getElementById('locations-menu');
  const searchInput = document.getElementById('location-search-input');
  if (bBtn && bPop) {
    bBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = bPop.classList.contains('hidden');
      bPop.classList.toggle('hidden');
      if (willOpen && searchInput) {
        setTimeout(() => searchInput.focus(), 30);
      }
    });

    // Prevent clicks inside the dropdown (such as typing in search) from closing it
    bPop.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  document.addEventListener('click', () => {
    if (uPop) uPop.classList.add('hidden');
    if (bPop) bPop.classList.add('hidden');
  });

  const lBtn = document.getElementById('logout-btn');
  if (lBtn) {
    lBtn.addEventListener('click', () => {
      localStorage.clear();
      window.location.href = 'login.html';
    });
  }
}

function initSupportContactEvents() {
  const contactBtn = document.getElementById('support-contact-btn');
  const copyBtn = document.getElementById('copy-support-email-btn');
  const copyLabel = document.getElementById('copy-support-email-label');

  const supportEmail = 'sj.business.solutions.2@gmail.com';
  const subject = 'SJbs.AI Support';

  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (contactBtn) {
    if (isMobile) {
      // Mobile: native mailto opens Gmail / default mail app cleanly
      contactBtn.href = `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`;
      contactBtn.removeAttribute('target');
      contactBtn.removeAttribute('rel');
    } else {
      // Desktop / PC: open Gmail web compose directly in a new tab
      const gmailWebUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(supportEmail)}&su=${encodeURIComponent(subject)}`;
      contactBtn.href = gmailWebUrl;
      contactBtn.target = '_blank';
      contactBtn.rel = 'noopener noreferrer';
    }
  }

  if (copyBtn && copyLabel) {
    copyBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const emailToCopy = copyBtn.getAttribute('data-email') || supportEmail;
      try {
        await navigator.clipboard.writeText(emailToCopy);
        copyLabel.textContent = 'Copied to clipboard!';
        copyBtn.classList.add('text-emerald-600');
        setTimeout(() => {
          copyLabel.textContent = emailToCopy;
          copyBtn.classList.remove('text-emerald-600');
        }, 2000);
      } catch (err) {
        // Fallback copy for older browsers
        const tempInput = document.createElement('input');
        tempInput.value = emailToCopy;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
        copyLabel.textContent = 'Copied to clipboard!';
        setTimeout(() => {
          copyLabel.textContent = emailToCopy;
        }, 2000);
      }
    });
  }
}

function initProModalAndActiveLinks() {
  const currentPage = window.location.pathname.split('/').pop().replace('.html', '') || 'inbox';

  // Highlight Active Nav Item properly without breaking pro-link restrictions
  document.querySelectorAll('.nav-item').forEach(item => {
    if (item.getAttribute('data-nav') === currentPage) {
      item.classList.add('bg-blue-50', 'text-blue-600', 'font-bold');
      item.classList.remove('text-slate-600', 'hover:bg-slate-50', 'hover:text-slate-900');
    }
  });

  // Pro Interceptor
  const proModal = document.getElementById('pro-lock-modal');
  const closeProModalBtn = document.getElementById('close-pro-modal');

  document.querySelectorAll('.pro-link').forEach(link => {
    link.addEventListener('click', (e) => {
      const storedPlan = (localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN) || 'free').toLowerCase();
      const isPaidUser = storedPlan === 'pro' || storedPlan === 'active';

      if (!isPaidUser) {
        e.preventDefault();
        if (proModal) proModal.classList.remove('hidden');
      }
    });
  });

  if (closeProModalBtn && proModal) {
    closeProModalBtn.addEventListener('click', () => {
      proModal.classList.add('hidden');
    });
  }
}

// Dynamically populate business profile context and searchable locations dropdown from MongoDB user record
function initBusinessContext() {
  try {
    const rawUser = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
    if (!rawUser) return;

    const user = JSON.parse(rawUser);
    const locations = Array.isArray(user.locations) ? user.locations : [];

    const nameElem = document.getElementById('selected-business-name');
    const addrElem = document.getElementById('selected-business-address');
    const ratingElem = document.getElementById('selected-business-rating');
    const reviewsElem = document.getElementById('selected-business-reviews');
    const planElem = document.getElementById('selected-business-plan');
    const listElem = document.getElementById('locations-list');
    const countBadge = document.getElementById('locations-count-badge');
    const searchInput = document.getElementById('location-search-input');
    const searchClear = document.getElementById('location-search-clear');

    if (!locations.length) {
      if (nameElem) nameElem.textContent = 'No Locations Connected';
      return;
    }

    // Get active business ID from storage or default to the first location
    let activeBizId = localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID);
    let activeBiz = locations.find(l => (l.locationId || l._id) === activeBizId) || locations[0];

    const currentBizId = activeBiz.locationId || activeBiz._id;
    const activeName = activeBiz.locationName || activeBiz.name || 'My Business';
    const activeAddress = (activeBiz.address || '').trim();

    localStorage.setItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID, currentBizId);
    localStorage.setItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME, activeName);
    localStorage.setItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN, activeBiz.subscriptionStatus || user.subscriptionStatus || 'free');

    // Update UI Header Card
    if (nameElem) nameElem.textContent = activeName;
    if (addrElem) {
      if (activeAddress) {
        addrElem.textContent = activeAddress;
        addrElem.classList.remove('hidden');
      } else {
        addrElem.classList.add('hidden');
      }
    }
    if (ratingElem) ratingElem.textContent = activeBiz.rating ? `★ ${activeBiz.rating}` : '★ --';
    if (reviewsElem) reviewsElem.textContent = activeBiz.reviewCount ? `(${activeBiz.reviewCount} reviews)` : '';

    const plan = (activeBiz.subscriptionStatus || user.subscriptionStatus || 'free').toUpperCase();
    if (planElem) {
      planElem.textContent = plan;
      if (plan === 'PRO' || plan === 'ACTIVE') {
        planElem.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700';
      } else {
        planElem.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500';
      }
    }

    // Pre-index locations for instant search across 450+ branches by name, city, or address
    const indexedLocations = locations.map((loc) => {
      const id = loc.locationId || loc._id;
      const name = loc.locationName || loc.name || 'Business Location';
      const address = (loc.address || '').trim();
      const planStatus = (loc.subscriptionStatus || 'free').toUpperCase();
      return {
        id,
        name,
        address,
        planRaw: loc.subscriptionStatus || 'free',
        planStatus,
        searchText: `${name} ${address}`.toLowerCase()
      };
    });

    function renderLocationsList(query = '') {
      if (!listElem) return;

      const trimmed = query.trim().toLowerCase();
      const tokens = trimmed ? trimmed.split(/\s+/) : [];

      const filtered = tokens.length
        ? indexedLocations.filter(item => tokens.every(tok => item.searchText.includes(tok)))
        : indexedLocations;

      if (countBadge) {
        countBadge.textContent = trimmed
          ? `${filtered.length} of ${indexedLocations.length}`
          : `${indexedLocations.length}`;
      }

      if (!filtered.length) {
        listElem.innerHTML = `
          <div class="px-3 py-5 text-center text-xs text-slate-400">
            No locations match "${escapeHtml(query.trim())}"
          </div>
        `;
        return;
      }

      // Render up to 100 matching items at once so even 450+ franchise branches stay silky smooth
      const visibleItems = filtered.slice(0, 100);
      const overflowCount = filtered.length - visibleItems.length;

      listElem.innerHTML = visibleItems.map(item => {
        const isSelected = item.id === currentBizId;
        const isPro = item.planStatus === 'PRO' || item.planStatus === 'ACTIVE';
        return `
          <button
            type="button"
            data-business-id="${escapeHtml(item.id)}"
            data-business-name="${escapeHtml(item.name)}"
            data-business-plan="${escapeHtml(item.planRaw)}"
            class="w-full text-left px-3 py-2 rounded-xl flex items-start justify-between gap-2 transition ${isSelected ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}"
          >
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-semibold truncate">${escapeHtml(item.name)}</span>
                ${isPro ? '<span class="shrink-0 text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700">PRO</span>' : ''}
              </div>
              ${item.address
                ? `<p class="text-[11px] leading-tight truncate ${isSelected ? 'text-blue-600/80' : 'text-slate-400'}">${escapeHtml(item.address)}</p>`
                : ''
              }
            </div>
            ${isSelected ? '<i class="fa-solid fa-check text-blue-600 text-xs mt-1 shrink-0"></i>' : ''}
          </button>
        `;
      }).join('') + (overflowCount > 0
        ? `<div class="px-3 py-2 text-center text-[11px] text-slate-400 border-t border-slate-100 mt-1">Showing first 100 of ${filtered.length} — type city or street to narrow down</div>`
        : '');

      listElem.querySelectorAll('button[data-business-id]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const bId = btn.getAttribute('data-business-id');
          const bName = btn.getAttribute('data-business-name');
          const bPlan = btn.getAttribute('data-business-plan');

          localStorage.setItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID, bId);
          localStorage.setItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME, bName);
          localStorage.setItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN, bPlan);

          const bPop = document.getElementById('locations-menu');
          if (bPop) bPop.classList.add('hidden');

          window.dispatchEvent(new CustomEvent('sjbs_business_changed', { detail: { businessId: bId } }));
          window.location.reload();
        });
      });
    }

    renderLocationsList('');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const val = e.target.value;
        if (searchClear) {
          searchClear.classList.toggle('hidden', !val);
        }
        renderLocationsList(val);
      });

      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          searchInput.value = '';
          if (searchClear) searchClear.classList.add('hidden');
          renderLocationsList('');
        }
      });
    }

    if (searchClear && searchInput) {
      searchClear.addEventListener('click', (e) => {
        e.stopPropagation();
        searchInput.value = '';
        searchClear.classList.add('hidden');
        renderLocationsList('');
        searchInput.focus();
      });
    }
  } catch (err) {
    console.warn('Could not initialize business context:', err);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadComponent('header-container', 'components/header.html');
  await loadComponent('sidebar-container', 'components/sidebar.html');

  // Render user profile initials now that header markup is injected
  if (typeof Auth !== 'undefined' && Auth.renderUserProfile) {
    Auth.renderUserProfile();
  }

  initHeaderEvents();
  initSupportContactEvents();
  initProModalAndActiveLinks();
  initBusinessContext();

  // Notify system that HTML components are ready in the DOM
  window.dispatchEvent(new Event('componentsLoaded'));
});
