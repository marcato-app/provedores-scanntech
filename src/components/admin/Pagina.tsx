import Link from "next/link";
import { TermoStatus } from "@prisma/client";
import { ROTULO_STATUS } from "@/lib/consulta";
import { Icone } from "./Icone";

export function Cabecalho({ titulo, descricao, acoes, voltar }: { titulo: React.ReactNode; descricao?: React.ReactNode; acoes?: React.ReactNode; voltar?: { href: string; rotulo: string } }) {
  return (
    <header className="adm-cab">
      <div className="adm-cab-txt">
        {voltar && (
          <Link href={voltar.href} className="adm-voltar"><Icone nome="voltar" tamanho={15} /> {voltar.rotulo}</Link>
        )}
        <h1>{titulo}</h1>
        {descricao && <p>{descricao}</p>}
      </div>
      {acoes && <div className="adm-cab-acoes">{acoes}</div>}
    </header>
  );
}

const TOM_STATUS: Record<TermoStatus, string> = {
  ASSINADO: "verde",
  AGUARDANDO_CODIGO: "amarelo",
  RASCUNHO: "amarelo",
  REVOGADO: "vermelho",
  EXPIRADO: "cinza",
};

export function Status({ s }: { s: TermoStatus }) {
  return <span className={`pilula pilula-${TOM_STATUS[s]}`}>{ROTULO_STATUS[s]}</span>;
}

export function Pilula({ tom = "cinza", children }: { tom?: string; children: React.ReactNode }) {
  return <span className={`pilula pilula-${tom}`}>{children}</span>;
}

export function Bloco({ titulo, acoes, children, className = "", semPadding }: { titulo?: React.ReactNode; icone?: string; acoes?: React.ReactNode; children: React.ReactNode; className?: string; semPadding?: boolean }) {
  return (
    <section className={`bloco ${className}`}>
      {titulo && (
        <div className="bloco-cab">
          <h2>{titulo}</h2>
          {acoes}
        </div>
      )}
      <div className={semPadding ? "" : "bloco-corpo"}>{children}</div>
    </section>
  );
}

/** Linha de configuração: rótulo e explicação à esquerda, campos à direita. */
export function Linha({ titulo, descricao, children }: { titulo: React.ReactNode; descricao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="cfg-linha">
      <div className="cfg-rot">
        <h3>{titulo}</h3>
        {descricao && <p>{descricao}</p>}
      </div>
      <div className="cfg-campos">{children}</div>
    </div>
  );
}

/** Rodapé de painel com os botões alinhados à direita. */
export function Rodape({ children, nota }: { children: React.ReactNode; nota?: React.ReactNode }) {
  return (
    <div className="painel-rodape">
      {nota && <span className="painel-nota">{nota}</span>}
      {children}
    </div>
  );
}

export function Abas({ itens }: { itens: { href: string; rotulo: React.ReactNode; ativo: boolean }[] }) {
  return (
    <nav className="abas">
      {itens.map((i) => (
        <Link key={i.href} href={i.href} className={i.ativo ? "ativo" : ""}>{i.rotulo}</Link>
      ))}
    </nav>
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <div className="vazio">{children}</div>;
}
