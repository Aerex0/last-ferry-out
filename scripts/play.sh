#!/bin/sh
# Serves the game and opens it in its own window on the discrete GPU when there is one.
port=${PORT:-8080}
root=$(dirname "$0")/..
url=http://localhost:$port/

for name in brave google-chrome-stable google-chrome chromium; do
  browser=$(command -v "$name") && break
done
if [ -z "$browser" ]; then
  echo "No Chromium-based browser found. Run 'npm start' and open $url in any browser." >&2
  exit 1
fi

npx --yes http-server "$root" -p "$port" -a 127.0.0.1 -c-1 -s &
server=$!
trap 'kill $server 2>/dev/null' EXIT
trap 'exit 130' INT TERM
sleep 2
if ! kill -0 "$server" 2>/dev/null; then
  echo "Port $port is in use. Try PORT=8090 npm run play." >&2
  exit 1
fi

set -- --user-data-dir="${XDG_CACHE_HOME:-$HOME/.cache}/last-ferry-out" --no-first-run --start-maximized --app="$url"
# Chromium only reaches the NVIDIA chip through Vulkan, which its Wayland backend does not support.
[ -e /proc/driver/nvidia/version ] && set -- --ozone-platform=x11 --use-angle=vulkan "$@"
"$browser" "$@"
