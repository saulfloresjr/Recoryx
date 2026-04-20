# Contributing to Recoryx

Thanks for contributing.

## Development Setup

```bash
npm install
cp .env.example .env
```

Set `OPENAI_API_KEY` in `.env` before running indexing, search, context, or benchmark commands.

## Common Commands

```bash
npm run build
npm run index
npm run search -- "your query"
npm run chunks
npm run context
npm run benchmark -- "your query"
```

## Contribution Guidelines

- keep changes focused and minimal
- preserve the local-first and inspectable design of the project
- update `README.md` when behavior or setup changes
- avoid committing personal notes, generated indexes, or local environment files

## Pull Requests

- explain what changed and why
- mention any user-facing behavior changes
- include verification steps or commands you ran
