# TUSS Search Pro

Este projeto é uma interface de busca para a terminologia médica TUSS (Terminologia Unificada da Saúde Suplementar).

## Arquivos principais

- `index.html` — interface do usuário e layout principal.
- `app.js` — lógica de autocomplete, busca, favoritos, histórico e integração com a API de IA.
- `openapi.json` — especificação da API usada neste projeto.


## Como usar

1. Abra `index.html` no navegador.
2. Digite um código ou nome de procedimento no campo de busca.
3. Selecione uma opção do dropdown para preencher a busca e executar a pesquisa.
4. Clique em uma entrada para ver os detalhes do procedimento.

## Recursos

- Autocomplete de procedimentos conforme o usuário digita.
- Favoritos persistentes no `localStorage`.
- Histórico de buscas armazenado no `localStorage`.
- Modal de detalhes de procedimento.
- Integração com IA via Groq para perguntas sobre TUSS.

## Observações

- Recomenda-se executar o projeto em um servidor local ao invés de abrir diretamente via `file://`, pois navegadores podem bloquear chamadas de rede ou apresentar avisos de segurança.
- A API utilizada para busca TUSS é:
  - `https://brasilapi.com.br/api/tuss/v1`

## Executar localmente

Se tiver Python instalado, execute no terminal dentro da pasta `TUSS`:

```bash
python -m http.server 8000
```

Abra em:

```
http://localhost:8000
```
