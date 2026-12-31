#!/bin/sh
# Builds kindle/touch for the Kindle (32-bit ARM, static, so it needs no libraries). Needs Docker.
cd "$(dirname "$0")" || exit 1
docker run --rm --platform linux/arm/v7 -v "$PWD":/src -w /src alpine:3 sh -c '
  apk add --no-cache gcc musl-dev >/dev/null &&
  gcc -std=gnu11 -Wall -Wextra -Werror -Os -static -s -o touch touch.c'
