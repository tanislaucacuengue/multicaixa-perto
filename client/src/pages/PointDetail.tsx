import { ArrowLeft, ExternalLink, Loader2, MapPin, ShieldAlert } from "lucide-react";
import { Link, useRoute } from "wouter";
import { SourceBadge, StateBadge } from "@/components/PointBadges";
import { trpc } from "@/lib/trpc";

const dateFormatter = new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium", timeStyle: "short" });

export default function PointDetail() {
  const [, params] = useRoute("/pontos/:id");
  const query = trpc.points.get.useQuery(params?.id ?? "", { enabled: Boolean(params?.id), retry: 1 });
  const point = query.data;

  return <div className="site-shell"><header className="container topbar"><Link href="/" className="brand"><span className="brand-mark"><MapPin size={20} aria-hidden="true" /></span><span className="brand-copy"><strong>AquaPonto</strong><span>Viana · Luanda</span></span></Link><Link href="/" className="btn btn-secondary"><ArrowLeft size={15} aria-hidden="true" /> Voltar à consulta</Link></header><main className="container detail-page">
    {query.isLoading && <div className="loading-state"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> A carregar o registo…</div>}
    {query.isError && <div className="error-state"><strong>Não foi possível carregar este registo.</strong><br />A fonte pública pode estar temporariamente indisponível.</div>}
    {!query.isLoading && !query.isError && !point && <div className="empty-state"><div><ShieldAlert size={26} aria-hidden="true" /><strong>Registo não encontrado</strong><p>O ponto pode ter sido removido ou já não está disponível na fonte.</p><Link className="btn btn-primary" href="/" style={{ marginTop: 14 }}>Voltar à consulta</Link></div></div>}
    {point && <article className="detail-card"><div className="eyebrow"><MapPin size={14} aria-hidden="true" /> Detalhe do ponto</div><h1>{point.name}</h1><p className="section-intro">{point.locationLabel ?? "Área-piloto de Viana"} · {point.type}</p><div className="point-meta" style={{ marginTop: 18 }}><StateBadge state={point.state} /><SourceBadge source={point.sourceType} /></div><div className="detail-grid"><div className="detail-field"><span>Município</span><strong>{point.municipality}, {point.province}</strong></div><div className="detail-field"><span>Localização</span><strong>{point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}</strong></div><div className="detail-field"><span>Registado na fonte</span><strong>{point.sourceRecordId}</strong></div><div className="detail-field"><span>Consultado pelo AquaPonto</span><strong>{dateFormatter.format(new Date(point.importedAt))}</strong></div></div><div className="detail-source"><strong>Sobre este dado</strong><br />Este registo veio de uma fonte cartográfica pública. A sua presença não confirma funcionamento, acessibilidade ou potabilidade. O estado mostrado é “Não verificado” até existir validação adequada.<br /><a href={point.sourceUrl} target="_blank" rel="noreferrer">Abrir registo original <ExternalLink size={13} aria-hidden="true" /></a></div></article>}
  </main><footer className="footer"><div className="container footer-row"><strong>AquaPonto</strong><span>Dados cartográficos: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></span></div></footer></div>;
}
