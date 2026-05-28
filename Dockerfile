# Shiluv Tetris — static site served by nginx
FROM nginx:alpine

# App assets
COPY index.html /usr/share/nginx/html/index.html
COPY style.css  /usr/share/nginx/html/style.css
COPY game.js    /usr/share/nginx/html/game.js
COPY assets/    /usr/share/nginx/html/assets/

# Custom nginx config (gzip + sane caching)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
