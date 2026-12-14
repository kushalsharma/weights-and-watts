#!/bin/bash
# Shares one graphics card between Strata and one other program at a time.
#
#   share-card.sh run [--mib N] [--need N] [--no-wait] -- <command> [args...]
#       Takes the card's lock, asks Strata to lend memory, runs the command, then lets Strata take the memory back.
#   share-card.sh lend [N]     Ask Strata to keep N MiB of the card free (default 6656).
#   share-card.sh back         Let Strata take its memory back.
#   share-card.sh status       The card's memory now, and whether a job holds the lock.
#
# Strata must be started with its elastic setting on (--vram-elastic on). Runs on the machine with the card.
# Needs bash, curl, flock and nvidia-smi.
#
#   STRATA_URL   where Strata listens            (default http://127.0.0.1:8001)
#   CARD_LOCK    the lock file every job shares  (default ~/gpu.lock)
#   LEND_MIB     how much to ask for             (default 6656)
#
# Exit codes: the command's own; 75 when the card is busy; 69 when Strata can't lend; 64 for a wrong call.
set -uo pipefail

STRATA_URL="${STRATA_URL:-http://127.0.0.1:8001}"
CARD_LOCK="${CARD_LOCK:-$HOME/gpu.lock}"
LEND_MIB="${LEND_MIB:-6656}"

say() { echo "share-card: $*" >&2; }
now_ms() { date +%s%3N; }
card() { nvidia-smi --query-gpu=memory.used,memory.free --format=csv,noheader,nounits | head -n 1 | tr -d ' '; }
used_mib() { card | cut -d, -f1; }
free_mib() { card | cut -d, -f2; }
# One value out of Strata's one-line JSON answer.
field() { sed -n "s/.*\"$1\": *\"\{0,1\}\([^,\"}]*\).*/\1/p" | head -n 1; }

# ask <body> [seconds]: Strata's answer on stdout.
ask() { curl -s -m "${2:-330}" -X POST "$STRATA_URL/v1/vram" -H 'Content-Type: application/json' -d "$1"; }

lend() {
  local mib="${1:-$LEND_MIB}" t0 a
  t0=$(now_ms)
  a=$(ask "{\"reserve_mib\": $mib}")
  if [ "$(echo "$a" | field status)" != ok ]; then
    say "Strata can't lend at $STRATA_URL (${a:-no answer}). Is it running, with --vram-elastic on?"
    return 69
  fi
  say "lent in $(( $(now_ms) - t0 )) ms: $(echo "$a" | field vram_free_mib) MiB free, Strata keeps $(echo "$a" | field expert_slots) of $(echo "$a" | field expert_slots_full) expert slots"
}

back() {
  local t0 a
  t0=$(now_ms)
  a=$(ask '{"reserve_mib": null}' 60)
  if [ "$(echo "$a" | field status)" != ok ]; then
    say "Strata did not take its memory back (${a:-no answer}). Run: $0 back"
    return 69
  fi
  say "given back in $(( $(now_ms) - t0 )) ms: Strata has $(echo "$a" | field expert_slots) of $(echo "$a" | field expert_slots_full) expert slots"
}

status() {
  echo "card: $(used_mib) MiB used, $(free_mib) MiB free"
  if ( exec 9> "$CARD_LOCK" && flock -n 9 ); then echo "lock: free ($CARD_LOCK)"; else echo "lock: held by a job ($CARD_LOCK)"; fi
}

run() {
  local mib="$LEND_MIB" need="" wait_lock=1 waited=0 code
  while [ $# -gt 0 ]; do
    case "$1" in
      --mib) mib="$2"; shift 2 ;;
      --need) need="$2"; shift 2 ;;
      --no-wait) wait_lock=0; shift ;;
      --) shift; break ;;
      *) say "unknown option $1"; return 64 ;;
    esac
  done
  [ $# -gt 0 ] || { say "nothing to run: share-card.sh run [--mib N] [--need N] [--no-wait] -- <command>"; return 64; }
  # Strata keeps its picture reader on the card for a while after reading a picture (about 1.1 GB), so count on
  # 1 GB less than was asked for unless told otherwise.
  need="${need:-$(( mib - 1024 ))}"

  # 1. The lock: one job on the card at a time.
  exec 9> "$CARD_LOCK"
  if [ "$wait_lock" = 1 ]; then
    flock -n 9 || { say "the card is in use by another job: waiting for it"; flock 9; }
  else
    flock -n 9 || { say "the card is in use by another job: not starting"; return 75; }
  fi

  # 2. The loan. Whatever happens after this, the memory goes back.
  lend "$mib" || return $?
  local child=""
  trap 'back' EXIT
  trap '[ -n "$child" ] && kill "$child" 2> /dev/null && wait "$child" 2> /dev/null; exit 130' INT TERM

  # 3. Enough room? Give Strata's picture reader up to three minutes to leave.
  while [ "$(free_mib)" -lt "$need" ]; do
    if [ "$waited" -ge 180 ]; then
      say "the card is busy: only $(free_mib) MiB free, $need needed: not starting"
      return 75
    fi
    [ "$waited" = 0 ] && say "$(free_mib) MiB free, $need needed: waiting for room"
    sleep 3; waited=$(( waited + 3 ))
  done

  # 4. The job. It gets the lock closed, so a program it leaves running does not hold the card's lock. It runs
  # beside this script, so that stopping the script stops the job and still gives the memory back.
  local t0; t0=$(now_ms)
  "$@" 9>&- <&0 &
  child=$!
  wait "$child"
  code=$?
  child=""
  say "the command ran $(( ($(now_ms) - t0) / 1000 )) s and ended with $code"
  return $code
}

case "${1:-}" in
  run) shift; run "$@" ;;
  lend) lend "${2:-}" ;;
  back) back ;;
  status) status ;;
  *) sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit 64 ;;
esac
