# AvaAI

Extensão MV3 (Chrome e Firefox) para leitura e resolução assistida de questionários em portais Moodle (`/mod/quiz/*`).

## Estrutura

- `manifest.json` — Manifesto MV3 compatível com Chrome e Firefox (`browser_specific_settings.gecko`).
- `src/core/` — Prompts, parsing de respostas e captura de imagens.
- `src/adapters/` — Registro de adaptadores LMS e implementação para Moodle (`moodle.js`).
- `src/providers/` — Clientes de provedores de IA (`gemini.js`, `openai.js`, `web-ai.js`).
- `src/background/` — Service worker que roteia requisições aos provedores.
- `src/content/` — Toolbar, destaque visual e orquestrador de página.
- `src/popup/` — Interface de configuração (provedor, modelo, chave de API).
- `styles/` — CSS da barra flutuante e banners nas questões.
- `tests/` — Testes unitários com `node --test`.
- `docs/architecture.md` — Detalhes da arquitetura e guia de extensão.

## Instalação local

### Chrome / Chromium / Edge
1. Acesse `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta `AvaAI`.

### Firefox
1. Acesse `about:debugging#/runtime/this-firefox`.
2. Clique em **Carregar extensão temporária...**.
3. Selecione o arquivo `AvaAI/manifest.json`.

## Uso

1. Abra o popup da extensão e configure o **Modo dos botões na página** (`Destacar na tela` ou `Auto-marcar`), o modelo e as chaves de API (`Gemini` ou `OpenAI`).
2. Acesse um questionário no portal Moodle (`/mod/quiz/attempt.php`).
3. Use os 4 botões flutuantes no topo direito da página:
   - **Gemini** / **GPT**: executam apenas na página atual usando o modo salvo no popup (`Destacar` ou `Auto-marcar`).
   - **Web AI**: abre um menu para escolher **ChatGPT Web** ou **Gemini Web**, enviando o prompt na página atual pela aba web logada (sem chave de API).
   - **Auto (⚡)**: gatilho explícito do modo **100% Automático**, permitindo escolher **Gemini (API)** ou **ChatGPT (API)**, com pausas cadenciadas antes de avançar páginas até `summary.php`.

## Verificação

```bash
node --test "tests/*.test.js"
```
