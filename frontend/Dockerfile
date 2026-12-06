FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
# two separate builds: customer website and staff website
RUN SITE=shop npx vite build && SITE=staff npx vite build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/shop /usr/share/nginx/html/shop
COPY --from=build /app/dist/staff /usr/share/nginx/html/staff
EXPOSE 80 8081
