package main

// Atualização sozinha: confere no site se há versão nova, baixa, valida e troca o programa.
// Só aceita o endereço do painel, por HTTPS, e o arquivo precisa bater com o resumo publicado.
import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

var (
	errOcupado   = errors.New("ocupado")
	baseAtualiza = func() string {
		if os.Getenv("AGENTE_ORIGEM") != "" { // em teste, só quando pedido
			return os.Getenv("AGENTE_ATUALIZA")
		}
		return painel + "/baixar"
	}()
	webAtualiza = &http.Client{Timeout: 5 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("desvio") }}
)

func nomeExe() string {
	if runtime.GOOS == "windows" {
		return "AgenteImpressora.exe"
	}
	return "AgenteImpressora"
}

func pegar(endereco string, limite int64) ([]byte, error) {
	r, err := webAtualiza.Get(endereco)
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, errHTTP(r.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(r.Body, limite+1))
	if err == nil && int64(len(b)) > limite {
		err = errors.New("grande demais")
	}
	return b, err
}

// atualizar devolve true quando a versão nova foi aberta. Ela pede para esta fechar e assume o lugar.
func (a *Agente) atualizar() (bool, error) {
	if baseAtualiza == "" {
		return false, nil
	}
	if !a.atualizando.TryLock() {
		return false, errOcupado
	}
	defer a.atualizando.Unlock()
	b, err := pegar(baseAtualiza+"/agente.json", 1<<16)
	if err != nil {
		return false, err
	}
	var n struct {
		Versao int
		Sha256 string
	}
	if err = json.Unmarshal(b, &n); err != nil {
		return false, err
	}
	if n.Versao <= versao {
		return false, nil
	}
	exe, err := pegar(baseAtualiza+"/"+nomeExe(), 60<<20)
	if err != nil {
		return false, err
	}
	soma := sha256.Sum256(exe)
	if !strings.EqualFold(hex.EncodeToString(soma[:]), n.Sha256) {
		return false, errors.New("arquivo incompleto")
	}
	return true, a.trocar(exe)
}

func (a *Agente) trocar(exe []byte) error {
	alvo := filepath.Join(a.pasta, nomeExe())
	novo, antigo := alvo+".novo", alvo+".antigo"
	if err := os.WriteFile(novo, exe, 0o755); err != nil {
		return err
	}
	os.Remove(antigo)
	tinha := os.Rename(alvo, antigo) == nil // o Windows deixa renomear um programa aberto
	voltar := func() {
		os.Remove(alvo)
		if tinha {
			os.Rename(antigo, alvo)
		}
	}
	var err error
	for i := 0; i < 5; i++ { // o antivírus pode segurar o arquivo por um instante
		if err = os.Rename(novo, alvo); err == nil {
			break
		}
		time.Sleep(time.Second)
	}
	if err != nil {
		voltar()
		return err
	}
	c := exec.Command(alvo, "fundo")
	c.Dir = a.pasta
	if err = c.Start(); err != nil {
		voltar()
		return err
	}
	time.Sleep(25 * time.Second) // a nova fecha esta em um ou dois segundos. Se chegou aqui, ela falhou
	c.Process.Kill()
	c.Wait()
	voltar()
	return errors.New("a versão nova não abriu")
}

func (a *Agente) manterAtualizado(espera, intervalo time.Duration) {
	os.Remove(filepath.Join(a.pasta, nomeExe()+".antigo"))
	time.Sleep(espera)
	for {
		a.Lock()
		ocupada := rodando(resumir(a.estado).Situacao)
		a.Unlock()
		if ocupada { // no meio de uma impressão, deixa para depois
			time.Sleep(min(intervalo, 15*time.Minute))
			continue
		}
		a.atualizar()
		time.Sleep(intervalo)
	}
}
