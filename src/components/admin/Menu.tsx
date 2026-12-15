"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { sair } from "@/app/admin/acoes";
import { Icone } from "./Icone";

interface Item { href: string; rotulo: string; icone: string; externo?: boolean }

export function Menu({ email, nome, admin }: { email: string; nome: string | null; admin: boolean }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  useEffect(() => setAberto(false), [caminho]);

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
        <button type="button" className="adm-icone-btn" aria-label="Abrir menu" onClick={() => setAberto(true)}>
          <Icone nome="menu" tamanho={22} />
        </button>
        <Link href="/admin" className="adm-marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-scanntech-azul.svg" alt="" width={26} height={26} />
          <span>Termos</span>
        </Link>
        <span className="adm-avatar" title={email}>{iniciais}</span>
      </header>

      {aberto && <div className="adm-veu" onClick={() => setAberto(false)} />}
      <aside className={`adm-lateral ${aberto ? "aberto" : ""}`}>
        <div className="adm-lateral-topo">
          <Link href="/admin" className="adm-marca">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-scanntech-azul.svg" alt="" width={30} height={30} />
            <span>
              scanntech
              <small>Termos de Autorização</small>
            </span>
          </Link>
          <button type="button" className="adm-icone-btn adm-so-celular" aria-label="Fechar menu" onClick={() => setAberto(false)}>
            <Icone nome="fechar" tamanho={20} />
          </button>
        </div>
        <nav>
          {grupos.map((g) => (
            <div key={g.titulo} className="adm-grupo">
              <span className="adm-grupo-titulo">{g.titulo}</span>
              {g.itens.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  target={i.externo ? "_blank" : undefined}
                  className={`adm-link ${!i.externo && ativo(i.href) ? "ativo" : ""}`}
                >
                  <Icone nome={i.icone} />
                  <span>{i.rotulo}</span>
                  {i.externo && <Icone nome="externo" tamanho={13} className="ico adm-link-ext" />}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-usuario">
          <span className="adm-avatar">{iniciais}</span>
          <div className="adm-usuario-txt">
            <strong title={email}>{nome || email.split("@")[0]}</strong>
            <small>{admin ? "Administrador" : "Leitor"}</small>
          </div>
          <form action={sair}>
            <button className="adm-icone-btn" title="Sair" aria-label="Sair"><Icone nome="sair" /></button>
          </form>
        </div>
      </aside>
    </>
  );
}
