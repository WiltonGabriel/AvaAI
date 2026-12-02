const test = require('node:test');
const assert = require('node:assert/strict');
const AvaPrompts = require('../src/core/prompts.js');

test('detectRequiredAnswers identifies explicit count in Portuguese and English', () => {
    assert.equal(AvaPrompts.detectRequiredAnswers('Escolha duas alternativas:'), 2);
    assert.equal(AvaPrompts.detectRequiredAnswers('Select 3 options:'), 3);
    assert.equal(AvaPrompts.detectRequiredAnswers('Marque todas as corretas:'), 2);
});

test('buildPrompt formats question and labeled options', () => {
    const prompt = AvaPrompts.buildPrompt(
        'Quanto é 2 + 2?',
        ['3', '4'],
        false,
        1,
        false
    );
    assert.match(prompt, /Quanto é 2 \+ 2\?/);
    assert.match(prompt, /A\. 3/);
    assert.match(prompt, /B\. 4/);
});

test('buildPrompt mentions attached images when hasImages is true', () => {
    const prompt = AvaPrompts.buildPrompt(
        'Observe a figura.',
        ['Sim', 'Não'],
        false,
        1,
        true
    );
    assert.match(prompt, /Image\(s\) from this question are attached/i);
});

test('parseAnswerLetters extracts single and multiple answer indices', () => {
    const options = ['Um', 'Dois', 'Três'];

    assert.equal(AvaPrompts.parseAnswerLetters('B', options, false, 1), 1);
    assert.deepEqual(
        AvaPrompts.parseAnswerLetters('A, C', options, true, 2),
        [0, 2]
    );
});

test('buildMatchingPrompt and parseMatchingAnswer handle matching pairs', () => {
    const rows = [
        { prompt: 'HTTP', options: ['80', '22', '443'] },
        { prompt: 'SSH', options: ['80', '22', '443'] }
    ];
    const prompt = AvaPrompts.buildMatchingPrompt(rows, false);
    assert.match(prompt, /HTTP/);
    assert.match(prompt, /SSH/);

    const parsed = AvaPrompts.parseMatchingAnswer('Row 1: 80\nRow 2: 22', rows);
    assert.deepEqual(parsed, [
        { index: 0, option: '80' },
        { index: 1, option: '22' }
    ]);
});

test('buildShortAnswerPrompt formats short and numerical prompts', () => {
    const shortPrompt = AvaPrompts.buildShortAnswerPrompt('Nome do protocolo?', false, false);
    assert.match(shortPrompt, /Nome do protocolo\?/);

    const numPrompt = AvaPrompts.buildShortAnswerPrompt('Valor em volts?', true, false);
    assert.match(numPrompt, /numeric answer/i);
});

test('extractGeminiResponseText reads candidate text', () => {
    const text = AvaPrompts.extractGeminiResponseText({
        candidates: [{ content: { parts: [{ text: 'C' }] } }]
    });
    assert.equal(text, 'C');
    assert.equal(AvaPrompts.extractGeminiResponseText({}), '');
});

test('buildGeminiContentParts and buildOpenAiUserContent include images when provided', () => {
    const images = [{ mimeType: 'image/png', data: 'abc123' }];
    const geminiParts = AvaPrompts.buildGeminiContentParts('Pergunta', images);
    assert.equal(geminiParts.length, 2);
    assert.deepEqual(geminiParts[0].inlineData, { mimeType: 'image/png', data: 'abc123' });
    assert.equal(geminiParts[1].text, 'Pergunta');

    const openAiContent = AvaPrompts.buildOpenAiUserContent('Pergunta', images);
    assert.equal(openAiContent.length, 2);
    assert.equal(openAiContent[0].type, 'text');
    assert.equal(openAiContent[0].text, 'Pergunta');
    assert.equal(openAiContent[1].type, 'image_url');
    assert.equal(openAiContent[1].image_url.url, 'data:image/png;base64,abc123');
});
