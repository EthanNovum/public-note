(function () {
  'use strict';

  function fatal(message) {
    const root = document.getElementById('app') || document.body;
    root.innerHTML = '<div class="fatal"><h1>页面加载失败</h1><p class="fatal-message"></p><p class="fatal-hint">请刷新页面；如果仍然失败，把这条信息告诉老师。</p></div>';
    root.querySelector('.fatal-message').textContent = message;
    console.error(message);
  }

  const config = window.FORM_CONFIG;
  if (!config) { fatal('缺少表单配置（FORM_CONFIG）。'); return; }

  if (!window.SUPABASE_CONFIG || !window.SUPABASE_CONFIG.url || !window.SUPABASE_CONFIG.anonKey) {
    fatal('缺少 Supabase 配置（shared/supabase-config.js）。');
    return;
  }

  if (!window.supabase) {
    fatal('supabase-js 加载失败。请检查网络，或确认 CDN 地址是 dist/umd/supabase.js。');
    return;
  }

  if (!Array.isArray(config.fields) || !config.fields.length) {
    fatal('表单配置缺少 fields。');
    return;
  }

  const keys = new Set();
  for (const field of config.fields) {
    if (!field.key || keys.has(field.key)) {
      fatal('表单配置里的字段 key 缺失或重复：' + String(field.key));
      return;
    }
    keys.add(field.key);
  }

  const nameField = config.fields.find(function (f) {
    return f.key === (config.studentNameField || 'student_name');
  });
  if (!nameField) {
    fatal('表单配置缺少姓名字段：' + (config.studentNameField || 'student_name'));
    return;
  }

  let db;
  try {
    db = window.supabase.createClient(window.SUPABASE_CONFIG.url, window.SUPABASE_CONFIG.anonKey);
  } catch (err) {
    fatal('Supabase 初始化失败：' + err.message);
    return;
  }

  const appEl = document.getElementById('app');
  appEl.innerHTML = [
    '<div id="page-submit" class="page">',
    '  <header>',
    '    <h1 id="submit-title"></h1>',
    '    <p id="submit-subtitle"></p>',
    '  </header>',
    '  <main>',
    '    <div class="intro" id="submit-intro-wrap">',
    '      <p id="submit-intro"></p>',
    '    </div>',
    '    <form id="story-form" novalidate></form>',
    '  </main>',
    '</div>',
    '<div id="page-display" class="page">',
    '  <header>',
    '    <div class="header-left">',
    '      <h1 id="display-title"></h1>',
    '      <p id="display-subtitle"></p>',
    '    </div>',
    '    <span class="count-badge" id="count-badge">0 条</span>',
    '  </header>',
    '  <div class="wall" id="wall">',
    '    <div class="empty" id="empty-state">',
    '      <span class="emoji">💬</span>',
    '      <p id="empty-text">等待同学们提交…</p>',
    '    </div>',
    '  </div>',
    '  <div class="modal-overlay" id="modal">',
    '    <div class="modal-card" id="modal-card"></div>',
    '  </div>',
    '  <div class="status-bar">',
    '    <span class="dot" id="status-dot"></span>',
    '    <span id="status-text">连接中…</span>',
    '  </div>',
    '</div>',
    '<div id="page-admin" class="page">',
    '  <div class="login-box" id="login-box">',
    '    <h1>🔐 管理页访问</h1>',
    '    <input type="password" id="pwd-input" placeholder="请输入管理密码" autocomplete="off">',
    '    <div class="err" id="error-msg" style="display:none;"></div>',
    '    <button class="login-btn" id="login-btn">进入</button>',
    '  </div>',
    '  <div class="admin-panel" id="admin-panel">',
    '    <h1>⚙️ 管理面板</h1>',
    '    <p class="meta">共 <span class="count" id="total-count">0</span> 条记录</p>',
    '    <div class="btn-group">',
    '      <button class="btn btn-export" id="export-btn">📥 导出 Markdown</button>',
    '      <button class="btn btn-clear" id="clear-btn">🗑️ 清空所有数据</button>',
    '    </div>',
    '    <div class="preview" id="preview-box" style="display:none;">',
    '      <h3>预览（已复制到剪贴板）</h3>',
    '      <pre id="preview-text"></pre>',
    '    </div>',
    '  </div>',
    '</div>',
    '<div class="toast" id="toast"></div>'
  ].join('\n');

  document.title = config.title || document.title;

  document.getElementById('submit-title').textContent = config.title || '表单';
  document.getElementById('submit-subtitle').textContent = config.subtitle || '';
  document.getElementById('submit-intro').textContent = config.intro || '';
  if (!config.intro) {
    document.getElementById('submit-intro-wrap').style.display = 'none';
  }

  document.getElementById('display-title').textContent = config.displayTitle || config.title || '';
  document.getElementById('display-subtitle').textContent = config.displaySubtitle || '';
  document.getElementById('empty-text').textContent = config.emptyText || '等待同学们提交…';

  const pwdInput = document.getElementById('pwd-input');
  pwdInput.maxLength = Math.max(4, String(config.adminPassword || '').length || 4);

  const form = document.getElementById('story-form');
  const fieldInputs = {};

  config.fields.forEach(function (field) {
    const id = 'field-' + field.key;
    const wrap = document.createElement('div');
    wrap.className = 'field';

    const label = document.createElement('label');
    label.htmlFor = id;
    label.appendChild(document.createTextNode(field.label));
    if (field.required) {
      const req = document.createElement('span');
      req.className = 'req';
      req.textContent = '*';
      label.appendChild(req);
    } else {
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = '（选填）';
      label.appendChild(hint);
    }
    wrap.appendChild(label);

    let input;
    if (field.type === 'textarea') {
      input = document.createElement('textarea');
      input.rows = field.rows || 3;
    } else if (field.type === 'select') {
      input = document.createElement('select');
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = field.placeholder || '请选择…';
      input.appendChild(placeholder);
      (field.options || []).forEach(function (opt) {
        const option = document.createElement('option');
        option.value = typeof opt === 'string' ? opt : opt.value;
        option.textContent = typeof opt === 'string' ? opt : (opt.label || opt.value);
        input.appendChild(option);
      });
    } else {
      input = document.createElement('input');
      input.type = 'text';
      if (field.autocomplete) input.autocomplete = field.autocomplete;
    }

    input.id = id;
    input.name = field.key;
    if (field.placeholder) input.placeholder = field.placeholder;
    if (field.maxLength) input.maxLength = field.maxLength;
    if (field.required) input.required = true;
    input.addEventListener('input', function () {
      input.classList.remove('invalid');
    });

    fieldInputs[field.key] = input;
    wrap.appendChild(input);

    if (field.hint) {
      const fieldHint = document.createElement('div');
      fieldHint.className = 'field-hint';
      fieldHint.textContent = field.hint;
      wrap.appendChild(fieldHint);
    }

    form.appendChild(wrap);
  });

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'submit';
  submitBtn.id = 'submit-btn';
  submitBtn.textContent = config.submitText || '提 交';
  form.appendChild(submitBtn);

  const toast = document.getElementById('toast');
  let toastTimer;

  function showToast(msg, type) {
    toast.textContent = msg;
    toast.className = 'toast show ' + type;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('show');
    }, 3000);
  }

  function validate() {
    let ok = true;
    let firstInvalid = null;
    config.fields.forEach(function (field) {
      const input = fieldInputs[field.key];
      const value = input.value.trim();
      const invalid = (field.required && !value) || (field.maxLength && value.length > field.maxLength);
      input.classList.toggle('invalid', !!invalid);
      if (invalid) {
        ok = false;
        if (!firstInvalid) firstInvalid = input;
      }
    });
    if (firstInvalid) firstInvalid.focus();
    return ok;
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!validate()) {
      showToast('请填写所有必填项', 'error');
      return;
    }

    submitBtn.disabled = true;
    const originalText = submitBtn.textContent;
    submitBtn.textContent = '提交中…';

    const values = {};
    config.fields.forEach(function (field) {
      values[field.key] = fieldInputs[field.key].value.trim();
    });
    const studentName = values[nameField.key];
    delete values[nameField.key];

    try {
      const result = await db.from('form_submissions').insert([{
        form_id: config.id,
        student_name: studentName,
        answers: values
      }]);
      if (result.error) throw result.error;

      showToast(config.successMessage || '✅ 已提交', 'success');
      form.reset();
      fieldInputs[nameField.key].value = studentName;
    } catch (err) {
      console.error(err);
      showToast('❌ 提交失败，请重试或告诉老师', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  });

  let knownIds = new Set();
  let pollingStarted = false;
  let hiddenCardIds = new Set();

  function formatTime(ts) {
    const date = new Date(ts);
    if (isNaN(date.getTime())) return '';
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
  }

  function fillCard(container, row) {
    const name = document.createElement('div');
    name.className = 'card-name';
    name.textContent = '👤 ' + (row.student_name || '未填写姓名');
    container.appendChild(name);

    config.fields.forEach(function (field) {
      if (field.key === nameField.key || !field.card) return;
      const value = row.answers && row.answers[field.key] ? String(row.answers[field.key]) : '';
      if (!value) return;

      const el = document.createElement('div');
      el.className = field.cardTitle ? 'card-idea' : 'card-row';

      if (field.cardLabel && !field.cardTitle) {
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = field.cardLabel;
        el.appendChild(label);
      }

      const text = document.createElement('span');
      text.textContent = value;
      el.appendChild(text);
      container.appendChild(el);
    });

    const time = document.createElement('div');
    time.className = 'card-time';
    time.textContent = formatTime(row.created_at);
    container.appendChild(time);
  }

  function createCard(row) {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.id = row.id;
    fillCard(card, row);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'card-toggle';
    toggle.setAttribute('aria-label', '隐藏这张便签');
    toggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setCardHidden(card, row.id, !card.classList.contains('card--hidden'));
    });
    card.appendChild(toggle);

    const hiddenLabel = document.createElement('div');
    hiddenLabel.className = 'card-hidden-label';
    hiddenLabel.textContent = '🙈 已隐藏';
    card.appendChild(hiddenLabel);

    card.addEventListener('click', function () {
      if (card.classList.contains('card--hidden')) return;
      openModal(card, row);
    });
    return card;
  }

  function openModal(cardEl, row) {
    const modal = document.getElementById('modal');
    const modalCard = document.getElementById('modal-card');
    modalCard.innerHTML = '';
    modalCard.style.background = getComputedStyle(cardEl).backgroundColor;
    fillCard(modalCard, row);
    modal.classList.add('open');
  }

  function closeModal() {
    document.getElementById('modal').classList.remove('open');
  }

  document.getElementById('modal').addEventListener('click', function (event) {
    if (event.target === this) closeModal();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeModal();
  });

  function setStatus(online) {
    document.getElementById('status-dot').className = 'dot' + (online ? '' : ' offline');
    document.getElementById('status-text').textContent = online ? '实时更新中' : '连接失败，重试中…';
  }

  function updateEmptyState() {
    const empty = document.getElementById('empty-state');
    const count = document.querySelectorAll('#wall .card').length;
    if (empty) empty.style.display = count ? 'none' : '';
    document.getElementById('count-badge').textContent = count + ' 条';
  }

  function setCardHidden(card, id, hidden) {
    const wasHidden = card.classList.contains('card--hidden');

    // 隐藏前记录当前尺寸，隐藏后保持不变；显示时再恢复自适应
    if (hidden && !wasHidden && card.isConnected) {
      card.style.width = card.offsetWidth + 'px';
      card.style.height = card.offsetHeight + 'px';
    }

    card.classList.toggle('card--hidden', hidden);
    if (hidden) hiddenCardIds.add(id);
    else hiddenCardIds.delete(id);

    if (!hidden) {
      card.style.width = '';
      card.style.height = '';
    }

    const toggle = card.querySelector('.card-toggle');
    if (toggle) {
      toggle.textContent = hidden ? '👁️' : '🙈';
      toggle.title = hidden ? '显示这张便签' : '隐藏这张便签';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.setAttribute('aria-pressed', String(hidden));
    }
  }

  function renderRows(rows) {
    const wall = document.getElementById('wall');
    const currentIds = new Set(rows.map(function (row) { return row.id; }));

    wall.querySelectorAll('.card').forEach(function (card) {
      if (!currentIds.has(card.dataset.id)) {
        hiddenCardIds.delete(card.dataset.id);
        card.remove();
      }
    });

    rows.forEach(function (row) {
      if (!knownIds.has(row.id)) {
        knownIds.add(row.id);
        const card = createCard(row);
        wall.appendChild(card);
        setCardHidden(card, row.id, hiddenCardIds.has(row.id));
      }
    });

    Array.from(knownIds).forEach(function (id) {
      if (!currentIds.has(id)) knownIds.delete(id);
    });

    updateEmptyState();
  }

  async function poll() {
    try {
      const result = await db
        .from('form_submissions')
        .select('*')
        .eq('form_id', config.id)
        .order('created_at', { ascending: true });

      if (result.error) throw result.error;
      setStatus(true);
      renderRows(result.data || []);
    } catch (err) {
      console.error(err);
      setStatus(false);
    }
  }

  function startPolling() {
    if (pollingStarted) return;
    pollingStarted = true;
    poll();
    setInterval(poll, config.pollMs || 3000);
  }

  let adminData = [];

  async function loadAdminData() {
    const result = await db
      .from('form_submissions')
      .select('*')
      .eq('form_id', config.id)
      .order('created_at', { ascending: true });

    if (!result.error) {
      adminData = result.data || [];
      document.getElementById('total-count').textContent = adminData.length;
    }
  }

  function buildMarkdown(rows) {
    const now = new Date();
    const dateStr = now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');

    let md = '# ' + (config.export && config.export.title ? config.export.title : config.title) +
      ' — ' + dateStr + '\n\n';
    md += '> 共 ' + rows.length + ' 条\n\n---\n\n';

    rows.forEach(function (row, index) {
      md += '## ' + (index + 1) + '. ' + (row.student_name || '未填写姓名') + '\n\n';
      config.fields.forEach(function (field) {
        if (field.key === nameField.key || field.export === false) return;
        const value = row.answers && row.answers[field.key] ? String(row.answers[field.key]) : '';
        md += '- **' + (field.exportLabel || field.label) + '**：' + (value || '未填写') + '\n';
      });
      md += '- **提交时间**：' + formatTime(row.created_at) + '\n\n';
    });

    md += '---\n\n导出时间：' + now.toLocaleString('zh-CN') + '\n';
    return md;
  }

  async function exportMarkdown() {
    const result = await db
      .from('form_submissions')
      .select('*')
      .eq('form_id', config.id)
      .order('created_at', { ascending: true });

    if (result.error) {
      showToast('❌ 读取数据失败', 'error');
      return;
    }

    adminData = result.data || [];
    document.getElementById('total-count').textContent = adminData.length;

    if (!adminData.length) {
      showToast('没有数据可导出', 'error');
      return;
    }

    const md = buildMarkdown(adminData);

    // 先显示预览，再尝试复制；即使剪贴板被浏览器拦截，用户也能手动复制
    document.getElementById('preview-text').textContent = md;
    document.getElementById('preview-box').style.display = 'block';

    try {
      await navigator.clipboard.writeText(md);
      showToast('✅ 已复制到剪贴板', 'success');
    } catch (err) {
      showToast('复制失败，请手动选取', 'error');
    }
  }

  async function clearAllData() {
    const result = await db
      .from('form_submissions')
      .delete()
      .eq('form_id', config.id);

    if (result.error) {
      showToast('❌ 清空失败', 'error');
      return;
    }

    adminData = [];
    document.getElementById('total-count').textContent = '0';
    document.getElementById('preview-box').style.display = 'none';
    showToast('✅ 已清空所有数据', 'success');
  }

  function confirmClear() {
    if (!confirm('⚠️ 确定要清空这个收集表的所有数据吗？\n\n此操作不可撤销！')) return;
    if (prompt('请输入 DELETE 确认清空：') !== 'DELETE') {
      showToast('已取消', 'error');
      return;
    }
    clearAllData();
  }

  function checkPassword() {
    const pwd = pwdInput.value;
    const err = document.getElementById('error-msg');
    if (pwd === String(config.adminPassword)) {
      document.getElementById('login-box').style.display = 'none';
      document.getElementById('admin-panel').classList.add('show');
      loadAdminData();
    } else {
      err.textContent = '密码错误';
      err.style.display = 'block';
    }
  }

  document.getElementById('login-btn').addEventListener('click', checkPassword);
  pwdInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') checkPassword();
  });
  document.getElementById('export-btn').addEventListener('click', exportMarkdown);
  document.getElementById('clear-btn').addEventListener('click', confirmClear);

  const PAGES = {
    '#submit': 'page-submit',
    '#display': 'page-display',
    '#admin': 'page-admin'
  };

  function route() {
    const hash = PAGES[location.hash] ? location.hash : '#submit';
    Object.keys(PAGES).forEach(function (key) {
      document.getElementById(PAGES[key]).classList.toggle('active', key === hash);
    });
    if (hash === '#display') startPolling();
  }

  window.addEventListener('hashchange', route);

  // 放在最后，确保 knownIds / pollingStarted / adminData 等变量已初始化
  route();
})();
