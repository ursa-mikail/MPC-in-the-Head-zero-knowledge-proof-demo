#!/usr/bin/env bash
# Shared helpers for up.sh / down.sh / clean.sh / logs.sh
# Not meant to be run directly.

detect_compose() {
  if docker compose version >/dev/null 2>&1; then
    COMPOSE="docker compose"
  elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE="docker-compose"
  else
    echo "Error: neither 'docker compose' nor 'docker-compose' was found." >&2
    echo "Install Docker Desktop or the Docker Compose plugin, then retry." >&2
    exit 1
  fi
}

# Returns 0 (true) if something is LISTENing on the given TCP port.
port_in_use() {
  local port="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -i ":${port}" -sTCP:LISTEN -t >/dev/null 2>&1
    return $?
  fi
  if command -v ss >/dev/null 2>&1; then
    ss -ltn "( sport = :${port} )" 2>/dev/null | grep -q ":${port}"
    return $?
  fi
  # Last-resort fallback: try to open a TCP connection to it.
  (exec 3<>"/dev/tcp/127.0.0.1/${port}") >/dev/null 2>&1
}

# Prints the PIDs of whatever process(es) are LISTENing on the given port.
pids_on_port() {
  local port="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -i ":${port}" -sTCP:LISTEN -t 2>/dev/null || true
    return
  fi
  if command -v ss >/dev/null 2>&1; then
    ss -ltnp "( sport = :${port} )" 2>/dev/null \
      | grep -oP 'pid=\K[0-9]+' | sort -u || true
    return
  fi
  # No lsof/ss available (e.g. minimal containers) — fall back to reading
  # /proc directly. Works on any Linux without extra packages.
  if [[ -r /proc/net/tcp ]]; then
    _pids_on_port_via_proc "$port"
  fi
}

# Pure /proc/net/tcp[6] + /proc/*/fd inode-matching fallback. No lsof/ss/fuser required.
_pids_on_port_via_proc() {
  local port="$1"
  local hexport
  hexport="$(printf '%04X' "$port")"
  local inodes
  inodes="$( { cat /proc/net/tcp /proc/net/tcp6 2>/dev/null; } \
    | awk -v p=":${hexport}" '$2 ~ p"$" && $4 == "0A" { print $10 }' | sort -u )"
  [[ -z "$inodes" ]] && return
  local pid fd link
  for pid in /proc/[0-9]*; do
    pid="${pid#/proc/}"
    for fd in /proc/"$pid"/fd/*; do
      [[ -e "$fd" ]] || continue
      link="$(readlink "$fd" 2>/dev/null || true)"
      if [[ "$link" =~ ^socket:\[([0-9]+)\]$ ]]; then
        local inode="${BASH_REMATCH[1]}"
        if grep -qx "$inode" <<< "$inodes"; then
          echo "$pid"
        fi
      fi
    done
  done | sort -u
}

# Kills whatever host process (not a Docker container) is holding a port.
# Useful if someone previously ran `go run` / `vite` directly instead of
# through Docker, and left it bound to 8080/5173.
kill_stray_port_process() {
  local port="$1"
  local pids
  pids="$(pids_on_port "$port")"
  if [[ -n "$pids" ]]; then
    echo "  → killing stray host process(es) on port ${port}: ${pids}"
    # shellcheck disable=SC2086
    kill -9 $pids 2>/dev/null || true
  fi
}
