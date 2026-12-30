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

func TestRoloTirado(t *testing.T) {
	a := obj{}
	passo := func(s string) []Vaga {
		var b obj
		if err := json.Unmarshal([]byte(s), &b); err != nil {
			t.Fatal(err)
		}
		juntar(a, b)
		limparVazias(a)
		return resumir(a).Ams
	}
	v := passo(`{"ams":{"tray_exist_bits":"3","ams":[{"id":"0","tray":[{"id":"0","tray_type":"PLA","tray_color":"00AE42FF","remain":100},{"id":"1","tray_type":"PLA","tray_color":"F2541BFF"},{"id":"2"},{"id":"3"}]}]}}`)
	if !v[0].Tem || v[0].Cor != "#00AE42" || !v[1].Tem || v[2].Tem {
		t.Fatalf("início %+v", v)
	}
	if v = passo(`{"ams":{"ams":[{"id":"0","tray":[{"id":"0"}]}],"tray_exist_bits":"2"}}`); v[0].Tem || v[0].Tipo != "" || v[0].Cor != "" || v[1].Tipo != "PLA" {
		t.Fatalf("tirou %+v", v)
	}
	if v = passo(`{"ams":{"tray_exist_bits":"0"}}`); v[1].Tem || v[1].Tipo != "" {
		t.Fatalf("só os bits %+v", v)
	}
	if v = passo(`{"ams":{"tray_exist_bits":"2"}}`); !v[1].Tem || v[1].Tipo != "" || v[1].Cor != "" { // outro rolo, sem etiqueta
		t.Fatalf("sem etiqueta %+v", v)
	}
	if v = passo(`{"ams":{"ams":[{"id":"0","tray":[{"id":"1","tray_type":"PLA","tray_color":"FFFFFFFF"}]}]}}`); v[1].Tipo != "PLA" || v[1].Cor != "#FFFFFF" {
		t.Fatalf("definido à mão %+v", v)
	}
	b := obj{} // sem os bits, vale a mensagem só com o número
	json.Unmarshal([]byte(`{"ams":{"ams":[{"id":"0","tray":[{"id":"0","tray_type":"PLA","tray_color":"00AE42FF"}]}]}}`), &b)
	var c obj
	json.Unmarshal([]byte(`{"ams":{"ams":[{"id":"0","tray":[{"id":"0"}]}]}}`), &c)
	juntar(b, c)
	if r := resumir(b).Ams[0]; r.Tem || r.Tipo != "" {
		t.Fatalf("%+v", r)
	}
}

func TestRoloUsado(t *testing.T) {
	rolos, v := map[int]Rolo{}, func(usa int, tem ...bool) []Vaga {
		l := []Vaga{}
		for i, x := range tem {
			l = append(l, Vaga{Vaga: i + 1, Tem: x, Usando: usa == i+1})
		}
		return l
	}
	a := v(1, true, true)
	if !marcarTrocas(rolos, obj{}, a) || a[0].Troca == "" || a[0].Troca == a[1].Troca {
		t.Fatalf("%+v", a)
	}
	b := v(1, true, true)
	if marcarTrocas(rolos, obj{}, b) || b[0].Troca != a[0].Troca {
		t.Fatal("mesmo rolo mudou de código")
	}
	marcarTrocas(rolos, obj{}, v(0, false, true))
	c := v(1, true, true)
	if marcarTrocas(rolos, obj{}, c); c[0].Troca == a[0].Troca || c[1].Troca != a[1].Troca {
		t.Fatal("rolo novo precisa de código novo")
	}
	i := &Impressao{Pct: 30}
	somarUso(i, 0, a)
	i.Pct = 100
	a[0].Usando, a[1].Usando = false, true
	somarUso(i, 30, a)
	if len(i.Uso) != 2 || i.Uso[0].Pct != 30 || i.Uso[1].Pct != 70 {
		t.Fatalf("%+v", i.Uso)
	}
}

func TestCalor(t *testing.T) {
	r := resumir(obj{"nozzle_temper": 219.6, "nozzle_target_temper": 220.0, "bed_temper": 64.4, "bed_target_temper": 65.0})
	if r.Bico == nil || r.Bico.Agora != 220 || r.Bico.Meta != 220 || r.Mesa.Agora != 64 || r.Mesa.Meta != 65 {
		t.Fatalf("%+v %+v", r.Bico, r.Mesa)
	}
	if resumir(obj{}).Bico != nil {
		t.Fatal("sem leitura não tem temperatura")
	}
}

func TestAvisos(t *testing.T) {
	n := time.Date(2026, 12, 29, 20, 0, 0, 0, time.Local)
	i := &Impressao{ID: "1", Nome: "Vaso"}
	r := Resumo{Situacao: "imprimindo", Minutos: 90, Pct: 1}
	if l := avisosDe(i, nil, r, n); len(l) != 1 || l[0].Tipo != "inicio" || l[0].Texto != "Vaso. Termina às 21:30. Abra o painel e confira de qual pedido é." {
		t.Fatalf("%+v", l)
	}
	if l := avisosDe(i, nil, r, n); len(l) != 0 {
		t.Fatal("repetiu o início")
	}
	if l := avisosDe(&Impressao{ID: "2"}, nil, Resumo{Situacao: "imprimindo", Minutos: 9, Pct: 40}, n); len(l) != 0 {
		t.Fatal("avisou início no meio")
	}
	p := Resumo{Situacao: "pausada", Pct: 30}
	if len(avisosDe(i, nil, p, n)) != 1 || len(avisosDe(i, nil, p, n)) != 0 {
		t.Fatal("pausa avisa uma vez")
	}
	avisosDe(i, nil, r, n)
	if len(avisosDe(i, nil, p, n)) != 1 {
		t.Fatal("nova pausa avisa de novo")
	}
	if l := avisosDe(nil, &Impressao{ID: "1", Nome: "Vaso", Situacao: "parou", Pct: 40}, Resumo{}, n); len(l) != 1 || l[0].Titulo != "Vaso parou" {
		t.Fatalf("%+v", l)
	}
	if s := terminaEm(300, n); s != "amanhã às 01:00" {
		t.Fatal(s)
	}
}
