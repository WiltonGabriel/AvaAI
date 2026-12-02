// Floating UI controls, provider picker menus, status toast, and suggestion banners.
(function (root) {
  const ICONS = {
    gemini:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="white">' +
      '<path d="M12 2 L14.6 9.4 L22 12 L14.6 14.6 L12 22 L9.4 14.6 L2 12 L9.4 9.4 Z"/>' +
      '</svg>',
    gpt:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="white"><g>' +
      '<ellipse cx="12" cy="6.2" rx="2.4" ry="4.6"/>' +
      '<ellipse cx="12" cy="6.2" rx="2.4" ry="4.6" transform="rotate(60 12 12)"/>' +
      '<ellipse cx="12" cy="6.2" rx="2.4" ry="4.6" transform="rotate(120 12 12)"/>' +
      '<ellipse cx="12" cy="6.2" rx="2.4" ry="4.6" transform="rotate(180 12 12)"/>' +
      '<ellipse cx="12" cy="6.2" rx="2.4" ry="4.6" transform="rotate(240 12 12)"/>' +
      '<ellipse cx="12" cy="6.2" rx="2.4" ry="4.6" transform="rotate(300 12 12)"/>' +
      '</g></svg>',
    webai:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="white" stroke-width="1.6">' +
      '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3" y1="12" x2="21" y2="12"/>' +
      '</svg>',
    auto:
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="white">' +
      '<path d="M13 2 L4 14 H11 L10 22 L20 10 H13 Z"/>' +
      '</svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="white"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  };

  let menuDismissBound = false;

  function clearHighlights(containerEl) {
    const prev = containerEl.querySelector('.ava-ai-suggestion-banner');
    if (prev) prev.remove();
    containerEl.querySelectorAll('.ava-ai-correct-option').forEach((el) => el.classList.remove('ava-ai-correct-option'));
  }

  function showBanner(containerEl, text) {
    const existing = containerEl.querySelector('.ava-ai-suggestion-banner');
    if (existing) existing.remove();
    const banner = document.createElement('div');
    banner.className = 'ava-ai-suggestion-banner';
    banner.textContent = text;
    const host = containerEl.querySelector('.content, .formulation') || containerEl;
    host.insertBefore(banner, host.firstChild);
  }

  function showToast(message, { showStop = false, onStop = null } = {}) {
    let toast = document.getElementById('ava-ai-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'ava-ai-toast';
      toast.className = 'ava-ai-toast';
      document.body.appendChild(toast);
    }
    toast.innerHTML = '';
    const span = document.createElement('span');
    span.className = 'ava-ai-toast-text';
    span.textContent = message;
    toast.appendChild(span);

    if (showStop && typeof onStop === 'function') {
      const stopBtn = document.createElement('button');
      stopBtn.className = 'ava-ai-toast-stop';
      stopBtn.textContent = 'Stop';
      stopBtn.addEventListener('click', onStop);
      toast.appendChild(stopBtn);
    }
  }

  function hideToastAfter(ms = 4000) {
    setTimeout(() => {
      const toast = document.getElementById('ava-ai-toast');
      if (toast) toast.remove();
    }, ms);
  }

  function closeMenus() {
    document.querySelectorAll('.ava-ai-menu').forEach((m) => m.remove());
  }

  function bindMenuDismissListeners() {
    if (menuDismissBound) return;
    menuDismissBound = true;
    document.addEventListener('click', (event) => {
      const target = event.target;
      if (target && target.closest && (target.closest('.ava-ai-menu') || target.closest('.ava-ai-button'))) {
        return;
      }
      closeMenus();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenus();
    });
  }

  function toggleMenu(anchorBtn, title, items, onSelect) {
    const existing = document.querySelector(`.ava-ai-menu[data-owner="${anchorBtn.id}"]`);
    if (existing) {
      closeMenus();
      return;
    }

    closeMenus();
    bindMenuDismissListeners();

    const menu = document.createElement('div');
    menu.className = 'ava-ai-menu';
    menu.dataset.owner = anchorBtn.id;
    const rect = anchorBtn.getBoundingClientRect();
    menu.style.top = `${Math.max(12, Math.round(rect.top))}px`;

    const header = document.createElement('div');
    header.className = 'ava-ai-menu-title';
    header.textContent = title;
    menu.appendChild(header);

    for (const item of items) {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'ava-ai-menu-item';
      itemBtn.textContent = item.label;
      itemBtn.addEventListener('click', () => {
        closeMenus();
        onSelect(item.value);
      });
      menu.appendChild(itemBtn);
    }

    document.body.appendChild(menu);
  }

  function setAutoButtonRunning(isRunning) {
    const btn = document.getElementById('ava-ai-btn-auto');
    if (!btn) return;
    btn.classList.toggle('is-running', Boolean(isRunning));
    btn.innerHTML = isRunning ? ICONS.stop : ICONS.auto;
    btn.title = isRunning ? 'Parar modo 100% automático' : '100% Automático (escolher IA)';
  }

  function mountToolbar({ onProviderClick, onAutoStart, onStopAuto, isAutoRunning }) {
    if (document.getElementById('ava-ai-btn-gemini')) return;

    const directButtons = [
      { id: 'ava-ai-btn-gemini', cls: 'ava-ai-btn-gemini', icon: ICONS.gemini, title: 'Resolver com Gemini', model: 'gemini' },
      { id: 'ava-ai-btn-gpt', cls: 'ava-ai-btn-gpt', icon: ICONS.gpt, title: 'Resolver com GPT', model: 'gpt' },
    ];

    for (const cfg of directButtons) {
      const btn = document.createElement('button');
      btn.id = cfg.id;
      btn.className = `ava-ai-button ${cfg.cls}`;
      btn.innerHTML = cfg.icon;
      btn.title = cfg.title;
      btn.type = 'button';
      btn.addEventListener('click', () => {
        closeMenus();
        onProviderClick(cfg.model, btn, cfg.icon);
      });
      document.body.appendChild(btn);
    }

    const webBtn = document.createElement('button');
    webBtn.id = 'ava-ai-btn-webai';
    webBtn.className = 'ava-ai-button ava-ai-btn-webai';
    webBtn.innerHTML = ICONS.webai;
    webBtn.title = 'Resolver via Web AI (escolher ChatGPT ou Gemini)';
    webBtn.type = 'button';
    webBtn.addEventListener('click', () => {
      toggleMenu(
        webBtn,
        'Web AI',
        [
          { label: 'ChatGPT Web', value: 'chatgpt-web' },
          { label: 'Gemini Web', value: 'gemini-web' },
        ],
        (selectedModel) => onProviderClick(selectedModel, webBtn, ICONS.webai)
      );
    });
    document.body.appendChild(webBtn);

    const autoBtn = document.createElement('button');
    autoBtn.id = 'ava-ai-btn-auto';
    autoBtn.className = 'ava-ai-button ava-ai-btn-auto';
    autoBtn.innerHTML = ICONS.auto;
    autoBtn.title = '100% Automático (escolher IA)';
    autoBtn.type = 'button';
    autoBtn.addEventListener('click', async () => {
      if (isAutoRunning && (await isAutoRunning())) {
        closeMenus();
        await onStopAuto();
        return;
      }
      toggleMenu(
        autoBtn,
        'Auto-resolver',
        [
          { label: 'Gemini (API)', value: 'gemini' },
          { label: 'ChatGPT (API)', value: 'gpt' },
          { label: 'Gemini Web', value: 'gemini-web' },
          { label: 'ChatGPT Web', value: 'chatgpt-web' },
        ],
        (selectedModel) => onAutoStart(selectedModel)
      );
    });
    document.body.appendChild(autoBtn);
  }

  root.AvaUI = {
    ICONS,
    clearHighlights,
    showBanner,
    showToast,
    hideToastAfter,
    closeMenus,
    setAutoButtonRunning,
    mountToolbar,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
