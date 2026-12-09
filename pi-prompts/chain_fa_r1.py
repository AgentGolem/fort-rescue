# chain_fa_r1.py - watches the Pi slot, launches FA-r1 when free, then watches its commit.
# Signals: GEFREI-GESTARTET | COMMIT-NEU | KETTE-ABBRUCH | WATCHER-AUS | KETTE-ZEITLIMIT
import subprocess, time, sys, os, re

REPO = r"C:\Users\Golem\_Hermes\projects\fort-apocalypse"
LAUNCHER = os.path.join(REPO, "pi-prompts", "launch_pi_fa_r1.cmd")
PROMPT_TOKEN = "fa_r1_20261209"
TIMEOUT = 4 * 3600
LOG = os.path.join(REPO, "pi-prompts", "chain_fa_r1.log")
t0 = time.time()

def log(msg):
    line = "[%s] %s" % (time.strftime("%H:%M:%S"), msg)
    print(line, flush=True)
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except Exception:
        pass

def pi_nodes():
    """Return list of (pid, cmdline_snippet) for running Pi nodes."""
    r = subprocess.run(["wmic", "process", "where", 'name="node.exe"',
                        "get", "processid,commandline", "/format:list"],
                       capture_output=True)
    raw = r.stdout
    txt = raw.decode("utf-16", errors="replace") if b"\x00" in raw[:4] else raw.decode("utf-8", errors="replace")
    nodes = []
    for block in re.split(r"\n\s*\n", txt.replace("\r", "")):
        cmd, pid = "", ""
        for ln in block.split("\n"):
            if ln.startswith("CommandLine="):
                cmd = ln[12:].strip('"')
            elif ln.startswith("ProcessId="):
                pid = ln[10:]
        if "pi-coding-agent" in cmd:
            m = re.search(r"[A-Za-z0-9_\\.\-]*prompt[A-Za-z0-9_\\.\-]*\.txt", cmd, re.I)
            nodes.append((pid, m.group(0) if m else cmd[:120]))
    return nodes

initial_pids = {p for p, _ in pi_nodes()}
log("CHAIN-START foreign pi nodes: %s" % initial_pids)

# ---- phase 1: wait for free slot ----
while time.time() - t0 < TIMEOUT:
    nodes = pi_nodes()
    fresh = [n for n in nodes if n[0] not in initial_pids]
    if fresh:
        log("KETTE-ABBRUCH another round grabbed the slot first: %s" % fresh)
        sys.exit(2)
    if not nodes:
        log("slot free - launching FA-r1 launcher")
        launch_epoch = int(time.time())
        subprocess.run(["powershell.exe", "-NoProfile", "-Command",
                        "Start-Process -FilePath '%s' -WorkingDirectory '%s'" % (LAUNCHER, REPO)])
        time.sleep(25)
        nodes = pi_nodes()
        mine = [n for n in nodes if PROMPT_TOKEN in (n[1] or "")]
        foreign = [n for n in nodes if n not in mine]
        if not mine:
            log("KETTE-ABBRUCH launcher produced no fa_r1 node; nodes=%s" % nodes)
            sys.exit(2)
        if foreign:
            log("WARN foreign nodes appeared alongside: %s" % foreign)
        log("GEFREI-GESTARTET my pi node(s): %s" % mine)
        break
    time.sleep(15)
else:
    log("KETTE-ZEITLIMIT slot never freed within 4h")
    sys.exit(3)

# ---- phase 2: watch for the FA-r1 commit / node death ----
hb = 0.0
while time.time() - t0 < TIMEOUT:
    g = subprocess.run(["git", "-C", REPO, "log", "--format=%h %s",
                        "--since=@%d" % launch_epoch], capture_output=True, text=True)
    if g.returncode == 0:
        hits = [l for l in g.stdout.splitlines() if re.match(r"^[0-9a-f]+ FA-r1[: ]", l)]
        if hits:
            log("COMMIT-NEU %s" % " || ".join(hits))
            sys.exit(0)
    nodes = pi_nodes()
    if not any(PROMPT_TOKEN in (n[1] or "") for n in nodes):
        log("WATCHER-AUS fa_r1 node died without an FA-r1 commit; nodes=%s" % nodes)
        sys.exit(4)
    if time.time() - hb > 300:
        hb = time.time()
        log("heartbeat phase=commit-watch elapsed=%dmin" % int((time.time() - t0) / 60))
    time.sleep(20)
log("KETTE-ZEITLIMIT no FA-r1 commit within 4h")
sys.exit(3)
