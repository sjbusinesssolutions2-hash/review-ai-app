document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  const greetingEl = document.getElementById('dash-greeting');
  const subtitleEl = document.getElementById('dash-business-subtitle');
  const bannerSubtextEl = document.getElementById('dash-banner-subtext');
  const totalReviewsEl = document.getElementById('dash-total-reviews');
  const reviews30dEl = document.getElementById('dash-reviews-30d');
  const ratingEl = document.getElementById('dash-rating');
  const replyRateEl = document.getElementById('dash-reply-rate');
  const repliedFractionEl = document.getElementById('dash-replied-fraction');
  const planPillEl = document.getElementById('dash-plan-pill');
  const creditsEl = document.getElementById('dash-credits');
  const autoReplyStateEl = document.getElementById('dash-autoreply-state');
  const pendingHeadingEl = document.getElementById('dash-pending-heading');
  const pendingSubtextEl = document.getElementById('dash-pending-subtext');
  const weeklyChartEl = document.getElementById('dash-weekly-chart');
  const weeklySummaryEl = document.getElementById('dash-weekly-summary');

  function getActiveBusinessId() {
    return (
      localStorage.getItem(CONFIG.STORAGE_KEYS.ACTIVE_BUSINESS_ID) ||
      localStorage.getItem('sjbs_selected_business_id') ||
      ''
    );
  }

  function getFirstName() {
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
      if (!raw) return '';
      const u = JSON.parse(raw);
      const full = u.displayName || u.name || '';
      return full.trim().split(/\s+/)[0] || '';
    } catch (_) {
      return '';
    }
  }

  function setGreeting() {
    const hour = new Date().getHours();
    const prefix = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const first = getFirstName();
    if (greetingEl) {
      greetingEl.textContent = first ? `${prefix}, ${first}` : prefix;
    }
  }

  function parseStarRating(rating) {
    if (typeof rating === 'number') return rating;
    const map = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
    return map[String(rating || '').toUpperCase()] || Number(rating) || 0;
  }

  function renderWeeklyChart(reviews) {
    if (!weeklyChartEl) return;

    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({
        date: d,
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        reviewCount: 0,
        replyCount: 0
      });
    }

    const startWindow = days[0].date.getTime();
    let weekReviews = 0;
    let weekReplies = 0;

    for (const r of reviews) {
      if (r.createTime) {
        const ct = new Date(r.createTime);
        if (!Number.isNaN(ct.getTime()) && ct.getTime() >= startWindow) {
          const dayIdx = Math.min(6, Math.max(0, Math.floor((ct.getTime() - startWindow) / 86400000)));
          days[dayIdx].reviewCount++;
          weekReviews++;
        }
      }
      const replyTime = r.reviewReply?.updateTime || r.replyTime;
      if (replyTime) {
        const rt = new Date(replyTime);
        if (!Number.isNaN(rt.getTime()) && rt.getTime() >= startWindow) {
          const dayIdx = Math.min(6, Math.max(0, Math.floor((rt.getTime() - startWindow) / 86400000)));
          days[dayIdx].replyCount++;
          weekReplies++;
        }
      }
    }

    const maxVal = Math.max(1, ...days.map((d) => Math.max(d.reviewCount, d.replyCount)));

    weeklyChartEl.innerHTML = days
      .map((d) => {
        const revH = d.reviewCount > 0 ? Math.max(14, Math.round((d.reviewCount / maxVal) * 76)) : 4;
        const repH = d.replyCount > 0 ? Math.max(14, Math.round((d.replyCount / maxVal) * 76)) : 4;
        return `
          <div class="flex flex-col items-center justify-end h-full gap-1.5">
            <div class="flex items-end gap-1 h-20">
              <div title="${d.reviewCount} reviews" class="w-2.5 sm:w-3 rounded-t-sm bg-blue-500 transition-all" style="height: ${revH}px"></div>
              <div title="${d.replyCount} replies" class="w-2.5 sm:w-3 rounded-t-sm bg-amber-400 transition-all" style="height: ${repH}px"></div>
            </div>
            <span class="text-[11px] font-medium text-slate-400">${d.label}</span>
          </div>
        `;
      })
      .join('');

    if (weeklySummaryEl) {
      weeklySummaryEl.textContent = `${weekReviews} new ${weekReviews === 1 ? 'review' : 'reviews'} and ${weekReplies} ${weekReplies === 1 ? 'reply' : 'replies'} in the last 7 days`;
    }
  }

  async function fetchReviewsList(businessId) {
    const endpoints = [
      `${CONFIG.API_BASE_URL}/api/reviews/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
      `${CONFIG.API_BASE_URL}/api/reviews?userId=${encodeURIComponent(userId)}&businessId=${encodeURIComponent(businessId)}&t=${Date.now()}`
    ];

    for (const url of endpoints) {
      try {
        const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
        if (!res.ok) continue;
        const data = await res.json();
        if (Array.isArray(data)) return data;
        if (Array.isArray(data.reviews)) return data.reviews;
      } catch (_) {}
    }
    return [];
  }

  async function loadDashboard() {
    setGreeting();

    const businessId = getActiveBusinessId();
    const bizName = localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_NAME) || 'your business';

    if (subtitleEl) {
      subtitleEl.textContent = `Here's what's happening at ${bizName} today.`;
    }

    if (!businessId) {
      renderWeeklyChart([]);
      return;
    }

    try {
      const [statusRes, reviews] = await Promise.all([
        fetch(
          `${CONFIG.API_BASE_URL}/api/auto-reply/status/${encodeURIComponent(businessId)}?userId=${encodeURIComponent(userId)}&t=${Date.now()}`,
          { headers: { 'Cache-Control': 'no-cache' } }
        ).catch(() => null),
        fetchReviewsList(businessId)
      ]);

      let loc = null;
      let progress = null;
      if (statusRes && statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData.success) {
          loc = statusData.location;
          progress = statusData.progress;
        }
      }

      const activeName = loc?.locationName || bizName;
      if (subtitleEl) {
        subtitleEl.textContent = `Here's what's happening at ${activeName} today.`;
      }

      // Compute review metrics
      const total = reviews.length;
      const replied = reviews.filter((r) => Boolean(r.reviewReply && r.reviewReply.comment)).length;
      const unreplied = progress?.pendingCount !== undefined ? progress.pendingCount : Math.max(0, total - replied);
      const replyRate = total > 0 ? Math.round((replied / total) * 100) : 0;

      const thirtyDaysAgo = Date.now() - 30 * 86400000;
      const last30dCount = reviews.filter((r) => r.createTime && new Date(r.createTime).getTime() >= thirtyDaysAgo).length;

      let avgRating = 5.0;
      if (total > 0) {
        const sum = reviews.reduce((acc, r) => acc + parseStarRating(r.starRating || r.rating), 0);
        avgRating = sum / total;
      } else {
        const bizObj = (window.Navigation?.businesses || []).find((b) => b.id === businessId);
        if (bizObj && bizObj.rating) avgRating = Number(bizObj.rating) || 5.0;
      }

      if (totalReviewsEl) totalReviewsEl.textContent = total.toLocaleString('en-IN');
      if (reviews30dEl) reviews30dEl.textContent = `${last30dCount} in last 30d`;
      if (ratingEl) ratingEl.textContent = avgRating.toFixed(1);
      if (replyRateEl) replyRateEl.textContent = `${replyRate}%`;
      if (repliedFractionEl) repliedFractionEl.textContent = `${replied} of ${total} replied`;

      // Plan, credits, and auto-reply status
      const planStatus = String(loc?.subscriptionStatus || localStorage.getItem(CONFIG.STORAGE_KEYS.BUSINESS_PLAN) || 'free').toLowerCase();
      const isPro = planStatus === 'pro' || planStatus === 'active';
      const credits = Number(loc?.replyCredits || 0);
      const isAutoOn = loc?.autoReplyEnabled !== false && (isPro || credits > 0);

      if (planPillEl) {
        planPillEl.textContent = isPro ? 'PRO' : 'Free';
        planPillEl.className = isPro
          ? 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700'
          : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600';
      }
      if (creditsEl) creditsEl.textContent = credits.toLocaleString('en-IN');
      if (autoReplyStateEl) {
        autoReplyStateEl.textContent = isAutoOn ? 'Auto-reply active' : 'Auto-reply paused';
        autoReplyStateEl.className = isAutoOn
          ? 'text-[11px] font-semibold text-emerald-600 mt-1'
          : 'text-[11px] text-slate-400 mt-1';
      }

      if (bannerSubtextEl) {
        bannerSubtextEl.textContent = isAutoOn
          ? `Auto-reply is active for ${activeName} · ${credits} credits available.`
          : `Turn on AI auto-reply for ${activeName} so new reviews get answered automatically.`;
      }

      // Action Card
      if (pendingHeadingEl) {
        pendingHeadingEl.textContent =
          unreplied === 1 ? '1 review needs your reply' : `${unreplied} reviews need your reply`;
      }
      if (pendingSubtextEl) {
        pendingSubtextEl.textContent =
          unreplied > 0
            ? 'Reply to protect your rating and keep customers coming back'
            : 'All caught up! Every review on this location has been answered.';
      }

      renderWeeklyChart(reviews);
    } catch (err) {
      console.error('Dashboard load error:', err);
    }
  }

  window.addEventListener('sjbs_business_changed', loadDashboard);
  setTimeout(loadDashboard, 250);
});
                                       
