# HR dashboard frontend

## Requirements

Use Node.js 22 (`nvm use` reads `.nvmrc`). The backend in `../backend` needs the same version.

## Local setup

1. Run `npm install` in this directory and in `../backend`.
2. Configure the backend with its `.env.example`. Keep local `.env` files out of Git.
3. Start the backend with `npm run dev` in `../backend`.
4. Set `VITE_API_URL` in this directory's local `.env` if the API is not at `http://localhost:4000/api`.
5. Run `npm run dev` here and open the URL printed by Vite.

## Checks

Run `npm run lint` and `npm run build` for the frontend; run `npm run test:unit` in the backend. These checks need Node.js 22.
