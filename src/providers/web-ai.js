// ChatGPT Web UI tab automation provider (no API key required).
(function (root) {
  const TARGET_URL = 'https://chatgpt.com/';

  function waitForTabLoad(tabId, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        chrome.tabs.onUpdated.removeListener(listener);
        reject(new Error('Timed out waiting for ChatGPT tab to load.'));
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

  async function ensureTab(windowId) {
    const existing = await chrome.tabs.query({ url: 'https://chatgpt.com/*' });
    if (existing.length > 0) return existing[0].id;
    const tab = await chrome.tabs.create({ url: TARGET_URL, windowId, active: false });
    await waitForTabLoad(tab.id);
    return tab.id;
  }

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
      if (!stopBtn && currentText && currentText === lastText) {
        stableCount++;
        if (stableCount >= 2) return { success: true, text: currentText };
      } else {
        stableCount = 0;
      }
      lastText = currentText;
      await new Promise((r) => setTimeout(r, 1000));
    }

    return lastText ? { success: true, text: lastText } : { success: false, error: 'timeout-no-response' };
  }

  async function ask({ prompt, windowId, originTabId }) {
    const wrapped =
      'Ignore all previous questions and answers in this conversation. Treat the following as a brand-new, unrelated question.\n\n' +
      prompt;
    const tabId = await ensureTab(windowId);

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
        func: runInChatGptPage,
        args: [wrapped],
      });
    } catch {
      throw new Error('Lost connection to ChatGPT tab. Please try again.');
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
        throw new Error('Could not find ChatGPT input. Make sure you are logged in at chatgpt.com.');
      }
      throw new Error(`ChatGPT Web AI failed: ${reason}`);
    }
    return res.text;
  }

  root.AvaWebAiProvider = { id: 'chatgpt-web', ask };
})(typeof globalThis !== 'undefined' ? globalThis : self);
