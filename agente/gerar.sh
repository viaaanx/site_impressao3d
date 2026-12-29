#!/bin/sh
# Gera o agente para Windows e o arquivo que avisa os agentes instalados. Antes, aumente `versao` no main.go e VERSAO no agente.js.
set -e
cd "$(dirname "$0")"
go vet . && go test ./...
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H windowsgui" -o ../baixar/AgenteImpressora.exe .
v=$(sed -n 's/^var versao = \([0-9]*\).*/\1/p' main.go)
printf '{"versao":%s,"sha256":"%s"}\n' "$v" "$(sha256sum ../baixar/AgenteImpressora.exe | cut -d' ' -f1)" > ../baixar/agente.json
cat ../baixar/agente.json
