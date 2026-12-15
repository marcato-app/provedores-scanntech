"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { sair } from "@/app/admin/acoes";
import { Icone } from "./Icone";

interface Item { href: string; rotulo: string; icone: string; externo?: boolean }

/**
 * Barra azul no topo + menu lateral (padrão dos sistemas internos Scanntech).
 * No computador, o botão ☰ recolhe o menu e deixa só os ícones (preferência guardada em cookie).
 * No celular, o menu abre como gaveta.
 */
export function Menu({ email, nome, admin, recolhidoInicial }: { email: string; nome: string | null; admin: boolean; recolhidoInicial: boolean }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const [recolhido, setRecolhido] = useState(recolhidoInicial);
  useEffect(() => setAberto(false), [caminho]);

  function alternar() {
    if (window.matchMedia("(max-width: 900px)").matches) return setAberto((a) => !a);
    const novo = !recolhido;
    setRecolhido(novo);
    document.querySelector(".adm")?.classList.toggle("recolhido", novo);
    document.cookie = `adm_menu=${novo ? "recolhido" : "aberto"}; path=/admin; max-age=31536000; samesite=lax`;
  }

  const grupos: { titulo: string; itens: Item[] }[] = [
    {
      titulo: "Consulta",
      itens: [
        { href: "/admin", rotulo: "Termos", icone: "termos" },
        { href: "/admin/auditoria", rotulo: "Log de auditoria", icone: "log" },
        { href: "/admin/empresas", rotulo: "Indústrias e distribuidores", icone: "empresas" },
      ],
    },
    ...(admin
      ? [{
          titulo: "Administração",
          itens: [
            { href: "/admin/configuracoes", rotulo: "Configurações", icone: "config" },
            { href: "/admin/api", rotulo: "API e integrações", icone: "chave" },
            { href: "/admin/modelos", rotulo: "Textos do termo", icone: "textos" },
            { href: "/admin/usuarios", rotulo: "Usuários", icone: "usuarios" },
          ],
        }]
      : []),
    {
      titulo: "Links públicos",
      itens: [
        { href: "/admin/links", rotulo: "Links dos formulários", icone: "globo" },
        { href: "/validar", rotulo: "Conferir autenticidade", icone: "ok", externo: true },
      ],
    },
  ];
  const ativo = (h: string) => (h === "/admin" ? caminho === "/admin" || caminho.startsWith("/admin/termos") : caminho.startsWith(h));
  const iniciais = (nome || email).split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");

  return (
    <>
      <header className="adm-barra">
        <div className="adm-barra-esq">
          <button type="button" className="adm-barra-btn" aria-label={recolhido ? "Expandir menu" : "Recolher menu"} title="Menu" onClick={alternar}>
            <Icone nome="menu" tamanho={22} />
          </button>
          <Link href="/admin" className="adm-barra-marca">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marca/scanntech-branco.svg" alt="Scanntech" width={128} height={20} />
            <span>Termos</span>
          </Link>
        </div>
        <form action="/admin" className="adm-barra-busca" role="search">
          <Icone nome="busca" tamanho={17} />
          <input name="q" placeholder="Buscar termo, CNPJ, e-mail…" aria-label="Buscar termos" />
        </form>
        <div className="adm-barra-dir">
          <a href="/validar" target="_blank" className="adm-barra-btn adm-some-celular" title="Conferir autenticidade" aria-label="Conferir autenticidade">
            <Icone nome="ok" tamanho={20} />
          </a>
          <span className="adm-avatar" title={`${nome || email} · ${admin ? "Administrador" : "Leitor"}`}>{iniciais}</span>
          <form action={sair}>
            <button className="adm-barra-btn" title="Sair" aria-label="Sair"><Icone nome="sair" tamanho={20} /></button>
          </form>
        </div>
      </header>

      {aberto && <div className="adm-veu" onClick={() => setAberto(false)} />}
      <aside className={`adm-lateral ${aberto ? "aberto" : ""}`}>
        <div className="adm-modulo" title="Termos de Autorização">
          <span className="adm-modulo-ico"><Icone nome="termos" tamanho={18} /></span>
          <span className="adm-modulo-txt">
            Termos de Autorização
            <small>{nome || email.split("@")[0]} · {admin ? "Administrador" : "Leitor"}</small>
          </span>
        </div>
        <nav>
          {grupos.map((g) => (
            <div key={g.titulo} className="adm-grupo">
              <span className="adm-grupo-titulo">{g.titulo}</span>
              {g.itens.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  title={i.rotulo}
                  target={i.externo ? "_blank" : undefined}
                  className={`adm-link ${!i.externo && ativo(i.href) ? "ativo" : ""}`}
                >
                  <Icone nome={i.icone} tamanho={19} />
                  <span className="adm-link-txt">{i.rotulo}</span>
                  {i.externo && <Icone nome="externo" tamanho={13} className="ico adm-link-ext" />}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
