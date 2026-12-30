// Agente da impressora: roda no PC de casa, lê a Bambu Lab pela rede e manda o andamento para o painel.
// Só lê. Não inicia, pausa nem cancela impressões. O painel conversa com ele em 127.0.0.1.
package main

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

var versao = 7

var versaoTeste string // só nos testes, com -ldflags -X
const painel = "https://willabprint.vercel.app"

func env(k, padrao string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return padrao
}

var (
	porta  = env("AGENTE_PORTA", "47615")
	origem = env("AGENTE_ORIGEM", painel)
	passo  = func() time.Duration { d, _ := time.ParseDuration(env("AGENTE_PASSO", "5s")); return d }()
)

func aleatorio() string { b := make([]byte, 6); rand.Read(b); return hex.EncodeToString(b) }

type Config struct {
	IP, Serie, Codigo, URL, Chave, Renovacao, UID string
	Pendentes                                     []Impressao
	Atual                                         *Impressao
	Rolos                                         map[int]Rolo
	Avisos                                        []Aviso
	Novidade                                      string
}
type Agente struct {
	sync.Mutex
	cfg                                 Config
	pasta                               string
	achadas                             Achadas
	estado                              obj
	conectado                           bool
	erro                                string // rede, codigo, serie ou conta
	ultima                              time.Time
	token                               string
	vence                               time.Time
	parar                               chan struct{}
	ultimoTxt                           string
	ultimoEnvio                         time.Time
	avisoFalhou                         time.Time
	tentando                            string // impressão cujo arquivo está sendo procurado
	tentativas                          int
	tentou                              time.Time
	enviando, configurando, atualizando sync.Mutex
	lendo                               sync.Mutex
}

func (a *Agente) gravar() { // com a trava já fechada
	b, _ := json.MarshalIndent(a.cfg, "", " ")
	f := filepath.Join(a.pasta, "config.json")
	if os.WriteFile(f+".tmp", b, 0o600) == nil {
		os.Rename(f+".tmp", f)
	}
}
func (a *Agente) pronto() bool {
	return a.cfg.Codigo != "" && a.cfg.Serie != "" && a.cfg.Renovacao != ""
}

/* ---------- impressora ---------- */
const pedirTudo = `{"pushing":{"sequence_id":"0","command":"pushall"}}`

func comPorta(ip string) string {
	if _, _, err := net.SplitHostPort(ip); err == nil {
		return ip
	}
	return net.JoinHostPort(ip, "8883")
}

// abrir conecta, assina e espera a primeira leitura. Serve para o teste e para o uso normal.
func abrir(ip, serie, codigo string) (*Mqtt, string, obj, error) {
	m, err := abrirMqtt(comPorta(ip), codigo)
	if err != nil {
		return nil, serie, nil, err
	}
	if serie == "" {
		serie = m.Serie
	}
	if serie == "" {
		m.Fechar()
		return nil, "", nil, errSerie
	}
	m.assinar("device/" + serie + "/report")
	m.publicar("device/"+serie+"/request", pedirTudo)
	fim := time.Now().Add(15 * time.Second)
	for time.Now().Before(fim) {
		b, err := m.proxima(time.Until(fim))
		if err != nil {
			break
		}
		if p := lerPrint(b); p != nil {
			return m, serie, p, nil
		}
	}
	m.Fechar()
	return nil, serie, nil, errSerie
}
func lerPrint(b []byte) obj {
	var d struct {
		Print obj `json:"print"`
	}
	if json.Unmarshal(b, &d) != nil {
		return nil
	}
	return d.Print
}

func (a *Agente) receber(p obj) {
	a.Lock()
	defer a.Unlock()
	juntar(a.estado, p)
	limparVazias(a.estado)
	a.ultima = time.Now()
	if texto(a.estado["gcode_state"]) == "" {
		return
	}
	r, tarefa := resumir(a.estado), texto(a.estado["subtask_id"])
	if a.cfg.Rolos == nil {
		a.cfg.Rolos = map[int]Rolo{}
	}
	trocou := marcarTrocas(a.cfg.Rolos, a.estado, r.Ams)
	if tarefa == "" {
		tarefa = texto(a.estado["task_id"])
	}
	antes, _ := json.Marshal(a.cfg.Atual)
	atual, fim := acompanhar(a.cfg.Atual, r, tarefa, time.Now())
	if atual != nil {
		pct := 0.0
		if a.cfg.Atual != nil && a.cfg.Atual.ID == atual.ID {
			pct = a.cfg.Atual.Pct
		}
		atual.Uso = append([]Uso(nil), atual.Uso...) // a anterior ainda é comparada abaixo
		somarUso(atual, pct, r.Ams)
	}
	novos := avisosDe(atual, fim, r, time.Now())
	a.avisar(novos...)
	a.cfg.Atual = atual
	if fim != nil {
		a.cfg.Pendentes = append(a.cfg.Pendentes, *fim)
	}
	if agora, _ := json.Marshal(atual); fim != nil || trocou || len(novos) > 0 || !bytes.Equal(antes, agora) {
		a.gravar()
	}
}

