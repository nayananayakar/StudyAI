FROM node:20-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production

COPY package.json ./
COPY backend/package.json backend/package-lock.json ./backend/

RUN npm --prefix backend ci --omit=dev

COPY backend ./backend
COPY frontend ./frontend

RUN mkdir -p /app/backend/storage/uploads /app/backend/storage/temp

EXPOSE 8080

CMD ["sh", "-c", "npm run migrate && npm start"]
