package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"fmt"
	"math/big"
	"net"
	"strings"
	"sync"
	"testing"
	"time"
)

func fatiado(mesas ...[2]float64) []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	w, _ := z.Create("Metadata/slice_info.config")
	fmt.Fprint(w, `<?xml version="1.0" encoding="UTF-8"?><config><header><header_item key="X" value="1"/></header>`)
	for i, m := range mesas {
		fmt.Fprintf(w, `<plate><metadata key="index" value="%d"/><metadata key="prediction" value="%.0f"/><metadata key="weight" value="%.2f"/><filament id="1" type="PLA" color="#000000" used_m="1" used_g="%.2f"/></plate>`, i+1, m[0]*3600, m[1], m[1])
	}
	fmt.Fprint(w, `</config>`)
	z.Close()
	return b.Bytes()
}

// impressora de mentira com FTPS implícito. Guarda os comandos recebidos.
func ftpFalso(t *testing.T, arq map[string][]byte) (*[]string, func()) {
	k, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	m := &x509.Certificate{SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "01A"}, NotAfter: time.Now().Add(time.Hour)}
	d, _ := x509.CreateCertificate(rand.Reader, m, m, &k.PublicKey, k)
	conf := &tls.Config{Certificates: []tls.Certificate{{Certificate: [][]byte{d}, PrivateKey: k}}}
	l, err := tls.Listen("tcp", "127.0.0.1:0", conf)
	if err != nil {
		t.Fatal(err)
	}
	_, portaFtp, _ = net.SplitHostPort(l.Addr().String())
	var cmds []string
	var trava sync.Mutex
	go func() {
		for {
			c, err := l.Accept()
			if err != nil {
				return
			}
			go func() {
				defer c.Close()
				r := bufio.NewReader(c)
				diz := func(s string) { fmt.Fprint(c, s+"\r\n") }
				diz("220-oi\r\n220 pronto")
				var dados net.Listener
				for {
					s, err := r.ReadString('\n')
					if err != nil {
						return
					}
					s = strings.TrimSpace(s)
					v, p, _ := strings.Cut(s, " ")
					trava.Lock()
					cmds = append(cmds, v)
					trava.Unlock()
					switch v {
					case "USER":
						diz("331 senha")
					case "PASS":
						if p != "12345678" {
							diz("530 nao")
						} else {
							diz("230 ok")
						}
					case "PASV":
						dados, _ = net.Listen("tcp", "127.0.0.1:0")
						n := dados.Addr().(*net.TCPAddr).Port
						diz(fmt.Sprintf("227 Entering Passive Mode (10,0,0,9,%d,%d)", n/256, n%256))
					case "NLST", "RETR":
						var b []byte
						ok := v == "NLST"
						if ok {
							for n := range arq {
								if (p == "/cache") == strings.HasPrefix(n, "/cache/") {
									b = append(b, n+"\r\n"...)
								}
							}
						} else {
							b, ok = arq[p]
						}
						if !ok {
							diz("550 nao tem")
							dados.Close()
							continue
						}
						diz("150 vai")
						x, _ := dados.Accept()
						y := tls.Server(x, conf)
						y.Handshake()
						y.Write(b)
						if len(b) > 0 {
							x.Close() // sem close_notify, como a impressora
						} else {
							y.Close()
						}
						dados.Close()
						diz("226 foi")
					default:
						diz("200 ok")
					}
				}
			}()
		}
	}()
	return &cmds, func() { l.Close() }
}

func TestBuscarArquivo(t *testing.T) {
	kit := fatiado([2]float64{1.5, 48}, [2]float64{1.5, 48.4}, [2]float64{1.6, 54}, [2]float64{2.4, 60})
	cmds, fecha := ftpFalso(t, map[string][]byte{"/outra coisa.3mf": fatiado([2]float64{1.5, 9}), "/Gabarito Marcação.gcode.3mf": fatiado([2]float64{8, 300}), "/cache/Gabarito Marcação.3mf": kit})
	defer fecha()
	a, err := buscarArquivo("127.0.0.1:8883", "12345678", []string{"Gabarito Marcação.3mf"}, 2, 1.52)
	if err != nil || a.G != 48.4 || a.Mesa != 2 || a.Mesas != 4 || a.GTotal != 210.4 {
		t.Fatalf("%+v %v", a, err) // o da raiz tem o mesmo nome, mas outro tempo
	}
	if a, err = buscarArquivo("127.0.0.1", "12345678", []string{"x", "/data/Gabarito Marcação.3mf"}, 0, 2.3); err != nil || a.Mesa != 4 {
		t.Fatalf("pelo tempo: %+v %v", a, err)
	}
	if _, err = buscarArquivo("127.0.0.1", "12345678", []string{"Gabarito Marcação"}, 1, 20); err == nil {
		t.Fatal("tempo que não bate devia ser recusado")
	}
	if _, err = buscarArquivo("127.0.0.1", "00000000", []string{"Gabarito Marcação"}, 1, 1.5); err == nil {
		t.Fatal("código errado")
	}
	for _, c := range *cmds {
		if !strings.Contains(" USER PASS PBSZ PROT TYPE PASV NLST RETR ", " "+c+" ") {
			t.Fatal("comando que não é de leitura: " + c)
		}
	}
}
func TestVerArquivoGuardaNaImpressao(t *testing.T) {
	_, fecha := ftpFalso(t, map[string][]byte{"/K.3mf": fatiado([2]float64{1.5, 48})})
	defer fecha()
	a := &Agente{pasta: t.TempDir(), conectado: true, estado: obj{"gcode_state": "RUNNING", "subtask_name": "K", "mc_remaining_time": 90.0, "mc_percent": 1.0}}
	a.cfg.IP, a.cfg.Codigo = "127.0.0.1", "12345678"
	a.cfg.Atual = &Impressao{ID: "1", Nome: "K", Inicio: hora(time.Now())}
	a.verArquivo()
	if a.cfg.Atual.Arq == nil || a.cfg.Atual.Arq.G != 48 {
		t.Fatalf("%+v", a.cfg.Atual)
	}
	n, _ := acompanhar(a.cfg.Atual, Resumo{Situacao: "imprimindo", Nome: "K", Pct: 50}, "", time.Now())
	if _, f := acompanhar(n, Resumo{Situacao: "terminou", Nome: "K"}, "", time.Now()); f == nil || f.Arq == nil {
		t.Fatal("o peso tem de seguir até o fim")
	}
}
