# agent.md — Guia para Agentes de IA

Este repositório contém a extensão **AvaAI** (Manifest V3 para Chrome e Firefox).

## Regras de Arquitetura

1. **Responsabilidade única (SRP)**:
   - Lógica pura de prompt/parsing pertence a `src/core/prompts.js` (sem dependência de DOM quando possível, exportando via UMD para `window`/`self` e `module.exports` para Node).
   - Captura de mídia pertence a `src/core/media.js`.
   - Seletores e manipulação do DOM de um LMS específico pertencem exclusivamente ao seu adaptador em `src/adapters/`.
   - Chamadas HTTP/API ou automação de provedores pertencem a `src/providers/`.
   - Estado de UI, banners e toolbar pertencem a `src/content/ui.js`.
   - Orquestração de fluxo e persistência de auto-resolução pertencem a `src/content/runner.js`.

2. **Compatibilidade Chrome + Firefox (MV3)**:
   - Nunca usar APIs exclusivas do Chrome sem fallback ou que quebrem no Firefox (ex.: evitar `chrome.debugger`).
   - Manter `browser_specific_settings.gecko` no `manifest.json`.
   - O `service-worker.js` carrega módulos de `src/core/` e `src/providers/` via `importScripts('/src/...')`. Todos os módulos compartilhados devem suportar execução em `ServiceWorkerGlobalScope`, `Window` e Node (`typeof globalThis !== 'undefined'`).

3. **Módulos sem bundler**:
   - O projeto roda diretamente sem etapa de build.
   - A ordem de carregamento em `manifest.json` (`content_scripts[0].js`) deve respeitar as dependências:
     `core/*` -> `adapters/registry.js` -> `adapters/*.js` -> `content/ui.js` -> `content/runner.js`.

4. **Privacidade e segurança**:
   - Nunca gravar chaves de API, tokens ou credenciais no repositório.
   - Não adicionar telemetria, analytics ou dependências externas desnecessárias.

## Comandos de Verificação

Sempre execute após alterações:

```bash
node --check src/core/prompts.js && \
node --check src/core/media.js && \
node --check src/adapters/registry.js && \
node --check src/adapters/moodle.js && \
node --check src/providers/gemini.js && \
node --check src/providers/openai.js && \
node --check src/providers/web-ai.js && \
node --check src/background/service-worker.js && \
node --check src/content/ui.js && \
node --check src/content/runner.js && \
node --check src/popup/popup.js && \
node --test "tests/*.test.js"
```

Verifique também se todos os arquivos referenciados em `manifest.json` existem no disco.
