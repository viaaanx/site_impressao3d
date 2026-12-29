package main

// O mínimo de MQTT 3.1.1 para ler a impressora: conectar, assinar, receber e manter vivo.
import (
	"bufio"
	"crypto/tls"
	"encoding/binary"
	"errors"
	"io"
	"net"
	"sync"
	"time"
)

var (
	errCodigo = errors.New("codigo")
	errRede   = errors.New("rede")
	errSerie  = errors.New("serie")
)

type Mqtt struct {
	con   *tls.Conn
	r     *bufio.Reader
	trava sync.Mutex
	Serie string // vem do certificado da impressora
}

func str(s string) []byte { return append(binary.BigEndian.AppendUint16(nil, uint16(len(s))), s...) }

func (m *Mqtt) enviar(tipo byte, corpo []byte) error {
	p, n := []byte{tipo}, len(corpo)
	for {
		b := byte(n % 128)
		n /= 128
		if n > 0 {
			b |= 128
		}
		p = append(p, b)
		if n == 0 {
			break
		}
	}
	m.trava.Lock()
	defer m.trava.Unlock()
	m.con.SetWriteDeadline(time.Now().Add(10 * time.Second))
	_, err := m.con.Write(append(p, corpo...))
	return err
}

func (m *Mqtt) receber(espera time.Duration) (byte, []byte, error) {
	m.con.SetReadDeadline(time.Now().Add(espera))
	t, err := m.r.ReadByte()
	if err != nil {
		return 0, nil, err
	}
	n, mul := 0, 1
	for i := 0; ; i++ {
		b, err := m.r.ReadByte()
		if err != nil {
			return 0, nil, err
		}
		n += int(b&127) * mul
		mul *= 128
		if b&128 == 0 {
			break
		}
		if i == 3 {
			return 0, nil, errRede
		}
	}
	if n > 8<<20 {
		return 0, nil, errRede
	}
	c := make([]byte, n)
	_, err = io.ReadFull(m.r, c)
	return t, c, err
}

func abrirMqtt(endereco, senha string) (*Mqtt, error) {
	var cifras []uint16 // impressoras usam TLS embarcado: aceita também as cifras antigas
	for _, c := range append(tls.CipherSuites(), tls.InsecureCipherSuites()...) {
		cifras = append(cifras, c.ID)
	}
	// O certificado é da própria impressora, não de uma autoridade pública. Só vale na rede de casa.
	con, err := tls.DialWithDialer(&net.Dialer{Timeout: 7 * time.Second}, "tcp", endereco, &tls.Config{InsecureSkipVerify: true, MinVersion: tls.VersionTLS12, CipherSuites: cifras})
	if err != nil {
		return nil, errRede
	}
	m := &Mqtt{con: con, r: bufio.NewReader(con)}
	if c := con.ConnectionState().PeerCertificates; len(c) > 0 {
		m.Serie = c[0].Subject.CommonName
	}
	corpo := append(str("MQTT"), 4, 0xC2, 0, 30)
	corpo = append(append(append(corpo, str("agente-"+aleatorio())...), str("bblp")...), str(senha)...)
	if err = m.enviar(0x10, corpo); err == nil {
		var t byte
		var c []byte
		if t, c, err = m.receber(10 * time.Second); err == nil && (t>>4 != 2 || len(c) < 2 || c[1] != 0) {
			err = errRede
			if t>>4 == 2 && len(c) > 1 && (c[1] == 4 || c[1] == 5) {
				err = errCodigo
			}
		}
	}
	if err != nil {
		con.Close()
		if err != errCodigo {
			err = errRede
		}
		return nil, err
	}
	return m, nil
}

func (m *Mqtt) assinar(topico string) error {
	return m.enviar(0x82, append(append([]byte{0, 1}, str(topico)...), 0))
}
func (m *Mqtt) publicar(topico, texto string) error {
	return m.enviar(0x30, append(str(topico), texto...))
}
func (m *Mqtt) Fechar() { m.con.Close() }

// proxima devolve o conteúdo da próxima mensagem publicada.
func (m *Mqtt) proxima(espera time.Duration) ([]byte, error) {
	for {
		t, c, err := m.receber(espera)
		if err != nil {
			return nil, err
		}
		if t>>4 == 9 && len(c) > 2 && c[2] == 0x80 {
			return nil, errSerie
		}
		if t>>4 != 3 || len(c) < 2 {
			continue
		}
		n := 2 + int(binary.BigEndian.Uint16(c))
		if q := (t >> 1) & 3; q > 0 && len(c) >= n+2 {
			if q == 1 {
				m.enviar(0x40, c[n:n+2])
			}
			n += 2
		}
		if n <= len(c) {
			return c[n:], nil
		}
	}
}
