// OpenAI Chat Completions provider (supports multimodal image_url).
(function (root) {
  async function ask({ prompt, systemPrompt, apiKey, model = 'gpt-4o-mini', images = [] }) {
    if (!apiKey) {
      throw new Error('OpenAI API key not configured. Please set it in the extension popup.');
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: root.AvaPrompts.buildOpenAiUserContent(prompt, images) },
        ],
        temperature: 0,
        max_tokens: 1024,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${data.error?.message || response.statusText}`);
    }

    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('No answer received from OpenAI.');
    return text;
  }

  root.AvaOpenAiProvider = { id: 'gpt', ask };
})(typeof globalThis !== 'undefined' ? globalThis : self);
