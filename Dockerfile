FROM nginx:alpine
COPY nginx-site.conf /etc/nginx/conf.d/default.conf
COPY index.html about.html styles.css cinema.js /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
EXPOSE 80
