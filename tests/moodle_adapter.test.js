const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.AvaPrompts = require('../src/core/prompts.js');
globalThis.AvaMedia = require('../src/core/media.js');
const registry = require('../src/adapters/registry.js');
globalThis.AvaAdapters = registry;
const moodleAdapter = require('../src/adapters/moodle.js');

function createFakeElement(tag = 'div', attrs = {}) {
    const classes = new Set((attrs.className || '').split(/\s+/).filter(Boolean));
    const listeners = {};
    return {
        tagName: tag.toUpperCase(),
        id: attrs.id || '',
        type: attrs.type || '',
        checked: Boolean(attrs.checked),
        value: attrs.value || '',
        textContent: attrs.textContent || '',
        style: {},
        children: [],
        classList: {
            add: (...cls) => cls.forEach((c) => classes.add(c)),
            remove: (...cls) => cls.forEach((c) => classes.delete(c)),
            contains: (c) => classes.has(c)
        },
        addEventListener(evt, fn) {
            listeners[evt] = listeners[evt] || [];
            listeners[evt].push(fn);
        },
        click() {
            if (this.type === 'radio' || this.type === 'checkbox') {
                this.checked = true;
            }
            (listeners.click || []).forEach((fn) => fn());
        },
        dispatchEvent() {},
        querySelector: () => null,
        querySelectorAll: () => []
    };
}

test('registry resolves registered moodle adapter', () => {
    const loc = { href: 'https://ava.univag.edu.br/mod/quiz/attempt.php?attempt=123', pathname: '/mod/quiz/attempt.php', search: '?attempt=123' };
    const doc = { body: { id: 'page-mod-quiz-attempt', classList: { contains: (c) => c === 'path-mod-quiz' } } };

    assert.ok(registry.list().some((a) => a.id === 'moodle'));
    const resolved = registry.resolve(loc, doc);
    assert.equal(resolved.id, 'moodle');
    assert.equal(moodleAdapter.isQuestionPage(loc), true);
    assert.equal(moodleAdapter.isSummaryPage(loc), false);
    assert.equal(moodleAdapter.getAttemptId(loc), '123');
});

test('moodleAdapter identifies summary page', () => {
    const loc = { href: 'https://ava.univag.edu.br/mod/quiz/summary.php?attempt=123', pathname: '/mod/quiz/summary.php', search: '?attempt=123' };
    assert.equal(moodleAdapter.isSummaryPage(loc), true);
    assert.equal(moodleAdapter.isQuestionPage(loc), false);
});

test('moodleAdapter extracts multichoice question and applies answer', () => {
    const radioA = createFakeElement('input', { type: 'radio', id: 'q1_a' });
    const radioB = createFakeElement('input', { type: 'radio', id: 'q1_b' });

    const rowA = createFakeElement('div', { className: 'r0' });
    rowA.querySelector = (sel) => {
        if (sel === 'input[type="radio"], input[type="checkbox"]') return radioA;
        if (sel.includes('.flex-fill')) return { textContent: 'TCP' };
        return null;
    };

    const rowB = createFakeElement('div', { className: 'r1' });
    rowB.querySelector = (sel) => {
        if (sel === 'input[type="radio"], input[type="checkbox"]') return radioB;
        if (sel.includes('.flex-fill')) return { textContent: 'UDP' };
        return null;
    };

    const qEl = createFakeElement('div', { id: 'question-1', className: 'que multichoice' });
    qEl.querySelector = (sel) => {
        if (sel === '.qtext') return { textContent: 'Qual protocolo garante entrega?' };
        return null;
    };
    qEl.querySelectorAll = (sel) => {
        if (sel.includes('.answer > div[class^="r"]')) return [rowA, rowB];
        return [];
    };

    const doc = {
        querySelectorAll: (sel) => (sel === '.que' ? [qEl] : []),
        querySelector: (sel) => (sel.includes('#mod_quiz-next-nav') ? { id: 'mod_quiz-next-nav' } : null)
    };

    const questions = moodleAdapter.getQuestions(doc);
    assert.equal(questions.length, 1);
    assert.equal(questions[0].questionType, 'mcq');
    assert.equal(questions[0].options.length, 2);
    assert.equal(questions[0].options[0].text, 'TCP');
    assert.equal(questions[0].options[1].text, 'UDP');

    let bannerText = '';
    const mockUi = {
        clearHighlights() {},
        showBanner(_container, text) {
            bannerText = text;
        }
    };

    moodleAdapter.applyAnswer(questions[0], { answerIndex: 0 }, true, mockUi);
    assert.equal(radioA.checked, true);
    assert.equal(radioB.checked, false);
    assert.equal(rowA.classList.contains('ava-ai-correct-option'), true);
    assert.match(bannerText, /A/);
    assert.equal(moodleAdapter.getNextButton(doc).id, 'mod_quiz-next-nav');
});

test('media.extractImagesFromElements skips aria-hidden or small icons', async () => {
    const smallIcon = {
        naturalWidth: 16,
        naturalHeight: 16,
        src: 'https://example.com/icon.png',
        getBoundingClientRect: () => ({ width: 16, height: 16 })
    };
    const hiddenIcon = {
        naturalWidth: 200,
        naturalHeight: 200,
        src: 'https://example.com/hidden.png',
        getAttribute: (name) => (name === 'aria-hidden' ? 'true' : null),
        getBoundingClientRect: () => ({ width: 200, height: 200 })
    };
    const imgs = await globalThis.AvaMedia.extractImagesFromElements([smallIcon, hiddenIcon], { minSize: 48 });
    assert.deepEqual(imgs, []);
});

test('moodleAdapter.getNextButton targets next navigation and ignores previous', () => {
    let queriedSelector = '';
    const prevOnlyDoc = {
        querySelector(sel) {
            queriedSelector = sel;
            return null;
        }
    };
    assert.equal(moodleAdapter.getNextButton(prevOnlyDoc), null);
    assert.equal(queriedSelector.includes('previous'), false);
    assert.equal(queriedSelector.includes('input[type="submit"]'), false);
    assert.match(queriedSelector, /#mod_quiz-next-nav/);
    assert.match(queriedSelector, /input\[name="next"\]/);
});

test('AvaWebAiProvider exposes chatgpt and gemini web targets', () => {
    const webAi = require('../src/providers/web-ai.js');
    assert.equal(typeof webAi.ask, 'function');
    assert.equal(webAi.TARGETS.chatgpt.url, 'https://chatgpt.com/');
    assert.equal(webAi.TARGETS.gemini.url, 'https://gemini.google.com/app');
});
