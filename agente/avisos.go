package main

// Percebe o que merece notificação e manda para a nuvem, que entrega nos aparelhos.
import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"
)

type Aviso struct {
	ID     string `json:"id"`
	Tipo   string `json:"tipo"`
	Titulo string `json:"titulo"`
	Texto  string `json:"texto"`
}

func terminaEm(minutos float64, agora time.Time) string {
	f := agora.Add(time.Duration(minutos) * time.Minute)
	if f.YearDay() != agora.YearDay() {
		if f.YearDay() == agora.AddDate(0, 0, 1).YearDay() {
			return "amanhã às " + f.Format("15:04")
		}
		return f.Format("02/01") + " às " + f.Format("15:04")
	}
	return "às " + f.Format("15:04")
}

// avisosDe compara a impressão atual com o que já foi avisado. Marca em i.Avisou para não repetir.
func avisosDe(i, fim *Impressao, r Resumo, agora time.Time) (l []Aviso) {
	nome := func(x *Impressao) string {
		if x.Nome == "" {
			return "A impressão"
		}
		return x.Nome
	}
	if fim != nil {
		if fim.Situacao == "terminou" {
			l = append(l, Aviso{fim.ID + "-fim", "impressao", nome(fim) + " ficou pronto", "Espere a mesa esfriar antes de tirar a peça."})
		} else {
			onde := "logo no começo"
			if fim.Pct >= 1 {
				onde = fmt.Sprintf("em %.0f%%", fim.Pct)
			}
			l = append(l, Aviso{fim.ID + "-fim", "impressao", nome(fim) + " parou", "A impressão parou " + onde + ". Confira a mesa antes de repetir."})
		}
	}
	if i == nil {
		return l
	}
	if r.Situacao == "imprimindo" {
		if !slices.Contains(i.Avisou, "inicio") && r.Minutos > 0 {
			i.Avisou = append(slices.Clone(i.Avisou), "inicio")
			if r.Pct <= 5 { // agente aberto no meio da impressão não avisa que começou
				l = append(l, Aviso{i.ID + "-inicio", "inicio", "Começou a imprimir", nome(i) + ". Termina " + terminaEm(r.Minutos, agora) + ". Abra o painel e confira de qual pedido é."})
			}
		}
		i.Avisou = slices.DeleteFunc(slices.Clone(i.Avisou), func(s string) bool { return s == "pausa" })
	}
	if r.Situacao == "pausada" && !slices.Contains(i.Avisou, "pausa") {
		i.Avisou = append(slices.Clone(i.Avisou), "pausa")
		l = append(l, Aviso{fmt.Sprintf("%s-pausa-%d", i.ID, agora.Unix()), "impressao", "A impressora pausou", fmt.Sprintf("%s está em %.0f%%. Veja a mensagem na tela dela.", nome(i), r.Pct)})
	}
	return l
}

// mandarAvisos entrega a fila. Erro de rede tenta de novo depois; recusa da nuvem descarta, para não travar.
func (a *Agente) mandarAvisos() {
	a.Lock()
	c, t := a.cfg, a.token
	a.Unlock()
	if len(c.Avisos) == 0 {
		return
	}
	n := len(c.Avisos)
	if time.Since(a.avisoFalhou) < time.Minute {
		return
	}
	err := a.chamar(c, "/functions/v1/avisos", obj{"acao": "avisar", "avisos": c.Avisos}, nil, t)
	var h errHTTP
	if err != nil && !(errors.As(err, &h) && h >= 400 && h < 500 && h != 401 && h != 429) {
		a.avisoFalhou = time.Now()
		return
	}
	a.Lock()
	a.cfg.Avisos = slices.Clone(a.cfg.Avisos[min(n, len(a.cfg.Avisos)):])
	a.gravar()
	a.Unlock()
}

func (a *Agente) avisar(l ...Aviso) { // com a trava já fechada
	a.cfg.Avisos = append(slices.Clone(a.cfg.Avisos), l...)
	if n := len(a.cfg.Avisos); n > 20 {
		a.cfg.Avisos = a.cfg.Avisos[n-20:]
	}
}

// verNovidades avisa quando o painel ganha algo novo. Na primeira vez só anota.
func (a *Agente) verNovidades(endereco string) {
	b, err := pegar(endereco, 1<<16)
	if err != nil {
		return
	}
	var n struct{ ID, Titulo, Texto string }
	if json.Unmarshal(b, &n) != nil || n.ID == "" {
		return
	}
	a.Lock()
	defer a.Unlock()
	if a.cfg.Novidade == n.ID {
		return
	}
	if a.cfg.Novidade != "" && a.pronto() {
		a.avisar(Aviso{"novidade-" + n.ID, "sistema", n.Titulo, n.Texto})
	}
	a.cfg.Novidade = n.ID
	if a.pronto() {
		a.gravar()
	}
}
