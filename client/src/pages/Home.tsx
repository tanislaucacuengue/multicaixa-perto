import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AlertCircle, ArrowRight, Database, Droplets, ExternalLink, FileCheck2, Loader2, Map, Search, ShieldCheck, Waves } from "lucide-react";
import WaterMap from "@/components/WaterMap";
import { SourceBadge, StateBadge } from "@/components/PointBadges";
import { trpc } from "@/lib/trpc";
import type { PointState, VerificationStatus, WaterPoint } from "@shared/points";

const dateFormatter = new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium", timeStyle: "short" });

function formatDate(value: string | null | undefined) {
  if (!value) return "Sem data registada";
  return dateFormatter.format(new Date(value));
}

function PointCard({ point, onSelect }: { point: WaterPoint; onSelect: (point: WaterPoint) => void }) {
  return (
    <button className="point-card" onClick={() => onSelect(point)} aria-label={`Abrir detalhes de ${point.name}`}>
      <div className="point-card-top">
        <div>
          <h4>{point.name}</h4>
          <p>{point.locationLabel ?? "Área-piloto de Viana"} · {point.type}</p>
        </div>
        <StateBadge state={point.state} />
      </div>
      <div className="point-meta">
        <SourceBadge source={point.sourceType} />
        <span className="point-coordinates">{point.latitude.toFixed(4)}, {point.longitude.toFixed(4)}</span>
      </div>
    </button>
  );
}

function DataSummary({ count, fetchedAt }: { count: number; fetchedAt?: string }) {
  return (
    <div className="snapshot-card">
      <div className="snapshot-top">
        <div>
          <h2>Leitura da fonte pública</h2>
          <p>Registos cartográficos encontrados na área-piloto. Não é uma medição em tempo real.</p>
        </div>
        <div className="snapshot-icon"><Droplets size={21} aria-hidden="true" /></div>
      </div>
      <div className="snapshot-stats">
        <div className="snapshot-stat"><strong>{count}</strong><span>pontos encontrados</span></div>
        <div className="snapshot-stat"><strong>OSM</strong><span>fonte cartográfica</span></div>
      </div>
      <p className="hero-note"><ShieldCheck size={16} aria-hidden="true" /> Última consulta: {fetchedAt ? formatDate(fetchedAt) : "a carregar"}. Estado operacional ainda não verificado.</p>
    </div>
  );
}

