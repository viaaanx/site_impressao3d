package main

// Transforma as mensagens da impressora no que o painel mostra. Mesma regra que o painel espera em impressora.estado.
import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
)

type obj = map[string]any

// A A1 manda só o que mudou, então cada mensagem é somada ao que já se sabe.
func juntar(a, b obj) {
	for k, v := range b {
		switch x := v.(type) {
		case []any:
			if k == "tray" || k == "ams" {
				l, _ := a[k].([]any)
				for _, n := range x {
					no, ok := n.(obj)
					if !ok {
						continue
					}
					achou := false
					for _, at := range l {
						if ao, ok := at.(obj); ok && texto(ao["id"]) == texto(no["id"]) {
							if k == "tray" && len(no) == 1 { // só o número da vaga: o rolo foi tirado
								clear(ao)
							}
							juntar(ao, no)
							achou = true
							break
						}
					}
					if !achou {
						novo := obj{}
						juntar(novo, no)
						l = append(l, novo)
					}
				}
				a[k] = l
				continue
			}
			a[k] = v
		case obj:
			at, ok := a[k].(obj)
			if !ok {
				at = obj{}
				a[k] = at
			}
			juntar(at, x)
		default:
			a[k] = v
		}
	}
}

// presente diz se há rolo na vaga. A impressora informa em tray_exist_bits, um bit por vaga.
// O segundo valor é falso quando ela não informou.
func presente(ams, unidade, vaga obj) (bool, bool) {
	bits, err := strconv.ParseUint(texto(ams["tray_exist_bits"]), 16, 64)
	u, v := num(unidade["id"], -1), num(vaga["id"], -1)
	if err != nil || u < 0 || u > 3 || v < 0 || v > 3 {
		return false, false
	}
	return bits>>uint(u*4+v)&1 == 1, true
}

// limparVazias esquece o rolo que saiu, para ele não reaparecer quando outro entrar sem etiqueta.
func limparVazias(p obj) {
	ams, _ := p["ams"].(obj)
	unidades, _ := ams["ams"].([]any)
	for _, x := range unidades {
		u, _ := x.(obj)
		vagas, _ := u["tray"].([]any)
		for _, y := range vagas {
			if v, ok := y.(obj); ok {
				if tem, sabe := presente(ams, u, v); sabe && !tem {
					id := v["id"]
					clear(v)
					v["id"] = id
				}
			}
		}
	}
}

func texto(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return x
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	}
	return fmt.Sprint(v)
}

func num(v any, padrao float64) float64 {
	n, err := strconv.ParseFloat(strings.TrimSpace(texto(v)), 64)
	if err != nil {
		return padrao
	}
	return n
}

type Vaga struct {
	Vaga   int     `json:"vaga"`
	Tem    bool    `json:"tem"`
	Tipo   string  `json:"tipo"`
	Cor    string  `json:"cor"`
	Resta  float64 `json:"resta"`
	Usando bool    `json:"usando"`
	Troca  string  `json:"troca,omitempty"` // muda a cada rolo encaixado
}

// Uso é a parte da impressão, em pontos de porcentagem, feita com cada rolo.
type Uso struct {
	Vaga  int     `json:"vaga"`
	Troca string  `json:"troca"`
	Tipo  string  `json:"tipo"`
	Cor   string  `json:"cor"`
	Pct   float64 `json:"pct"`
}

// Rolo identifica o que está encaixado em uma vaga.
type Rolo struct{ ID, Etiqueta string }
type Resumo struct {
	ID       *string  `json:"id"`
	Situacao string   `json:"situacao"`
	Nome     string   `json:"nome"`
	Pct      float64  `json:"pct"`
	Minutos  float64  `json:"minutos"`
	Camada   float64  `json:"camada"`
	Camadas  float64  `json:"camadas"`
	Erro     float64  `json:"erro"`
	Cor      string   `json:"cor"`
	Ams      []Vaga   `json:"ams"`
	Uso      []Uso    `json:"uso,omitempty"`
	Arq      *Arquivo `json:"arq,omitempty"`
	Bico     *Calor   `json:"bico,omitempty"`
	Mesa     *Calor   `json:"mesa,omitempty"`
}

// Calor em graus inteiros: a leitura oscila em décimos e não vale um envio para cada um.
type Calor struct {
	Agora int `json:"agora"`
	Meta  int `json:"meta"`
}

func calor(p obj, nome string) *Calor {
	t := num(p[nome+"_temper"], -1)
	if t < 0 {
		return nil
	}
	return &Calor{Agora: int(math.Round(t)), Meta: int(math.Round(num(p[nome+"_target_temper"], 0)))}
}

