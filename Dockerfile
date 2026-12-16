# CuidaGo standalone — única dependência: pg (Postgres permanente).
FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache tesseract-ocr tesseract-ocr-data-por tesseract-ocr-data-eng poppler-utils
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
