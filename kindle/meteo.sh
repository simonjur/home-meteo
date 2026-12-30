#!/bin/sh
# Shows the meteostation image on a jailbroken Kindle.
# Usage: sh meteo.sh once|start|stop|status

DIR=$(cd "$(dirname "$0")" && pwd)
IMAGE=/tmp/meteo.png
PID_FILE=/tmp/meteo.pid
LOG=/tmp/meteo.log

INTERVAL=60
FULL_REFRESH_EVERY=15
if [ ! -f "$DIR/meteo.conf" ]; then
  echo "Missing $DIR/meteo.conf, create it from meteo.conf.example" >&2
  exit 1
fi
. "$DIR/meteo.conf"

find_fbink() {
  for candidate in "$(command -v fbink)" /mnt/us/libkh/bin/fbink /mnt/us/koreader/fbink; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      echo "$candidate"
      return
    fi
  done
}

# $1 = full: flash the whole screen
show() {
  FBINK=$(find_fbink)
  if [ -n "$FBINK" ]; then
    if [ "$1" = full ]; then
      "$FBINK" -q -f -g file="$IMAGE"
    else
      "$FBINK" -q -g file="$IMAGE"
    fi
  elif [ "$1" = full ]; then
    eips -f -g "$IMAGE"
  else
    eips -g "$IMAGE"
  fi
}

# Downloads to a temporary file, so a failed download never replaces a good image.
update() {
  if curl -sSf -m 20 -o "$IMAGE.new" "$URL"; then
    mv "$IMAGE.new" "$IMAGE"
    show "$1"
  else
    echo "$(date) download failed: $URL" >&2
    return 1
  fi
}

keep_awake() {
  lipc-set-prop com.lab126.powerd preventScreenSaver "$1"
}

is_running() {
  [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

# True if another copy runs, for example one started at boot.
is_other_running() {
  is_running && [ "$(cat "$PID_FILE")" != $$ ]
}

run_loop() {
  if is_other_running; then echo "Already running"; exit 0; fi
  echo $$ >"$PID_FILE"
  trap 'keep_awake 0; rm -f "$PID_FILE"; exit 0' TERM INT
  count=0
  while true; do
    keep_awake 1
    if [ $((count % FULL_REFRESH_EVERY)) -eq 0 ]; then update full; else update partial; fi
    count=$((count + 1))
    # Wake just after the start of the next interval, so the clock is not late.
    sleep $((INTERVAL - $(date +%s) % INTERVAL + 1)) &
    wait $!
  done
}

case "$1" in
  once)
    update full
    ;;
  start)
    if is_running; then echo "Already running"; exit 0; fi
    # Ignore hangup, so the loop keeps running after the SSH session ends.
    (trap '' HUP; exec sh "$DIR/meteo.sh" loop) </dev/null >"$LOG" 2>&1 &
    echo $! >"$PID_FILE"
    echo "Started, log: $LOG"
    ;;
  loop)
    run_loop
    ;;
  stop)
    if is_running; then kill "$(cat "$PID_FILE")"; echo "Stopped"; else echo "Not running"; fi
    ;;
  status)
    if is_running; then echo "Running"; else echo "Not running"; fi
    ;;
  *)
    echo "Usage: sh meteo.sh once|start|stop|status" >&2
    exit 1
    ;;
esac
