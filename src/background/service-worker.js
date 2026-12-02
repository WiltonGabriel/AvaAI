// Background service worker: routes quiz questions to configured AI providers.
importScripts(
  '/src/core/prompts.js',
  '/src/providers/gemini.js',
  '/src/providers/openai.js',
  '/src/providers/web-ai.js'
);

const SYSTEM_PROMPT = `You are an AI assistant that answers academic quiz questions with extreme precision.
CRITICAL RULES:
1. Think carefully before answering.
2. Follow the exact output format requested in the prompt.
3. Never include explanations or extra text unless requested.`;

const MATCHING_SYSTEM_PROMPT =
  "You are answering a matching question. Output ONLY one 'Row N: <option text>' line per row, nothing else.";

async function resolveImages(rawImages = []) {
  if (!Array.isArray(rawImages) || rawImages.length === 0) return [];
  const resolved = [];

  for (const item of rawImages.slice(0, 3)) {
    if (!item) continue;
    if (typeof item.mimeType === 'string' && item.mimeType && typeof item.data === 'string' && item.data) {
      resolved.push({ mimeType: item.mimeType, data: item.data });
      continue;
    }
    if (typeof item.url === 'string' && item.url) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch(item.url, { signal: controller.signal });
        if (!response.ok) continue;
        const rawType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (rawType && !rawType.startsWith('image/') && rawType !== 'application/octet-stream') continue;
        const buffer = await response.arrayBuffer();
        if (!buffer || buffer.byteLength === 0 || buffer.byteLength > 4 * 1024 * 1024) continue;
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
        }
        const mimeType = rawType && rawType.startsWith('image/') ? rawType : 'image/png';
        resolved.push({ mimeType, data: btoa(binary) });
      } catch {
        // Ignore unreachable image; proceed with text prompt.
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  return resolved;
}

async function handleGetAnswer(request, sender) {
  const settings = await chrome.storage.sync.get(['geminiApiKey', 'openAiApiKey', 'geminiModel']);
  const modelType = request.modelType;
  const isWebProvider = modelType === 'chatgpt-web' || modelType === 'gemini-web';
  const resolvedImages = isWebProvider ? [] : await resolveImages(request.images || []);
  const hasImages = resolvedImages.length > 0;

  let prompt;
  let systemPrompt = SYSTEM_PROMPT;
  if (request.questionType === 'matching') {
    prompt = AvaPrompts.buildMatchingPrompt(request.rows, hasImages);
    systemPrompt = MATCHING_SYSTEM_PROMPT;
  } else if (request.questionType === 'shortanswer' || request.questionType === 'numerical') {
    prompt = AvaPrompts.buildShortAnswerPrompt(request.question, request.questionType === 'numerical', hasImages);
  } else {
    prompt = AvaPrompts.buildPrompt(
      request.question,
      request.options,
      request.isMultipleAnswer,
      request.requiredAnswers,
      hasImages
    );
  }

  let rawText;
  if (modelType === 'gemini') {
    rawText = await AvaGeminiProvider.ask({
      prompt,
      systemPrompt,
      apiKey: settings.geminiApiKey,
      model: settings.geminiModel || AvaGeminiProvider.DEFAULT_MODEL,
      images: resolvedImages,
    });
  } else if (modelType === 'gpt') {
    rawText = await AvaOpenAiProvider.ask({
      prompt,
      systemPrompt,
      apiKey: settings.openAiApiKey,
      images: resolvedImages,
    });
  } else if (modelType === 'chatgpt-web') {
    rawText = await AvaWebAiProvider.ask({
      target: 'chatgpt',
      prompt,
      windowId: sender.tab && sender.tab.windowId,
      originTabId: sender.tab && sender.tab.id,
    });
  } else if (modelType === 'gemini-web') {
    rawText = await AvaWebAiProvider.ask({
      target: 'gemini',
      prompt,
      windowId: sender.tab && sender.tab.windowId,
      originTabId: sender.tab && sender.tab.id,
    });
  } else {
    throw new Error('Unknown model type: ' + modelType);
  }

  if (request.questionType === 'matching') {
    return { success: true, rowAnswers: AvaPrompts.parseMatchingAnswer(rawText, request.rows) };
  }
  if (request.questionType === 'shortanswer' || request.questionType === 'numerical') {
    return { success: true, answerText: rawText.trim() };
  }
  return {
    success: true,
    answerIndex: AvaPrompts.parseAnswerLetters(
      rawText,
      request.options,
      request.isMultipleAnswer,
      request.requiredAnswers
    ),
  };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => {
    try {
      if (request.action === 'getAnswer') {
        sendResponse(await handleGetAnswer(request, sender));
        return;
      }
      sendResponse({ success: false, error: 'Unknown action' });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  })();
  return true;
});
