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

1. Abra o popup da extensão e escolha o provedor (`Gemini`, `ChatGPT API` ou `ChatGPT Web`) e configure a chave de API quando aplicável.
2. Acesse um questionário no portal Moodle (`/mod/quiz/attempt.php`).
3. Use a barra no topo direito da página:
   - **Sugerir**: analisa as questões da página atual e destaca a resposta sugerida sem marcar os campos.
   - **Marcar página**: analisa e marca automaticamente as alternativas na página atual.
   - **Auto-resolver**: marca a página atual e avança pelas próximas páginas até a tela de resumo (`summary.php`).

## Verificação

```bash
node --test "tests/*.test.js"
```
