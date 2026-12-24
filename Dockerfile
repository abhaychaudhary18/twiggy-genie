FROM node:24-alpine
WORKDIR /app
COPY . .
RUN npm run build
ENV PORT=3000 DB_FILE=/data/twiggy.sqlite
RUN mkdir -p /data
EXPOSE 3000
CMD ["npm","start"]
