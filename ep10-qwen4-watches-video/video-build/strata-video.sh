#!/bin/bash
# Strata with video input: pull request Niko1221/Strata#1609 plus our-fixes.patch, run from ~/strata-video,
# with the settings of a launch you already use (its JSON under ~/.local/state/strata/launch/).
#   STRATA_LAUNCH_JSON=~/.local/state/strata/launch/<your launch>.json STRATA_HOST=<address> ./strata-video.sh start
#   ./strata-video.sh stop      stop the video build
#   ./strata-video.sh back      stop the video build, start the installed Strata again (STRATA_PRESET=<your preset>)
#   ./strata-video.sh status
# Its files (config, logs, conversation spill, state) stay under ~/strata-video; the installed Strata's are not touched.
set -u
V=$HOME/strata-video
H=${STRATA_HOST:-127.0.0.1}; PORT=${STRATA_PORT:-8001}
PY=${STRATA_PYTHON:-$(ls -d $HOME/.local/share/strata/components/control/*/python/bin/python3.12 | tail -1)}
TERMDIR=$V/Strata/terminal
SRC=${STRATA_LAUNCH_JSON:?set STRATA_LAUNCH_JSON to the launch JSON whose settings the video build should use}
CFG=$V/video-8001.json; PIDF=$V/video-8001.pid; LOG=$V/video-8001.server.log
export PATH=$HOME/.local/bin:$PATH

make_cfg() {
  python3 -I - "$SRC" "$CFG" "$V" <<'PY'
import json, sys
src, out, v = sys.argv[1:4]
cfg = json.load(open(src))
cfg["port"] = 8001
cfg["log"] = f"{v}/video-8001.engine.log"
cfg["cwd"] = f"{v}/Strata/terminal"
cfg["vision"]["exe"] = f"{v}/build-vision-cuda/bin/strata-vision"
cfg["vision"]["gpu"] = True          # encode pictures and video on the card (about 14x faster than the CPU here)
extra = ["--conversation-spill-dir", f"{v}/spill-8001"]
for k in ("args", "args_written", "args_derived"):
    if k in cfg and "--conversation-spill-dir" not in cfg[k]:
        cfg[k] = list(cfg[k]) + extra
json.dump(cfg, open(out, "w"), indent=1)
print("config:", out)
PY
}
running() { [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; }
stop_video() {
  running || { echo "video build not running"; rm -f "$PIDF"; return 0; }
  local p; p=$(cat "$PIDF"); kill -INT "$p"
  for i in $(seq 1 60); do kill -0 "$p" 2>/dev/null || break; sleep 1; done
  kill -0 "$p" 2>/dev/null && { kill "$p"; sleep 5; }
  for q in $(pgrep -f -- "--conversation-spill-dir $V/spill-8001") $(pgrep -f -- "$V/build-vision-cuda/bin/strata-vision"); do kill "$q" 2>/dev/null; done
  rm -f "$PIDF"; echo "video build stopped"
}
start_video() {
  running && { echo "video build already running (pid $(cat "$PIDF"))"; return 0; }
  mkdir -p "$V/spill-8001" "$V/state"
  make_cfg || return 1
  strata launch --stop 2>&1 | tail -1
  for i in $(seq 1 30); do curl -s -m 2 -o /dev/null http://$H:$PORT/health || break; sleep 1; done
  cd "$TERMDIR"
  nohup env PYTHONNOUSERSITE=1 PYTHONDONTWRITEBYTECODE=1 STRATA_NO_ACQUIRE=1 XDG_STATE_HOME=$V/state \
    "$PY" -m serve.server --engine strata --config "$CFG" --host $H --port $PORT --parallel 1 --shutdown-timeout 30 \
    > "$LOG" 2>&1 < /dev/null 9>&- &
  echo $! > "$PIDF"
  for i in $(seq 1 84); do
    curl -s -m 5 http://$H:$PORT/health | grep -q '"loaded": true' && { echo "video build serving on http://$H:$PORT (pid $(cat "$PIDF"))"; return 0; }
    running || { echo "video build exited:"; tail -20 "$LOG"; rm -f "$PIDF"; return 1; }
    sleep 5
  done
  echo "not ready after 7 minutes; see $LOG"; return 1
}
case "${1:-status}" in
  start)  exec 9>"$HOME/gpu.lock"; flock -w 600 9 || { echo "gpu.lock busy"; exit 3; }; start_video ;;
  stop)   stop_video ;;
  back)   exec 9>"$HOME/gpu.lock"; flock -w 600 9 || { echo "gpu.lock busy"; exit 3; }; stop_video
          strata launch --preset ${STRATA_PRESET:?set STRATA_PRESET} --no-tui --yes 2>&1 9>&- | tail -2 ;;
  status) running && echo "video build running (pid $(cat "$PIDF"))" || echo "video build not running"
          curl -s -m 5 http://$H:$PORT/health; echo ;;
  *) echo "usage: $0 start|stop|back|status"; exit 2 ;;
esac
