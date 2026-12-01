document.addEventListener('DOMContentLoaded', () => {
  const userId = Auth.getUserId();
  if (!userId) {
    window.location.href = 'login.html';
    return;
  }

  populateAccountEmail();
  loadSettings(userId);

  const saveBtn = document.getElementById('saveSettingsBtn');
  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      const supportEmail = (document.getElementById('supportEmail')?.value || '').trim();
      const supportPhone = (document.getElementById('supportPhone')?.value || '').trim();
      const weeklyChecked = Boolean(document.getElementById('weeklyEmail')?.checked);
      const criticalChecked = Boolean(document.getElementById('criticalEmail')?.checked);

      const payload = {
        userId,
        supportEmail,
        supportPhone,
        weeklyReport: { email: weeklyChecked },
        criticalAlerts: { email: criticalChecked }
      };

      try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/api/notifications/settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (response.ok && result.success) {
          alert('Notification settings saved successfully!');
        } else {
          alert(`Failed to save settings: ${result.error || 'Unknown error'}`);
        }
      } catch (err) {
        console.error('Network error saving settings:', err);
        alert('Error connecting to backend server.');
      }
    });
  }
});

function populateAccountEmail() {
  try {
    const rawUser = localStorage.getItem(CONFIG.STORAGE_KEYS.USER_DATA);
    if (!rawUser) return;
    const user = JSON.parse(rawUser);
    const emailEl = document.getElementById('userEmailDisplay');
    if (emailEl && user.email) {
      emailEl.textContent = user.email;
    }
  } catch (_) {}
}

async function loadSettings(userId) {
  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/api/notifications/settings?userId=${encodeURIComponent(userId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.supportEmail) document.getElementById('supportEmail').value = data.supportEmail;
      if (data.supportPhone) document.getElementById('supportPhone').value = data.supportPhone;
      if (data.weeklyReport?.email !== undefined) document.getElementById('weeklyEmail').checked = Boolean(data.weeklyReport.email);
      if (data.criticalAlerts?.email !== undefined) document.getElementById('criticalEmail').checked = Boolean(data.criticalAlerts.email);
    }
  } catch (err) {
    console.error('Failed to load notification settings:', err);
  }
}
