//go:build !windows

package main

import (
	"os"
	"path/filepath"
	"syscall"
)

func pastaPadrao() string {
	d, _ := os.UserConfigDir()
	return filepath.Join(d, "agente-impressora")
}
func abrirPagina(string)             {}
func iniciarComSistema(string) error { return nil }
func naoIniciarComSistema()          {}
func manterAcordado()                {}
func dividirPorta(_, _ string, c syscall.RawConn) error {
	var e error
	if err := c.Control(func(fd uintptr) { e = syscall.SetsockoptInt(int(fd), syscall.SOL_SOCKET, syscall.SO_REUSEADDR, 1) }); err != nil {
		return err
	}
	return e
}
