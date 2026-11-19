import { useState } from "react";
import { ArrowLeft, ClipboardCheck, Loader2, Search } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";

const labels: Record<string, string> = {
  PENDENTE_DE_VERIFICACAO: "Pendente de verificação",
  EM_ANALISE: "Em análise",
  CONFIRMADA: "Confirmada",
  ENCAMINHADA: "Encaminhada",
  RESOLVIDA: "Resolvida",
  REJEITADA: "Rejeitada",
  FECHADA: "Fechada",
};

export default function TrackIncident() {
  const initialCode = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("codigo") ?? "" : "";
  const [code, setCode] = useState(initialCode);
  const [submittedCode, setSubmittedCode] = useState(initialCode.trim());
  const query = trpc.incidents.track.useQuery(submittedCode, { enabled: submittedCode.length > 0, retry: false });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittedCode(code.trim().toUpperCase());
  };

  return <div className="site-shell"><header className="container topbar"><Link href="/" className="brand"><span className="brand-mark"><ClipboardCheck size={20} aria-hidden="true" /></span><span className="brand-copy"><strong>AquaPonto</strong><span>Viana · Luanda</span></span></Link><Link href="/" className="btn btn-secondary"><ArrowLeft size={15} aria-hidden="true" /> Voltar</Link></header><main className="container detail-page"><div className="section-heading"><div><p className="section-kicker">Acompanhamento</p><h1>Consultar ocorrência</h1><p className="section-intro">Introduza a referência recebida após a submissão. A consulta mostra apenas o estado público do registo.</p></div></div><form className="detail-card incident-form" onSubmit={submit}><div className="field"><label htmlFor="incident-code">Código da ocorrência</label><input id="incident-code" className="input" value={code} onChange={event => setCode(event.target.value)} placeholder="Ex.: AP-20261119-AB12C" maxLength={32} required /></div><button className="btn btn-primary" type="submit" disabled={!code.trim()}><Search size={16} aria-hidden="true" /> Consultar estado</button></form>{submittedCode && <section className="detail-card" style={{ marginTop: 18 }}>{query.isLoading ? <div className="loading-state"><Loader2 size={17} className="animate-spin" aria-hidden="true" /> A consultar…</div> : query.isError ? <div className="error-state">Não foi possível consultar esta referência. Tente novamente.</div> : !query.data ? <div className="empty-state"><strong>Referência não encontrada</strong><p>Confirme o código exactamente como foi apresentado após a submissão.</p></div> : <div><p className="section-kicker">Resultado da consulta</p><h2>{query.data.incident.code}</h2><p className="status status--neutral" style={{ display: "inline-flex", marginTop: 10 }}>{labels[query.data.incident.state] ?? query.data.incident.state}</p><p className="section-intro" style={{ marginTop: 18 }}>Ponto: <strong>{query.data.point?.name ?? "Ponto registado"}</strong>{query.data.point?.locationLabel ? ` · ${query.data.point.locationLabel}` : ""}</p><p className="field-hint">O estado pode mudar depois da análise operacional. A existência deste registo não confirma, por si só, o problema comunicado.</p></div>}</section>}</main><footer className="footer"><div className="container footer-row"><strong>AquaPonto</strong><span>Os dados públicos indicam sempre a sua proveniência e limitações.</span></div></footer></div>;
}