var situacoes = map[string]string{"RUNNING": "imprimindo", "PAUSE": "pausada", "PREPARE": "preparando", "SLICING": "preparando", "FINISH": "terminou", "FAILED": "parou", "IDLE": "livre"}
var hex8 = regexp.MustCompile(`^[0-9A-Fa-f]{8}$`)

func resumir(p obj) Resumo {
	r := Resumo{Situacao: situacoes[texto(p["gcode_state"])], Nome: texto(p["subtask_name"]), Pct: num(p["mc_percent"], 0), Minutos: num(p["mc_remaining_time"], 0), Camada: num(p["layer_num"], 0), Camadas: num(p["total_layer_num"], 0), Erro: num(p["print_error"], 0), Ams: []Vaga{}}
	r.Bico, r.Mesa = calor(p, "nozzle"), calor(p, "bed")
	if r.Situacao == "" {
		r.Situacao = "livre"
	}
	if r.Nome == "" {
		f := texto(p["gcode_file"])
		r.Nome = f[strings.LastIndex(f, "/")+1:]
	}
	ams, _ := p["ams"].(obj)
	unidades, _ := ams["ams"].([]any)
	if len(unidades) == 0 {
		return r
	}
	u, _ := unidades[0].(obj)
	vagas, _ := u["tray"].([]any)
	for _, v := range vagas {
		t, ok := v.(obj)
		if !ok {
			continue
		}
		x := Vaga{Vaga: int(num(t["id"], 0)) + 1, Tipo: texto(t["tray_type"]), Resta: -1, Usando: texto(ams["tray_now"]) != "" && texto(ams["tray_now"]) == texto(t["id"])}
		if tem, sabe := presente(ams, u, t); sabe {
			x.Tem = tem
		} else {
			x.Tem = x.Tipo != ""
		}
		if !x.Tem {
			x.Tipo = ""
			r.Ams = append(r.Ams, x)
			continue
		}
		if c := texto(t["tray_color"]); hex8.MatchString(c) && !strings.HasSuffix(c, "00") {
			x.Cor = "#" + c[:6]
		}
		if x.Tipo != "" {
			x.Resta = num(t["remain"], -1)
		}
		if x.Usando {
			r.Cor = x.Cor
		}
		r.Ams = append(r.Ams, x)
	}
	return r
}

type Impressao struct {
	ID       string   `json:"id"`
	Tarefa   string   `json:"tarefa,omitempty"`
	Nome     string   `json:"nome"`
	Inicio   string   `json:"inicio"`
	Fim      string   `json:"fim,omitempty"`
	Situacao string   `json:"situacao,omitempty"`
	Pct      float64  `json:"pct"`
	Uso      []Uso    `json:"uso,omitempty"`
	Avisou   []string `json:"avisou,omitempty"`
	Arq      *Arquivo `json:"arq,omitempty"`
}

func rodando(s string) bool   { return s == "imprimindo" || s == "pausada" || s == "preparando" }
func hora(t time.Time) string { return t.UTC().Format("2006-01-02T15:04:05.000Z") }

// atual é a impressão em andamento guardada em disco. Devolve a nova atual e a que acabou, se acabou.
func acompanhar(atual *Impressao, r Resumo, tarefa string, agora time.Time) (*Impressao, *Impressao) {
	if tarefa == "0" {
		tarefa = ""
	}
	fechar := func(sit string) *Impressao {
		x := *atual
		x.Fim, x.Situacao = hora(agora), sit
		if sit == "terminou" {
			x.Pct = 100
		}
		return &x
	}
	fim := func(ok bool) string {
		if ok {
			return "terminou"
		}
		return "parou"
	}
	pct := r.Pct
	if r.Situacao == "preparando" {
		pct = 0
	}
	if rodando(r.Situacao) {
		if atual != nil && atual.Nome == r.Nome && (tarefa == "" || atual.Tarefa == "" || atual.Tarefa == tarefa) {
			x := *atual
			if x.Tarefa == "" {
				x.Tarefa = tarefa
			}
			x.Pct = max(x.Pct, pct)
			return &x, nil
		}
		t := tarefa
		if t == "" {
			t = "local"
		}
		nova := &Impressao{ID: fmt.Sprintf("%d-%s", agora.UnixMilli(), t), Tarefa: tarefa, Nome: r.Nome, Inicio: hora(agora), Pct: pct}
		if atual == nil {
			return nova, nil
		}
		return nova, fechar(fim(atual.Pct >= 99))
	}
	if atual == nil {
		return nil, nil
	}
	return nil, fechar(fim(r.Situacao == "terminou" || (r.Situacao == "livre" && atual.Pct >= 99)))
}
