// Web AI tab automation provider (ChatGPT Web & Gemini Web, no API key required).
(function (root) {
  const TARGETS = {
    chatgpt: {
      label: 'ChatGPT',
      url: 'https://chatgpt.com/',
      matchPattern: 'https://chatgpt.com/*',
      loginHint: 'chatgpt.com',
    },
    gemini: {
      label: 'Gemini Web',
      url: 'https://gemini.google.com/app',
      matchPattern: 'https://gemini.google.com/*',
      loginHint: 'gemini.google.com',
    },
  };

  function waitForTabLoad(tabId, label, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        chrome.tabs.onUpdated.removeListener(listener);
        reject(new Error(`Timed out waiting for ${label} tab to load.`));
      }, timeoutMs);

      function listener(updatedTabId, changeInfo) {
        if (updatedTabId === tabId && changeInfo.status === 'complete') {
          clearTimeout(timeout);
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }
      }

      chrome.tabs.onUpdated.addListener(listener);
      (async () => {
        try {
          const tab = await chrome.tabs.get(tabId);
          if (tab && tab.status === 'complete') {
            clearTimeout(timeout);
            chrome.tabs.onUpdated.removeListener(listener);
            resolve();
          }
        } catch {
          // Ignore lookup error.
        }
      })();
    });
  }

  async function ensureTab(windowId, targetConfig) {
    const existing = await chrome.tabs.query({ url: targetConfig.matchPattern });
    if (existing.length > 0) return existing[0].id;
    const tab = await chrome.tabs.create({ url: targetConfig.url, windowId, active: false });
    await waitForTabLoad(tab.id, targetConfig.label);
    return tab.id;
  }

  // Serialized into ChatGPT's MAIN world — must stay completely self-contained.
  async function runInChatGptPage(prompt) {
    function query(selectors) {
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) return el;
      }
      return null;
    }

    let input = null;
    const inputDeadline = Date.now() + 15000;
    while (Date.now() < inputDeadline) {
      input = query(['#prompt-textarea', '[contenteditable="true"][id*="prompt"]', 'div[contenteditable="true"]']);
      if (input) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    if (!input) return { success: false, error: 'not-logged-in-or-selector-changed' };

    const prevMessages = document.querySelectorAll('[data-message-author-role="assistant"]');
    const prevCount = prevMessages.length;
    const prevLastText = prevCount ? prevMessages[prevCount - 1].textContent.trim() : '';

    for (let attempt = 0; attempt < 3; attempt++) {
      input.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
      document.execCommand('insertText', false, prompt);
      await new Promise((r) => setTimeout(r, 400));
      const typed = (input.textContent || '').replace(/\s+/g, ' ').trim();
      const expected = prompt.replace(/\s+/g, ' ').trim();
      if (typed.length >= expected.length * 0.9) break;
    }

    const sendBtn = query(['[data-testid="send-button"]', 'button[aria-label="Send prompt"]', 'button[aria-label="Send"]']);
    if (sendBtn) sendBtn.click();
    else input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((r) => setTimeout(r, 1500));

    const deadline = Date.now() + 45000;
    let lastText = '';
    let stableCount = 0;
    while (Date.now() < deadline) {
      const stopBtn = query(['[data-testid="stop-button"]', 'button[aria-label="Stop generating"]', 'button[aria-label="Stop streaming"]']);
      const list = document.querySelectorAll('[data-message-author-role="assistant"]');
      const currentText = list.length ? list[list.length - 1].textContent.trim() : '';
      const hasNewResponse = list.length > prevCount || (currentText && currentText !== prevLastText);
      if (hasNewResponse && !stopBtn && currentText && currentText === lastText) {
        stableCount++;
        if (stableCount >= 2) return { success: true, text: currentText };
      } else {
        stableCount = 0;
      }
      lastText = hasNewResponse ? currentText : '';
      await new Promise((r) => setTimeout(r, 1000));
    }

    return lastText ? { success: true, text: lastText } : { success: false, error: 'timeout-no-response' };
  }

  // Serialized into Gemini Web's MAIN world — must stay completely self-contained.
  async function runInGeminiWebPage(prompt) {
    function query(selectors) {
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) return el;
      }
      return null;
    }

    function readLatestResponse() {
      const list = document.querySelectorAll(
        'model-response message-content, model-response .markdown, message-content .markdown, .model-response-text'
      );
      const currentText = list.length ? list[list.length - 1].textContent.trim() : '';
      return { count: list.length, currentText };
    }

    let input = null;
    const inputDeadline = Date.now() + 15000;
    while (Date.now() < inputDeadline) {
      input = query([
        'rich-textarea .ql-editor[contenteditable="true"]',
        '.ql-editor[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
        'div[contenteditable="true"]',
      ]);
      if (input) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    if (!input) return { success: false, error: 'not-logged-in-or-selector-changed' };

    const { count: prevCount, currentText: prevLastText } = readLatestResponse();

    for (let attempt = 0; attempt < 3; attempt++) {
      input.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
      document.execCommand('insertText', false, prompt);
      await new Promise((r) => setTimeout(r, 400));

      const typed = (input.textContent || '').replace(/\s+/g, ' ').trim();
      const expected = prompt.replace(/\s+/g, ' ').trim();
      if (typed.length >= expected.length * 0.9) break;

      input.textContent = prompt;
      input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: prompt }));
      await new Promise((r) => setTimeout(r, 300));
      const fallbackTyped = (input.textContent || '').replace(/\s+/g, ' ').trim();
      if (fallbackTyped.length >= expected.length * 0.9) break;
    }

    const sendBtn = query([
      'button[aria-label*="Send" i]',
      'button[aria-label*="Enviar" i]',
      'button.send-button',
      'button[mattooltip*="Send" i]',
      'button[mattooltip*="Enviar" i]',
    ]);
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
    } else {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    }
    await new Promise((r) => setTimeout(r, 1500));

    const deadline = Date.now() + 45000;
    let lastText = '';
    let stableCount = 0;
    while (Date.now() < deadline) {
      const stopBtn = query([
        'button[aria-label*="Stop" i]',
        'button[aria-label*="Parar" i]',
        '[data-is-streaming="true"]',
      ]);
      const { count, currentText } = readLatestResponse();
      const hasNewResponse = count > prevCount || (currentText && currentText !== prevLastText);
      if (hasNewResponse && !stopBtn && currentText && currentText === lastText) {
        stableCount++;
        if (stableCount >= 2) return { success: true, text: currentText };
      } else {
        stableCount = 0;
      }
      lastText = hasNewResponse ? currentText : '';
      await new Promise((r) => setTimeout(r, 1000));
    }

    return lastText ? { success: true, text: lastText } : { success: false, error: 'timeout-no-response' };
  }

  async function ask({ target = 'chatgpt', prompt, windowId, originTabId }) {
    const targetConfig = TARGETS[target] || TARGETS.chatgpt;
    const pageRunner = target === 'gemini' ? runInGeminiWebPage : runInChatGptPage;
    const wrapped =
      'Ignore all previous questions and answers in this conversation. Treat the following as a brand-new, unrelated question.\n\n' +
      prompt;
    const tabId = await ensureTab(windowId, targetConfig);

    try {
      await chrome.tabs.update(tabId, { active: true });
    } catch {
      // Ignore focus error.
    }

    let results;
    try {
      results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: pageRunner,
        args: [wrapped],
      });
    } catch {
      throw new Error(`Lost connection to ${targetConfig.label} tab. Please try again.`);
    } finally {
      if (originTabId) {
        try {
          await chrome.tabs.update(originTabId, { active: true });
        } catch {
          // Ignore if origin tab closed.
        }
      }
    }

    const res = results && results[0] ? results[0].result : null;
    if (!res || !res.success) {
      const reason = res ? res.error : 'unknown-error';
      if (reason === 'not-logged-in-or-selector-changed') {
        throw new Error(`Could not find ${targetConfig.label} input. Make sure you are logged in at ${targetConfig.loginHint}.`);
      }
      throw new Error(`${targetConfig.label} failed: ${reason}`);
    }
    return res.text;
  }

  root.AvaWebAiProvider = { id: 'web-ai', TARGETS, ask };
  if (typeof module !== 'undefined') module.exports = root.AvaWebAiProvider;
})(typeof globalThis !== 'undefined' ? globalThis : self);
