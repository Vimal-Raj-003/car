(function () {
  'use strict';

  const DB_KEY = 'smiledrive_admin_db_v1';
  const AUTH_KEY = 'smiledrive_superadmin_auth';
  const ADMIN_ID = 'admin@smiledrive.in';
  const ADMIN_PASS = 'SmileDrive@2026';

  // Super Admin Login Gate
  const loginGate = document.getElementById('adminLoginGate');
  const loginForm = document.getElementById('adminLoginForm');
  const loginErr = document.getElementById('adminLoginErr');
  const loginPassInput = document.getElementById('adminLoginPass');
  const adminEyeBtn = document.getElementById('adminEyeBtn');
  const adminLogoutBtn = document.getElementById('adminLogoutBtn');

  function syncAuthGate() {
    const ok = sessionStorage.getItem(AUTH_KEY) === '1';
    if (loginGate) loginGate.classList.toggle('is-hidden', ok);
  }
  syncAuthGate();

  if (adminEyeBtn && loginPassInput) {
    adminEyeBtn.addEventListener('click', () => {
      loginPassInput.type = loginPassInput.type === 'password' ? 'text' : 'password';
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const idVal = (document.getElementById('adminLoginId').value || '').trim().toLowerCase();
      const pwVal = (loginPassInput.value || '').trim();
      if (idVal === ADMIN_ID && pwVal === ADMIN_PASS) {
        sessionStorage.setItem(AUTH_KEY, '1');
        if (loginErr) loginErr.hidden = true;
        syncAuthGate();
      } else {
        if (loginErr) loginErr.hidden = false;
      }
    });
  }

  if (adminLogoutBtn) {
    adminLogoutBtn.addEventListener('click', () => {
      sessionStorage.removeItem(AUTH_KEY);
      syncAuthGate();
    });
  }

  const DEFAULT_PRODUCTS = [
    {
      id: 'seat-tray',
      name: 'SMILEDRIVE® Foldable Backseat Tray',
      price: 2849,
      color: 'Matte Black',
      desc: '20 KG load-tested ABS desk • 360° phone holder, cup slot & bottle ring',
      img: 'assets/p1-bare-black-cutout.png',
      core: true
    },
    {
      id: 'pu-beige',
      name: 'SMILEDRIVE® PU Leather Organizer',
      price: 1999,
      color: 'Luxury Beige',
      desc: 'Wipe-clean quilted PU leather • Foldable tray & multi-storage pockets',
      img: 'assets/p2-leather-beige-cutout.png',
      core: true
    },
    {
      id: 'pu-black',
      name: 'SMILEDRIVE® PU Leather Organizer',
      price: 1999,
      color: 'Classic Black',
      desc: 'Premium matte-black PU leather • Universal 2-rod headrest straps',
      img: 'assets/p2-leather-black-cutout.png',
      core: true
    }
  ];

  const STARTER_ORDERS = [
    { id: 'SD-1048', date: 'Today, 2:15 PM', customer: 'Karthik Rajan', email: 'karthik.r@gmail.com', car: 'Hyundai Creta', product: 'Foldable Backseat Tray', qty: 2, channel: 'Website Direct', amount: 4558, payment: 'Paid', method: 'UPI (Razorpay)', status: 'Processing' },
    { id: 'SD-1047', date: 'Today, 11:40 AM', customer: 'Priya Menon', email: 'priya.menon@outlook.com', car: 'Toyota Innova Hycross', product: 'Foldable Backseat Tray', qty: 1, channel: 'Website Direct', amount: 2564, payment: 'Paid', method: 'Card (Razorpay)', status: 'Shipped' },
    { id: 'SD-1046', date: 'Yesterday', customer: 'Arjun Nair', email: 'arjun.nair@gmail.com', car: 'Tata Nexon', product: 'PU Leather Organizer (Beige)', qty: 1, channel: 'Amazon India', amount: 1999, payment: 'Paid', method: 'Amazon Pay', status: 'Delivered' },
    { id: 'SD-1045', date: 'Yesterday', customer: 'Divya Sharma', email: 'divya.s@gmail.com', car: 'Maruti Swift', product: 'Foldable Backseat Tray', qty: 1, channel: 'Website Direct', amount: 2564, payment: 'Paid', method: 'UPI (Razorpay)', status: 'Delivered' },
    { id: 'SD-1044', date: '2 days ago', customer: 'Suresh Kumar', email: 'suresh.k@yahoo.com', car: 'Mahindra XUV700', product: 'PU Leather Organizer (Black)', qty: 2, channel: 'Flipkart', amount: 3998, payment: 'Pending', method: 'COD', status: 'Shipped' },
    { id: 'SD-1043', date: '3 days ago', customer: 'Meera Iyer', email: 'meera.iyer@gmail.com', car: 'Kia Seltos', product: 'Foldable Backseat Tray', qty: 1, channel: 'Amazon India', amount: 2849, payment: 'Paid', method: 'Card', status: 'Delivered' }
  ];

  const STARTER_CUSTOMERS = [
    { name: 'Karthik Rajan', email: 'karthik.r@gmail.com', car: 'Hyundai Creta', loggedIn: true, orders: 2, spent: 4558, lastActive: '15 mins ago' },
    { name: 'Priya Menon', email: 'priya.menon@outlook.com', car: 'Toyota Innova Hycross', loggedIn: true, orders: 1, spent: 2564, lastActive: '2 hrs ago' },
    { name: 'Ranjith V.', email: 'ranjith@vimsenterprise.com', car: 'Tata Safari', loggedIn: true, orders: 0, spent: 0, lastActive: 'Just now' },
    { name: 'Arjun Nair', email: 'arjun.nair@gmail.com', car: 'Tata Nexon', loggedIn: false, orders: 1, spent: 1999, lastActive: 'Yesterday' },
    { name: 'Divya Sharma', email: 'divya.s@gmail.com', car: 'Maruti Swift', loggedIn: true, orders: 1, spent: 2564, lastActive: 'Yesterday' }
  ];

  const STARTER_CHATS = [
    { time: 'Just now', topic: 'Fitment', q: 'Will this fit Hyundai Creta 2024?', a: 'Confirmed universal 2-rod headrest fitment + 30-sec tool-free setup.' },
    { time: '18 mins ago', topic: 'Offers', q: 'What offers are available today?', a: 'Shared 10% OFF Direct Orders & Buy 2 at 20% OFF deals.' },
    { time: '1 hr ago', topic: 'Load Test', q: 'Can it hold a 15-inch laptop without shaking?', a: 'Explained 20 KG dual-weight load test & 3D FEA stress verification.' },
    { time: '3 hrs ago', topic: 'Products', q: 'Compare Seat Tray vs PU Organizer', a: 'Compared ₹2,849 Foldable Tray vs ₹1,999 PU Leather Organizer.' }
  ];

  function loadDB() {
    let db = {};
    try { db = JSON.parse(localStorage.getItem(DB_KEY) || '{}'); } catch { db = {}; }
    if (typeof db.demoMode !== 'boolean') db.demoMode = true;
    if (!Array.isArray(db.customProducts)) db.customProducts = [];
    if (!Array.isArray(db.liveOrders)) db.liveOrders = [];
    if (!Array.isArray(db.liveLogins)) db.liveLogins = [];
    if (!Array.isArray(db.liveChats)) db.liveChats = [];
    if (typeof db.liveVisitors !== 'number') db.liveVisitors = 0;
    return db;
  }

  function saveDB(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch {}
  }

  let db = loadDB();
  let currentRange = 7;
  let revenueChart, channelChart, productChart;

  function getProducts() {
    return DEFAULT_PRODUCTS.concat(db.customProducts);
  }

  function getOrders() {
    return db.demoMode ? db.liveOrders.concat(STARTER_ORDERS) : db.liveOrders.slice();
  }

  function getCustomers() {
    const map = new Map();
    const base = db.demoMode ? STARTER_CUSTOMERS : [];
    base.forEach(c => map.set(c.email, Object.assign({}, c)));
    db.liveLogins.forEach(l => {
      const existing = map.get(l.email);
      if (existing) {
        existing.loggedIn = true;
        existing.lastActive = l.time || 'Just now';
      } else {
        map.set(l.email, {
          name: l.email.split('@')[0],
          email: l.email,
          car: l.car || 'Not checked yet',
          loggedIn: true,
          orders: 0,
          spent: 0,
          lastActive: l.time || 'Just now'
        });
      }
    });
    return Array.from(map.values());
  }

  function getChats() {
    return db.demoMode ? db.liveChats.concat(STARTER_CHATS) : db.liveChats.slice();
  }

  function formatINR(num) {
    return '₹' + Number(num || 0).toLocaleString('en-IN');
  }

  function renderAll() {
    const products = getProducts();
    const orders = getOrders();
    const customers = getCustomers();
    const chats = getChats();
    const visitors = (db.demoMode ? 184 : 0) + db.liveVisitors;

    const paidOrders = orders.filter(o => o.payment === 'Paid');
    const pendingOrders = orders.filter(o => o.payment !== 'Paid');
    const totalRevenue = paidOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
    const pendingRevenue = pendingOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
    const directRevenue = paidOrders.filter(o => o.channel === 'Website Direct').reduce((s, o) => s + Number(o.amount || 0), 0);
    const loggedInCount = customers.filter(c => c.loggedIn).length;

    // Sidebar badges & Demo toggle
    document.getElementById('navProdCount').textContent = products.length;
    document.getElementById('navOrderCount').textContent = orders.length;
    document.getElementById('navChatCount').textContent = chats.length;
    document.getElementById('demoModeLabel').textContent = db.demoMode ? 'Starter Data: ON' : 'Live Data Only';

    // Overview KPIs
    document.getElementById('kpiRevenue').textContent = formatINR(totalRevenue);
    document.getElementById('kpiRevenueTag').textContent = paidOrders.length + ' paid orders';
    document.getElementById('kpiOrders').textContent = orders.length;
    document.getElementById('kpiPaidTag').textContent = paidOrders.length + ' Paid • ' + pendingOrders.length + ' Pending';
    document.getElementById('kpiVisitors').textContent = visitors;
    document.getElementById('kpiLoginsTag').textContent = loggedInCount + ' Logged In';
    document.getElementById('kpiProducts').textContent = products.length;
    document.getElementById('kpiChats').textContent = chats.length;

    // Payments KPIs
    document.getElementById('payTotalPaid').textContent = formatINR(totalRevenue);
    document.getElementById('payPaidCount').textContent = paidOrders.length + ' paid transactions';
    document.getElementById('payTotalPending').textContent = formatINR(pendingRevenue);
    document.getElementById('payPendingCount').textContent = pendingOrders.length + ' pending / COD';
    document.getElementById('payDirectTotal').textContent = formatINR(directRevenue);

    // Customers KPIs
    document.getElementById('custVisitors').textContent = visitors;
    document.getElementById('custLogins').textContent = loggedInCount;
    document.getElementById('custBuyers').textContent = customers.filter(c => c.orders > 0).length;

    // Recent Orders (Overview)
    const recentBody = document.getElementById('recentOrdersBody');
    recentBody.innerHTML = orders.length
      ? orders.slice(0, 5).map(o => `
        <tr>
          <td><strong>${o.id}</strong></td>
          <td>${o.customer}</td>
          <td>${o.product}</td>
          <td><strong>${formatINR(o.amount)}</strong></td>
          <td><span class="status-pill ${o.payment === 'Paid' ? 'is-paid' : 'is-pending'}">${o.payment}</span></td>
          <td><span class="status-pill is-${o.status.toLowerCase()}">${o.status}</span></td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px;">No orders yet. Orders placed on the store will appear here live.</td></tr>';

    // All Orders Table
    const filterVal = document.getElementById('orderStatusFilter').value;
    const filteredOrders = filterVal === 'all' ? orders : orders.filter(o => o.status === filterVal);
    document.getElementById('allOrdersBody').innerHTML = filteredOrders.length
      ? filteredOrders.map(o => `
        <tr>
          <td><strong>${o.id}</strong></td>
          <td>${o.date}</td>
          <td><strong>${o.customer}</strong><br><small style="color:#64748B">${o.car || ''}</small></td>
          <td>${o.product}</td>
          <td>${o.qty}</td>
          <td>${o.channel}</td>
          <td><strong>${formatINR(o.amount)}</strong></td>
          <td>
            <select class="admin-select order-status-sel" data-oid="${o.id}">
              <option ${o.status === 'Processing' ? 'selected' : ''}>Processing</option>
              <option ${o.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
              <option ${o.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
            </select>
          </td>
        </tr>`).join('')
      : '<tr><td colspan="8" style="text-align:center;color:#64748B;padding:24px;">No matching orders.</td></tr>';

    // Payments Table
    document.getElementById('paymentsBody').innerHTML = orders.length
      ? orders.map((o, idx) => `
        <tr>
          <td><code>TXN-${9021 + idx}</code></td>
          <td><strong>${o.id}</strong></td>
          <td>${o.customer}</td>
          <td>${o.method || 'UPI'}</td>
          <td><strong>${formatINR(o.amount)}</strong></td>
          <td><span class="status-pill ${o.payment === 'Paid' ? 'is-paid' : 'is-pending'}">${o.payment}</span></td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px;">No payment records yet.</td></tr>';

    // Customers Table
    document.getElementById('customersBody').innerHTML = customers.length
      ? customers.map(c => `
        <tr>
          <td><strong>${c.name}</strong><br><small style="color:#64748B">${c.email}</small></td>
          <td>${c.car}</td>
          <td><span class="status-pill ${c.loggedIn ? 'is-paid' : 'is-pending'}">${c.loggedIn ? 'Yes' : 'Guest'}</span></td>
          <td>${c.orders}</td>
          <td><strong>${formatINR(c.spent)}</strong></td>
          <td>${c.lastActive}</td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748B;padding:24px;">No customer logins yet.</td></tr>';

    // Products Grid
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

    // Chatbot Logs
    document.getElementById('botTotalChats').textContent = chats.length;
    document.getElementById('botFitmentQs').textContent = chats.filter(c => /fit|car|creta|swift|nexon/i.test(c.q + c.topic)).length;
    document.getElementById('botOfferQs').textContent = chats.filter(c => /offer|10%|20%|discount/i.test(c.q + c.topic)).length;
    document.getElementById('chatLogsList').innerHTML = chats.length
      ? chats.map(c => `
        <div class="chat-log-item">
          <div class="chat-log-top"><span>${c.topic || 'General'}</span><span>${c.time}</span></div>
          <div class="chat-log-q">Customer: "${c.q}"</div>
          <div class="chat-log-a">Buddy: ${c.a}</div>
        </div>`).join('')
      : '<p style="color:#64748B;font-size:0.84rem;padding:18px;text-align:center;">No chat logs yet. Ask the 3D Buddy on your store to see live logs here!</p>';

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

    // 1. Executive Mixed Area + Order Volume Chart
    const labels7 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
    const rev7 = db.demoMode ? [2849, 4558, 3998, 2564, 5128, 4563, 7122] : [0, 0, 0, 0, 0, 0, orders.reduce((s, o) => s + Number(o.amount || 0), 0)];
    const ord7 = db.demoMode ? [1, 2, 2, 1, 2, 2, 3] : [0, 0, 0, 0, 0, 0, orders.length];
    const labels30 = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const rev30 = db.demoMode ? [14245, 19890, 24560, 30782] : [0, 0, 0, orders.reduce((s, o) => s + Number(o.amount || 0), 0)];
    const ord30 = db.demoMode ? [6, 8, 10, 13] : [0, 0, 0, orders.length];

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
            ticks: {
              padding: 8,
              font: { size: 11, weight: '600' },
              callback: (v) => v >= 1000 ? '₹' + (v / 1000) + 'k' : '₹' + v
            }
          },
          y1: {
            display: false,
            beginAtZero: true,
            suggestedMax: currentRange === 7 ? 8 : 25
          },
          x: {
            border: { display: false },
            grid: { display: false },
            ticks: { font: { size: 11, weight: '600' } }
          }
        }
      }
    });

    // 2. Executive Thin-Ring Sales Channels Donut + Percentage Breakdown
    const directCnt = orders.filter(o => o.channel === 'Website Direct').length || (db.demoMode ? 3 : 0);
    const amzCnt = orders.filter(o => o.channel === 'Amazon India').length || (db.demoMode ? 2 : 0);
    const flpCnt = orders.filter(o => o.channel === 'Flipkart').length || (db.demoMode ? 1 : 0);
    const totalCh = directCnt + amzCnt + flpCnt;

    const centerEl = document.getElementById('donutCenterVal');
    if (centerEl) centerEl.textContent = totalCh;

    const legendEl = document.getElementById('channelLegendList');
    if (legendEl) {
      const pct = (n) => totalCh ? Math.round((n / totalCh) * 100) + '%' : '0%';
      legendEl.innerHTML = [
        { name: 'Website Direct (10% OFF)', cnt: directCnt, color: '#F9761F' },
        { name: 'Amazon India', cnt: amzCnt, color: '#0F172A' },
        { name: 'Flipkart', cnt: flpCnt, color: '#7C3AED' }
      ].map(item => `
        <div class="ch-leg-row">
          <span class="ch-leg-left"><i class="ch-dot" style="background:${item.color}"></i>${item.name}</span>
          <span class="ch-leg-val">${item.cnt} <small style="color:#64748B;font-weight:600">(${pct(item.cnt)})</small></span>
        </div>`).join('');
    }

    const ctx2 = document.getElementById('channelChart').getContext('2d');
    if (channelChart) channelChart.destroy();
    channelChart = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: ['Website Direct', 'Amazon India', 'Flipkart'],
        datasets: [{
          data: [directCnt, amzCnt, flpCnt],
          backgroundColor: ['#F9761F', '#0F172A', '#7C3AED'],
          borderWidth: 0,
          borderRadius: 8,
          spacing: 4,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '76%',
        plugins: {
          legend: { display: false },
          tooltip: proTooltip
        }
      }
    });

    // 3. Executive Horizontal Rounded Product Performance Chart
    const trayUnits = orders.filter(o => /tray/i.test(o.product)).reduce((s, o) => s + Number(o.qty || 1), 0);
    const beigeUnits = orders.filter(o => /beige/i.test(o.product)).reduce((s, o) => s + Number(o.qty || 1), 0);
    const blackUnits = orders.filter(o => /black/i.test(o.product)).reduce((s, o) => s + Number(o.qty || 1), 0);

    const ctx3 = document.getElementById('productChart').getContext('2d');
    if (productChart) productChart.destroy();
    productChart = new Chart(ctx3, {
      type: 'bar',
      data: {
        labels: ['Seat Tray (Black)', 'PU Organizer (Beige)', 'PU Organizer (Black)'],
        datasets: [{
          label: 'Units Ordered',
          data: [trayUnits, beigeUnits, blackUnits],
          backgroundColor: ['#F9761F', '#7C3AED', '#0F172A'],
          borderRadius: 999,
          borderSkipped: false,
          barThickness: 18
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: proTooltip
        },
        scales: {
          x: {
            beginAtZero: true,
            border: { display: false },
            ticks: { stepSize: 1, font: { size: 11, weight: '600' } },
            grid: { color: 'rgba(15, 23, 42, 0.05)' }
          },
          y: {
            border: { display: false },
            grid: { display: false },
            ticks: { font: { size: 11, weight: '700' }, color: '#0F172A' }
          }
        }
      }
    });
  }

  // Navigation Tabs
  const TITLES = {
    overview: ['Overview', 'Live SMILEDRIVE® store summary'],
    products: ['Products', 'Manage & publish products to your live website'],
    orders: ['Orders', 'Track customer orders & shipping status'],
    payments: ['Payments', 'Paid & pending transactions breakdown'],
    customers: ['Customers & Logins', 'Visitors, logged-in users & repeat buyers'],
    chatbot: ['3D Chatbot Monitor', 'Live SMILEDRIVE® Buddy multi-color AI activity'],
    offers: ['Offers & Store', 'Active direct & bundle offers']
  };

  function switchTab(tab) {
    document.querySelectorAll('.sb-item').forEach(b => b.classList.toggle('is-active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('is-active', p.id === 'tab-' + tab));
    if (TITLES[tab]) {
      document.getElementById('pageTitle').textContent = TITLES[tab][0];
      document.getElementById('pageSub').textContent = TITLES[tab][1];
    }
    closeSidebar();
  }

  document.querySelectorAll('.sb-item').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-jump-tab]').forEach(el => {
    el.addEventListener('click', () => switchTab(el.dataset.jumpTab));
  });

  // Mobile Sidebar
  const sidebar = document.getElementById('adminSidebar');
  const backdrop = document.getElementById('sbBackdrop');
  function closeSidebar() { sidebar.classList.remove('is-open'); backdrop.classList.remove('is-open'); }
  document.getElementById('openSidebarBtn').addEventListener('click', () => {
    sidebar.classList.add('is-open');
    backdrop.classList.add('is-open');
  });
  backdrop.addEventListener('click', closeSidebar);

  // Range Toggle
  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentRange = Number(btn.dataset.range);
      renderCharts(getOrders());
    });
  });

  // Starter Demo Data Toggle
  document.getElementById('toggleDemoBtn').addEventListener('click', () => {
    db.demoMode = !db.demoMode;
    saveDB(db);
    renderAll();
  });

  // Order Filter & Status Update
  document.getElementById('orderStatusFilter').addEventListener('change', renderAll);
  document.getElementById('allOrdersBody').addEventListener('change', (e) => {
    const sel = e.target.closest('.order-status-sel');
    if (!sel) return;
    const oid = sel.dataset.oid;
    const target = db.liveOrders.find(o => o.id === oid) || STARTER_ORDERS.find(o => o.id === oid);
    if (target) target.status = sel.value;
    saveDB(db);
    renderAll();
  });

  // CSV Export
  document.getElementById('exportOrdersBtn').addEventListener('click', () => {
    const rows = [['Order ID', 'Date', 'Customer', 'Product', 'Qty', 'Channel', 'Amount', 'Payment', 'Status']];
    getOrders().forEach(o => rows.push([o.id, o.date, o.customer, o.product, o.qty, o.channel, o.amount, o.payment, o.status]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'smiledrive-orders.csv';
    a.click();
  });

  // Add Product Modal
  const addModal = document.getElementById('addProdModal');
  function openAddModal() { addModal.classList.add('is-open'); addModal.setAttribute('aria-hidden', 'false'); }
  function closeAddModal() { addModal.classList.remove('is-open'); addModal.setAttribute('aria-hidden', 'true'); }
  document.getElementById('quickAddProductBtn').addEventListener('click', openAddModal);
  document.getElementById('openAddProdModalBtn').addEventListener('click', openAddModal);
  document.getElementById('closeAddProdModal').addEventListener('click', closeAddModal);
  addModal.addEventListener('click', (e) => { if (e.target === addModal) closeAddModal(); });

  document.getElementById('addProdForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const prod = {
      id: 'custom-' + Date.now(),
      name: document.getElementById('prodName').value.trim(),
      price: Number(document.getElementById('prodPrice').value) || 1999,
      color: document.getElementById('prodColor').value.trim() || 'Matte Black',
      desc: document.getElementById('prodDesc').value.trim(),
      img: document.getElementById('prodImg').value.trim() || 'assets/p1-studio-hd.png',
      core: false
    };
    db.customProducts.push(prod);
    saveDB(db);
    e.target.reset();
    document.getElementById('prodImg').value = 'assets/p1-studio-hd.png';
    closeAddModal();
    switchTab('products');
    renderAll();
  });

  // Remove Custom Product
  document.getElementById('adminProductsGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del-prod]');
    if (!btn) return;
    db.customProducts = db.customProducts.filter(p => p.id !== btn.dataset.delProd);
    saveDB(db);
    renderAll();
  });

  // Clear Live Chat Logs
  document.getElementById('clearChatsBtn').addEventListener('click', () => {
    db.liveChats = [];
    saveDB(db);
    renderAll();
  });

  // Auto-refresh when store updates localStorage in another tab
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) {
      db = loadDB();
      renderAll();
    }
  });

  renderAll();
})();
