(function () {
  'use strict';

  const TOKEN_KEY = 'smiledrive_admin_token';
  const DEMO_KEY = 'smiledrive_admin_demo_mode';

  const STARTER_ORDERS = [
    { id: 0, order_code: 'SD-1048', date: 'Today, 2:15 PM', customer: 'Karthik Rajan', email: 'karthik.r@gmail.com', car: 'Hyundai Creta', product: 'Foldable Backseat Tray', qty: 2, channel: 'Website Direct', amount: 4558, payment: 'Paid', method: 'UPI (Razorpay)', status: 'Processing' },
    { id: 0, order_code: 'SD-1047', date: 'Today, 11:40 AM', customer: 'Priya Menon', email: 'priya.menon@outlook.com', car: 'Toyota Innova Hycross', product: 'Foldable Backseat Tray', qty: 1, channel: 'Website Direct', amount: 2564, payment: 'Paid', method: 'Card (Razorpay)', status: 'Shipped' },
    { id: 0, order_code: 'SD-1046', date: 'Yesterday', customer: 'Arjun Nair', email: 'arjun.nair@gmail.com', car: 'Tata Nexon', product: 'PU Leather Organizer (Beige)', qty: 1, channel: 'Amazon India', amount: 1999, payment: 'Paid', method: 'Amazon Pay', status: 'Delivered' },
    { id: 0, order_code: 'SD-1045', date: 'Yesterday', customer: 'Divya Sharma', email: 'divya.s@gmail.com', car: 'Maruti Swift', product: 'Foldable Backseat Tray', qty: 1, channel: 'Website Direct', amount: 2564, payment: 'Paid', method: 'UPI (Razorpay)', status: 'Delivered' },
    { id: 0, order_code: 'SD-1044', date: '2 days ago', customer: 'Suresh Kumar', email: 'suresh.k@yahoo.com', car: 'Mahindra XUV700', product: 'PU Leather Organizer (Black)', qty: 2, channel: 'Flipkart', amount: 3998, payment: 'Pending', method: 'COD', status: 'Shipped' },
    { id: 0, order_code: 'SD-1043', date: '3 days ago', customer: 'Meera Iyer', email: 'meera.iyer@gmail.com', car: 'Kia Seltos', product: 'Foldable Backseat Tray', qty: 1, channel: 'Amazon India', amount: 2849, payment: 'Paid', method: 'Card', status: 'Delivered' }
  ];

  let demoMode = localStorage.getItem(DEMO_KEY) !== '0';
  let currentRange = 7;
  let revenueChart, channelChart, productChart;
  let liveState = { overview: { visitors: 0, total_users: 0 }, products: [], orders: [], customers: [], chats: [], apiKeys: [] };

  function getToken() { return sessionStorage.getItem(TOKEN_KEY) || ''; }
  function authHeaders() {
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() };
  }

  async function apiFetch(path, opts) {
    const res = await fetch(path, Object.assign({ headers: authHeaders() }, opts || {}));
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 || res.status === 403) {
      sessionStorage.removeItem(TOKEN_KEY);
      function renderApiKeys(keys) {
    const tbody = document.getElementById('apiKeysBody');
    if (!tbody) return;
    tbody.innerHTML = keys.length
      ? keys.map(k => `
        <tr>
          <td><strong>${k.name}</strong></td>
          <td><span class="apikey-prefix-chip">${k.key_prefix}</span></td>
          <td>${k.scopes}</td>
          <td><span class="status-pill ${k.status === 'Active' ? 'is-paid' : 'is-revoked'}">${k.status}</span></td>
          <td>${k.last_used}</td>
          <td>${k.created_at}</td>
          <td>
            <div class="apikey-actions">
              <button type="button" class="apikey-act-btn" data-toggle-key="${k.id}" data-next-status="${k.status === 'Active' ? 'Revoked' : 'Active'}">
                ${k.status === 'Active' ? 'Revoke' : 'Activate'}
              </button>
              <button type="button" class="apikey-act-btn is-danger" data-del-key="${k.id}">Delete</button>
            </div>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748B;padding:26px;">No API keys created yet. Use the box above to generate your first live API key.</td></tr>';
  }

  const createApiKeyForm = document.getElementById('createApiKeyForm');
  const newApiKeyBox = document.getElementById('newApiKeyBox');
  const newApiKeyValue = document.getElementById('newApiKeyValue');
  const copyNewKeyBtn = document.getElementById('copyNewKeyBtn');
  const dismissNewKeyBtn = document.getElementById('dismissNewKeyBtn');

  if (createApiKeyForm) {
    createApiKeyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameEl = document.getElementById('apiKeyNameInput');
      const scopeEl = document.getElementById('apiKeyScopeSelect');
      const genBtn = document.getElementById('generateApiKeyBtn');
      const name = (nameEl.value || '').trim();
      if (!name) return;
      genBtn.disabled = true;
      genBtn.textContent = 'Generating...';
      try {
        const res = await apiFetch('/api/admin/api-keys', {
          method: 'POST',
          body: JSON.stringify({ name, scopes: scopeEl.value })
        });
        nameEl.value = '';
        if (newApiKeyValue && newApiKeyBox) {
          newApiKeyValue.textContent = res.raw_key;
          newApiKeyBox.hidden = false;
        }
        if (copyNewKeyBtn) copyNewKeyBtn.textContent = 'Copy Key';
        await fetchLiveDashboard();
      } catch (err) {
        alert(err.message || 'Could not create API key');
      } finally {
        genBtn.disabled = false;
        genBtn.textContent = '+ Generate API Key';
      }
    });
  }

  if (copyNewKeyBtn && newApiKeyValue) {
    copyNewKeyBtn.addEventListener('click', async () => {
      const val = newApiKeyValue.textContent || '';
      if (!val) return;
      try { await navigator.clipboard.writeText(val); } catch {
        const ta = document.createElement('textarea');
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      copyNewKeyBtn.textContent = 'Copied! ✓';
      setTimeout(() => { copyNewKeyBtn.textContent = 'Copy Key'; }, 2200);
    });
  }

  if (dismissNewKeyBtn && newApiKeyBox) {
    dismissNewKeyBtn.addEventListener('click', () => { newApiKeyBox.hidden = true; });
  }

  const apiKeysBodyEl = document.getElementById('apiKeysBody');
  if (apiKeysBodyEl) {
    apiKeysBodyEl.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-toggle-key]');
      if (toggleBtn) {
        await apiFetch('/api/admin/api-keys/' + toggleBtn.dataset.toggleKey, {
          method: 'PATCH',
          body: JSON.stringify({ status: toggleBtn.dataset.nextStatus })
        });
        fetchLiveDashboard();
        return;
      }
      const delBtn = e.target.closest('[data-del-key]');
      if (delBtn) {
        if (!confirm('Delete this API key permanently?')) return;
        await apiFetch('/api/admin/api-keys/' + delBtn.dataset.delKey, { method: 'DELETE' });
        fetchLiveDashboard();
      }
    });
  }

  syncAuthGate();
      throw new Error(data.error || 'Unauthorized');
    }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  // Super Admin Real Rust + Postgres Login Gate
  const loginGate = document.getElementById('adminLoginGate');
  const loginForm = document.getElementById('adminLoginForm');
  const loginErr = document.getElementById('adminLoginErr');
  const loginPassInput = document.getElementById('adminLoginPass');
  const adminEyeBtn = document.getElementById('adminEyeBtn');
  const adminLogoutBtn = document.getElementById('adminLogoutBtn');

  function syncAuthGate() {
    const ok = Boolean(getToken());
    if (loginGate) loginGate.classList.toggle('is-hidden', ok);
    if (ok) fetchLiveDashboard();
  }

  if (adminEyeBtn && loginPassInput) {
    adminEyeBtn.addEventListener('click', () => {
      loginPassInput.type = loginPassInput.type === 'password' ? 'text' : 'password';
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (document.getElementById('adminLoginId').value || '').trim();
      const password = (loginPassInput.value || '').trim();
      if (loginErr) loginErr.hidden = true;
      try {
        const res = await fetch('/api/auth/admin-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.token) {
          if (loginErr) { loginErr.textContent = data.error || 'Invalid Admin ID or Password.'; loginErr.hidden = false; }
          return;
        }
        sessionStorage.setItem(TOKEN_KEY, data.token);
        function renderApiKeys(keys) {
    const tbody = document.getElementById('apiKeysBody');
    if (!tbody) return;
    tbody.innerHTML = keys.length
      ? keys.map(k => `
        <tr>
          <td><strong>${k.name}</strong></td>
          <td><span class="apikey-prefix-chip">${k.key_prefix}</span></td>
          <td>${k.scopes}</td>
          <td><span class="status-pill ${k.status === 'Active' ? 'is-paid' : 'is-revoked'}">${k.status}</span></td>
          <td>${k.last_used}</td>
          <td>${k.created_at}</td>
          <td>
            <div class="apikey-actions">
              <button type="button" class="apikey-act-btn" data-toggle-key="${k.id}" data-next-status="${k.status === 'Active' ? 'Revoked' : 'Active'}">
                ${k.status === 'Active' ? 'Revoke' : 'Activate'}
              </button>
              <button type="button" class="apikey-act-btn is-danger" data-del-key="${k.id}">Delete</button>
            </div>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748B;padding:26px;">No API keys created yet. Use the box above to generate your first live API key.</td></tr>';
  }

  const createApiKeyForm = document.getElementById('createApiKeyForm');
  const newApiKeyBox = document.getElementById('newApiKeyBox');
  const newApiKeyValue = document.getElementById('newApiKeyValue');
  const copyNewKeyBtn = document.getElementById('copyNewKeyBtn');
  const dismissNewKeyBtn = document.getElementById('dismissNewKeyBtn');

  if (createApiKeyForm) {
    createApiKeyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameEl = document.getElementById('apiKeyNameInput');
      const scopeEl = document.getElementById('apiKeyScopeSelect');
      const genBtn = document.getElementById('generateApiKeyBtn');
      const name = (nameEl.value || '').trim();
      if (!name) return;
      genBtn.disabled = true;
      genBtn.textContent = 'Generating...';
      try {
        const res = await apiFetch('/api/admin/api-keys', {
          method: 'POST',
          body: JSON.stringify({ name, scopes: scopeEl.value })
        });
        nameEl.value = '';
        if (newApiKeyValue && newApiKeyBox) {
          newApiKeyValue.textContent = res.raw_key;
          newApiKeyBox.hidden = false;
        }
        if (copyNewKeyBtn) copyNewKeyBtn.textContent = 'Copy Key';
        await fetchLiveDashboard();
      } catch (err) {
        alert(err.message || 'Could not create API key');
      } finally {
        genBtn.disabled = false;
        genBtn.textContent = '+ Generate API Key';
      }
    });
  }

  if (copyNewKeyBtn && newApiKeyValue) {
    copyNewKeyBtn.addEventListener('click', async () => {
      const val = newApiKeyValue.textContent || '';
      if (!val) return;
      try { await navigator.clipboard.writeText(val); } catch {
        const ta = document.createElement('textarea');
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      copyNewKeyBtn.textContent = 'Copied! ✓';
      setTimeout(() => { copyNewKeyBtn.textContent = 'Copy Key'; }, 2200);
    });
  }

  if (dismissNewKeyBtn && newApiKeyBox) {
    dismissNewKeyBtn.addEventListener('click', () => { newApiKeyBox.hidden = true; });
  }

  const apiKeysBodyEl = document.getElementById('apiKeysBody');
  if (apiKeysBodyEl) {
    apiKeysBodyEl.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-toggle-key]');
      if (toggleBtn) {
        await apiFetch('/api/admin/api-keys/' + toggleBtn.dataset.toggleKey, {
          method: 'PATCH',
          body: JSON.stringify({ status: toggleBtn.dataset.nextStatus })
        });
        fetchLiveDashboard();
        return;
      }
      const delBtn = e.target.closest('[data-del-key]');
      if (delBtn) {
        if (!confirm('Delete this API key permanently?')) return;
        await apiFetch('/api/admin/api-keys/' + delBtn.dataset.delKey, { method: 'DELETE' });
        fetchLiveDashboard();
      }
    });
  }

  syncAuthGate();
      } catch {
        if (loginErr) { loginErr.textContent = 'Rust API unreachable. Please retry.'; loginErr.hidden = false; }
      }
    });
  }

  if (adminLogoutBtn) {
    adminLogoutBtn.addEventListener('click', () => {
      sessionStorage.removeItem(TOKEN_KEY);
      function renderApiKeys(keys) {
    const tbody = document.getElementById('apiKeysBody');
    if (!tbody) return;
    tbody.innerHTML = keys.length
      ? keys.map(k => `
        <tr>
          <td><strong>${k.name}</strong></td>
          <td><span class="apikey-prefix-chip">${k.key_prefix}</span></td>
          <td>${k.scopes}</td>
          <td><span class="status-pill ${k.status === 'Active' ? 'is-paid' : 'is-revoked'}">${k.status}</span></td>
          <td>${k.last_used}</td>
          <td>${k.created_at}</td>
          <td>
            <div class="apikey-actions">
              <button type="button" class="apikey-act-btn" data-toggle-key="${k.id}" data-next-status="${k.status === 'Active' ? 'Revoked' : 'Active'}">
                ${k.status === 'Active' ? 'Revoke' : 'Activate'}
              </button>
              <button type="button" class="apikey-act-btn is-danger" data-del-key="${k.id}">Delete</button>
            </div>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748B;padding:26px;">No API keys created yet. Use the box above to generate your first live API key.</td></tr>';
  }

  const createApiKeyForm = document.getElementById('createApiKeyForm');
  const newApiKeyBox = document.getElementById('newApiKeyBox');
  const newApiKeyValue = document.getElementById('newApiKeyValue');
  const copyNewKeyBtn = document.getElementById('copyNewKeyBtn');
  const dismissNewKeyBtn = document.getElementById('dismissNewKeyBtn');

  if (createApiKeyForm) {
    createApiKeyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameEl = document.getElementById('apiKeyNameInput');
      const scopeEl = document.getElementById('apiKeyScopeSelect');
      const genBtn = document.getElementById('generateApiKeyBtn');
      const name = (nameEl.value || '').trim();
      if (!name) return;
      genBtn.disabled = true;
      genBtn.textContent = 'Generating...';
      try {
        const res = await apiFetch('/api/admin/api-keys', {
          method: 'POST',
          body: JSON.stringify({ name, scopes: scopeEl.value })
        });
        nameEl.value = '';
        if (newApiKeyValue && newApiKeyBox) {
          newApiKeyValue.textContent = res.raw_key;
          newApiKeyBox.hidden = false;
        }
        if (copyNewKeyBtn) copyNewKeyBtn.textContent = 'Copy Key';
        await fetchLiveDashboard();
      } catch (err) {
        alert(err.message || 'Could not create API key');
      } finally {
        genBtn.disabled = false;
        genBtn.textContent = '+ Generate API Key';
      }
    });
  }

  if (copyNewKeyBtn && newApiKeyValue) {
    copyNewKeyBtn.addEventListener('click', async () => {
      const val = newApiKeyValue.textContent || '';
      if (!val) return;
      try { await navigator.clipboard.writeText(val); } catch {
        const ta = document.createElement('textarea');
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      copyNewKeyBtn.textContent = 'Copied! ✓';
      setTimeout(() => { copyNewKeyBtn.textContent = 'Copy Key'; }, 2200);
    });
  }

  if (dismissNewKeyBtn && newApiKeyBox) {
    dismissNewKeyBtn.addEventListener('click', () => { newApiKeyBox.hidden = true; });
  }

  const apiKeysBodyEl = document.getElementById('apiKeysBody');
  if (apiKeysBodyEl) {
    apiKeysBodyEl.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-toggle-key]');
      if (toggleBtn) {
        await apiFetch('/api/admin/api-keys/' + toggleBtn.dataset.toggleKey, {
          method: 'PATCH',
          body: JSON.stringify({ status: toggleBtn.dataset.nextStatus })
        });
        fetchLiveDashboard();
        return;
      }
      const delBtn = e.target.closest('[data-del-key]');
      if (delBtn) {
        if (!confirm('Delete this API key permanently?')) return;
        await apiFetch('/api/admin/api-keys/' + delBtn.dataset.delKey, { method: 'DELETE' });
        fetchLiveDashboard();
      }
    });
  }

  syncAuthGate();
    });
  }

  async function fetchLiveDashboard() {
    try {
      const [overview, products, orders, customers, apiKeys] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch('/api/products'),
        apiFetch('/api/orders'),
        apiFetch('/api/customers'),
        apiFetch('/api/admin/api-keys').catch(() => [])
      ]);
      liveState = { overview, products, orders, customers, chats: [], apiKeys: Array.isArray(apiKeys) ? apiKeys : [] };
      renderAll();
    } catch (e) {
      console.error('Admin load error:', e);
    }
  }

  function formatINR(num) {
    return '₹' + Number(num || 0).toLocaleString('en-IN');
  }

  function renderAll() {
    const products = liveState.products || [];
    const orders = demoMode ? (liveState.orders || []).concat(STARTER_ORDERS) : (liveState.orders || []);
    const customers = liveState.customers || [];
    const chats = liveState.chats || [];
    const visitors = (demoMode ? 184 : 0) + Number(liveState.overview.visitors || 0);

    const paidOrders = orders.filter(o => o.payment === 'Paid');
    const pendingOrders = orders.filter(o => o.payment !== 'Paid');
    const totalRevenue = paidOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
    const pendingRevenue = pendingOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
    const directRevenue = paidOrders.filter(o => o.channel === 'Website Direct').reduce((s, o) => s + Number(o.amount || 0), 0);

    document.getElementById('navProdCount').textContent = products.length;
    document.getElementById('navOrderCount').textContent = orders.length;
    const apiKeys = liveState.apiKeys || [];
    const navApiKeyCount = document.getElementById('navApiKeyCount');
    if (navApiKeyCount) navApiKeyCount.textContent = apiKeys.filter(k => k.status === 'Active').length;
    renderApiKeys(apiKeys);
    document.getElementById('demoModeLabel').textContent = demoMode ? 'Starter Data: ON' : 'Live Postgres Only';

    document.getElementById('kpiRevenue').textContent = formatINR(totalRevenue);
    document.getElementById('kpiRevenueTag').textContent = paidOrders.length + ' paid orders';
    document.getElementById('kpiOrders').textContent = orders.length;
    document.getElementById('kpiPaidTag').textContent = paidOrders.length + ' Paid • ' + pendingOrders.length + ' Pending';
    document.getElementById('kpiVisitors').textContent = visitors;
    document.getElementById('kpiLoginsTag').textContent = customers.length + ' Registered (PG)';
    document.getElementById('kpiProducts').textContent = products.length;

    document.getElementById('payTotalPaid').textContent = formatINR(totalRevenue);
    document.getElementById('payPaidCount').textContent = paidOrders.length + ' paid transactions';
    document.getElementById('payTotalPending').textContent = formatINR(pendingRevenue);
    document.getElementById('payPendingCount').textContent = pendingOrders.length + ' pending / COD';
    document.getElementById('payDirectTotal').textContent = formatINR(directRevenue);

    document.getElementById('custVisitors').textContent = visitors;
    document.getElementById('custLogins').textContent = customers.length;
    document.getElementById('custBuyers').textContent = customers.filter(c => Number(c.orders) > 0).length;

    document.getElementById('recentOrdersBody').innerHTML = orders.length
      ? orders.slice(0, 5).map(o => `
        <tr>
          <td><strong>${o.order_code}</strong></td>
          <td>${o.customer}</td>
          <td>${o.product}</td>
          <td><strong>${formatINR(o.amount)}</strong></td>
          <td><span class="status-pill ${o.payment === 'Paid' ? 'is-paid' : 'is-pending'}">${o.payment}</span></td>
          <td><span class="status-pill is-${o.status.toLowerCase()}">${o.status}</span></td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px;">No orders in PostgreSQL yet.</td></tr>';

    const filterVal = document.getElementById('orderStatusFilter').value;
    const filteredOrders = filterVal === 'all' ? orders : orders.filter(o => o.status === filterVal);
    document.getElementById('allOrdersBody').innerHTML = filteredOrders.length
      ? filteredOrders.map(o => `
        <tr>
          <td><strong>${o.order_code}</strong></td>
          <td>${o.date}</td>
          <td><strong>${o.customer}</strong><br><small style="color:#64748B">${o.car || ''}</small></td>
          <td>${o.product}</td>
          <td>${o.qty}</td>
          <td>${o.channel}</td>
          <td><strong>${formatINR(o.amount)}</strong></td>
          <td>
            <select class="admin-select order-status-sel" data-oid="${o.id}" ${o.id === 0 ? 'disabled' : ''}>
              <option ${o.status === 'Processing' ? 'selected' : ''}>Processing</option>
              <option ${o.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
              <option ${o.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
            </select>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="8" style="text-align:center;color:#64748B;padding:24px;">No matching orders.</td></tr>';

    document.getElementById('paymentsBody').innerHTML = orders.length
      ? orders.map((o, idx) => `
        <tr>
          <td><code>TXN-${9021 + idx}</code></td>
          <td><strong>${o.order_code}</strong></td>
          <td>${o.customer}</td>
          <td>${o.method || 'UPI'}</td>
          <td><strong>${formatINR(o.amount)}</strong></td>
          <td><span class="status-pill ${o.payment === 'Paid' ? 'is-paid' : 'is-pending'}">${o.payment}</span></td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px;">No payment records yet.</td></tr>';

    document.getElementById('customersBody').innerHTML = customers.length
      ? customers.map(c => `
        <tr>
          <td><strong>${c.name}</strong><br><small style="color:#64748B">${c.email}</small></td>
          <td>${c.car}</td>
          <td><span class="status-pill is-paid">${c.role === 'superadmin' ? 'Admin' : 'Verified'}</span></td>
          <td>${c.orders}</td>
          <td><strong>${formatINR(c.spent)}</strong></td>
          <td>${c.last_active}</td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px;">No registered users in PostgreSQL yet.</td></tr>';

    document.getElementById('adminProductsGrid').innerHTML = products.map(p => `
      <article class="prod-admin-card">
        <div class="prod-admin-thumb"><img src="${p.img}" alt="${p.name}" /></div>
        <h4>${p.name}</h4>
        <p>${p.color} &bull; ${p.desc}</p>
        <div class="prod-admin-foot">
          <strong>${formatINR(p.price)}</strong>
          ${p.core ? '<span class="kpi-tag">Core Product</span>' : `<button type="button" class="del-prod-btn" data-del-prod="${p.id}">Remove</button>`}
        </div>
      </article>`).join('');

    renderCharts(orders);
  }

  function renderCharts(orders) {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
    Chart.defaults.color = '#64748B';

    const proTooltip = {
      backgroundColor: '#0F172A',
      titleColor: '#F8FAFC',
      bodyColor: '#E2E8F0',
      borderColor: 'rgba(255,255,255,0.12)',
      borderWidth: 1,
      padding: 11,
      cornerRadius: 10,
      displayColors: true,
      boxPadding: 5
    };

    const liveSum = (liveState.orders || []).reduce((s, o) => s + Number(o.amount || 0), 0);
    const labels7 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
    const rev7 = demoMode ? [2849, 4558, 3998, 2564, 5128, 4563, 7122 + liveSum] : [0, 0, 0, 0, 0, 0, liveSum];
    const ord7 = demoMode ? [1, 2, 2, 1, 2, 2, 3 + (liveState.orders || []).length] : [0, 0, 0, 0, 0, 0, (liveState.orders || []).length];
    const labels30 = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const rev30 = demoMode ? [14245, 19890, 24560, 30782 + liveSum] : [0, 0, 0, liveSum];
    const ord30 = demoMode ? [6, 8, 10, 13 + (liveState.orders || []).length] : [0, 0, 0, (liveState.orders || []).length];

    const ctx1 = document.getElementById('revenueChart').getContext('2d');
    if (revenueChart) revenueChart.destroy();
    const grad = ctx1.createLinearGradient(0, 0, 0, 230);
    grad.addColorStop(0, 'rgba(249, 118, 31, 0.28)');
    grad.addColorStop(1, 'rgba(249, 118, 31, 0.0)');

    revenueChart = new Chart(ctx1, {
      data: {
        labels: currentRange === 7 ? labels7 : labels30,
        datasets: [
          {
            type: 'line',
            label: 'Revenue (₹)',
            data: currentRange === 7 ? rev7 : rev30,
            borderColor: '#F9761F',
            backgroundColor: grad,
            borderWidth: 2.8,
            pointBackgroundColor: '#FFFFFF',
            pointBorderColor: '#F9761F',
            pointBorderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            fill: true,
            tension: 0.42,
            yAxisID: 'y'
          },
          {
            type: 'bar',
            label: 'Orders',
            data: currentRange === 7 ? ord7 : ord30,
            backgroundColor: 'rgba(15, 23, 42, 0.08)',
            hoverBackgroundColor: 'rgba(124, 58, 237, 0.28)',
            borderRadius: 8,
            barThickness: 22,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, proTooltip, {
            callbacks: {
              label: (c) => c.dataset.yAxisID === 'y'
                ? ' Revenue: ₹' + Number(c.parsed.y).toLocaleString('en-IN')
                : ' Orders: ' + c.parsed.y
            }
          })
        },
        scales: {
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: 'rgba(15, 23, 42, 0.05)', tickLength: 0 },
            ticks: { padding: 8, font: { size: 11, weight: '600' }, callback: (v) => v >= 1000 ? '₹' + (v / 1000) + 'k' : '₹' + v }
          },
          y1: { display: false, beginAtZero: true, suggestedMax: currentRange === 7 ? 8 : 25 },
          x: { border: { display: false }, grid: { display: false }, ticks: { font: { size: 11, weight: '600' } } }
        }
      }
    });

    const directCnt = orders.filter(o => o.channel === 'Website Direct').length;
    const amzCnt = orders.filter(o => o.channel === 'Amazon India').length;
    const flpCnt = orders.filter(o => o.channel === 'Flipkart').length;
    const totalCh = directCnt + amzCnt + flpCnt;
    document.getElementById('donutCenterVal').textContent = totalCh;

    const pct = (n) => totalCh ? Math.round((n / totalCh) * 100) + '%' : '0%';
    document.getElementById('channelLegendList').innerHTML = [
      { name: 'Website Direct (10% OFF)', cnt: directCnt, color: '#F9761F' },
      { name: 'Amazon India', cnt: amzCnt, color: '#0F172A' },
      { name: 'Flipkart', cnt: flpCnt, color: '#7C3AED' }
    ].map(item => `
      <div class="ch-leg-row">
        <span class="ch-leg-left"><i class="ch-dot" style="background:${item.color}"></i>${item.name}</span>
        <span class="ch-leg-val">${item.cnt} <small style="color:#64748B;font-weight:600">(${pct(item.cnt)})</small></span>
      </div>`).join('');

    const ctx2 = document.getElementById('channelChart').getContext('2d');
    if (channelChart) channelChart.destroy();
    channelChart = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: ['Website Direct', 'Amazon India', 'Flipkart'],
        datasets: [{ data: [directCnt, amzCnt, flpCnt], backgroundColor: ['#F9761F', '#0F172A', '#7C3AED'], borderWidth: 0, borderRadius: 8, spacing: 4 }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '76%', plugins: { legend: { display: false }, tooltip: proTooltip } }
    });

    const trayUnits = orders.filter(o => /tray/i.test(o.product)).reduce((s, o) => s + Number(o.qty || 1), 0);
    const beigeUnits = orders.filter(o => /beige/i.test(o.product)).reduce((s, o) => s + Number(o.qty || 1), 0);
    const blackUnits = orders.filter(o => /black/i.test(o.product)).reduce((s, o) => s + Number(o.qty || 1), 0);

    const ctx3 = document.getElementById('productChart').getContext('2d');
    if (productChart) productChart.destroy();
    productChart = new Chart(ctx3, {
      type: 'bar',
      data: {
        labels: ['Seat Tray (Black)', 'PU Organizer (Beige)', 'PU Organizer (Black)'],
        datasets: [{ label: 'Units Ordered', data: [trayUnits, beigeUnits, blackUnits], backgroundColor: ['#F9761F', '#7C3AED', '#0F172A'], borderRadius: 999, borderSkipped: false, barThickness: 18 }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: proTooltip },
        scales: {
          x: { beginAtZero: true, border: { display: false }, ticks: { stepSize: 1, font: { size: 11, weight: '600' } }, grid: { color: 'rgba(15, 23, 42, 0.05)' } },
          y: { border: { display: false }, grid: { display: false }, ticks: { font: { size: 11, weight: '700' }, color: '#0F172A' } }
        }
      }
    });
  }

  // Tabs & Navigation
  const TITLES = {
    overview: ['Overview', 'Live Rust + PostgreSQL store summary'],
    products: ['Products', 'Manage & publish products directly in PostgreSQL'],
    orders: ['Orders', 'Track customer orders & shipping status'],
    payments: ['Payments', 'Paid & pending transactions breakdown'],
    customers: ['Customers & Logins', 'Verified PostgreSQL users & buyers'],
    chatbot: ['AI Chatbot Monitor', 'Live PostgreSQL chat logs'],
    offers: ['Offers & Store', 'Active direct & bundle offers'],
    apikeys: ['API Keys', 'Create & manage live PostgreSQL API keys'],
    whatsapp: ['WhatsApp OTP', 'Connect client WhatsApp via Baileys QR for 24x7 OTP login']
  };

  function switchTab(tab) {
    document.querySelectorAll('.sb-item').forEach(b => b.classList.toggle('is-active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('is-active', p.id === 'tab-' + tab));
    if (TITLES[tab]) {
      document.getElementById('pageTitle').textContent = TITLES[tab][0];
      document.getElementById('pageSub').textContent = TITLES[tab][1];
    }
    if (tab === 'whatsapp') fetchWhatsAppStatus();
    closeSidebar();
  }

  document.querySelectorAll('.sb-item').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  document.querySelectorAll('[data-jump-tab]').forEach(el => el.addEventListener('click', () => switchTab(el.dataset.jumpTab)));

  const sidebar = document.getElementById('adminSidebar');
  const backdrop = document.getElementById('sbBackdrop');
  function closeSidebar() { sidebar.classList.remove('is-open'); backdrop.classList.remove('is-open'); }
  document.getElementById('openSidebarBtn').addEventListener('click', () => { sidebar.classList.add('is-open'); backdrop.classList.add('is-open'); });
  backdrop.addEventListener('click', closeSidebar);

  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentRange = Number(btn.dataset.range);
      renderCharts(demoMode ? (liveState.orders || []).concat(STARTER_ORDERS) : (liveState.orders || []));
    });
  });

  document.getElementById('toggleDemoBtn').addEventListener('click', () => {
    demoMode = !demoMode;
    localStorage.setItem(DEMO_KEY, demoMode ? '1' : '0');
    renderAll();
  });

  document.getElementById('orderStatusFilter').addEventListener('change', renderAll);
  document.getElementById('allOrdersBody').addEventListener('change', async (e) => {
    const sel = e.target.closest('.order-status-sel');
    if (!sel || sel.dataset.oid === '0') return;
    await apiFetch('/api/orders/' + sel.dataset.oid, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) });
    fetchLiveDashboard();
  });

  document.getElementById('exportOrdersBtn').addEventListener('click', () => {
    const rows = [['Order ID', 'Date', 'Customer', 'Product', 'Qty', 'Channel', 'Amount', 'Payment', 'Status']];
    const all = demoMode ? (liveState.orders || []).concat(STARTER_ORDERS) : (liveState.orders || []);
    all.forEach(o => rows.push([o.order_code, o.date, o.customer, o.product, o.qty, o.channel, o.amount, o.payment, o.status]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'smiledrive-orders.csv';
    a.click();
  });

  const addModal = document.getElementById('addProdModal');
  const openAddModal = () => { addModal.classList.add('is-open'); addModal.setAttribute('aria-hidden', 'false'); };
  const closeAddModal = () => { addModal.classList.remove('is-open'); addModal.setAttribute('aria-hidden', 'true'); };
  document.getElementById('quickAddProductBtn').addEventListener('click', openAddModal);
  document.getElementById('openAddProdModalBtn').addEventListener('click', openAddModal);
  document.getElementById('closeAddProdModal').addEventListener('click', closeAddModal);
  addModal.addEventListener('click', (e) => { if (e.target === addModal) closeAddModal(); });

  document.getElementById('addProdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await apiFetch('/api/products', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('prodName').value.trim(),
        price: Number(document.getElementById('prodPrice').value) || 1999,
        color: document.getElementById('prodColor').value.trim() || 'Matte Black',
        desc: document.getElementById('prodDesc').value.trim(),
        img: document.getElementById('prodImg').value.trim() || 'assets/p1-studio-hd.png'
      })
    });
    e.target.reset();
    document.getElementById('prodImg').value = 'assets/p1-studio-hd.png';
    closeAddModal();
    switchTab('products');
    fetchLiveDashboard();
  });

  document.getElementById('adminProductsGrid').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-prod]');
    if (!btn) return;
    await apiFetch('/api/products/' + btn.dataset.delProd, { method: 'DELETE' });
    fetchLiveDashboard();
  });

  function renderApiKeys(keys) {
    const tbody = document.getElementById('apiKeysBody');
    if (!tbody) return;
    tbody.innerHTML = keys.length
      ? keys.map(k => `
        <tr>
          <td><strong>${k.name}</strong></td>
          <td><span class="apikey-prefix-chip">${k.key_prefix}</span></td>
          <td>${k.scopes}</td>
          <td><span class="status-pill ${k.status === 'Active' ? 'is-paid' : 'is-revoked'}">${k.status}</span></td>
          <td>${k.last_used}</td>
          <td>${k.created_at}</td>
          <td>
            <div class="apikey-actions">
              <button type="button" class="apikey-act-btn" data-toggle-key="${k.id}" data-next-status="${k.status === 'Active' ? 'Revoked' : 'Active'}">
                ${k.status === 'Active' ? 'Revoke' : 'Activate'}
              </button>
              <button type="button" class="apikey-act-btn is-danger" data-del-key="${k.id}">Delete</button>
            </div>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#64748B;padding:26px;">No API keys created yet. Use the box above to generate your first live API key.</td></tr>';
  }

  const createApiKeyForm = document.getElementById('createApiKeyForm');
  const newApiKeyBox = document.getElementById('newApiKeyBox');
  const newApiKeyValue = document.getElementById('newApiKeyValue');
  const copyNewKeyBtn = document.getElementById('copyNewKeyBtn');
  const dismissNewKeyBtn = document.getElementById('dismissNewKeyBtn');

  if (createApiKeyForm) {
    createApiKeyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameEl = document.getElementById('apiKeyNameInput');
      const scopeEl = document.getElementById('apiKeyScopeSelect');
      const genBtn = document.getElementById('generateApiKeyBtn');
      const name = (nameEl.value || '').trim();
      if (!name) return;
      genBtn.disabled = true;
      genBtn.textContent = 'Generating...';
      try {
        const res = await apiFetch('/api/admin/api-keys', {
          method: 'POST',
          body: JSON.stringify({ name, scopes: scopeEl.value })
        });
        nameEl.value = '';
        if (newApiKeyValue && newApiKeyBox) {
          newApiKeyValue.textContent = res.raw_key;
          newApiKeyBox.hidden = false;
        }
        if (copyNewKeyBtn) copyNewKeyBtn.textContent = 'Copy Key';
        await fetchLiveDashboard();
      } catch (err) {
        alert(err.message || 'Could not create API key');
      } finally {
        genBtn.disabled = false;
        genBtn.textContent = '+ Generate API Key';
      }
    });
  }

  if (copyNewKeyBtn && newApiKeyValue) {
    copyNewKeyBtn.addEventListener('click', async () => {
      const val = newApiKeyValue.textContent || '';
      if (!val) return;
      try { await navigator.clipboard.writeText(val); } catch {
        const ta = document.createElement('textarea');
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      copyNewKeyBtn.textContent = 'Copied! ✓';
      setTimeout(() => { copyNewKeyBtn.textContent = 'Copy Key'; }, 2200);
    });
  }

  if (dismissNewKeyBtn && newApiKeyBox) {
    dismissNewKeyBtn.addEventListener('click', () => { newApiKeyBox.hidden = true; });
  }

  const apiKeysBodyEl = document.getElementById('apiKeysBody');
  if (apiKeysBodyEl) {
    apiKeysBodyEl.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('[data-toggle-key]');
      if (toggleBtn) {
        await apiFetch('/api/admin/api-keys/' + toggleBtn.dataset.toggleKey, {
          method: 'PATCH',
          body: JSON.stringify({ status: toggleBtn.dataset.nextStatus })
        });
        fetchLiveDashboard();
        return;
      }
      const delBtn = e.target.closest('[data-del-key]');
      if (delBtn) {
        if (!confirm('Delete this API key permanently?')) return;
        await apiFetch('/api/admin/api-keys/' + delBtn.dataset.delKey, { method: 'DELETE' });
        fetchLiveDashboard();
      }
    });
  }

  let waPollTimer = null;

  async function fetchWhatsAppStatus() {
    if (!getToken()) return;
    const pill = document.getElementById('waStatusPill');
    const qrImg = document.getElementById('waQrImg');
    const qrPh = document.getElementById('waQrPlaceholder');
    const connBox = document.getElementById('waConnectedBox');
    const connMeta = document.getElementById('waConnectedMeta');
    const statPhone = document.getElementById('waStatPhone');
    const statName = document.getElementById('waStatName');
    const statSent = document.getElementById('waStatSent');
    const navBadge = document.getElementById('navWaBadge');
    if (!pill) return;

    try {
      const data = await apiFetch('/api/admin/whatsapp/status');
      const st = data.status || 'connecting';
      if (statSent) statSent.textContent = String(data.sent_today || 0);

      if (st === 'connected') {
        pill.textContent = 'Connected';
        pill.className = 'status-pill is-paid';
        if (navBadge) navBadge.textContent = 'ON';
        if (qrImg) qrImg.hidden = true;
        if (qrPh) qrPh.hidden = true;
        if (connBox) connBox.hidden = false;
        const phoneStr = data.connected_phone ? '+' + data.connected_phone : 'Linked';
        if (connMeta) connMeta.textContent = phoneStr + (data.connected_name ? ' • ' + data.connected_name : '');
        if (statPhone) statPhone.textContent = phoneStr;
        if (statName) statName.textContent = data.connected_name || 'Active 24x7';
      } else if (st === 'qr' && data.qr_data_url) {
        pill.textContent = 'Scan QR';
        pill.className = 'status-pill is-pending';
        if (navBadge) navBadge.textContent = 'QR';
        if (connBox) connBox.hidden = true;
        if (qrPh) qrPh.hidden = true;
        if (qrImg) {
          qrImg.src = data.qr_data_url;
          qrImg.hidden = false;
        }
        if (statPhone) statPhone.textContent = 'Not Linked';
        if (statName) statName.textContent = 'Scan QR to link';
      } else {
        pill.textContent = 'Connecting...';
        pill.className = 'status-pill is-pending';
        if (navBadge) navBadge.textContent = '...';
        if (connBox) connBox.hidden = true;
        if (qrImg) qrImg.hidden = true;
        if (qrPh) {
          qrPh.textContent = 'Generating fresh WhatsApp QR code...';
          qrPh.hidden = false;
        }
      }
    } catch (err) {
      pill.textContent = 'Offline';
      pill.className = 'status-pill is-revoked';
      if (navBadge) navBadge.textContent = 'OFF';
      if (qrPh) {
        qrPh.textContent = err.message || 'WhatsApp service unreachable';
        qrPh.hidden = false;
      }
    }
  }

  function startWaPolling() {
    if (waPollTimer) clearInterval(waPollTimer);
    fetchWhatsAppStatus();
    waPollTimer = setInterval(() => {
      const waTab = document.getElementById('tab-whatsapp');
      if (waTab && waTab.classList.contains('is-active')) {
        fetchWhatsAppStatus();
      }
    }, 3500);
  }

  const waRefreshQrBtn = document.getElementById('waRefreshQrBtn');
  if (waRefreshQrBtn) {
    waRefreshQrBtn.addEventListener('click', async () => {
      waRefreshQrBtn.disabled = true;
      waRefreshQrBtn.textContent = 'Refreshing...';
      try {
        await apiFetch('/api/admin/whatsapp/reconnect', { method: 'POST' });
        setTimeout(fetchWhatsAppStatus, 1800);
      } catch (err) {
        alert(err.message || 'Could not refresh QR');
      } finally {
        waRefreshQrBtn.disabled = false;
        waRefreshQrBtn.textContent = 'Refresh QR';
      }
    });
  }

  const waLogoutBtn = document.getElementById('waLogoutBtn');
  if (waLogoutBtn) {
    waLogoutBtn.addEventListener('click', async () => {
      if (!confirm('Disconnect the linked client WhatsApp number?')) return;
      waLogoutBtn.disabled = true;
      try {
        await apiFetch('/api/admin/whatsapp/logout', { method: 'POST' });
        setTimeout(fetchWhatsAppStatus, 2000);
      } catch (err) {
        alert(err.message || 'Could not disconnect WhatsApp');
      } finally {
        waLogoutBtn.disabled = false;
      }
    });
  }

  const waTestForm = document.getElementById('waTestForm');
  if (waTestForm) {
    waTestForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('waTestPhoneInput');
      const btn = document.getElementById('waSendTestBtn');
      const stEl = document.getElementById('waTestStatus');
      const phone = (input.value || '').trim();
      if (!phone) return;
      btn.disabled = true;
      btn.textContent = 'Sending...';
      stEl.className = 'wa-test-status';
      stEl.textContent = '';
      try {
        const res = await apiFetch('/api/admin/whatsapp/test', {
          method: 'POST',
          body: JSON.stringify({ phone })
        });
        stEl.textContent = '✓ ' + (res.message || 'Test message sent!');
        fetchWhatsAppStatus();
      } catch (err) {
        stEl.className = 'wa-test-status is-error';
        stEl.textContent = err.message || 'Failed to send test message';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send Test →';
      }
    });
  }

  syncAuthGate();
  setTimeout(startWaPolling, 800);
})();
