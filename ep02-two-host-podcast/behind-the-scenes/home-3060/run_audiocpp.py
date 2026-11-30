#!/usr/bin/env python3
"""Run one audio.cpp generation: start audiocpp_server, send one speech
request, save the wav, stop the server. Standard library only.

  python3 run_audiocpp.py --server <audiocpp_server> --config server.json \
      --request request.json --out clip.wav --stats clip.json [--port 8091]

The model is loaded at server start (config "lazy_load": false), so the time
until /v1/models answers with the model loaded is the load time, and the time of
the speech request is the generation time. The server only listens on 127.0.0.1.
"""
import argparse
import json
import os
import signal
import subprocess
import sys
import time
import urllib.request
import wave


def get(url, timeout=5):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return r.status, r.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", required=True)
    ap.add_argument("--config", required=True)
    ap.add_argument("--request", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--stats", required=True)
    ap.add_argument("--port", type=int, default=8091)
    ap.add_argument("--load-timeout", type=int, default=900)
    ap.add_argument("--gen-timeout", type=int, default=3600)
    a = ap.parse_args()

    base = f"http://127.0.0.1:{a.port}"
    log = open(a.out + ".server.log", "w")
    t0 = time.time()
    proc = subprocess.Popen([a.server, "--config", a.config, "--port", str(a.port), "--no-ui",
                             "--log", "--load-progress", "1", "--busy-timeout-ms", "0"],
                            stdout=log, stderr=subprocess.STDOUT)
    stats = {"config": json.load(open(a.config)), "request": json.load(open(a.request))}
    try:
        while True:
            if proc.poll() is not None:
                raise SystemExit(f"server exited during load with code {proc.returncode}")
            try:
                st, body = get(base + "/health")
                if st == 200:
                    break
            except Exception:
                pass
            if time.time() - t0 > a.load_timeout:
                raise SystemExit("server did not come up")
            time.sleep(0.5)
        stats["load_seconds"] = round(time.time() - t0, 1)
        try:
            stats["models"] = json.loads(get(base + "/v1/models")[1])
        except Exception as e:
            stats["models"] = str(e)

        req = urllib.request.Request(base + "/v1/audio/speech",
                                     data=json.dumps(stats["request"]).encode(),
                                     headers={"Content-Type": "application/json"})
        t1 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=a.gen_timeout) as r:
                data = r.read()
                status = r.status
        except urllib.error.HTTPError as e:
            data, status = e.read(), e.code
        stats["generate_seconds"] = round(time.time() - t1, 1)
        stats["http_status"] = status
        if status != 200 or not data.startswith(b"RIFF"):
            stats["error_body"] = data[:4000].decode("utf-8", "replace")
            print(json.dumps(stats, indent=1))
            json.dump(stats, open(a.stats, "w"), indent=1)
            sys.exit(1)
        with open(a.out, "wb") as f:
            f.write(data)
        with wave.open(a.out) as w:
            stats["audio_seconds"] = round(w.getnframes() / w.getframerate(), 1)
            stats["sample_rate"] = w.getframerate()
        stats["realtime_factor"] = round(stats["generate_seconds"] / stats["audio_seconds"], 2)
    finally:
        if proc.poll() is None:
            proc.send_signal(signal.SIGINT)
            try:
                proc.wait(30)
            except subprocess.TimeoutExpired:
                proc.kill()
        log.close()
    json.dump(stats, open(a.stats, "w"), indent=1)
    print(json.dumps({k: v for k, v in stats.items() if k not in ("config", "request")}, indent=1))


if __name__ == "__main__":
    main()
