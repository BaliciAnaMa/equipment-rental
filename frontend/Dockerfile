# frontend/Dockerfile
# Multi-stage Dockerfile pentru producție și servire statică optimizată

# Etapa 1: Build artefacte statice React Vite
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Variabile la build
ARG VITE_API_URL=/api
ARG VITE_S3_PUBLIC_URL=/rentcam-media
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_S3_PUBLIC_URL=$VITE_S3_PUBLIC_URL

RUN npm run build

# Etapa 2: Server Nginx ușor pentru servire statică și reverse-proxy
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