func (a *Agente) ligar() { // com a trava já fechada
	if a.parar != nil {
		close(a.parar)
	}
	a.parar, a.estado, a.conectado = make(chan struct{}), obj{}, false
	go a.manter(a.parar)
}
func (a *Agente) manter(parar chan struct{}) {
	for {
		select {
		case <-parar:
			return
		default:
		}
		a.Lock()
		if ip := a.achadas.ip(a.cfg.Serie); ip != "" && ip != a.cfg.IP { // o roteador trocou o endereço
			a.cfg.IP = ip
			a.gravar()
		}
		c := a.cfg
		a.Unlock()
		m, _, p, err := abrir(c.IP, c.Serie, c.Codigo)
		if err == nil {
			a.Lock()
			a.conectado = true
			if a.erro != "conta" {
				a.erro = ""
			}
			a.Unlock()
			a.receber(p)
			feito := make(chan struct{})
			go func() {
				t, n := time.NewTicker(20*time.Second), 0
				defer t.Stop()
				for {
					select {
					case <-parar:
						m.Fechar()
						return
					case <-feito:
						return
					case <-t.C:
						m.enviar(0xC0, nil)
						if n++; n%15 == 0 {
							m.publicar("device/"+c.Serie+"/request", pedirTudo)
						}
					}
				}
			}()
			for {
				b, err := m.proxima(70 * time.Second)
				if err != nil {
					break
				}
				if p := lerPrint(b); p != nil {
					select {
					case <-parar:
					default:
						a.receber(p)
					}
				}
			}
			close(feito)
			m.Fechar()
			err = errRede
		}
		a.Lock()
		if a.parar == parar {
			a.conectado = false
			if a.erro != "conta" {
				a.erro = err.Error()
			}
		}
		a.Unlock()
		select {
		case <-parar:
			return
		case <-time.After(2 * passo):
		}
	}
}

/* ---------- painel na nuvem ---------- */
type errHTTP int

func (e errHTTP) Error() string { return fmt.Sprintf("a nuvem respondeu %d", int(e)) }

var web = &http.Client{Timeout: 20 * time.Second}

func (a *Agente) chamar(c Config, caminho string, corpo, saida any, token string) error {
	b, _ := json.Marshal(corpo)
	q, err := http.NewRequest("POST", c.URL+caminho, bytes.NewReader(b))
	if err != nil {
		return err
	}
	q.Header.Set("apikey", c.Chave)
	q.Header.Set("Content-Type", "application/json")
	if token != "" {
		q.Header.Set("Authorization", "Bearer "+token)
		q.Header.Set("Prefer", "resolution=merge-duplicates,return=minimal")
	}
	r, err := web.Do(q)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode >= 300 {
		io.Copy(io.Discard, io.LimitReader(r.Body, 1<<16))
		return errHTTP(r.StatusCode)
	}
	if saida == nil {
		return nil
	}
	return json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(saida)
}

type sessao struct {
	Token     string `json:"access_token"`
	Renovacao string `json:"refresh_token"`
	Dura      int    `json:"expires_in"`
	User      struct {
		ID string `json:"id"`
	} `json:"user"`
}

func (a *Agente) entrar() error {
	a.Lock()
	c, vale := a.cfg, a.token != "" && time.Now().Before(a.vence)
	a.Unlock()
	if vale {
		return nil
	}
	var s sessao
	if err := a.chamar(c, "/auth/v1/token?grant_type=refresh_token", obj{"refresh_token": c.Renovacao}, &s, ""); err != nil {
		return err
	}
	a.Lock()
	defer a.Unlock()
	a.token, a.vence = s.Token, time.Now().Add(time.Duration(s.Dura-60)*time.Second)
	a.cfg.Renovacao, a.cfg.UID = s.Renovacao, s.User.ID
	a.gravar()
	return nil
}

