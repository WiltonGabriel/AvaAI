const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

document.addEventListener('DOMContentLoaded', async () => {
  const solveModeSelect = document.getElementById('solveMode');
  const autoRunOnLoadCheckbox = document.getElementById('autoRunOnLoad');
  const geminiApiKeyInput = document.getElementById('geminiApiKey');
  const geminiModelSelect = document.getElementById('geminiModel');
  const openAiApiKeyInput = document.getElementById('openAiApiKey');
  const saveBtn = document.getElementById('saveBtn');
  const statusDiv = document.getElementById('status');
  const testGeminiBtn = document.getElementById('testGemini');
  const testOpenAiBtn = document.getElementById('testOpenAi');
  const geminiStatus = document.getElementById('geminiStatus');
  const openAiStatus = document.getElementById('openAiStatus');

  const settings = await chrome.storage.sync.get([
    'solveMode',
    'autoRunOnLoad',
    'geminiApiKey',
    'geminiModel',
    'openAiApiKey',
  ]);

  solveModeSelect.value = settings.solveMode === 'auto_fill' ? 'auto_fill' : 'suggest';
  autoRunOnLoadCheckbox.checked = Boolean(settings.autoRunOnLoad);
  if (settings.geminiApiKey) geminiApiKeyInput.value = settings.geminiApiKey;
  if (settings.openAiApiKey) openAiApiKeyInput.value = settings.openAiApiKey;

  const savedModel = settings.geminiModel || DEFAULT_GEMINI_MODEL;
  geminiModelSelect.value = [...geminiModelSelect.options].some((o) => o.value === savedModel)
    ? savedModel
    : DEFAULT_GEMINI_MODEL;

  saveBtn.addEventListener('click', async () => {
    try {
      await chrome.storage.sync.set({
        solveMode: solveModeSelect.value === 'auto_fill' ? 'auto_fill' : 'suggest',
        autoRunOnLoad: autoRunOnLoadCheckbox.checked,
        geminiApiKey: geminiApiKeyInput.value.trim(),
        geminiModel: geminiModelSelect.value || DEFAULT_GEMINI_MODEL,
        openAiApiKey: openAiApiKeyInput.value.trim(),
      });
      showStatus('Configurações salvas!', 'success');
    } catch (error) {
      showStatus('Erro ao salvar: ' + error.message, 'error');
    }
  });

  testGeminiBtn.addEventListener('click', async () => {
    const key = geminiApiKeyInput.value.trim();
    if (!key) return showTestStatus(geminiStatus, false, 'Enter a key first');

    const model = geminiModelSelect.value || DEFAULT_GEMINI_MODEL;
    setTesting(testGeminiBtn, true);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`,
        { headers: { 'x-goog-api-key': key } }
      );
      if (response.ok) showTestStatus(geminiStatus, true, 'Valid');
      else {
        const data = await response.json().catch(() => ({}));
        showTestStatus(geminiStatus, false, data.error?.message || 'Invalid key/model');
      }
    } catch {
      showTestStatus(geminiStatus, false, 'Network error');
    } finally {
      setTesting(testGeminiBtn, false);
    }
  });

  testOpenAiBtn.addEventListener('click', async () => {
    const key = openAiApiKeyInput.value.trim();
    if (!key) return showTestStatus(openAiStatus, false, 'Enter a key first');

    setTesting(testOpenAiBtn, true);
    try {
      const response = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (response.ok) showTestStatus(openAiStatus, true, 'Valid');
      else {
        const data = await response.json().catch(() => ({}));
        showTestStatus(openAiStatus, false, data.error?.message || 'Invalid key');
      }
    } catch {
      showTestStatus(openAiStatus, false, 'Network error');
    } finally {
      setTesting(testOpenAiBtn, false);
    }
  });

  function setTesting(btn, busy) {
    btn.disabled = busy;
    btn.textContent = busy ? '...' : 'Test';
  }

  function showTestStatus(el, ok, message) {
    el.textContent = (ok ? '✓ ' : '✗ ') + message;
    el.className = 'test-status show ' + (ok ? 'ok' : 'fail');
    clearTimeout(el._hideTimeout);
    el._hideTimeout = setTimeout(() => el.classList.remove('show'), 4000);
  }

  function showStatus(msg, type) {
    statusDiv.textContent = msg;
    statusDiv.className = 'status ' + type;
    statusDiv.style.display = 'block';
    if (type === 'success') setTimeout(() => (statusDiv.style.display = 'none'), 3000);
  }
});
