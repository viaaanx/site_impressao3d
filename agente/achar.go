package main

// Encontra a impressora: as Bambu se anunciam na rede pelas portas 2021 (broadcast) e 1990 (multicast).
import (
	"context"
	"net"
	"sort"
	"strings"
	"sync"
	"time"
)

type Achada struct {
	IP     string `json:"ip"`
	Serie  string `json:"serie"`
	Nome   string `json:"nome"`
	Modelo string `json:"modelo"`
	visto  time.Time
}

var modelos = map[string]string{"N2S": "A1", "N1": "A1 mini", "C11": "P1P", "C12": "P1S", "C13": "X1E"}

type Achadas struct {
	sync.Mutex
	m map[string]Achada
}

func (a *Achadas) ler(b string, de net.IP) {
	if !strings.Contains(b, "bambulab-com:device:3dprinter") {
		return
	}
	c := map[string]string{}
	for _, l := range strings.Split(b, "\n") {
		if k, v, ok := strings.Cut(l, ":"); ok {
			c[strings.ToLower(strings.TrimSpace(k))] = strings.TrimSpace(v)
		}
	}
	x := Achada{IP: c["location"], Serie: c["usn"], Nome: c["devname.bambu.com"], Modelo: c["devmodel.bambu.com"], visto: time.Now()}
	if m := modelos[x.Modelo]; m != "" {
		x.Modelo = m
	}
	if net.ParseIP(x.IP) == nil {
		x.IP = de.String()
	}
	if x.Serie == "" {
		return
	}
	a.Lock()
	defer a.Unlock()
	if len(a.m) < 20 || a.m[x.Serie].Serie != "" {
		a.m[x.Serie] = x
	}
}

func (a *Achadas) lista() []Achada {
	a.Lock()
	defer a.Unlock()
	l := []Achada{}
	for _, x := range a.m {
		if time.Since(x.visto) < 2*time.Minute {
			l = append(l, x)
		}
	}
	sort.Slice(l, func(i, j int) bool { return l[i].Serie < l[j].Serie })
	return l
}

// ip devolve o endereço atual da impressora, que o roteador pode ter trocado.
func (a *Achadas) ip(serie string) string {
	a.Lock()
	defer a.Unlock()
	return a.m[serie].IP
}

func (a *Achadas) escutar(porta string) {
	ouvir := func(abrir func() (net.PacketConn, error)) {
		for {
			if c, err := abrir(); err == nil {
				b := make([]byte, 4096)
				for {
					n, de, err := c.ReadFrom(b)
					if err != nil {
						break
					}
					if u, ok := de.(*net.UDPAddr); ok {
						a.ler(string(b[:n]), u.IP)
					}
				}
				c.Close()
			}
			time.Sleep(20 * time.Second) // o Bambu Studio pode estar usando a porta
		}
	}
	go ouvir(func() (net.PacketConn, error) {
		return (&net.ListenConfig{Control: dividirPorta}).ListenPacket(context.Background(), "udp4", ":"+porta)
	})
	go ouvir(func() (net.PacketConn, error) {
		return net.ListenMulticastUDP("udp4", nil, &net.UDPAddr{IP: net.IPv4(239, 255, 255, 250), Port: 1990})
	})
}
