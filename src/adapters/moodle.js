// Moodle quiz adapter (works across any Moodle /mod/quiz/* portal).
(function (root) {
  const MOODLE_ICON_IGNORE = /\/theme\/image\.php\/|\/i\/unflagged|\/i\/flagged|\bicon\b/i;

  function getOptionText(optionRow) {
    const flexFill = optionRow.querySelector('[data-region="answer-label"] .flex-fill, label .flex-fill');
    if (flexFill && flexFill.textContent.trim()) {
      return flexFill.textContent.trim();
    }
    const label = optionRow.querySelector('[data-region="answer-label"], label');
    if (!label) return '';
    return label.textContent.replace(/^[A-Z]\.\s*/i, '').trim();
  }

  function extractQuestion(queEl) {
    if (!queEl) return null;
    const qtextEl = queEl.querySelector('.qtext');
    const questionText = qtextEl ? qtextEl.textContent.replace(/\s+/g, ' ').trim() : '';

    if (queEl.classList.contains('match')) {
      const rows = [];
      Array.from(queEl.querySelectorAll('.answer tr')).forEach((tr, index) => {
        const promptEl = tr.querySelector('td.text');
        const selectEl = tr.querySelector('td.control select, select');
        if (!promptEl || !selectEl) return;
        const options = Array.from(selectEl.options)
          .filter((opt) => opt.value !== '' && opt.value !== '0' && !/escolher|choose/i.test(opt.textContent.trim()))
          .map((opt) => opt.textContent.trim());
        if (options.length > 0) {
          rows.push({
            index,
            prompt: promptEl.textContent.replace(/\s+/g, ' ').trim(),
            options,
            selectEl,
          });
        }
      });
      if (rows.length === 0) return null;
      return { questionType: 'matching', containerEl: queEl, question: questionText, rows };
    }

    if (queEl.classList.contains('shortanswer') || queEl.classList.contains('numerical')) {
      const textInput = queEl.querySelector('.answer input[type="text"], .answer input:not([type="hidden"])');
      if (!textInput) return null;
      return {
        questionType: queEl.classList.contains('numerical') ? 'numerical' : 'shortanswer',
        containerEl: queEl,
        question: questionText,
        textInput,
      };
    }

    const optionRows = [...new Set(Array.from(queEl.querySelectorAll('.answer > div[class^="r"], .answer .r0, .answer .r1')))];
    const options = [];
    for (const row of optionRows) {
      const input = row.querySelector('input[type="radio"], input[type="checkbox"]');
      if (!input) continue;
      options.push({ index: options.length, text: getOptionText(row), row, input });
    }
    if (options.length === 0) return null;

    const isMultipleAnswer = options[0].input.type === 'checkbox';
    const requiredAnswers = isMultipleAnswer ? root.AvaPrompts.detectRequiredAnswers(questionText) : 1;
    return {
      questionType: 'mcq',
      containerEl: queEl,
      question: questionText,
      options,
      isMultipleAnswer,
      requiredAnswers,
    };
  }

  const moodleAdapter = {
    id: 'moodle',
    matches(loc, doc) {
      const path = (loc && loc.pathname) || '';
      if (/\/mod\/quiz\/(?:attempt|summary)\.php/i.test(path)) return true;
      return Boolean(doc && doc.body && doc.body.classList && doc.body.classList.contains('path-mod-quiz'));
    },
    isQuestionPage(loc) {
      return /\/mod\/quiz\/attempt\.php/i.test((loc && loc.pathname) || '');
    },
    isSummaryPage(loc) {
      return /\/mod\/quiz\/summary\.php/i.test((loc && loc.pathname) || '');
    },
    getAttemptId(loc) {
      try {
        return new URL(loc.href).searchParams.get('attempt') || '';
      } catch {
        return '';
      }
    },
    getQuestions(doc) {
      return Array.from(doc.querySelectorAll('.que')).map(extractQuestion).filter(Boolean);
    },
    async extractImages(qData) {
      if (!qData || !qData.containerEl) return [];
      const imgs = Array.from(qData.containerEl.querySelectorAll('.qtext img, .answer img'));
      return root.AvaMedia.extractImagesFromElements(imgs, {
        maxImages: 3,
        minSize: 48,
        ignorePattern: MOODLE_ICON_IGNORE,
      });
    },
    applyAnswer(qData, result, autoSelect, ui) {
      const el = qData.containerEl;
      ui.clearHighlights(el);

      if (qData.questionType === 'matching') {
        const summary = result.rowAnswers.map((r) => `${r.index + 1}: ${r.option}`).join(' | ');
        ui.showBanner(el, `✓ AvaAI: ${summary}`);
        if (!autoSelect) return;
        for (const ans of result.rowAnswers) {
          const row = qData.rows[ans.index];
          if (!row || !row.selectEl) continue;
          const opt = Array.from(row.selectEl.options).find(
            (o) => o.textContent.trim().toLowerCase() === ans.option.toLowerCase()
          );
          if (opt) {
            row.selectEl.value = opt.value;
            row.selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
        return;
      }

      if (qData.questionType === 'shortanswer' || qData.questionType === 'numerical') {
        ui.showBanner(el, `✓ AvaAI: ${result.answerText}`);
        if (autoSelect && qData.textInput) {
          qData.textInput.value = result.answerText;
          qData.textInput.dispatchEvent(new Event('input', { bubbles: true }));
          qData.textInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }

      const indices = Array.isArray(result.answerIndex) ? result.answerIndex : [result.answerIndex];
      const letters = indices.map((i) => String.fromCharCode(65 + i)).join(', ');
      ui.showBanner(el, `✓ AvaAI: ${letters}`);

      for (const idx of indices) {
        const opt = qData.options[idx];
        if (!opt) continue;
        opt.row.classList.add('ava-ai-correct-option');
        if (autoSelect) {
          if (!opt.input.checked) {
            opt.input.click();
          }
          if (!opt.input.checked) {
            opt.input.checked = true;
          }
          opt.input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    },
    getNextButton(doc) {
      return doc.querySelector(
        '#mod_quiz-next-nav, form#responseform input[name="next"], form#responseform button[name="next"], .submitbtns input.mod_quiz-next-nav, .submitbtns button.mod_quiz-next-nav'
      );
    },
  };

  if (root.AvaAdapters) root.AvaAdapters.register(moodleAdapter);
  root.AvaMoodleAdapter = moodleAdapter;
  if (typeof module !== 'undefined') module.exports = moodleAdapter;
})(typeof globalThis !== 'undefined' ? globalThis : self);
