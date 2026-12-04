#!/bin/bash
# OpenVPN Autopilot privileged helper.
#
# Installed root-owned at /Library/PrivilegedHelperTools and run through a
# sudoers rule that allows only this file. It can do exactly four things, and
# validates every argument before touching the system:
#
#   version                          print the helper version
#   route-add <gateway> <ip>...      route IPv4 hosts via the Wi-Fi gateway (outside the VPN)
#   route-delete <ip>...             remove those host routes
#   resolver-sync <port> <domain>... send DNS for these domains to 127.0.0.1:<port>;
#                                    removes any other resolver file this helper created
#   flush-dns                        clear the macOS DNS cache
#
# It only ever edits /etc/resolver files that start with its own marker line.

set -euo pipefail
PATH=/usr/bin:/bin:/usr/sbin:/sbin

VERSION=1
MARKER="# managed by openvpn-autopilot"
RESOLVER_DIR=/etc/resolver
MAX_ITEMS=512

IPV4_RE='^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])$'
DOMAIN_RE='^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$'

die() {
  echo "error: $*" >&2
  exit 2
}

is_ipv4() {
  [[ $1 =~ $IPV4_RE ]]
}

is_domain() {
  [[ ${#1} -le 253 && $1 =~ $DOMAIN_RE ]]
}

check_count() {
  (( $1 <= MAX_ITEMS )) || die "too many arguments"
}

is_managed() {
  [[ -f $1 && ! -L $1 ]] && [[ "$(head -n 1 "$1")" == "$MARKER" ]]
}

command=${1:-}
shift || true

case $command in
  version)
    echo "$VERSION"
    ;;

  route-add)
    gateway=${1:-}
    shift || true
    is_ipv4 "$gateway" || die "invalid gateway"
    check_count $#
    for ip in "$@"; do is_ipv4 "$ip" || die "invalid address: $ip"; done

    for ip in "$@"; do
      route -n delete -host "$ip" >/dev/null 2>&1 || true
      route -n add -host "$ip" "$gateway" >/dev/null 2>&1 || echo "failed: $ip" >&2
    done
    ;;

  route-delete)
    check_count $#
    for ip in "$@"; do is_ipv4 "$ip" || die "invalid address: $ip"; done

    for ip in "$@"; do
      route -n delete -host "$ip" >/dev/null 2>&1 || true
    done
    ;;

  resolver-sync)
    port=${1:-}
    shift || true
    [[ $port =~ ^[0-9]{4,5}$ ]] && (( port >= 1024 && port <= 65535 )) || die "invalid port"
    check_count $#
    for domain in "$@"; do is_domain "$domain" || die "invalid domain: $domain"; done

    mkdir -p "$RESOLVER_DIR"

    # Remove files we created that are no longer wanted.
    for file in "$RESOLVER_DIR"/*; do
      is_managed "$file" || continue
      name=$(basename "$file")
      keep=0
      for domain in "$@"; do [[ $domain == "$name" ]] && keep=1; done
      (( keep )) || rm -f "$file"
    done

    # Write the wanted ones; never overwrite a file someone else created.
    for domain in "$@"; do
      file="$RESOLVER_DIR/$domain"
      if [[ -e $file || -L $file ]] && ! is_managed "$file"; then
        echo "skipped (not managed by Autopilot): $domain" >&2
        continue
      fi
      printf '%s\nnameserver 127.0.0.1\nport %s\n' "$MARKER" "$port" > "$file.tmp"
      chmod 644 "$file.tmp"
      mv -f "$file.tmp" "$file"
    done
    ;;

  flush-dns)
    dscacheutil -flushcache
    killall -HUP mDNSResponder 2>/dev/null || true
    ;;

  *)
    die "unknown command"
    ;;
esac
