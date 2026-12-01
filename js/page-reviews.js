document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const state = {
    scope: 'active', // 'active' | 'all'
    businessId: localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || 'all',
    page: 1,
    limit: 25,
    totalPages: 1,
    totalCount: 0,
    replyStatus: 'all', // 'all' | 'unreplied' | 'replied'
    rating: 'all',      // 'all' | '5' | '4' | '3' | 'low'
    search: '',
    sort: 'newest',
    reviews: [],
    activeReplyTarget: null
  };

  const subtitleEl = document.getElementById('reviews-subtitle');
  const scopeSelectEl = document.getElementById('reviews-scope-select');
  const syncBtnEl = document.getElementById('reviews-sync-btn');
  const syncIconEl = document.getElementById('reviews-sync-icon');

  const sortSelectEl = document.getElementById('reviews-sort-select');
  const limitSelectEl = document.getElementById('reviews-limit-select');
  const searchInputEl = document.getElementById('reviews-search-input');

  const countAllEl = document.getElementById('count-all');
  const countNeedsEl = document.getElementById('count-needs');
  const countRepliedEl = document.getElementById('count-replied');
  const summaryEl = document.getElementById('reviews-result-summary');
  const feedEl = document.getElementById('reviews-feed-container');
  const pagTopEl = document.getElementById('reviews-pagination-top');
  const pagBottomEl = document.getElementById('reviews-pagination-bottom');
  const jumpFormEl = document.getElementById('reviews-jump-form');
  const jumpInputEl = document.getElementById('reviews-jump-input');

  const replyModalEl = document.getElementById('reply-modal-overlay');
  const replyModalTitleEl = document.getElementById('reply-modal-title');
  const replyModalMetaEl = document.getElementById('reply-modal-meta');
  const replyModalQuoteEl = document.getElementById('reply-modal-quote');
  const replyModalTextareaEl = document.getElementById('reply-modal-textarea');
  const replyModalAiBtnEl = document.getElementById('reply-modal-ai-btn');
  const replyModalErrorEl = document.getElementById('reply-modal-error');
  const replyModalSubmitEl = document.getElementById('reply-modal-submit');
  const replyModalCancelEl = document.getElementById('reply-modal-cancel');
  const replyModalCloseEl = document.getElementById('reply-modal-close');

  function getEffectiveBusinessParam() {
    if (state.scope === 'all') return 'all';
    return state.businessId || localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || 'all';
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function renderStars(n) {
    const count = Math.max(1, Math.min(5, Number(n) || 5));
    return '<span class="text-amber-400 text-xs">' + '★'.repeat(count) + '</span><span class="text-slate-200 text-xs">' + '★'.repeat(5 - count) + '</span>';
  }

  function buildPageList(current, total) {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages = new Set([1, total, current - 1, current, current + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('...');
      out.push(sorted[i]);
    }
    return out;
  }

  function renderPaginationBar(targetEl) {
    if (!targetEl) return;
    const { page, totalPages } = state;
    const items = buildPageList(page, totalPages);

    const btnBase = 'px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition';
    const prevDisabled = page <= 1 ? 'opacity-40 pointer-events-none' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50';
    const nextDisabled = page >= totalPages ? 'opacity-40 pointer-events-none' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50';

    let html = `
      <button type="button" data-page="${page - 1}" class="${btnBase} ${prevDisabled}">Prev</button>
    `;

    for (const item of items) {
      if (item === '...') {
        html += `<span class="px-1.5 text-xs text-slate-400">...</span>`;
      } else {
        const activeClass =
          item === page
            ? 'bg-blue-600 border-blue-600 text-white font-bold'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50';
        html += `<button type="button" data-page="${item}" class="${btnBase} ${activeClass}">${item}</button>`;
      }
    }

    html += `
      <button type="button" data-page="${page + 1}" class="${btnBase} ${nextDisabled}">Next</button>
    `;

    targetEl.innerHTML = html;
    targetEl.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetPage = Number(btn.dataset.page);
        if (targetPage >= 1 && targetPage <= state.totalPages && targetPage !== state.page) {
          state.page = targetPage;
          loadReviews(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
  }

  function renderFeed() {
    if (!feedEl) return;

    const startIdx = state.totalCount === 0 ? 0 : (state.page - 1) * state.limit + 1;
    const endIdx = Math.min(state.totalCount, state.page * state.limit);

    if (summaryEl) {
      summaryEl.textContent =
        state.totalCount === 0
          ? 'No reviews match your current filters'
          : `Showing ${startIdx.toLocaleString('en-IN')}–${endIdx.toLocaleString('en-IN')} of ${state.totalCount.toLocaleString('en-IN')} reviews (Page ${state.page.toLocaleString('en-IN')} of ${state.totalPages.toLocaleString('en-IN')})`;
    }

    if (jumpInputEl) {
      jumpInputEl.max = String(state.totalPages);
      jumpInputEl.placeholder = String(state.page);
    }

    renderPaginationBar(pagTopEl);
    renderPaginationBar(pagBottomEl);

    if (!state.reviews.length) {
      feedEl.innerHTML = `
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2 shadow-xs">
          <h3 class="text-base font-bold text-slate-900">No reviews found</h3>
          <p class="text-xs text-slate-500">Try clearing your search, changing filters, or clicking Sync Google to pull more reviews.</p>
        </div>
      `;
      return;
    }

    feedEl.innerHTML = state.reviews
      .map((rev, idx) => {
        const hasReply = Boolean(rev.reply);
        return `
          <article class="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="space-y-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-bold text-slate-900">${rev.reviewerName}</span>
                  ${renderStars(rev.starRating)}
                  <span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${rev.locationName}</span>
                </div>
                <div class="text-[11px] text-slate-400">${formatDate(rev.updateTime)}</div>
              </div>

              <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                hasReply
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }">${hasReply ? 'Replied' : 'Needs Reply'}</span>
            </div>

            <p class="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">${rev.comment || '<span class="italic text-slate-400">No written comment</span>'}</p>

            ${
              hasReply
                ? `<div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs text-slate-700 space-y-2">
                     <div class="flex items-center justify-between gap-2">
                       <span class="font-bold text-slate-900">Owner Reply</span>
                       <button type="button" data-open-reply="${idx}" class="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700">
                         <i class="fa-regular fa-pen-to-square text-[11px]"></i>
                         <span>Edit Reply</span>
                       </button>
                     </div>
                     <div class="whitespace-pre-line">${rev.reply}</div>
                   </div>`
                : `<div class="pt-1 flex flex-wrap items-center gap-2">
                     <button type="button" data-open-reply="${idx}" class="btn-blue px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs">
                       ${rev.aiDraftReply ? 'Review AI Draft & Reply' : 'Write Reply'}
                     </button>
                     <button type="button" data-gen-draft="${idx}" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition">
                       ${rev.aiDraftReply ? 'View Saved Draft' : 'Generate AI Draft'}
                     </button>
                   </div>`
            }
          </article>
        `;
      })
      .join('');

    feedEl.querySelectorAll('[data-open-reply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rev = state.reviews[Number(btn.dataset.openReply)];
        if (rev) openReplyModal(rev, false);
      });
    });

    feedEl.querySelectorAll('[data-gen-draft]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rev = state.reviews[Number(btn.dataset.genDraft)];
        if (!rev) return;
        if (rev.aiDraftReply) {
          openReplyModal(rev, false);
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Generating...';
        await requestAiDraftForReview(rev);
        btn.disabled = false;
        openReplyModal(rev, false);
      });
    });
  }

  async function requestAiDraftForReview(rev) {
    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/api/reviews/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          businessId: rev.locationId,
          reviewId: rev.reviewId,
          reviewerName: rev.reviewerName,
          starRating: rev.starRating,
          comment: rev.comment
        })
      });
      const data = await res.json();
      if (res.ok && data.draftText) {
        rev.aiDraftReply = data.draftText;
        renderFeed();
      } else {
        openReplyModal(rev, false, data.error || 'Could not generate AI draft right now.');
      }
    } catch (_) {
      openReplyModal(rev, false, 'Network error while generating AI draft.');
    }
  }

  function openReplyModal(rev, autoGenerate = false, errorMsg = '') {
    if (!replyModalEl) return;
    state.activeReplyTarget = rev;
    const isEditing = Boolean(rev.reply);

    if (replyModalTitleEl) {
      replyModalTitleEl.textContent = isEditing
        ? `Edit Reply to ${rev.reviewerName}`
        : `Reply to ${rev.reviewerName}`;
    }
    if (replyModalMetaEl) replyModalMetaEl.textContent = `${rev.locationName} · ${rev.starRating}★`;
    if (replyModalQuoteEl) replyModalQuoteEl.textContent = rev.comment || 'No written comment';
    if (replyModalTextareaEl) {
      replyModalTextareaEl.value = isEditing ? rev.reply : (rev.aiDraftReply || '');
    }
    if (replyModalSubmitEl) {
      replyModalSubmitEl.textContent = isEditing ? 'Update Reply' : 'Post Reply';
    }
    if (replyModalErrorEl) {
      if (errorMsg) {
        replyModalErrorEl.textContent = errorMsg;
        replyModalErrorEl.classList.remove('hidden');
      } else {
        replyModalErrorEl.classList.add('hidden');
      }
    }
    replyModalEl.classList.remove('hidden');
    replyModalEl.classList.add('flex');

    if (autoGenerate && !rev.aiDraftReply && !isEditing) {
      replyModalAiBtnEl?.click();
    }
  }

  function closeReplyModal() {
    if (!replyModalEl) return;
    replyModalEl.classList.add('hidden');
    replyModalEl.classList.remove('flex');
    state.activeReplyTarget = null;
  }

  async function loadReviews(syncFromGoogle = false) {
    if (syncFromGoogle && syncIconEl) {
      syncIconEl.classList.add('fa-spin');
    }

    const params = new URLSearchParams({
      userId,
      businessId: getEffectiveBusinessParam(),
      page: String(state.page),
      limit: String(state.limit),
      replyStatus: state.replyStatus,
      rating: state.rating,
      search: state.search,
      sort: state.sort,
      sync: syncFromGoogle ? 'true' : 'false',
      t: String(Date.now())
    });

    try {
      const res = await fetch(`${CONFIG.API_BASE_URL}/api/reviews/list?${params.toString()}`, {
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res.ok) throw new Error('Failed to load reviews');
      const data = await res.json();

      state.reviews = Array.isArray(data.reviews) ? data.reviews : [];
      state.totalCount = Number(data.totalCount) || 0;
      state.totalPages = Math.max(1, Number(data.totalPages) || 1);
      state.page = Math.min(state.page, state.totalPages);

      const counts = data.counts || { all: 0, needsYou: 0, replied: 0 };
      if (countAllEl) countAllEl.textContent = Number(counts.all || 0).toLocaleString('en-IN');
      if (countNeedsEl) countNeedsEl.textContent = Number(counts.needsYou || 0).toLocaleString('en-IN');
      if (countRepliedEl) countRepliedEl.textContent = Number(counts.replied || 0).toLocaleString('en-IN');

      if (subtitleEl) {
        const scopeText = state.scope === 'all' ? 'all connected franchise locations' : (localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME) || 'selected location');
        subtitleEl.textContent = `${Number(counts.all || 0).toLocaleString('en-IN')} total reviews synced for ${scopeText}.`;
      }

      renderFeed();
    } catch (err) {
      console.error('Reviews load error:', err);
      if (feedEl) {
        feedEl.innerHTML = `<div class="bg-white border border-rose-200 rounded-2xl p-6 text-center text-xs text-rose-600">Could not load reviews. Please try syncing again.</div>`;
      }
    } finally {
      if (syncIconEl) syncIconEl.classList.remove('fa-spin');
    }
  }

  function bindEvents() {
    scopeSelectEl?.addEventListener('change', (e) => {
      state.scope = e.target.value;
      state.page = 1;
      loadReviews(false);
    });

    syncBtnEl?.addEventListener('click', () => loadReviews(true));

    document.querySelectorAll('.rev-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.replyStatus = btn.dataset.replyTab;
        state.page = 1;
        document.querySelectorAll('.rev-tab').forEach((b) => {
          b.className =
            b.dataset.replyTab === state.replyStatus
              ? 'rev-tab px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition'
              : 'rev-tab px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 transition';
        });
        loadReviews(false);
      });
    });

    document.querySelectorAll('.star-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.rating = btn.dataset.ratingFilter;
        state.page = 1;
        document.querySelectorAll('.star-pill').forEach((b) => {
          b.className =
            b.dataset.ratingFilter === state.rating
              ? 'star-pill px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600 text-white transition'
              : 'star-pill px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
        });
        loadReviews(false);
      });
    });

    sortSelectEl?.addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.page = 1;
      loadReviews(false);
    });

    limitSelectEl?.addEventListener('change', (e) => {
      state.limit = Number(e.target.value) || 25;
      state.page = 1;
      loadReviews(false);
    });

    let searchTimer = null;
    searchInputEl?.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = e.target.value.trim();
        state.page = 1;
        loadReviews(false);
      }, 350);
    });

    jumpFormEl?.addEventListener('submit', (e) => {
      e.preventDefault();
      const target = Number(jumpInputEl?.value);
      if (target >= 1 && target <= state.totalPages) {
        state.page = target;
        loadReviews(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    replyModalCloseEl?.addEventListener('click', closeReplyModal);
    replyModalCancelEl?.addEventListener('click', closeReplyModal);
    replyModalEl?.addEventListener('click', (e) => {
      if (e.target === replyModalEl) closeReplyModal();
    });

    replyModalAiBtnEl?.addEventListener('click', async () => {
      const rev = state.activeReplyTarget;
      if (!rev) return;
      replyModalAiBtnEl.disabled = true;
      replyModalAiBtnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-[11px]"></i> <span>Generating...</span>`;
      try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/api/reviews/draft`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            businessId: rev.locationId,
            reviewId: rev.reviewId,
            reviewerName: rev.reviewerName,
            starRating: rev.starRating,
            comment: rev.comment
          })
        });
        const data = await res.json();
        if (res.ok && data.draftText) {
          rev.aiDraftReply = data.draftText;
          if (replyModalTextareaEl) replyModalTextareaEl.value = data.draftText;
          if (replyModalErrorEl) replyModalErrorEl.classList.add('hidden');
        } else if (replyModalErrorEl) {
          replyModalErrorEl.textContent = data.error || 'Could not generate AI draft.';
          replyModalErrorEl.classList.remove('hidden');
        }
      } catch (_) {
        if (replyModalErrorEl) {
          replyModalErrorEl.textContent = 'Network error generating AI draft.';
          replyModalErrorEl.classList.remove('hidden');
        }
      } finally {
        replyModalAiBtnEl.disabled = false;
        replyModalAiBtnEl.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles text-[11px]"></i> <span>Generate AI Draft</span>`;
      }
    });

    replyModalSubmitEl?.addEventListener('click', async () => {
      const rev = state.activeReplyTarget;
      const text = replyModalTextareaEl?.value?.trim() || '';
      if (!rev) return;
      if (!text) {
        if (replyModalErrorEl) {
          replyModalErrorEl.textContent = 'Please enter a reply before posting.';
          replyModalErrorEl.classList.remove('hidden');
        }
        return;
      }

      replyModalSubmitEl.disabled = true;
      replyModalSubmitEl.textContent = Boolean(rev.reply) ? 'Updating...' : 'Posting...';

      try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/api/reviews/reply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            businessId: rev.locationId,
            reviewId: rev.reviewId,
            replyText: text
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          closeReplyModal();
          await loadReviews(false);
        } else if (replyModalErrorEl) {
          replyModalErrorEl.textContent = data.error || 'Failed to post reply.';
          replyModalErrorEl.classList.remove('hidden');
        }
      } catch (_) {
        if (replyModalErrorEl) {
          replyModalErrorEl.textContent = 'Network error posting reply.';
          replyModalErrorEl.classList.remove('hidden');
        }
      } finally {
        replyModalSubmitEl.disabled = false;
        replyModalSubmitEl.textContent = Boolean(rev.reply) ? 'Update Reply' : 'Post Reply';
      }
    });

    window.addEventListener('sjbs_business_changed', (e) => {
      state.businessId =
        e.detail?.businessId || localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) || 'all';
      state.page = 1;
      loadReviews(false);
    });
  }

  bindEvents();
  setTimeout(() => loadReviews(false), 200);
});
