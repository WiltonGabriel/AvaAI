// Orchestrates quiz solving using the matched LMS adapter and AvaUI.
(function (root) {
  const AUTO_SOLVE_KEY = 'avaAiAutoSolve';
  let localStopRequested = false;

  async function requestAnswer(adapter, qData, modelType) {
    const images = modelType === 'chatgpt-web' ? [] : await adapter.extractImages(qData);
    const payload =
      qData.questionType === 'matching'
        ? {
            action: 'getAnswer',
            questionType: 'matching',
            rows: qData.rows.map((r) => ({ prompt: r.prompt, options: r.options })),
            modelType,
            images,
          }
        : qData.questionType === 'shortanswer' || qData.questionType === 'numerical'
        ? {
            action: 'getAnswer',
            questionType: qData.questionType,
            question: qData.question,
            modelType,
            images,
          }
        : {
            action: 'getAnswer',
            questionType: 'mcq',
            question: qData.question,
            options: qData.options.map((o) => o.text),
            isMultipleAnswer: qData.isMultipleAnswer,
            requiredAnswers: qData.requiredAnswers,
            modelType,
            images,
          };

    const response = await chrome.runtime.sendMessage(payload);
    if (!response || !response.success) {
      throw new Error((response && response.error) || 'Failed to get AI response.');
    }
    return response;
  }

  async function stopAutoSolve() {
    localStopRequested = true;
    await chrome.storage.local.remove(AUTO_SOLVE_KEY);
    root.AvaUI.showToast('AvaAI parado pelo usuário.');
    root.AvaUI.hideToastAfter(3000);
  }

  async function runPageSolve(adapter, modelType, modeOverride = null) {
    localStopRequested = false;
    const settings = await chrome.storage.sync.get({ solveMode: 'suggest' });
    const solveMode = modeOverride || settings.solveMode || 'suggest';
    const autoSelect = solveMode === 'auto_fill' || solveMode === 'auto_solve';
    const autoAdvance = solveMode === 'auto_solve';

    const questions = adapter.getQuestions(document);
    if (questions.length === 0) {
      root.AvaUI.showToast('Nenhuma questão encontrada nesta página.');
      root.AvaUI.hideToastAfter(3000);
      return;
    }

    if (autoAdvance) {
      await chrome.storage.local.set({
        [AUTO_SOLVE_KEY]: {
          running: true,
          modelType,
          attemptId: adapter.getAttemptId(window.location),
        },
      });
    }

    for (let i = 0; i < questions.length; i++) {
      if (localStopRequested) return;
      root.AvaUI.showToast(`AvaAI (${modelType}): questão ${i + 1}/${questions.length}…`, {
        showStop: autoAdvance,
        onStop: stopAutoSolve,
      });
      const res = await requestAnswer(adapter, questions[i], modelType);
      adapter.applyAnswer(questions[i], res, autoSelect, root.AvaUI);
    }

    if (autoAdvance && !localStopRequested) {
      const nextBtn = adapter.getNextButton(document);
      if (nextBtn) {
        root.AvaUI.showToast('Avançando para a próxima página…', { showStop: true, onStop: stopAutoSolve });
        nextBtn.click();
        return;
      }
      await chrome.storage.local.remove(AUTO_SOLVE_KEY);
    }

    root.AvaUI.showToast(
      autoSelect
        ? `Concluído (${questions.length} questão(ões) marcada(s)).`
        : `Sugestões exibidas para ${questions.length} questão(ões).`
    );
    root.AvaUI.hideToastAfter(4000);
  }

  async function init() {
    const adapter = root.AvaAdapters.resolve(window.location, document);
    if (!adapter) return;

    if (adapter.isSummaryPage(window.location)) {
      const state = await chrome.storage.local.get(AUTO_SOLVE_KEY);
      if (state[AUTO_SOLVE_KEY] && state[AUTO_SOLVE_KEY].running) {
        await chrome.storage.local.remove(AUTO_SOLVE_KEY);
        root.AvaUI.showToast('✓ Questionário preenchido! Revise e finalize manualmente.');
        root.AvaUI.hideToastAfter(8000);
      }
      return;
    }

    if (!adapter.isQuestionPage(window.location)) return;

    root.AvaUI.mountToolbar(async (modelType, btn, origIcon) => {
      const state = await chrome.storage.local.get(AUTO_SOLVE_KEY);
      if (state[AUTO_SOLVE_KEY] && state[AUTO_SOLVE_KEY].running) {
        await stopAutoSolve();
        btn.innerHTML = origIcon;
        return;
      }

      btn.disabled = true;
      btn.innerHTML = root.AvaUI.ICONS.stop;
      try {
        await runPageSolve(adapter, modelType);
      } catch (err) {
        await chrome.storage.local.remove(AUTO_SOLVE_KEY);
        root.AvaUI.showToast('Erro: ' + err.message);
        root.AvaUI.hideToastAfter(6000);
      } finally {
        btn.disabled = false;
        btn.innerHTML = origIcon;
      }
    });

    const localState = await chrome.storage.local.get(AUTO_SOLVE_KEY);
    const autoState = localState[AUTO_SOLVE_KEY];
    if (autoState && autoState.running && (!autoState.attemptId || autoState.attemptId === adapter.getAttemptId(window.location))) {
      try {
        await runPageSolve(adapter, autoState.modelType, 'auto_solve');
      } catch (err) {
        await chrome.storage.local.remove(AUTO_SOLVE_KEY);
        root.AvaUI.showToast('Erro: ' + err.message);
        root.AvaUI.hideToastAfter(6000);
      }
      return;
    }

    const syncSettings = await chrome.storage.sync.get({ autoRunOnLoad: false, solveMode: 'suggest' });
    if (syncSettings.autoRunOnLoad && syncSettings.solveMode !== 'auto_solve') {
      try {
        await runPageSolve(adapter, 'gemini', syncSettings.solveMode);
      } catch (err) {
        root.AvaUI.showToast('AvaAI: ' + err.message);
        root.AvaUI.hideToastAfter(5000);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
