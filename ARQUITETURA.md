# Como o tomalerda está organizado

## Interface (`src/`)

O app é HTML + JavaScript puro, sem build. Os scripts rodam na ordem em que aparecem no `index.html`
(todos compartilham o mesmo escopo global, como era no `main.js` único).

| Arquivo | Assunto |
|---|---|
| `js/01-base.js` | `invoke`, `listen`, `$` e `$$` |
| `js/02-icones.js` | ícones do menu (SVG) |
| `js/03-estado-nav.js` | estado geral, títulos das páginas e navegação |
| `js/04-log-progresso.js` | registro, progresso e tempo estimado |
| `js/05-config-fila.js` | configuração e fila de tarefas |
| `js/06-limpeza.js` | Privados, Servidores, Palavra-chave, Mídias, Pacote, Amigos, Sair de servidores |
| `js/07-api-hypesquad.js` | chamada avulsa à API e HypeSquad |
| `js/08-contas.js` | login, contas salvas e troca de conta |
| `js/09-protecao.js` | whitelist e preferências |
| `js/10-aparencia.js` | temas desenhados em código e fundo |
| `js/11-app-atualizacao.js` | barra do topo, atualização, abertura |
| `js/12-modo-ausente.js` | modo ausente (gateway do Discord) |
| `js/14-perfil-backup.js` | Meu perfil, Backup de mensagens, exportar listas |
| `js/vpn/` | aba VPN (abaixo) |
| `js/13-eventos.js` | eventos do backend e arranque (sempre por último) |

Menu: **Limpeza**, **Conta** (perfil, amigos, sair de servidores, backup, HypeSquad), **Rede** (VPN),
**Automático**, **Ajustes**.

## Backend (`src-tauri/src/`)

| Arquivo | Assunto |
|---|---|
| `lib.rs` | estado, comandos de conta e exclusão, bandeja, registro dos comandos |
| `discord.rs` | cliente da API (com rate limit) e a exclusão |
| `extras.rs` | backup de mensagens, perfil e exportar listas (só leitura) |
| `vault.rs` | token e contas no Cofre de credenciais do Windows |
| `update.rs` | atualização assinada |
| `icone.rs` | ícone do app que acompanha o tema |
| `vpn/` | aba VPN (abaixo) |

## Aba VPN

Camadas, de baixo para cima. Cada uma só conhece a de baixo.

```
Rust   types      formatos que cruzam para a interface (nunca incluem a chave privada)
       split      validação e conversão das regras de split tunneling
       proton     leitura dos .conf da Proton e catálogo de servidores
       store      configurações em disco + chave no Cofre do Windows
       net        IP público e ping
       wiresock   gerar .conf, rodar o túnel, estatísticas
       mod        comandos do Tauri e estado em tempo real

JS     tipos.js   JSDoc dos formatos
       servico.js único lugar que chama o Rust (VpnService)
       estado.js  vpnStore: estado + inscrição
       ui.js      desenho e eventos
```

Trocar o motor (outro cliente WireGuard) mexe só em `wiresock.rs` e, se preciso, `servico.js`.

### Split tunneling

- `exclude`: tudo passa pela VPN, menos a lista (`DisallowedApps` / `DisallowedIPs`).
- `include`: só a lista passa pela VPN (`AllowedApps` / `AllowedIPs`).
- Alvos: programa, IP, faixa CIDR, domínio (vira IPs na hora de conectar).
- Todo valor é validado por lista de caracteres antes de ir para o `.conf`, para ninguém injetar uma
  opção por quebra de linha ou vírgula. O app também recusa `.conf` importado com `PostUp`/`PreUp`.

### O que depende do ambiente (não dá para provar só com testes)

1. **WireSock instalado** (`wiresock-client.exe`) e o app **como administrador**.
2. Chaves do `.conf` do WireSock (`AllowedApps`, `DisallowedApps`, `DisallowedIPs`): conferir com a
   versão instalada.
3. Texto que o cliente imprime ao fechar o handshake (`wiresock.rs`, marcado `[verificar]`). Sem ele, o
   app dá o túnel como ativo depois de 10 s e mostra "sem confirmação".
4. Nome do adaptador do WireSock para medir download/upload (`adapter_counters`, `[verificar]`). Sem ele,
   a tela mostra "—".
5. **Proton**: não existe API pública para apps de terceiros (a API só aceita os aplicativos oficiais).
   Os servidores vêm dos `.conf` baixados na conta (Downloads, WireGuard). A carga do servidor só existe
   na API oficial, então o app usa o ping medido neste PC.
