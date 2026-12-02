# Arquitetura do AvaAI

O projeto segue o princípio de responsabilidade única (SRP), separando domínio de perguntas, integração com LMS, provedores de IA, interface de página e background worker.

## Camadas

```
src/
├── core/
│   ├── prompts.js        # Construção de prompts, parsing de respostas e payloads multimodais
│   └── media.js          # Detecção de visibilidade e captura de imagens em base64
├── adapters/
│   ├── registry.js       # Registro e resolução de adaptadores por URL/DOM
│   └── moodle.js         # Extração de questões e aplicação de respostas no Moodle 4.x
├── providers/
│   ├── gemini.js         # Chamada à API Gemini (texto + imagens inline)
│   ├── openai.js         # Chamada à API OpenAI Chat Completions (texto + image_url)
│   └── web-ai.js         # Automação via aba web do ChatGPT ou Gemini Web (sem chave de API)
├── background/
│   └── service-worker.js # Roteamento de mensagens runtime para os provedores
├── content/
│   ├── ui.js             # Toolbar flutuante (4 botões + menus), toasts e banners
│   └── runner.js         # Orquestração da página, pausas cadenciadas e navegação
└── popup/
    ├── popup.html        # Formulário de configuração
    └── popup.js          # Leitura/gravação em chrome.storage.sync
```

## Fluxo de execução

1. `runner.js` resolve o adaptador ativo via `AvaAdapters.resolve(window.location, document)`.
2. Em páginas de tentativa (`isQuestionPage`), `AvaUI.mountToolbar` injeta 4 botões flutuantes: **Gemini**, **GPT**, **Web AI** (menu entre `ChatGPT Web` e `Gemini Web`) e **Auto (⚡)** (gatilho explícito do modo `auto_solve` escolhendo `Gemini (API)` ou `ChatGPT (API)`). O modo dos botões de página única (`suggest` ou `auto_fill`) e as chaves de API são lidos de `chrome.storage.sync`.
3. Ao acionar um provedor (ou na execução automática ao abrir a página, se habilitada), `runner.js` coleta as questões via `adapter.getQuestions(document)` e imagens via `adapter.extractImages(qData)`.
4. `runner.js` envia `chrome.runtime.sendMessage({ action: 'getAnswer', ... })` com os dados da questão para o `service-worker.js`.
5. `service-worker.js` lê as chaves em `chrome.storage.sync`, monta o prompt usando `AvaPrompts`, despacha para `AvaGeminiProvider`, `AvaOpenAiProvider` ou `AvaWebAiProvider` (`target: 'chatgpt'` ou `'gemini'`), faz o parsing (`AvaPrompts.parseAnswerLetters` / `parseMatchingAnswer`) e devolve `{ success: true, ... }`.
6. `runner.js` chama `adapter.applyAnswer(qData, result, autoSelect, AvaUI)`.
7. No modo `auto_solve`, o estado `{ running, modelType, attemptId }` é salvo em `chrome.storage.local` (`avaAiAutoSolve`) para sobreviver ao recarregamento de página do Moodle; pausas canceláveis são aplicadas entre questões e antes de clicar em `#mod_quiz-next-nav`, limpando o estado ao atingir `summary.php`.

## Como adicionar um novo LMS

1. Crie `src/adapters/<lms>.js` implementando a interface:
   - `id`: identificador único (`string`)
   - `matches(loc, doc)`: retorna `boolean`
   - `isQuestionPage(loc)` / `isSummaryPage(loc)`
   - `getAttemptId(loc)`
   - `getQuestions(doc)`
   - `extractImages(qData)`
   - `applyAnswer(qData, result, autoSelect, ui)`
   - `getNextButton(doc)`
2. Registre com `root.AvaAdapters.register(adapter)`.
3. Adicione o script em `manifest.json` (`content_scripts[0].js`) antes de `src/content/runner.js` e inclua o padrão de URL em `matches` se necessário.

## Como adicionar um novo provedor de IA

1. Crie `src/providers/<provider>.js` expondo `ask({ prompt, systemPrompt, apiKey, model, images })` (ou parâmetros específicos).
2. Importe via `importScripts` em `src/background/service-worker.js` e adicione o roteamento no handler `handleGetAnswer` (ação `getAnswer`).
3. Adicione a opção correspondente em `src/popup/popup.html` e `src/popup/popup.js`.

---

Inspirado conceitualmente no projeto [NetAIcad](https://github.com/misterzaidxpy/NetAIcad).
