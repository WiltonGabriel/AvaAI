// Pure prompt builders, answer parsers, and multimodal payload helpers.
(function (root) {
  const IMAGE_INSTRUCTION_PREFIX =
    'NOTE: Image(s) from this question are attached. Carefully inspect all diagrams, code screenshots, tables, and labels in the image(s) before answering.\n\n';

  const REQUIRED_ANSWER_COUNT_MAP = {
    two: 2, dois: 2, duas: 2, dos: 2, '2': 2,
    three: 3, 'três': 3, tres: 3, '3': 3,
    four: 4, quatro: 4, cuatro: 4, '4': 4,
    five: 5, cinco: 5, '5': 5,
    six: 6, seis: 6, '6': 6,
  };

  function buildPrompt(question, options, isMultipleAnswer, requiredAnswers, hasImages = false) {
    const letters = options.map((_, idx) => String.fromCharCode(65 + idx));
    const formattedOptions = options.map((opt, idx) => `${letters[idx]}. ${opt}`).join('\n');
    const availableLetters = letters.join(', ');
    const prefix = hasImages ? IMAGE_INSTRUCTION_PREFIX : '';

    if (isMultipleAnswer) {
      return `${prefix}IMPORTANT: This is a multiple-answer question. Select EXACTLY ${requiredAnswers} correct answer(s).

CRITICAL RULES:
1. Output EXACTLY ${requiredAnswers} letters separated by commas (e.g., "A,C")
2. Only use available letters: ${availableLetters}
3. No explanation, no extra text

Question: ${question}

Options:
${formattedOptions}

Answer with EXACTLY ${requiredAnswers} letter(s) separated by commas:`;
    }

    return `${prefix}Answer this question with ONLY ONE letter from: ${availableLetters}

CRITICAL RULES:
1. Output ONLY ONE letter
2. No explanation, no extra text
3. Only use available letters: ${availableLetters}

Question: ${question}

Options:
${formattedOptions}

Answer with only ONE letter:`;
  }

  function parseAnswerLetters(rawText, options, isMultipleAnswer, requiredAnswers) {
    const answerText = (rawText || '').trim().toUpperCase();
    const validLetters = options.map((_, idx) => String.fromCharCode(65 + idx)).join('');
    const validLetterPattern = new RegExp(`[${validLetters}]`, 'g');

    if (isMultipleAnswer) {
      const letterMatches = answerText.match(validLetterPattern);
      if (!letterMatches || letterMatches.length === 0) {
        throw new Error(`Invalid answer format. Expected letters from ${validLetters}, got: ${answerText}`);
      }
      const answerIndices = [...new Set(letterMatches)].map((letter) => letter.charCodeAt(0) - 65);
      if (answerIndices.length > requiredAnswers) {
        answerIndices.splice(requiredAnswers);
      }
      return answerIndices;
    }

    const letterMatch = answerText.match(validLetterPattern);
    if (!letterMatch) {
      throw new Error(`Invalid answer format. Expected one letter from ${validLetters}, got: ${answerText}`);
    }
    return letterMatch[0].charCodeAt(0) - 65;
  }

  function buildMatchingPrompt(rows, hasImages = false) {
    const rowsFormatted = rows
      .map((row, idx) => {
        const optionsFormatted = row.options.map((opt, optIdx) => `   ${optIdx + 1}. ${opt}`).join('\n');
        return `Row ${idx + 1}: "${row.prompt}"\nOptions for Row ${idx + 1}:\n${optionsFormatted}`;
      })
      .join('\n\n');
    const prefix = hasImages ? IMAGE_INSTRUCTION_PREFIX : '';

    return `${prefix}This is a matching question. For each numbered row, pick the single best-matching option from that row's own option list.

CRITICAL RULES:
1. Output EXACTLY one line per row, in the format "Row N: <option text>"
2. Use the option text exactly as written in that row's list — do not paraphrase
3. No explanation, no extra text, no blank lines

${rowsFormatted}

Answer with one "Row N: <option text>" line per row:`;
  }

  function parseMatchingAnswer(rawText, rows) {
    const text = (rawText || '').trim();
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const rowAnswers = [];

    rows.forEach((row, idx) => {
      const rowNumber = idx + 1;
      const linePattern = new RegExp(`^Row\\s*${rowNumber}\\s*:\\s*(.+)$`, 'i');
      const matchingLine = lines.find((l) => linePattern.test(l));
      if (!matchingLine) {
        throw new Error(`Could not find an answer for Row ${rowNumber} in the AI's response: ${text}`);
      }
      const rawOption = matchingLine.match(linePattern)[1].trim();
      const bestOption =
        row.options.find((opt) => opt.toLowerCase() === rawOption.toLowerCase()) ||
        row.options.find(
          (opt) =>
            rawOption.toLowerCase().includes(opt.toLowerCase()) ||
            opt.toLowerCase().includes(rawOption.toLowerCase())
        );
      if (!bestOption) {
        throw new Error(
          `AI's answer for Row ${rowNumber} ("${rawOption}") doesn't match any of that row's options: ${row.options.join(', ')}`
        );
      }
      rowAnswers.push({ index: idx, option: bestOption });
    });

    return rowAnswers;
  }

  function buildShortAnswerPrompt(question, isNumerical = false, hasImages = false) {
    const prefix = hasImages ? IMAGE_INSTRUCTION_PREFIX : '';
    const rule = isNumerical
      ? 'Output ONLY the final numeric answer (no units unless requested, no explanation).'
      : 'Output ONLY the short answer text (concise, no explanation, no punctuation around it).';
    return `${prefix}Answer this question concisely.\n\nCRITICAL RULE:\n${rule}\n\nQuestion: ${question}\n\nAnswer:`;
  }

  function detectRequiredAnswers(questionText) {
    const text = (questionText || '').toLowerCase();
    const pattern = /(?:choose|select|pick|identify|escolh[ae]|selecione|marque|indique|identifique|quais(?:\s+(?:os|as))?|elij[ae]|seleccione|escoja)\s+(?:the\s+|as\s+|os\s+)?(two|dois|duas|dos|three|tr[eê]s|tres|four|quatro|cuatro|five|cinco|six|seis|2|3|4|5|6)\b/i;
    const match = text.match(pattern);
    if (match && match[1]) {
      const num = REQUIRED_ANSWER_COUNT_MAP[match[1].toLowerCase()];
      if (num) return num;
    }
    return 2;
  }

  function extractGeminiResponseText(data) {
    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    if (!Array.isArray(parts)) return '';

    const answerParts = parts
      .filter((p) => typeof (p && p.text) === 'string' && !p.thought)
      .map((p) => p.text);
    if (answerParts.length > 0) return answerParts.join('').trim();

    return parts
      .filter((p) => typeof (p && p.text) === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
  }

  function buildGeminiContentParts(prompt, images = []) {
    const parts = [];
    if (Array.isArray(images)) {
      for (const img of images) {
        if (img && typeof img.mimeType === 'string' && img.mimeType && typeof img.data === 'string' && img.data) {
          parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
        }
      }
    }
    parts.push({ text: prompt });
    return parts;
  }

  function buildOpenAiUserContent(prompt, images = []) {
    const validImages = Array.isArray(images)
      ? images.filter((img) => img && typeof img.mimeType === 'string' && img.mimeType && typeof img.data === 'string' && img.data)
      : [];
    if (validImages.length === 0) return prompt;
    return [
      { type: 'text', text: prompt },
      ...validImages.map((img) => ({
        type: 'image_url',
        image_url: { url: `data:${img.mimeType};base64,${img.data}` },
      })),
    ];
  }

  const api = {
    buildPrompt,
    parseAnswerLetters,
    buildMatchingPrompt,
    parseMatchingAnswer,
    buildShortAnswerPrompt,
    detectRequiredAnswers,
    extractGeminiResponseText,
    buildGeminiContentParts,
    buildOpenAiUserContent,
  };

  root.AvaPrompts = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
