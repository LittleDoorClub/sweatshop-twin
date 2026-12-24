#!/bin/bash
set -euo pipefail

export XAUTHORITY="$XDG_RUNTIME_DIR/Xauthority"
export BROWSER=/usr/bin/firefox
umask 077
touch "$XAUTHORITY"
xauth -f "$XAUTHORITY" add "$DISPLAY" . "$(mcookie)"
Xvfb "$DISPLAY" -screen 0 1280x800x24 -nolisten tcp -auth "$XAUTHORITY" &
for attempt in {1..80}; do
  if xdpyinfo >/dev/null 2>&1; then break; fi
  sleep .15
done
xdpyinfo >/dev/null

mkdir -p "$HOME/.config" "$HOME/.local/share/keyrings"
cat > "$HOME/.config/mimeapps.list" <<'MIME'
[Default Applications]
x-scheme-handler/http=firefox.desktop
x-scheme-handler/https=firefox.desktop
text/html=firefox.desktop
MIME
# The password is injected from Cloudflare Secrets and never stored with the profile.
printf '%s' "$ORCA_KEYRING_PASSWORD" | gnome-keyring-daemon --unlock --components=secrets >/dev/null
unset ORCA_KEYRING_PASSWORD
openbox &
x11vnc -display "$DISPLAY" -auth "$XAUTHORITY" -localhost -rfbport 5900 -nopw -forever -shared -quiet &
websockify --web /usr/share/novnc 6080 127.0.0.1:5900 &
exec /opt/orca/AppRun
