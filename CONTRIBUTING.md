# Contributing

Thanks for your interest in improving Recoryx.

## Before You Open A PR

- open an issue for bugs, regressions, or feature proposals
- keep changes focused and small when possible
- avoid committing secrets, private notes, or local `.env` files
- use `npm run export:oss -- --dry-run` if you need to verify what is safe to publish

## Local Setup

```bash
npm install
cp .env.example .env
```

Add your OpenAI API key to `.env`, then run:

```bash
npm run index
npm run search -- "test query"
```

## Pull Requests

- describe the problem being solved
- explain any behavior changes
- include reproduction steps for bug fixes
- update documentation when commands or workflows change

## Support And Contact

- use GitHub Issues for bugs and feature requests
- use X for general questions or contact: https://x.com/saulfloresjr

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
