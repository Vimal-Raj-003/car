FROM nginx:alpine
COPY nginx-site.conf /etc/nginx/conf.d/default.conf
COPY index.html about.html admin.html styles.css admin.css cinema.js admin.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
EXPOSE 80
