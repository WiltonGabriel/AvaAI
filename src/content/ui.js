// Floating UI controls, status toast, and question-level suggestion banners.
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
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="white"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  };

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

  function mountToolbar(onProviderClick) {
    if (document.getElementById('ava-ai-btn-gemini')) return;

    const specs = [
      { id: 'ava-ai-btn-gemini', cls: 'ava-ai-btn-gemini', icon: ICONS.gemini, title: 'Resolver com Gemini', model: 'gemini' },
      { id: 'ava-ai-btn-gpt', cls: 'ava-ai-btn-gpt', icon: ICONS.gpt, title: 'Resolver com GPT', model: 'gpt' },
      { id: 'ava-ai-btn-webai', cls: 'ava-ai-btn-webai', icon: ICONS.webai, title: 'Resolver via Web AI (ChatGPT)', model: 'chatgpt-web' },
    ];

    for (const cfg of specs) {
      const btn = document.createElement('button');
      btn.id = cfg.id;
      btn.className = `ava-ai-button ${cfg.cls}`;
      btn.innerHTML = cfg.icon;
      btn.title = cfg.title;
      btn.type = 'button';
      btn.addEventListener('click', () => onProviderClick(cfg.model, btn, cfg.icon));
      document.body.appendChild(btn);
    }
  }

  root.AvaUI = {
    ICONS,
    clearHighlights,
    showBanner,
    showToast,
    hideToastAfter,
    mountToolbar,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
