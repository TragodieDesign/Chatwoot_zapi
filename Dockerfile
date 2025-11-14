FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --production || true

COPY server.js ./

ENV PORT=3002
EXPOSE 3002

CMD ["npm", "start"]

