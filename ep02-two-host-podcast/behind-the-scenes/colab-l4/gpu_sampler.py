"""nvidia-smi every 0.5 s in a background thread: memory used (MiB), utilisation, power."""
import subprocess, threading, time


class Sampler:
    def __init__(self, path):
        self.path, self.rows, self.stop_ev = path, [], threading.Event()
        self.t0 = time.time()
        self.th = threading.Thread(target=self.loop, daemon=True)

    def loop(self):
        while not self.stop_ev.is_set():
            try:
                v = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,utilization.gpu,power.draw",
                                    "--format=csv,noheader,nounits"], capture_output=True, text=True).stdout.strip().split("\n")[0]
                m, u, p = [x.strip() for x in v.split(",")]
                self.rows.append((round(time.time() - self.t0, 1), int(m), u, p))
            except Exception:
                pass
            time.sleep(0.5)

    def start(self):
        self.th.start(); return self

    def stop(self):
        self.stop_ev.set(); self.th.join(timeout=3)
        with open(self.path, "w") as f:
            f.write("t_s,mem_used_mib,util_gpu_pct,power_w\n")
            for r in self.rows:
                f.write("%s,%s,%s,%s\n" % r)
        mem = [r[1] for r in self.rows]
        pw = [float(r[3]) for r in self.rows if r[3].replace(".", "", 1).isdigit()]
        return {"card_mib_peak": max(mem) if mem else None, "card_mib_first": mem[0] if mem else None,
                "power_w_avg": round(sum(pw) / len(pw), 1) if pw else None, "power_w_peak": max(pw) if pw else None}