export default function Home() {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("TODOS");
  const [state, setState] = useState<PointState | "TODOS">("TODOS");
  const [source, setSource] = useState<VerificationStatus | "TODAS">("TODAS");
  const [selected, setSelected] = useState<WaterPoint | null>(null);
  const pointsQuery = trpc.points.list.useQuery({ query: undefined, type: undefined, state: undefined, source: undefined }, { staleTime: 60_000, retry: 1 });

  const allPoints = pointsQuery.data?.points ?? [];
  const types = useMemo(() => Array.from(new Set(allPoints.map(point => point.type))).sort(), [allPoints]);
  const points = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allPoints.filter(point => {
      const haystack = [point.name, point.type, point.community, point.locationLabel, point.sourceRecordId].filter(Boolean).join(" ").toLowerCase();
      return (!query || haystack.includes(query))
        && (type === "TODOS" || point.type === type)
        && (state === "TODOS" || point.state === state)
        && (source === "TODAS" || point.sourceType === source);
    });
  }, [allPoints, search, source, state, type]);

  return (
    <div className="site-shell">
      <header className="container topbar">
        <Link href="/" className="brand" aria-label="AquaPonto, página inicial">
          <span className="brand-mark"><Waves size={20} aria-hidden="true" /></span>
          <span className="brand-copy"><strong>AquaPonto</strong><span>Viana · Luanda</span></span>
        </Link>
        <nav className="topnav" aria-label="Navegação principal">
          <a href="#explorar">Explorar pontos</a>
          <Link href="/comunicar">Comunicar problema <ArrowRight size={14} aria-hidden="true" /></Link>
          <Link href="/acompanhar">Acompanhar ocorrência</Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <div className="eyebrow"><Map size={14} aria-hidden="true" /> Informação comunitária · Angola</div>
              <h1>Veja o que está <span>registado.</span></h1>
              <p className="hero-lede">O AquaPonto organiza informação pública sobre pontos de água e prepara um caminho mais claro para comunicar, verificar e acompanhar ocorrências em Viana.</p>
              <div className="hero-actions">
                <a className="btn btn-primary" href="#explorar">Explorar pontos <ArrowRight size={17} aria-hidden="true" /></a>
                <Link className="btn btn-secondary" href="/comunicar">Comunicar ocorrência</Link>
              </div>
              <p className="hero-note"><AlertCircle size={16} aria-hidden="true" /> A informação é indicativa. A presença num mapa não confirma funcionamento nem potabilidade.</p>
            </div>
            <DataSummary count={allPoints.length} fetchedAt={pointsQuery.data?.fetchedAt} />
          </div>
        </section>

        <section className="section" id="explorar">
          <div className="container">
            <div className="section-heading">
              <div><p className="section-kicker">Consulta pública</p><h2>Uma fonte, com contexto.</h2><p className="section-intro">Pesquise o que está mapeado na área-piloto e veja sempre de onde veio cada registo.</p></div>
              <a className="btn btn-secondary" href={pointsQuery.data?.source.url ?? "https://www.openstreetmap.org/copyright"} target="_blank" rel="noreferrer">Sobre a fonte <ExternalLink size={15} aria-hidden="true" /></a>
            </div>

            <div className="data-banner"><Database size={18} aria-hidden="true" /><div><strong>Fonte actual: {pointsQuery.data?.source.name ?? "OpenStreetMap via Overpass"}.</strong> {pointsQuery.data?.source.note ?? "A consulta procura elementos cartográficos públicos na área aproximada de Viana, Luanda."} Quando não houver registos, o sistema mostra vazio em vez de inventar pontos.</div></div>

            <div className="explorer">
              <section className="panel" aria-labelledby="list-title">
                <div className="panel-header"><div><h3 id="list-title">Pontos registados</h3><p>Filtre e abra um registo para ver a sua proveniência.</p></div><FileCheck2 size={19} color="#087E8B" aria-hidden="true" /></div>
                <div className="panel-body">
                  <div className="filters">
                    <div className="field field--wide"><label htmlFor="search">Pesquisar</label><div style={{ position: "relative" }}><Search size={16} color="#83959c" style={{ position: "absolute", left: 12, top: 12 }} aria-hidden="true" /><input id="search" className="input" style={{ paddingLeft: 36 }} value={search} onChange={event => setSearch(event.target.value)} placeholder="Nome, comunidade ou identificador" /></div></div>
                    <div className="field"><label htmlFor="type">Tipo</label><select id="type" className="select" value={type} onChange={event => setType(event.target.value)}><option value="TODOS">Todos os tipos</option>{types.map(item => <option key={item} value={item}>{item}</option>)}</select></div>
                    <div className="field"><label htmlFor="state">Estado informado</label><select id="state" className="select" value={state} onChange={event => setState(event.target.value as PointState | "TODOS")}><option value="TODOS">Todos os estados</option><option value="NAO_VERIFICADO">Não verificado</option><option value="OPERACIONAL">Operacional</option><option value="INDISPONIVEL">Indisponível</option><option value="EM_MANUTENCAO">Em manutenção</option></select></div>
                    <div className="field field--wide"><label htmlFor="source">Origem do registo</label><select id="source" className="select" value={source} onChange={event => setSource(event.target.value as VerificationStatus | "TODAS")}><option value="TODAS">Todas as fontes</option><option value="public_source">Fonte pública</option><option value="field_verified">Verificado em campo</option><option value="community_report">Relato comunitário</option><option value="demo">Demonstração</option></select></div>
                  </div>

                  {pointsQuery.isLoading && <div className="loading-state"><Loader2 size={17} className="animate-spin" aria-hidden="true" /> A consultar a fonte pública…</div>}
                  {pointsQuery.isError && <div className="error-state"><strong>Não foi possível consultar a fonte agora.</strong><br />A lista não foi preenchida com dados inventados. Tente actualizar a página mais tarde.</div>}
                  {!pointsQuery.isLoading && !pointsQuery.isError && <>
                    <div className="result-count"><span><strong>{points.length}</strong> resultado{points.length === 1 ? "" : "s"}</span><span>Actualizado {formatDate(pointsQuery.data?.fetchedAt)}</span></div>
                    <div className="points-list">
                      {points.map(point => <PointCard key={point.id} point={point} onSelect={setSelected} />)}
                      {points.length === 0 && <div className="empty-state"><div><Database size={25} aria-hidden="true" /><strong>Não foram encontrados registos</strong><p>A fonte seleccionada não devolveu pontos com estes filtros.</p></div></div>}
                    </div>
                  </>}
                </div>
              </section>

              <section className="panel map-panel" aria-labelledby="map-title">
                <div className="panel-header"><div><h3 id="map-title">Mapa da área-piloto</h3><p>Seleccione um marcador para abrir o detalhe do registo.</p></div><span className="source-badge"><Map size={13} aria-hidden="true" /> OSM</span></div>
                <WaterMap points={points} onSelect={setSelected} />
                <div style={{ padding: "12px 20px", color: "#61727b", fontSize: ".71rem" }}>Mapa e dados cartográficos: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: "#087E8B", fontWeight: 800 }}>OpenStreetMap contributors</a>.</div>
              </section>
            </div>

            {selected && <div className="detail-card" style={{ marginTop: 18 }}><Link href={`/pontos/${selected.id}`} className="detail-back">Ver página completa <ArrowRight size={15} aria-hidden="true" /></Link><h3 style={{ margin: 0 }}>{selected.name}</h3><p className="section-intro">{selected.locationLabel ?? "Área-piloto de Viana"} · {selected.type}</p><div className="point-meta"><StateBadge state={selected.state} /><SourceBadge source={selected.sourceType} /></div></div>}
          </div>
        </section>

        <section className="section" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="section-heading"><div><p className="section-kicker">Como ler os dados</p><h2>Confiança antes de conclusão.</h2></div></div>
            <div className="info-grid">
              <article className="info-card"><div className="info-card-icon"><Map size={18} aria-hidden="true" /></div><h3>Fonte identificada</h3><p>Cada ponto conserva a origem e o identificador do registo para consulta externa.</p></article>
              <article className="info-card"><div className="info-card-icon"><ShieldCheck size={18} aria-hidden="true" /></div><h3>Estado separado</h3><p>Coordenadas no mapa não significam que o ponto esteja operacional ou que a água seja potável.</p></article>
              <article className="info-card"><div className="info-card-icon"><Waves size={18} aria-hidden="true" /></div><h3>Pronto para ocorrências</h3><p>A próxima fase vai acrescentar comunicação, triagem e histórico sem perder a proveniência.</p></article>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer"><div className="container footer-row"><strong>AquaPonto</strong><span>Piloto informativo em Viana, Luanda · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></span></div></footer>
    </div>
  );
}
