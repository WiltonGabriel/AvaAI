// Orchestrates quiz solving using the matched LMS adapter and AvaUI.
(function (root) {
  const AUTO_SOLVE_KEY = 'avaAiAutoSolve';
  let localStopRequested = false;

  function randomDelay(minMs, maxMs) {
    return Math.floor(minMs + Math.random() * (maxMs - minMs + 1));
  }

  async function sleepCancellable(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (localStopRequested) return false;
      await new Promise((r) => setTimeout(r, Math.min(150, Math.max(0, end - Date.now()))));
    }
    return !localStopRequested;
  }

  async function requestAnswer(adapter, qData, modelType) {
    const isWebProvider = modelType === 'chatgpt-web' || modelType === 'gemini-web';
    const images = isWebProvider ? [] : await adapter.extractImages(qData);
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

  async function isAutoSolveRunning() {
    const state = await chrome.storage.local.get(AUTO_SOLVE_KEY);
    return Boolean(state[AUTO_SOLVE_KEY] && state[AUTO_SOLVE_KEY].running);
  }

  async function stopAutoSolve() {
    localStopRequested = true;
    await chrome.storage.local.remove(AUTO_SOLVE_KEY);
    root.AvaUI.setAutoButtonRunning(false);
    root.AvaUI.showToast('AvaAI parado pelo usuário.');
    root.AvaUI.hideToastAfter(3000);
  }

  async function runPageSolve(adapter, modelType, modeOverride = null) {
    localStopRequested = false;
    const settings = await chrome.storage.sync.get({ solveMode: 'suggest' });
    const storedPageMode = settings.solveMode === 'auto_fill' ? 'auto_fill' : 'suggest';
    const solveMode = modeOverride || storedPageMode;
    const autoSelect = solveMode === 'auto_fill' || solveMode === 'auto_solve';
    const autoAdvance = solveMode === 'auto_solve';

    const questions = adapter.getQuestions(document);
    if (questions.length === 0) {
      if (autoAdvance) {
        await chrome.storage.local.remove(AUTO_SOLVE_KEY);
        root.AvaUI.setAutoButtonRunning(false);
      }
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
      root.AvaUI.setAutoButtonRunning(true);
    }

    for (let i = 0; i < questions.length; i++) {
      if (localStopRequested) return;
      if (autoAdvance && i > 0) {
        const betweenOk = await sleepCancellable(randomDelay(700, 1300));
        if (!betweenOk) return;
      }
      root.AvaUI.showToast(`AvaAI (${modelType}): questão ${i + 1}/${questions.length}…`, {
        showStop: autoAdvance,
        onStop: stopAutoSolve,
      });
      const res = await requestAnswer(adapter, questions[i], modelType);
      if (localStopRequested) return;
      adapter.applyAnswer(questions[i], res, autoSelect, root.AvaUI);
    }

    if (autoAdvance && !localStopRequested) {
      const nextBtn = adapter.getNextButton(document);
      if (nextBtn) {
        const waitMs = randomDelay(1800, 2800);
        root.AvaUI.showToast(`Marcado! Avançando em ${(waitMs / 1000).toFixed(1)}s…`, {
          showStop: true,
          onStop: stopAutoSolve,
        });
        const ok = await sleepCancellable(waitMs);
        if (!ok) return;
        nextBtn.click();
        return;
      }
      await chrome.storage.local.remove(AUTO_SOLVE_KEY);
      root.AvaUI.setAutoButtonRunning(false);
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

    root.AvaUI.mountToolbar({
      isAutoRunning: isAutoSolveRunning,
      onStopAuto: stopAutoSolve,
      onProviderClick: async (modelType, btn, origIcon) => {
        if (await isAutoSolveRunning()) {
          await stopAutoSolve();
          return;
        }

        btn.disabled = true;
        btn.innerHTML = root.AvaUI.ICONS.stop;
        try {
          await runPageSolve(adapter, modelType);
        } catch (err) {
          await chrome.storage.local.remove(AUTO_SOLVE_KEY);
          root.AvaUI.setAutoButtonRunning(false);
          root.AvaUI.showToast('Erro: ' + err.message);
          root.AvaUI.hideToastAfter(6000);
        } finally {
          btn.disabled = false;
          btn.innerHTML = origIcon;
        }
      },
      onAutoStart: async (modelType) => {
        try {
          await runPageSolve(adapter, modelType, 'auto_solve');
        } catch (err) {
          await chrome.storage.local.remove(AUTO_SOLVE_KEY);
          root.AvaUI.setAutoButtonRunning(false);
          root.AvaUI.showToast('Erro: ' + err.message);
          root.AvaUI.hideToastAfter(6000);
        }
      },
    });

    const localState = await chrome.storage.local.get(AUTO_SOLVE_KEY);
    const autoState = localState[AUTO_SOLVE_KEY];
    if (autoState && autoState.running && (!autoState.attemptId || autoState.attemptId === adapter.getAttemptId(window.location))) {
      localStopRequested = false;
      root.AvaUI.setAutoButtonRunning(true);
      root.AvaUI.showToast(`AvaAI (${autoState.modelType}): preparando questão…`, {
        showStop: true,
        onStop: stopAutoSolve,
      });
      const ok = await sleepCancellable(randomDelay(1200, 2000));
      if (!ok) return;
      try {
        await runPageSolve(adapter, autoState.modelType, 'auto_solve');
      } catch (err) {
        await chrome.storage.local.remove(AUTO_SOLVE_KEY);
        root.AvaUI.setAutoButtonRunning(false);
        root.AvaUI.showToast('Erro: ' + err.message);
        root.AvaUI.hideToastAfter(6000);
      }
      return;
    }

    const syncSettings = await chrome.storage.sync.get({ autoRunOnLoad: false, solveMode: 'suggest' });
    if (syncSettings.autoRunOnLoad) {
      const pageMode = syncSettings.solveMode === 'auto_fill' ? 'auto_fill' : 'suggest';
      try {
        await runPageSolve(adapter, 'gemini', pageMode);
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
