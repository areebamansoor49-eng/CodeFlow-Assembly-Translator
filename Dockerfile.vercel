
FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
COPY backend ./backend
COPY server ./server
COPY frontend ./frontend

RUN g++ -std=c++17 -O2 -Wall -Wextra -Ibackend \
    backend/main.cpp \
    backend/lexer.cpp \
    backend/parser.cpp \
    backend/tac_generator.cpp \
    backend/high_level_generator.cpp \
    -o backend/compiler

ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "server/server.js"]
