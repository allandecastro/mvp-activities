#!/bin/sh
# Starts the screen, the noVNC page, the DevTools relay and Chromium. Chromium restarts if its
# window is closed, so the container keeps working.
set -eu

if [ -z "${VNC_PASSWORD:-}" ]; then
  echo "Set VNC_PASSWORD: it protects the page where you sign in." >&2
  exit 1
fi

if [ ! -w "$HOME/profile" ]; then
  echo "The browser profile volume is not writable by this user ($(id -u)): check its owner." >&2
  exit 1
fi

mkdir -p "$HOME/.vnc"
x11vnc -storepasswd "$VNC_PASSWORD" "$HOME/.vnc/passwd" >/dev/null

# A restarted container keeps its /tmp: remove the screen lock of the previous run, or Xvfb
# refuses to start and nothing else can.
rm -f /tmp/.X1-lock /tmp/.X11-unix/X1
Xvfb :1 -screen 0 1280x900x24 -nolisten tcp &
i=0
while [ ! -e /tmp/.X11-unix/X1 ] && [ $i -lt 100 ]; do sleep 0.1; i=$((i + 1)); done
# Both ways in ask for the password: noVNC (a web page) on 6080, and VNC on 5900 for a desktop
# client. docker-compose.yml publishes them on 127.0.0.1 only.
x11vnc -display :1 -rfbauth "$HOME/.vnc/passwd" -rfbport 5900 -forever -shared -quiet &
websockify --web /usr/share/novnc 6080 127.0.0.1:5900 >/dev/null 2>&1 &
# Chromium listens on loopback only (it ignores other addresses): relay it for the server container.
socat TCP-LISTEN:9222,fork,reuseaddr TCP:127.0.0.1:9223 &

# --no-sandbox: the Chromium sandbox needs user namespaces that Docker's default profile blocks.
# The container itself is the isolation boundary here.
while true; do
  # A lock left by the previous run of this container (restart, reboot) would stop Chromium.
  # Only this container uses the profile, and Chromium is not running at this point.
  rm -f "$HOME/profile/SingletonLock" "$HOME/profile/SingletonSocket" "$HOME/profile/SingletonCookie"
  chromium --user-data-dir="$HOME/profile" --remote-debugging-port=9223 \
    --no-first-run --no-default-browser-check --password-store=basic \
    --no-sandbox --disable-dev-shm-usage --start-maximized about:blank >/dev/null 2>&1 || true
  sleep 2
done
