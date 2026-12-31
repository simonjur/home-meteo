/*
 * Reports touches of the Kindle touchscreen, one line per touch:
 *   <start x> <start y> <end x> <end y> <duration in ms>
 *
 * The touchscreen is taken over (EVIOCGRAB), so the Kindle interface does not react to the
 * same touches. The kernel gives it back when this program ends, even after a crash.
 *
 * Usage: touch [-n] [-t seconds] <device>
 *   -n  do not take the touchscreen over
 *   -t  end after this time
 */
#include <errno.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/prctl.h>
#include <signal.h>
#include <unistd.h>

#define GRAB _IOW('E', 0x90, int)

enum { EV_SYN = 0, EV_ABS = 3 };
enum { MT_SLOT = 0x2f, MT_X = 0x35, MT_Y = 0x36, MT_TRACKING_ID = 0x39 };

/* Input event of a 32-bit kernel interface, 16 bytes. */
struct event {
  uint32_t sec, usec;
  uint16_t type, code;
  int32_t value;
};

int main(int argc, char **argv) {
  int grab = 1, option;
  while ((option = getopt(argc, argv, "nt:")) != -1) {
    if (option == 'n') grab = 0;
    else if (option == 't') alarm((unsigned)atoi(optarg));
    else return 2;
  }
  if (optind != argc - 1) {
    fprintf(stderr, "Usage: touch [-n] [-t seconds] <device>\n");
    return 2;
  }

  /* Never keep the touchscreen when the script that started this program is gone. */
  prctl(PR_SET_PDEATHSIG, SIGTERM);

  int fd = open(argv[optind], O_RDONLY);
  if (fd < 0) {
    fprintf(stderr, "Cannot open %s: %s\n", argv[optind], strerror(errno));
    return 1;
  }
  if (grab && ioctl(fd, GRAB, 1) != 0) {
    fprintf(stderr, "Cannot take over %s: %s\n", argv[optind], strerror(errno));
    return 1;
  }
  setvbuf(stdout, NULL, _IOLBF, 0);

  /* A position that did not change is not sent again, so x and y outlive a touch. */
  int x = 0, y = 0, start_x = 0, start_y = 0, slot = 0;
  enum { UP, STARTING, DOWN, ENDING } state = UP;
  int64_t started = 0;
  struct event e;
  ssize_t size;

  while ((size = read(fd, &e, sizeof e)) == (ssize_t)sizeof e || (size < 0 && errno == EINTR)) {
    if (size < 0) continue;
    if (e.type == EV_ABS) {
      if (e.code == MT_SLOT) slot = e.value;
      if (slot != 0) continue; /* only the first finger counts */
      if (e.code == MT_X) x = e.value;
      if (e.code == MT_Y) y = e.value;
      if (e.code == MT_TRACKING_ID) state = e.value >= 0 ? STARTING : state == UP ? UP : ENDING;
    } else if (e.type == EV_SYN && e.code == 0) {
      int64_t now = (int64_t)e.sec * 1000 + e.usec / 1000;
      if (state == STARTING) {
        start_x = x;
        start_y = y;
        started = now;
        state = DOWN;
      } else if (state == ENDING) {
        if (printf("%d %d %d %d %d\n", start_x, start_y, x, y, (int)(now - started)) < 0) return 0;
        state = UP;
      }
    }
  }
  return 0;
}
