# CuidaGo standalone — zero dependências, por isso NÃO há `npm install` aqui.
FROM node:20-alpine
WORKDIR /app
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