func (a *Agente) enviar() {
	a.enviando.Lock()
	defer a.enviando.Unlock()
	a.Lock()
	ok := a.pronto() && a.erro != "conta" && a.estado["gcode_state"] != nil && time.Since(a.ultima) < 2*time.Minute // sem leitura nova, o painel mostra "sem sinal"
	a.Unlock()
	if !ok { // impressora desligada: só entrega avisos que estiverem na fila
		a.Lock()
		fila := a.pronto() && a.erro != "conta" && len(a.cfg.Avisos) > 0
		a.Unlock()
		if fila && a.entrar() == nil {
			a.mandarAvisos()
		}
		return
	}
	err := a.entrar()
	for err == nil {
		a.Lock()
		if len(a.cfg.Pendentes) == 0 {
			a.Unlock()
			break
		}
		i, c, t := a.cfg.Pendentes[0], a.cfg, a.token
		a.Unlock()
		if err = a.chamar(c, "/rest/v1/impressoes", obj{"user_id": c.UID, "id": i.ID, "nome": i.Nome, "inicio": i.Inicio, "fim": i.Fim, "situacao": i.Situacao, "pct": i.Pct, "uso": i.Uso, "arq": i.Arq}, nil, t); err == nil {
			a.Lock()
			a.cfg.Pendentes = a.cfg.Pendentes[1:]
			a.gravar()
			a.Unlock()
		}
	}
	if err == nil {
		a.Lock()
		r := resumir(a.estado)
		for i := range r.Ams {
			if r.Ams[i].Tem {
				r.Ams[i].Troca = a.cfg.Rolos[r.Ams[i].Vaga].ID
			}
		}
		if a.cfg.Atual != nil {
			id := a.cfg.Atual.ID
			r.ID = &id
			r.Uso, r.Arq = a.cfg.Atual.Uso, a.cfg.Atual.Arq
		}
		c, t := a.cfg, a.token
		b, _ := json.Marshal(r)
		envia := string(b) != a.ultimoTxt || time.Since(a.ultimoEnvio) > 45*time.Second
		a.Unlock()
		if rodando(r.Situacao) {
			manterAcordado()
		}
		if envia {
			if err = a.chamar(c, "/rest/v1/impressora", obj{"user_id": c.UID, "estado": r, "visto": hora(time.Now())}, nil, t); err == nil {
				a.ultimoTxt, a.ultimoEnvio = string(b), time.Now()
			}
		}
		if err == nil {
			a.mandarAvisos()
		}
	}
	var h errHTTP
	if errors.As(err, &h) {
		a.Lock()
		if h == 401 {
			a.token = ""
		} else if h == 400 || h == 403 {
			a.erro = "conta"
		}
		a.Unlock()
	}
}

/* ---------- conversa com o painel, só neste computador ---------- */
func (a *Agente) servir(w http.ResponseWriter, r *http.Request) {
	h, o := w.Header(), r.Header.Get("Origin")
	h.Set("Cache-Control", "no-store")
	h.Set("Vary", "Origin")
	// Host errado indica outro site tentando se passar por endereço local.
	if r.Host != "127.0.0.1:"+porta && r.Host != "localhost:"+porta {
		http.Error(w, "", http.StatusForbidden)
		return
	}
	if o != origem && !(o == "" && r.Header.Get("X-Agente") == "1") {
		http.Error(w, "", http.StatusForbidden)
		return
	}
	if o != "" {
		h.Set("Access-Control-Allow-Origin", o)
		h.Set("Access-Control-Allow-Headers", "content-type")
		h.Set("Access-Control-Allow-Methods", "GET, POST")
		h.Set("Access-Control-Allow-Private-Network", "true")
	}
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	dizer := func(v any) { h.Set("Content-Type", "application/json"); json.NewEncoder(w).Encode(v) }
	switch r.Method + " " + r.URL.Path {
	case "GET /estado":
		l := a.achadas.lista()
		a.Lock()
		defer a.Unlock()
		dizer(obj{"versao": versao, "configurado": a.pronto(), "conectado": a.conectado, "erro": a.erro, "ip": a.cfg.IP, "serie": a.cfg.Serie, "achadas": l})
	case "POST /configurar":
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			http.Error(w, "", http.StatusUnsupportedMediaType)
			return
		}
		var n struct{ IP, Serie, Codigo, URL, Chave, Renovacao string }
		if json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&n) != nil {
			http.Error(w, "", http.StatusBadRequest)
			return
		}
		dizer(a.configurar(strings.TrimSpace(n.IP), strings.ToUpper(strings.TrimSpace(n.Serie)), strings.TrimSpace(n.Codigo), strings.TrimRight(n.URL, "/"), n.Chave, n.Renovacao))
	case "POST /remover":
		a.Lock()
		if a.parar != nil {
			close(a.parar)
			a.parar = nil
		}
		a.cfg = Config{}
		os.Remove(filepath.Join(a.pasta, "config.json"))
		a.Unlock()
		naoIniciarComSistema()
		dizer(obj{"ok": true})
		sair()
	case "POST /atualizar":
		veio := make(chan error, 1)
		go func() {
			_, err := a.atualizar()
			veio <- err
		}()
		select { // se der certo, a versão nova fecha esta antes de terminar
		case err := <-veio:
			dizer(obj{"ok": err == nil || err == errOcupado})
		case <-time.After(40 * time.Second):
			dizer(obj{"ok": true})
		}
	case "POST /encerrar":
		dizer(obj{"ok": true})
		sair()
	default:
		http.NotFound(w, r)
	}
}
func sair() { go func() { time.Sleep(300 * time.Millisecond); os.Exit(0) }() }

