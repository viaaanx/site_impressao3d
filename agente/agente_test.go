package main

import (
	"encoding/json"
	"net"
	"testing"
	"time"
)

func TestJuntarSomaMudancas(t *testing.T) {
	a := obj{}
	for _, s := range []string{`{"gcode_state":"RUNNING","mc_percent":40,"ams":{"tray_now":"1","ams":[{"id":"0","tray":[{"id":"0","tray_type":"PLA","tray_color":"2F6FDEFF","remain":-1},{"id":"1","tray_type":"PLA","tray_color":"F2541BFF","remain":80},{"id":"2"}]}]}}`, `{"mc_percent":41,"ams":{"ams":[{"id":"0","tray":[{"id":"0","tray_type":"PETG"}]}]}}`} {
		var b obj
		json.Unmarshal([]byte(s), &b)
		juntar(a, b)
	}
	r := resumir(a)
	if r.Situacao != "imprimindo" || r.Pct != 41 || r.Cor != "#F2541B" || len(r.Ams) != 3 || r.Ams[0].Tipo != "PETG" || r.Ams[0].Cor != "#2F6FDE" || r.Ams[1].Resta != 80 || r.Ams[2].Resta != -1 {
		t.Fatalf("%+v", r)
	}
}
func TestAcompanhar(t *testing.T) {
	n := time.Now()
	a, f := acompanhar(nil, Resumo{Situacao: "preparando", Nome: "X", Pct: 100}, "7", n)
	if a == nil || f != nil || a.Pct != 0 {
		t.Fatal("início")
	}
	a, _ = acompanhar(a, Resumo{Situacao: "imprimindo", Nome: "X", Pct: 50}, "7", n)
	if x, f := acompanhar(a, Resumo{Situacao: "parou", Nome: "X"}, "7", n); x != nil || f.Situacao != "parou" || f.Pct != 50 {
		t.Fatal("falha")
	}
	if x, f := acompanhar(a, Resumo{Situacao: "imprimindo", Nome: "Y"}, "8", n); x.Nome != "Y" || f.Situacao != "parou" {
		t.Fatal("troca")
	}
	if _, f := acompanhar(a, Resumo{Situacao: "terminou"}, "7", n); f.Situacao != "terminou" || f.Pct != 100 {
		t.Fatal("fim")
	}
}
func TestAnuncio(t *testing.T) {
	a := Achadas{m: map[string]Achada{}}
	a.ler("NOTIFY * HTTP/1.1\r\nLocation: 192.168.0.9\r\nNT: urn:bambulab-com:device:3dprinter:1\r\nUSN: 039ABC\r\nDevModel.bambu.com: N2S\r\nDevName.bambu.com: Oficina\r\n", net.IPv4(1, 2, 3, 4))
	a.ler("NOTIFY * HTTP/1.1\r\nLocation: 192.168.0.1\r\nNT: outro\r\nUSN: x\r\n", nil)
	if l := a.lista(); len(l) != 1 || l[0].IP != "192.168.0.9" || l[0].Modelo != "A1" || l[0].Nome != "Oficina" {
		t.Fatalf("%+v", l)
	}
}
