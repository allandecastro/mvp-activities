# A Chromium you sign in to from your own browser (noVNC page on port 6080). The server reaches it
# over the DevTools protocol on port 9222, which stays on the private Docker network.
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium xvfb x11vnc novnc websockify socat tini \
    ca-certificates fonts-liberation fonts-noto-color-emoji \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -m -u 1000 browser \
 && mkdir -p /home/browser/profile && chown browser:browser /home/browser/profile
COPY docker/browser-start.sh /usr/local/bin/browser-start.sh
RUN sed -i 's/\r$//' /usr/local/bin/browser-start.sh && chmod 755 /usr/local/bin/browser-start.sh
USER browser
ENV DISPLAY=:1
EXPOSE 5900 6080 9222
VOLUME /home/browser/profile
ENTRYPOINT ["tini", "--", "/usr/local/bin/browser-start.sh"]
