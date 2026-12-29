package main

import (
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

const chaveRun = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`

func oculto(nome string, args ...string) *exec.Cmd {
	c := exec.Command(nome, args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return c
}
func pastaPadrao() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "AgenteImpressora") }

func abrirPagina(url string) { oculto("rundll32", "url.dll,FileProtocolHandler", url).Start() }

// Guarda uma cópia na pasta do usuário e abre junto com o Windows. Não pede administrador.
func iniciarComSistema(pasta string) error {
	eu, err := os.Executable()
	if err != nil {
		return err
	}
	alvo := filepath.Join(pasta, "AgenteImpressora.exe")
	if !igual(eu, alvo) {
		o, err := os.Open(eu)
		if err != nil {
			return err
		}
		defer o.Close()
		d, err := os.Create(alvo)
		if err != nil {
			return err
		}
		if _, err = io.Copy(d, o); err != nil {
			d.Close()
			return err
		}
		if err = d.Close(); err != nil {
			return err
		}
	}
	return oculto("reg", "add", chaveRun, "/v", "AgenteImpressora", "/t", "REG_SZ", "/d", `"`+alvo+`" fundo`, "/f").Run()
}
func igual(a, b string) bool {
	x, e1 := os.Stat(a)
	y, e2 := os.Stat(b)
	return e1 == nil && e2 == nil && os.SameFile(x, y)
}
func naoIniciarComSistema() { oculto("reg", "delete", chaveRun, "/v", "AgenteImpressora", "/f").Run() }

var estadoEnergia = syscall.NewLazyDLL("kernel32.dll").NewProc("SetThreadExecutionState")

// Reinicia a contagem para suspender, para o PC não dormir no meio da impressão.
func manterAcordado() { estadoEnergia.Call(1) }

func dividirPorta(_, _ string, c syscall.RawConn) error {
	var e error
	if err := c.Control(func(fd uintptr) {
		e = syscall.SetsockoptInt(syscall.Handle(fd), syscall.SOL_SOCKET, syscall.SO_REUSEADDR, 1)
	}); err != nil {
		return err
	}
	return e
}
