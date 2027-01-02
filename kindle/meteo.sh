#!/bin/sh
# Shows the meteostation image on a jailbroken Kindle.
# Usage: sh meteo.sh once|start|stop|status

DIR=$(cd "$(dirname "$0")" && pwd)
IMAGE=/tmp/meteo.png
AGE_IMAGE=/tmp/meteo-age.png
HEADERS=/tmp/meteo.headers
PID_FILE=/tmp/meteo.pid
LOG=/tmp/meteo.log
TOUCH_PROGRAM=/tmp/meteo-touch # /mnt/us may not allow running programs
TOUCH_PIPE=/tmp/meteo-touch.pipe

INTERVAL=60
FULL_REFRESH_EVERY=15
WIFI_INTERFACE=wlan0
TOUCH=1
RETURN_AFTER=300
SCREEN_WIDTH=1072
SCREEN_HEIGHT=1448
HOLD_TO_EXIT=5000 # milliseconds

board= # number of the shown board, empty without touch
touch_pid=
next_update=0 # seconds between updates in night mode, set by the server, otherwise 0
updated_at=0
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

# show <full|partial>: full flashes the whole screen
show() {
  local mode="$1"
  FBINK=$(find_fbink)
  if [ -n "$FBINK" ]; then
    if [ "$mode" = full ]; then
      "$FBINK" -q -f -g file="$IMAGE"
    else
      "$FBINK" -q -g file="$IMAGE"
    fi
  elif [ "$mode" = full ]; then
    eips -f -g "$IMAGE"
  else
    eips -g "$IMAGE"
  fi
}

# Draws the age of the data over the shown image.
show_age() { # show_age <left> <top>, in pixels
  local left="$1" top="$2"
  FBINK=$(find_fbink)
  if [ -n "$FBINK" ]; then
    "$FBINK" -q -g file="$AGE_IMAGE",x="$left",y="$top"
  else
    eips -g "$AGE_IMAGE" -x "$left" -y "$top"
  fi
}

# Value of a header in the last answer of the server.
header() {
  local name="$1"
  tr -d '\r' <"$HEADERS" | awk -v name="$name:" 'tolower($1) == tolower(name) { print $2, $3 }'
}

is_number() {
  case "$1" in ''|*[!0-9]*) return 1 ;; esac
}

# Wi-Fi signal in percent. The Kindle reports steps such as 4/5, the kernel reports dBm.
wifi_signal() {
  steps=$(lipc-get-prop com.lab126.wifid signalStrength 2>/dev/null)
  level=${steps%%/*}
  max=${steps##*/}
  if [ "$steps" != "$level" ] && is_number "$level" && is_number "$max" && [ "$max" -gt 0 ]; then
    echo $((level * 100 / max))
    return
  fi
  awk -v name="$WIFI_INTERFACE:" '$1 == name {
    dbm = $4 > 0 ? $4 - 256 : $4 + 0 # some drivers report an unsigned byte
    percent = 2 * (dbm + 100)
    if (percent > 100) percent = 100
    if (percent < 0) percent = 0
    printf "%d\n", percent
  }' /proc/net/wireless 2>/dev/null
}

# The image address with the state of the Kindle added. Unknown values are left out.
image_url() {
  battery=$(lipc-get-prop com.lab126.powerd battLevel 2>/dev/null)
  charging=$(lipc-get-prop com.lab126.powerd isCharging 2>/dev/null)
  ip=$(ifconfig "$WIFI_INTERFACE" 2>/dev/null | sed -n 's/.*inet \(addr:\)\{0,1\}\([0-9.]*\).*/\2/p')
  wifi=$(wifi_signal)

  state=
  if is_number "$battery"; then state="&battery=$battery&charging=$charging"; fi
  if [ -n "$ip" ]; then state="$state&ip=$ip"; fi
  if is_number "$wifi"; then state="$state&wifi=$wifi"; fi
  if [ -n "$board" ]; then state="$state&board=$board"; fi
  case "$URL" in
    *\?*) echo "$URL$state" ;;
    *) echo "$URL?${state#&}" ;;
  esac
}

# Downloads to a temporary file, so a failed download never replaces a good image.
update() { # update <full|partial>
  local mode="$1"
  if curl -sSf -m 20 -D "$HEADERS" -o "$IMAGE.new" "$(image_url)"; then
    mv "$IMAGE.new" "$IMAGE"
    show "$mode"
    updated_at=$(date +%s)
    next_update=$(header X-Next-Update)
    next_update=${next_update% }
    is_number "$next_update" || next_update=0
  else
    echo "$(date) download failed: $URL" >&2
    return 1
  fi
}

# In night mode: only shows how many minutes ago the last update was.
update_age() {
  age=$((($(date +%s) - updated_at + 30) / 60))
  url=$(image_url | sed 's|/screen\.png|/age.png|')
  if curl -sSf -m 20 -D "$HEADERS" -o "$AGE_IMAGE" "$url&age=$age"; then
    position=$(header X-Position)
    if is_number "${position% *}" && is_number "${position#* }"; then show_age "${position% *}" "${position#* }"; fi
  else
    echo "$(date) download failed: $url" >&2
  fi
}

