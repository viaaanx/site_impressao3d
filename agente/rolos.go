package main

// Diz qual rolo está em cada vaga e quanto da impressão saiu de cada um.
import (
	"fmt"
	"strings"
)

func etiqueta(p obj, vaga int) string {
	ams, _ := p["ams"].(obj)
	unidades, _ := ams["ams"].([]any)
	if len(unidades) == 0 {
		return ""
	}
	u, _ := unidades[0].(obj)
	l, _ := u["tray"].([]any)
	for _, x := range l {
		if t, ok := x.(obj); ok && int(num(t["id"], -1))+1 == vaga {
			if e := texto(t["tray_uuid"]); strings.Trim(e, "0") != "" {
				return e
			}
		}
	}
	return ""
}

// marcarTrocas dá um código a cada rolo encaixado. Rolo da Bambu tem etiqueta própria: se for o mesmo
// que já esteve ali, o código continua. Os outros ganham um código novo sempre que a vaga esvazia.
func marcarTrocas(rolos map[int]Rolo, p obj, vagas []Vaga) (mudou bool) {
	for i := range vagas {
		v := &vagas[i]
		if !v.Tem {
			if r, ok := rolos[v.Vaga]; ok && r.Etiqueta == "" {
				delete(rolos, v.Vaga)
				mudou = true
			}
			continue
		}
		e := etiqueta(p, v.Vaga)
		r, ok := rolos[v.Vaga]
		if !ok || r.Etiqueta != e {
			r = Rolo{ID: fmt.Sprintf("v%d-%s", v.Vaga, aleatorio()), Etiqueta: e}
			if e != "" {
				r.ID = "b-" + e // a mesma etiqueta vale em qualquer vaga
			}
			rolos[v.Vaga] = r
			mudou = true
		}
		v.Troca = r.ID
	}
	return mudou
}

// somarUso credita o avanço da impressão ao rolo que está puxando agora.
func somarUso(i *Impressao, antes float64, vagas []Vaga) {
	avanco := i.Pct - antes
	for _, v := range vagas {
		if !v.Usando || !v.Tem || v.Troca == "" {
			continue
		}
		for k := range i.Uso {
			if i.Uso[k].Troca == v.Troca {
				i.Uso[k].Pct += max(0, avanco)
				i.Uso[k].Tipo, i.Uso[k].Cor = v.Tipo, v.Cor
				return
			}
		}
		i.Uso = append(i.Uso, Uso{Vaga: v.Vaga, Troca: v.Troca, Tipo: v.Tipo, Cor: v.Cor, Pct: max(0, avanco)})
		return
	}
}
