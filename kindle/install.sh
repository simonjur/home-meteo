#!/bin/bash
# Installs the meteostation script on a jailbroken Kindle over SSH.
# Run it on your computer. SSH asks for the Kindle password once.
#
#   ./kindle/install.sh root@<kindle-ip>              install or update
#   ./kindle/install.sh root@<kindle-ip> --uninstall  remove everything again
set -euo pipefail

DIR=$(cd "$(dirname "$0")" && pwd)
REMOTE_DIR=/mnt/us/meteo
CONF="$DIR/meteo.conf"
SSH_PORT=${SSH_PORT:-22}

fail() { echo "Error: $*" >&2; exit 1; }
step() { echo; echo "== $*"; }

if [[ $# -lt 1 || $# -gt 2 || ( $# -eq 2 && "$2" != --uninstall ) ]]; then
  sed -n '2,6s/^# \{0,1\}//p' "$0"
  exit 1
fi
KINDLE=$1
case "$KINDLE" in -*) fail "the first argument must be root@<kindle-ip>" ;; esac

# One shared connection, so the password is needed only once.
SOCKET_DIR=$(mktemp -d /tmp/meteo.XXXXXX)
SSH=(ssh -p "$SSH_PORT" -o ControlPath="$SOCKET_DIR/s" -o ConnectTimeout=10)
cleanup() {
  "${SSH[@]}" -O exit "$KINDLE" 2>/dev/null || true
  rm -rf "$SOCKET_DIR"
}
trap cleanup EXIT

connect() {
  step "Connecting to $KINDLE"
  "${SSH[@]}" -o ControlMaster=yes -o ControlPersist=600 -o ServerAliveInterval=15 -fN "$KINDLE" \
    || fail "could not log in"
}

# Runs the script from stdin on the Kindle. Arguments must not contain spaces or quotes.
remote() { "${SSH[@]}" "$KINDLE" sh -s -- "$@"; }

ask() { # ask <question> <default>
  local question="$1" default="$2" answer
  read -r -p "$question [$default]: " answer || true
  echo "${answer:-$default}"
}

# The remote scripts run in the simple shell of the Kindle, which has no [[.

# Shell code used by both remote scripts that change the root partition. It is writable
# only for the moment of the change and is locked again even if something fails.
ROOT_HELPERS='
lock_root() { sync; mntroot ro >/dev/null 2>&1 || mount -o remount,ro /; }
unlock_root() {
  trap lock_root EXIT
  trap "exit 1" HUP INT TERM
  mntroot rw >/dev/null 2>&1 || mount -o remount,rw /
}
'

if [[ "${2:-}" = --uninstall ]]; then
  connect
  step "Removing the meteostation"
  remote "$REMOTE_DIR" <<EOF
set -e
$ROOT_HELPERS
[ ! -f "\$1/meteo.sh" ] || [ ! -f "\$1/meteo.conf" ] || sh "\$1/meteo.sh" stop
for job in /etc/upstart/meteo.conf /etc/init/meteo.conf; do
  if [ -f "\$job" ]; then
    unlock_root
    rm -f "\$job"
    echo "Removed \$job"
  fi
done
rm -f "\$1/meteo.sh" "\$1/meteo.conf" "\$1/touch"
rmdir "\$1" 2>/dev/null || true
EOF
  echo "Done. Restart the Kindle to get the normal screen back."
  exit 0
fi

step "Configuration"
if [[ -f "$CONF" ]]; then
  echo "Using $CONF"
else
  SERVER=$(ask "Address of the meteostation server, as seen from the Kindle" "http://192.168.1.10:3000")
  STYLE=$(ask "Style, tiles, poster or timetable" tiles)
  ROTATE=$(ask "Rotation, 0, 90 or 270" 0)
  [[ "$SERVER" =~ ^https?://[A-Za-z0-9.:-]+/?$ ]] || fail "the server address must look like http://192.168.1.10:3000"
  [[ "$STYLE" =~ ^(tiles|poster|timetable)$ ]] || fail "unknown style: $STYLE"
  [[ "$ROTATE" =~ ^(0|90|270)$ ]] || fail "unknown rotation: $ROTATE"
  URL="${SERVER%/}/screen.png?style=$STYLE&rotate=$ROTATE"
  sed "s|^URL=.*|URL='${URL//&/\\&}'|" "$DIR/meteo.conf.example" >"$CONF"
  echo "Created $CONF"
fi

connect

step "Checking the Kindle"
remote <<'EOF'
cat /etc/prettyversion.txt 2>/dev/null
missing=
for tool in curl eips lipc-set-prop; do
  command -v $tool >/dev/null || missing="$missing $tool"
done
[ -z "$missing" ] || { echo "Missing on the Kindle:$missing" >&2; exit 1; }
[ -d /mnt/us ] || { echo "Missing /mnt/us, is this a Kindle?" >&2; exit 1; }
echo "OK"
EOF

step "Copying files to $REMOTE_DIR"
remote "$REMOTE_DIR" <<'EOF'
[ ! -f "$1/meteo.sh" ] || [ ! -f "$1/meteo.conf" ] || sh "$1/meteo.sh" stop
mkdir -p "$1"
EOF
for file in meteo.sh meteo.conf touch; do
  "${SSH[@]}" "$KINDLE" "cat > $REMOTE_DIR/$file" <"$DIR/$file"
  echo "$file"
done

step "Downloading and showing the first image"
remote "$REMOTE_DIR" <<'EOF' || fail "the Kindle could not show the image. Check that the server runs and that URL in $CONF is right. Nothing on the root partition was changed."
sh "$1/meteo.sh" once && [ "$(head -c 4 /tmp/meteo.png | tail -c 3)" = PNG ]
EOF
SEEN=$(ask "Do you see the weather station on the Kindle? y/n" n)
[[ "$SEEN" =~ ^[Yy] ]] || fail "stopped before changing the root partition. Look at the Kindle and try again."

step "Setting up start after reboot (unlocks the root partition, then locks it again)"
remote "$REMOTE_DIR" <<EOF
set -e
$ROOT_HELPERS
# Newer firmware runs its interface as lab126_gui, older firmware as framework.
for dir in /etc/upstart /etc/init; do
  for service in lab126_gui framework; do
    if [ -f "\$dir/\$service.conf" ]; then break 2; fi
    service=
  done
done
[ -n "\$service" ] || { echo "No known interface service found, start after reboot is not possible" >&2; exit 1; }

unlock_root
cat >"\$dir/meteo.conf" <<JOB
description "Home kindle meteostation"
start on started \$service
script
  [ -f \$1/meteo.sh ] || exit 0
  # Let the interface and Wi-Fi settle first
  sleep 30
  exec sh \$1/meteo.sh loop >/tmp/meteo.log 2>&1
end script
JOB
echo "Created \$dir/meteo.conf, starts after \$service"
EOF

remote <<'EOF'
if grep -q ' / [^ ]* ro[, ]' /proc/mounts; then echo "Root partition is locked again"; else
  echo "Warning: the root partition is still writable. Run 'mntroot ro' or restart the Kindle." >&2
fi
EOF

step "Starting"
remote "$REMOTE_DIR" <<'EOF'
sh "$1/meteo.sh" start
sleep 2
sh "$1/meteo.sh" status
EOF
echo
echo "Done. Restart the Kindle once to check that the display comes back by itself."
echo "To remove everything: $0 $KINDLE --uninstall"