func (a *Agente) configurar(ip, serie, codigo, base, chave, renovacao string) obj {
	a.configurando.Lock()
	defer a.configurando.Unlock()
	u, err := url.Parse(base)
	if err != nil || (os.Getenv("AGENTE_ORIGEM") == "" && (u.Scheme != "https" || !strings.HasSuffix(u.Hostname(), ".supabase.co"))) || renovacao == "" {
		return obj{"ok": false, "erro": "conta"}
	}
	a.Lock()
	if codigo == "" { // só religar a conta, a impressora continua a mesma
		ip, serie, codigo = a.cfg.IP, a.cfg.Serie, a.cfg.Codigo
	}
	a.Unlock()
	m, serie, _, err := abrir(ip, serie, codigo)
	if err != nil {
		return obj{"ok": false, "erro": err.Error()}
	}
	m.Fechar()
	a.enviando.Lock()
	a.Lock()
	if serie != a.cfg.Serie {
		a.cfg.Atual = nil
	}
	a.cfg.IP, a.cfg.Serie, a.cfg.Codigo, a.cfg.URL, a.cfg.Chave, a.cfg.Renovacao = ip, serie, codigo, base, chave, renovacao
	a.token, a.erro, a.ultimoTxt = "", "", ""
	a.gravar()
	a.ligar()
	a.Unlock()
	a.enviando.Unlock()
	return obj{"ok": true, "inicia": iniciarComSistema(a.pasta) == nil}
}

func avisar(caminho string) (int, bool) { // fala com outro agente já aberto
	q, _ := http.NewRequest(map[bool]string{true: "GET", false: "POST"}[caminho == "/estado"], "http://127.0.0.1:"+porta+caminho, nil)
	q.Header.Set("X-Agente", "1")
	r, err := (&http.Client{Timeout: 3 * time.Second}).Do(q)
	if err != nil {
		return 0, false
	}
	defer r.Body.Close()
	var e struct{ Versao int }
	json.NewDecoder(r.Body).Decode(&e)
	return e.Versao, r.StatusCode == 200
}

func main() {
	if n, err := strconv.Atoi(versaoTeste); err == nil {
		versao = n
	}
	fundo := len(os.Args) > 1 && os.Args[1] == "fundo" // aberto pelo Windows, sem abrir o painel
	esc, err := net.Listen("tcp", "127.0.0.1:"+porta)
	if err != nil {
		if v, ok := avisar("/estado"); ok && v < versao { // versão antiga aberta: assume o lugar
			avisar("/encerrar")
			time.Sleep(time.Second)
			esc, err = net.Listen("tcp", "127.0.0.1:"+porta)
		}
		if err != nil {
			if !fundo {
				abrirPagina(painel + "/#impressora")
			}
			return
		}
	}
	a := &Agente{pasta: env("AGENTE_DADOS", pastaPadrao()), estado: obj{}, achadas: Achadas{m: map[string]Achada{}}}
	os.MkdirAll(a.pasta, 0o700)
	if b, err := os.ReadFile(filepath.Join(a.pasta, "config.json")); err == nil {
		json.Unmarshal(b, &a.cfg)
	}
	a.achadas.escutar(env("AGENTE_BUSCA", "2021"))
	a.Lock()
	if a.pronto() {
		a.ligar()
		if !fundo { // versão nova aberta à mão: troca também a cópia que abre com o Windows
			go func() {
				for i := 0; i < 5 && iniciarComSistema(a.pasta) != nil; i++ {
					time.Sleep(2 * time.Second)
				}
			}()
		}
	}
	a.Unlock()
	go func() {
		for range time.Tick(passo) {
			go a.verArquivo()
			a.enviar()
		}
	}()
	esperaAt, _ := time.ParseDuration(env("AGENTE_ESPERA", "1m"))
	go a.manterAtualizado(esperaAt, 6*time.Hour)
	novidades := os.Getenv("AGENTE_NOVIDADES")
	if os.Getenv("AGENTE_ORIGEM") == "" {
		novidades = painel + "/novidades.json"
	}
	if novidades != "" {
		go func() {
			for {
				a.verNovidades(novidades)
				time.Sleep(time.Hour)
			}
		}()
	}
	if !fundo {
		abrirPagina(painel + "/#impressora")
	}
	s := &http.Server{Handler: http.HandlerFunc(a.servir), ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(s.Serve(esc))
}
