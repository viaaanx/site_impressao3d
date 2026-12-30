package main

// Lê no cartão da impressora o arquivo que está sendo impresso, para saber peso e tempo de cada mesa.
// Só lista e baixa. Não envia, não apaga e não renomeia nada.
import (
	"archive/zip"
	"bufio"
	"crypto/tls"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"math"
	"net"
	"os"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
)

// Arquivo resume a mesa em impressão e o arquivo todo. Pesos em gramas, tempos em horas.
type Arquivo struct {
	G      float64 `json:"g"`
	H      float64 `json:"h"`
	Mesa   int     `json:"mesa"`
	Mesas  int     `json:"mesas"`
	GTotal float64 `json:"gTotal"`
	HTotal float64 `json:"hTotal"`
}

var portaFtp = env("AGENTE_FTP", "990")
var errArquivo = errors.New("arquivo")

const maximo = 200 << 20

type ftp struct {
	con  net.Conn
	r    *bufio.Reader
	host string
	tls  *tls.Config
}

func (f *ftp) resposta() (int, string, error) {
	f.con.SetDeadline(time.Now().Add(20 * time.Second))
	for i := 0; i < 200; i++ {
		l, err := f.r.ReadString('\n')
		if err != nil {
			return 0, "", err
		}
		l = strings.TrimRight(l, "\r\n")
		if len(l) >= 4 && l[3] == ' ' {
			if n, err := strconv.Atoi(l[:3]); err == nil {
				return n, l[4:], nil
			}
		}
	}
	return 0, "", errArquivo
}
func (f *ftp) mandar(c string, aceita ...int) (string, error) {
	if strings.ContainsAny(c, "\r\n") {
		return "", errArquivo
	}
	f.con.SetDeadline(time.Now().Add(20 * time.Second))
	if _, err := fmt.Fprintf(f.con, "%s\r\n", c); err != nil {
		return "", err
	}
	n, t, err := f.resposta()
	if err != nil {
		return "", err
	}
	for _, a := range aceita {
		if n/100 == a {
			return t, nil
		}
	}
	return "", errArquivo
}

func abrirFtp(ip, codigo string) (*ftp, error) {
	if h, _, err := net.SplitHostPort(ip); err == nil {
		ip = h
	}
	var cifras []uint16
	for _, c := range append(tls.CipherSuites(), tls.InsecureCipherSuites()...) {
		cifras = append(cifras, c.ID)
	}
	// Mesmo certificado próprio do MQTT. A sessão é reaproveitada na conexão de dados, como a impressora pede.
	conf := &tls.Config{InsecureSkipVerify: true, ServerName: "impressora", MinVersion: tls.VersionTLS12, MaxVersion: tls.VersionTLS12, CipherSuites: cifras, ClientSessionCache: tls.NewLRUClientSessionCache(4)}
	con, err := tls.DialWithDialer(&net.Dialer{Timeout: 7 * time.Second}, "tcp", net.JoinHostPort(ip, portaFtp), conf)
	if err != nil {
		return nil, err
	}
	f := &ftp{con: con, r: bufio.NewReader(con), host: ip, tls: conf}
	if _, _, err = f.resposta(); err == nil {
		if _, err = f.mandar("USER bblp", 2, 3); err == nil {
			if _, err = f.mandar("PASS "+codigo, 2); err == nil {
				f.mandar("PBSZ 0", 2)
				if _, err = f.mandar("PROT P", 2); err == nil {
					_, err = f.mandar("TYPE I", 2)
				}
			}
		}
	}
	if err != nil {
		con.Close()
		return nil, err
	}
	return f, nil
}

var reDados = regexp.MustCompile(`\((?:\d+,){4}(\d+),(\d+)\)`)

func (f *ftp) baixar(comando string, w io.Writer) error {
	t, err := f.mandar("PASV", 2)
	if err != nil {
		return err
	}
	m := reDados.FindStringSubmatch(t)
	if m == nil {
		return errArquivo
	}
	a, _ := strconv.Atoi(m[1])
	b, _ := strconv.Atoi(m[2])
	c, err := net.DialTimeout("tcp", net.JoinHostPort(f.host, strconv.Itoa(a*256+b)), 7*time.Second) // sempre o mesmo endereço da impressora
	if err != nil {
		return err
	}
	defer c.Close()
	if _, err = f.mandar(comando, 1); err != nil {
		return err
	}
	c.SetDeadline(time.Now().Add(4 * time.Minute))
	d := tls.Client(c, f.tls)
	n, err := io.Copy(w, io.LimitReader(d, maximo))
	if err != nil && !(errors.Is(err, io.ErrUnexpectedEOF) && n > 0) { // a impressora fecha sem se despedir
		return err
	}
	if n >= maximo {
		return errArquivo
	}
	c.Close()
	f.resposta()
	return nil
}

func chaveNome(s string) string {
	s = strings.ToLower(path.Base(strings.ReplaceAll(s, "\\", "/")))
	s = strings.TrimSuffix(strings.TrimSuffix(s, ".3mf"), ".gcode")
	return strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return r
		}
		return -1
	}, s)
}

type mesaFatiada struct {
	n        int
	g, horas float64
}

