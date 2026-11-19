import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, MessageSquareWarning, Search, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";

const categories = ["Indisponibilidade", "Avaria", "Fuga de água", "Acesso comprometido", "Outra"];

export default function ReportIncident() {
  const pointsQuery = trpc.points.list.useQuery({ query: undefined, type: undefined, state: undefined, source: undefined }, { staleTime: 60_000, retry: 1 });
  const submitMutation = trpc.incidents.submit.useMutation();
  const [pointId, setPointId] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [description, setDescription] = useState("");
  const [contactOptional, setContactOptional] = useState("");
  const [reference, setReference] = useState<string | null>(null);
  const [pointSearch, setPointSearch] = useState("");
  const points = useMemo(() => {
    const q = pointSearch.trim().toLowerCase();
    return (pointsQuery.data?.points ?? []).filter(point => !q || `${point.name} ${point.locationLabel ?? ""}`.toLowerCase().includes(q));
  }, [pointSearch, pointsQuery.data?.points]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pointId) return;
    const result = await submitMutation.mutateAsync({ pointId, category, description, contactOptional });
    setReference(result.code);
    setDescription("");
    setContactOptional("");
  };

  return <div className="site-shell"><header className="container topbar"><Link href="/" className="brand"><span className="brand-mark"><MessageSquareWarning size={20} aria-hidden="true" /></span><span className="brand-copy"><strong>AquaPonto</strong><span>Viana · Luanda</span></span></Link><Link href="/" className="btn btn-secondary"><ArrowLeft size={15} aria-hidden="true" /> Voltar</Link></header><main className="container detail-page"><div className="section-heading"><div><p className="section-kicker">Comunicação comunitária</p><h1>Registar uma ocorrência</h1><p className="section-intro">Escolha um ponto existente e descreva o que observou. A submissão será analisada antes de alterar qualquer estado.</p></div></div>
    {reference ? <article className="detail-card success-card"><div className="info-card-icon"><CheckCircle2 size={21} aria-hidden="true" /></div><p className="section-kicker">Referência criada</p><h2>{reference}</h2><p className="section-intro">Guarde este código para acompanhar a ocorrência. O estado inicial é “Pendente de verificação” e não representa uma confirmação do problema.</p><div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 22 }}><Link className="btn btn-primary" href={`/acompanhar?codigo=${encodeURIComponent(reference)}`}>Acompanhar ocorrência</Link><Link className="btn btn-secondary" href="/">Voltar aos pontos</Link></div></article> : <form className="detail-card incident-form" onSubmit={submit}><div className="data-banner"><ShieldCheck size={18} aria-hidden="true" /><div><strong>Recolhemos apenas o necessário.</strong> O contacto é opcional e serve apenas para eventual seguimento. Não inclua números de documento ou dados sensíveis.</div></div><div className="form-stack"><div className="field"><label htmlFor="point-search">1. Procurar ponto</label><div style={{ position: "relative" }}><Search size={16} color="#83959c" style={{ position: "absolute", left: 12, top: 12 }} aria-hidden="true" /><input id="point-search" className="input" style={{ paddingLeft: 36 }} value={pointSearch} onChange={event => setPointSearch(event.target.value)} placeholder="Nome ou localização" /></div><select className="select" value={pointId} onChange={event => setPointId(event.target.value)} required><option value="">Seleccione um ponto…</option>{points.map(point => <option key={point.id} value={point.id}>{point.name} · {point.locationLabel ?? "Viana"}</option>)}</select></div><div className="field"><label htmlFor="category">2. Categoria</label><select id="category" className="select" value={category} onChange={event => setCategory(event.target.value)}>{categories.map(item => <option key={item}>{item}</option>)}</select></div><div className="field"><label htmlFor="description">3. O que observou?</label><textarea id="description" className="textarea" value={description} onChange={event => setDescription(event.target.value)} minLength={10} maxLength={2000} required placeholder="Descreva a situação com clareza (mínimo 10 caracteres)." /><span className="field-hint">{description.length}/2000</span></div><div className="field"><label htmlFor="contact">Contacto opcional</label><input id="contact" className="input" value={contactOptional} onChange={event => setContactOptional(event.target.value)} maxLength={180} placeholder="Telefone ou e-mail, se quiser ser contactado" /></div></div>{submitMutation.error && <div className="error-state">{submitMutation.error.message}</div>}<button className="btn btn-primary" type="submit" disabled={submitMutation.isPending || !pointId}>{submitMutation.isPending ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" /> A guardar…</> : <>Submeter ocorrência</>}</button></form>}
  </main><footer className="footer"><div className="container footer-row"><strong>AquaPonto</strong><span>Uma ocorrência só altera o sistema depois de verificação.</span></div></footer></div>;
}