# The 30 seconds allow for an update that came a little late.
is_update_due() {
  [ $(($(date +%s) - updated_at + 30)) -ge "$next_update" ]
}

keep_awake() { # keep_awake <1|0>
  local is_on="$1"
  lipc-set-prop com.lab126.powerd preventScreenSaver "$is_on"
}

is_running() {
  [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

# True if another copy runs, for example one started at boot.
is_other_running() {
  is_running && [ "$(cat "$PID_FILE")" != $$ ]
}

# Input device of the touchscreen, for example /dev/input/event1.
touch_device() {
  awk '
    /^H:/ { event = ""; if (match($0, /event[0-9]+/)) event = substr($0, RSTART, RLENGTH) }
    /^B: PROP=2$/ && event { print "/dev/input/" event; exit }
  ' /proc/bus/input/devices 2>/dev/null
}

prepare_touch() {
  [ "$TOUCH" = 1 ] && [ -f "$DIR/touch" ] || return
  rm -f "$TOUCH_PROGRAM" "$TOUCH_PIPE"
  cp "$DIR/touch" "$TOUCH_PROGRAM" && chmod +x "$TOUCH_PROGRAM" && mkfifo "$TOUCH_PIPE" || return
  # Open for reading and writing, so it never blocks and never ends.
  exec 3<>"$TOUCH_PIPE"
  board=1
}

# Starts the touch reader, again if it ended, for example because another program had the touchscreen.
keep_touch() {
  [ -n "$board" ] || return
  if [ -n "$touch_pid" ] && kill -0 "$touch_pid" 2>/dev/null; then return; fi
  device=$(touch_device)
  if [ -z "$device" ]; then echo "No touchscreen found" >&2; board=; return; fi
  "$TOUCH_PROGRAM" "$device" >&3 &
  touch_pid=$!
}

# The touch program also reports where the touch ended, which is not used.
handle_touch() { # handle_touch <start x> <start y> <end x> <end y> <milliseconds>
  local start_x="$1" start_y="$2" held="$5"
  is_number "$start_x" && is_number "$start_y" && is_number "$held" || return
  if [ "$held" -ge "$HOLD_TO_EXIT" ]; then
    echo "$(date) ended by a long touch"
    finish home
  fi
  # The right half of the content is the lower or upper half of the screen when rotated.
  case "$URL" in
    *rotate=90*) [ "$start_y" -ge $((SCREEN_HEIGHT / 2)) ] ;;
    *rotate=270*) [ "$start_y" -lt $((SCREEN_HEIGHT / 2)) ] ;;
    *) [ "$start_x" -ge $((SCREEN_WIDTH / 2)) ] ;;
  esac && board=$((board + 1)) || board=$((board - 1))
  touched_at=$(date +%s)
}

# Waits the given seconds. Returns 0 if the board was changed by a touch.
wait_for_touch() {
  local seconds="$1"
  deadline=$(($(date +%s) + seconds))
  # shellcheck disable=SC3045 # BusyBox knows read -t
  if [ -n "$board" ] && read -r -t "$seconds" x y end_x end_y duration <&3; then
    handle_touch "$x" "$y" "$end_x" "$end_y" "$duration"
    return 0
  fi
  # Without touch, or if read ended early
  rest=$((deadline - $(date +%s)))
  if [ "$rest" -gt 0 ]; then
    sleep "$rest" &
    wait $!
  fi
  return 1
}

# finish home: also open the home screen of the Kindle
finish() {
  local next="$1"
  if [ -n "$touch_pid" ]; then kill "$touch_pid" 2>/dev/null; fi
  keep_awake 0
  rm -f "$PID_FILE" "$TOUCH_PIPE" "$TOUCH_PROGRAM"
  if [ "$next" = home ]; then lipc-set-prop com.lab126.appmgrd start app://com.lab126.booklet.home; fi
  exit 0
}

run_loop() {
  if is_other_running; then echo "Already running"; exit 0; fi
  echo $$ >"$PID_FILE"
  trap finish TERM INT
  prepare_touch
  touched_at=0
  count=0
  while true; do
    keep_awake 1
    keep_touch
    if [ -n "$board" ] && [ "$board" -ne 1 ] && [ $(($(date +%s) - touched_at)) -ge "$RETURN_AFTER" ]; then
      board=1
      count=0
      next_update=0
    fi
    if is_update_due; then
      if [ $((count % FULL_REFRESH_EVERY)) -eq 0 ]; then update full; else update partial; fi
      count=$((count + 1))
    else
      update_age
    fi
    # Wake just after the start of the next interval, so the clock is not late.
    # A new board flashes the whole screen, because nearly everything changes.
    if wait_for_touch $((INTERVAL - $(date +%s) % INTERVAL + 1)); then count=0; next_update=0; fi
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
