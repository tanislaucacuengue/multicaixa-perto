import { ArrowLeft, ClipboardList, LockKeyhole, MessageSquareWarning } from "lucide-react";
import { Link } from "wouter";

type ComingSoonKind = "comunicar" | "login" | "gestao";

const contentByKind: Record<ComingSoonKind, { icon: typeof MessageSquareWarning; kicker: string; title: string; text: string }> = {
  comunicar: { icon: MessageSquareWarning, kicker: "Parte 2", title: "Comunicar uma ocorrência", text: "O formulário para comunicar problemas ficará disponível na próxima parte, com referência, triagem e protecção anti-abuso." },
  login: { icon: LockKeyhole, kicker: "Parte 2", title: "Área de gestão", text: "A autenticação de administradores e técnicos será ligada ao fluxo operacional na próxima parte." },
  gestao: { icon: ClipboardList, kicker: "Parte 2", title: "Gestão AquaPonto", text: "O painel de ocorrências, intervenções e histórico está reservado para a segunda fase." },
};

export default function ComingSoon({ kind }: { kind: ComingSoonKind }) {
  const content = contentByKind[kind];
  const Icon = content.icon;
  return <div className="site-shell"><header className="container topbar"><Link href="/" className="brand"><span className="brand-mark"><Icon size={20} aria-hidden="true" /></span><span className="brand-copy"><strong>AquaPonto</strong><span>Viana · Luanda</span></span></Link></header><main className="container detail-page"><article className="detail-card"><div className="info-card-icon"><Icon size={20} aria-hidden="true" /></div><p className="section-kicker">{content.kicker}</p><h1>{content.title}</h1><p className="section-intro">{content.text}</p><Link className="btn btn-primary" href="/" style={{ marginTop: 24 }}><ArrowLeft size={15} aria-hidden="true" /> Voltar à consulta pública</Link></article></main></div>;
}