// lerFatiado abre o .3mf e devolve o peso e o tempo de cada mesa.
func lerFatiado(z *zip.Reader) ([]mesaFatiada, error) {
	for _, e := range z.File {
		if e.Name != "Metadata/slice_info.config" {
			continue
		}
		r, err := e.Open()
		if err != nil {
			return nil, err
		}
		defer r.Close()
		var x struct {
			Mesas []struct {
				Dados []struct {
					K string `xml:"key,attr"`
					V string `xml:"value,attr"`
				} `xml:"metadata"`
				Fil []struct {
					G float64 `xml:"used_g,attr"`
				} `xml:"filament"`
			} `xml:"plate"`
		}
		if err = xml.NewDecoder(io.LimitReader(r, 4<<20)).Decode(&x); err != nil {
			return nil, err
		}
		var l []mesaFatiada
		for i, p := range x.Mesas {
			m := mesaFatiada{n: i + 1}
			for _, d := range p.Dados {
				v, _ := strconv.ParseFloat(d.V, 64)
				switch d.K {
				case "index":
					m.n = int(v)
				case "prediction":
					m.horas = v / 3600
				case "weight":
					m.g = v
				}
			}
			if !(m.g > 0) {
				for _, f := range p.Fil {
					m.g += f.G
				}
			}
			if m.g > 0 && m.horas > 0 && !math.IsInf(m.g, 0) {
				l = append(l, m)
			}
		}
		if len(l) > 0 {
			return l, nil
		}
	}
	return nil, errArquivo
}

var reMesa = regexp.MustCompile(`plate_(\d+)`)

// escolherMesa usa o número que a impressora informou e confere pelo tempo. Se nada bater, é outro arquivo.
func escolherMesa(l []mesaFatiada, informada int, horas float64) (*Arquivo, bool) {
	perto := func(m mesaFatiada) bool { return math.Abs(m.horas-horas) <= math.Max(1.0/6, horas*.2) }
	var s *mesaFatiada
	a := Arquivo{Mesas: len(l)}
	for i := range l {
		a.GTotal += l[i].g
		a.HTotal += l[i].horas
		if !perto(l[i]) {
			continue
		}
		if s == nil || l[i].n == informada || (s.n != informada && math.Abs(l[i].horas-horas) < math.Abs(s.horas-horas)) {
			s = &l[i]
		}
	}
	if s == nil {
		return nil, false
	}
	c := func(v float64) float64 { return math.Round(v*100) / 100 }
	a.G, a.H, a.Mesa, a.GTotal, a.HTotal = c(s.g), c(s.horas), s.n, c(a.GTotal), c(a.HTotal)
	return &a, true
}

func buscarArquivo(ip, codigo string, nomes []string, informada int, horas float64) (*Arquivo, error) {
	f, err := abrirFtp(ip, codigo)
	if err != nil {
		return nil, err
	}
	defer f.con.Close()
	quer := map[string]bool{}
	for _, n := range nomes {
		if k := chaveNome(n); k != "" {
			quer[k] = true
		}
	}
	vistos := 0
	for _, dir := range []string{"/", "/cache"} {
		var b strings.Builder
		if f.baixar("NLST "+dir, &b) != nil {
			continue
		}
		for _, l := range strings.Split(b.String(), "\n") {
			n := path.Base(strings.TrimSpace(l))
			if !strings.HasSuffix(strings.ToLower(n), ".3mf") || !quer[chaveNome(n)] {
				continue
			}
			if vistos++; vistos > 4 {
				return nil, errArquivo
			}
			if a := f.olhar(path.Join(dir, n), informada, horas); a != nil {
				return a, nil
			}
		}
	}
	return nil, errArquivo
}
func (f *ftp) olhar(caminho string, informada int, horas float64) *Arquivo {
	t, err := os.CreateTemp("", "willab-*.3mf")
	if err != nil {
		return nil
	}
	defer os.Remove(t.Name())
	defer t.Close()
	if f.baixar("RETR "+caminho, t) != nil {
		return nil
	}
	i, err := t.Stat()
	if err != nil {
		return nil
	}
	z, err := zip.NewReader(t, i.Size())
	if err != nil {
		return nil
	}
	l, err := lerFatiado(z)
	if err != nil {
		return nil
	}
	a, _ := escolherMesa(l, informada, horas)
	return a
}

// verArquivo tenta no começo da impressão e mais duas vezes, espaçadas, para não ocupar a impressora.
func (a *Agente) verArquivo() {
	if !a.lendo.TryLock() {
		return
	}
	defer a.lendo.Unlock()
	a.Lock()
	i, c, r := a.cfg.Atual, a.cfg, resumir(a.estado)
	if i == nil || i.Arq != nil || !a.conectado || r.Situacao != "imprimindo" || r.Minutos <= 0 {
		a.Unlock()
		return
	}
	if a.tentando != i.ID {
		a.tentando, a.tentativas = i.ID, 0
	}
	if a.tentativas >= 3 || (a.tentativas > 0 && time.Since(a.tentou) < time.Duration(a.tentativas*a.tentativas)*24*passo) {
		a.Unlock()
		return
	}
	a.tentativas++
	a.tentou = time.Now()
	nomes, mesa := []string{i.Nome}, 0
	for _, k := range []string{"gcode_file", "param", "url"} {
		v := texto(a.estado[k])
		if m := reMesa.FindStringSubmatch(v); m != nil && mesa == 0 {
			mesa, _ = strconv.Atoi(m[1])
		} else if strings.HasSuffix(strings.ToLower(v), ".3mf") {
			nomes = append(nomes, v)
		}
	}
	id := i.ID
	horas := r.Minutos / 60
	if t, err := time.Parse(time.RFC3339, i.Inicio); err == nil {
		horas += time.Since(t).Hours()
	}
	a.Unlock()
	x, err := buscarArquivo(c.IP, c.Codigo, nomes, mesa, horas)
	if err != nil || x == nil {
		return
	}
	a.Lock()
	defer a.Unlock()
	if a.cfg.Atual != nil && a.cfg.Atual.ID == id {
		n := *a.cfg.Atual
		n.Arq = x
		a.cfg.Atual = &n
		a.gravar()
	}
}
