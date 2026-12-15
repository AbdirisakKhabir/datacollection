#!/bin/sh
# TLS certificates for the MySQL container (Phase 7 §5.4), valid 2 years.
# Run once on the server from the repository root; renew before they expire.
set -eu
DIR="$(dirname "$0")/certs"
mkdir -p "$DIR"
cd "$DIR"
if [ -f ca.pem ]; then
  echo "Certificates already exist in $DIR. Move them away to make new ones."
  exit 0
fi
openssl genrsa -out ca-key.pem 4096
openssl req -x509 -new -key ca-key.pem -days 730 -subj "/CN=dct-mysql-ca" -out ca.pem
openssl genrsa -out server-key.pem 2048
openssl req -new -key server-key.pem -subj "/CN=mysql" -out server.csr
printf 'subjectAltName=DNS:mysql,DNS:localhost\n' > san.ext
openssl x509 -req -in server.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -days 730 -extfile san.ext -out server-cert.pem
# The signing request, extension file and serial are not needed any more.
for f in server.csr san.ext ca.srl; do [ -f "$f" ] && unlink "$f"; done
chmod 600 ca-key.pem server-key.pem
# The MySQL container reads the key as user mysql (999).
chown 999:999 server-key.pem 2>/dev/null || true
echo "MySQL TLS certificates are in $DIR. Keep ca-key.pem offline from now on."
