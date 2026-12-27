#!/bin/sh
# Install the existing, policy-bound testnet worker as a per-user macOS agent.
set -eu
umask 077
if [ "$(uname -s)" != Darwin ]; then echo 'This installer requires macOS.' >&2; exit 1; fi
worker_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
worker_node=$(command -v node)
worker_stellar=$(command -v stellar)
worker_domain="gui/$(id -u)"
worker_label='com.fulfill.testnet-worker'
worker_plist="$HOME/Library/LaunchAgents/$worker_label.plist"
worker_logs="$HOME/.config/fulfill/worker-logs"
if [ -e "$worker_plist" ] || launchctl print "$worker_domain/$worker_label" >/dev/null 2>&1; then
  echo 'Worker agent already exists; inspect it before changing it.' >&2; exit 1
fi
if [ -e "$HOME/.config/fulfill/worker/worker.lock" ]; then
  echo 'Worker lock exists. Stop the worker cleanly and reconcile its state first.' >&2; exit 1
fi
mkdir -p "$worker_logs" "$HOME/Library/LaunchAgents"
chmod 700 "$worker_logs"
touch "$worker_logs/stdout.log" "$worker_logs/stderr.log"
chmod 600 "$worker_logs/stdout.log" "$worker_logs/stderr.log"
python3 - "$worker_plist" "$worker_root" "$worker_node" "$worker_stellar" "$worker_logs" <<'PY'
import os, plistlib, sys
path, root, node, stellar, logs = sys.argv[1:]
data = {
    'Label': 'com.fulfill.testnet-worker',
    'ProgramArguments': [node, os.path.join(root, 'genlayer/worker.mjs')],
    'WorkingDirectory': root,
    'EnvironmentVariables': {
        'FULFILL_WORKER_CONTRACT': 'CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6',
        'FULFILL_WORKER_START_LEDGER': '6459335',
        'FULFILL_WORKER_DAILY_LIMIT': '2',
        'STELLAR_BIN': stellar,
        'PATH': '/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin',
    },
    'RunAtLoad': True,
    'KeepAlive': {'SuccessfulExit': False},
    'ThrottleInterval': 120,
    'StandardOutPath': os.path.join(logs, 'stdout.log'),
    'StandardErrorPath': os.path.join(logs, 'stderr.log'),
}
fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'wb') as output:
    plistlib.dump(data, output)
PY
if ! launchctl bootstrap "$worker_domain" "$worker_plist"; then
  echo "Agent did not load. Inspect $worker_plist and the logs before retrying." >&2; exit 1
fi
echo "Loaded $worker_label in the current user session. Verify status and logs before relying on it."
