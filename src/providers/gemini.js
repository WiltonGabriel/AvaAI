// Google Gemini REST provider (Free Tier default + 503/timeout fallback).
(function (root) {
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash'];
  const TIMEOUT_MS = 25000;

  async function requestModel(model, requestBody, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    for (let attempt = 0; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

      let response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
      } catch (err) {
        if (err && err.name === 'AbortError') {
          const timeoutErr = new Error(`Gemini API request timed out (${model}).`);
          timeoutErr.status = 504;
          throw timeoutErr;
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
      }

      if ((response.status === 429 || response.status === 503) && attempt < 2) {
        const retryAfter = response.headers.get('Retry-After');
        const retrySec = retryAfter !== null ? Number(retryAfter) : NaN;
        const delayMs = !Number.isNaN(retrySec) && retrySec > 0 ? Math.max(500, retrySec * 1000) : 1500 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }

      const data = await response.json();
      if (!response.ok) {
        const apiErr = new Error(`Gemini API error (${model}): ${data.error?.message || response.statusText}`);
        apiErr.status = response.status;
        throw apiErr;
      }
      return data;
    }
  }

  async function ask({ prompt, systemPrompt, apiKey, model = DEFAULT_MODEL, images = [] }) {
    if (!apiKey) {
      throw new Error('Gemini API key not configured. Please set it in the extension popup.');
    }

    const requestBody = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: root.AvaPrompts.buildGeminiContentParts(prompt, images) }],
      generationConfig: { temperature: 0, topP: 1.0, maxOutputTokens: 2048 },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
      ],
    };

    const modelsToTry = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
    let data;
    let lastErr;
    for (const candidateModel of modelsToTry) {
      try {
        data = await requestModel(candidateModel, requestBody, apiKey);
        break;
      } catch (err) {
        lastErr = err;
        if (err && (err.status === 503 || err.status === 504)) continue;
        throw err;
      }
    }

    if (!data || !data.candidates || data.candidates.length === 0) {
      throw lastErr || new Error('Gemini returned no candidates.');
    }

    const candidate = data.candidates[0];
    if (candidate.finishReason && ['SAFETY', 'RECITATION', 'OTHER'].includes(candidate.finishReason)) {
      throw new Error(`Gemini blocked response (${candidate.finishReason}).`);
    }

    const text = root.AvaPrompts.extractGeminiResponseText(data);
    if (!text) throw new Error('No answer received from Gemini.');
    return text;
  }

  root.AvaGeminiProvider = { id: 'gemini', DEFAULT_MODEL, ask };
})(typeof globalThis !== 'undefined' ? globalThis : self);
