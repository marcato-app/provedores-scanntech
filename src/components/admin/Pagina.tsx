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

export function Bloco({ titulo, icone, acoes, children, className = "", semPadding }: { titulo?: React.ReactNode; icone?: string; acoes?: React.ReactNode; children: React.ReactNode; className?: string; semPadding?: boolean }) {
  return (
    <section className={`bloco ${className}`}>
      {titulo && (
        <div className="bloco-cab">
          <h2>{icone && <Icone nome={icone} tamanho={17} />} {titulo}</h2>
          {acoes}
        </div>
      )}
      <div className={semPadding ? "" : "bloco-corpo"}>{children}</div>
    </section>
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <div className="vazio">{children}</div>;
}
