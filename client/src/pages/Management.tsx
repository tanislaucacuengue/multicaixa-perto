import { useMemo, useState } from "react";
import { ArrowLeft, BarChart3, ClipboardList, ExternalLink, Loader2, LogIn, LogOut, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";

const incidentLabels: Record<string, string> = {
  PENDENTE_DE_VERIFICACAO: "Pendente",
  EM_ANALISE: "Em análise",
  CONFIRMADA: "Confirmada",
  ENCAMINHADA: "Encaminhada",
  RESOLVIDA: "Resolvida",
  REJEITADA: "Rejeitada",
  FECHADA: "Fechada",
};

const maintenanceLabels: Record<string, string> = {
  PLANEADA: "Planeada",
  ATRIBUIDA: "Atribuída",
  EM_CURSO: "Em curso",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
};

const maintenanceStates = ["PLANEADA", "ATRIBUIDA", "EM_CURSO", "CONCLUIDA", "CANCELADA"];

type MaintenanceDraft = {
  id: number;
  state: string;
  descriptionWork: string;
  result: string;
};

export default function Management() {
  const auth = useAuth();
  const [selectedIncident, setSelectedIncident] = useState<number | null>(null);
  const [nextIncidentState, setNextIncidentState] = useState("EM_ANALISE");
  const [assignedTo, setAssignedTo] = useState("");
  const [observation, setObservation] = useState("");
  const [maintenanceDraft, setMaintenanceDraft] = useState<MaintenanceDraft | null>(null);
  const [newMaintenanceFor, setNewMaintenanceFor] = useState<{ pointId: number; incidentId: number } | null>(null);
  const [newMaintenanceDescription, setNewMaintenanceDescription] = useState("");

  const dashboard = trpc.operations.dashboard.useQuery(undefined, { enabled: Boolean(auth.user), retry: false });
  const incidents = trpc.incidents.list.useQuery(undefined, { enabled: Boolean(auth.user), retry: false });
  const technicians = trpc.operations.technicians.useQuery(undefined, { enabled: Boolean(auth.user), retry: false });
  const maintenances = trpc.operations.maintenances.useQuery(undefined, { enabled: Boolean(auth.user), retry: false });
  const updateIncident = trpc.incidents.updateState.useMutation({
    onSuccess: async () => {
      setSelectedIncident(null);
      setObservation("");
      await Promise.all([incidents.refetch(), dashboard.refetch()]);
    },
  });
  const createMaintenance = trpc.operations.createMaintenance.useMutation({
    onSuccess: async () => {
      setNewMaintenanceFor(null);
      setNewMaintenanceDescription("");
      await Promise.all([maintenances.refetch(), dashboard.refetch()]);
    },
  });
  const updateMaintenance = trpc.operations.updateMaintenance.useMutation({
    onSuccess: async () => {
      setMaintenanceDraft(null);
      await Promise.all([maintenances.refetch(), dashboard.refetch()]);
    },
  });

  const cards = useMemo(() => [
    { label: "Pontos activos", value: dashboard.data?.activePoints ?? 0 },
    { label: "Por verificar", value: dashboard.data?.pendingIncidents ?? 0 },
    { label: "Em acompanhamento", value: dashboard.data?.activeIncidents ?? 0 },
    { label: "Intervenções concluídas", value: dashboard.data?.completedMaintenance ?? 0 },
  ], [dashboard.data]);

  if (auth.loading) return <div className="loading-state"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> A verificar sessão…</div>;

  if (!auth.user) {
    return <div className="site-shell"><header className="container topbar"><Link href="/" className="brand"><span className="brand-mark"><LogIn size={20} aria-hidden="true" /></span><span className="brand-copy"><strong>AquaPonto</strong><span>Área reservada</span></span></Link></header><main className="container detail-page"><article className="detail-card"><div className="info-card-icon"><ShieldCheck size={20} aria-hidden="true" /></div><p className="section-kicker">Acesso reservado</p><h1>Entrar na gestão</h1><p className="section-intro">Administradores e técnicos precisam de autenticação para consultar ocorrências e registar decisões.</p><button className="btn btn-primary" style={{ marginTop: 24 }} onClick={() => startLogin()}><LogIn size={16} aria-hidden="true" /> Entrar com Manus</button></article></main></div>;
  }

  if (auth.user.role !== "admin" && auth.user.role !== "technician") {
    return <div className="site-shell"><main className="container detail-page"><article className="detail-card"><div className="info-card-icon"><TriangleAlert size={20} aria-hidden="true" /></div><p className="section-kicker">Permissão necessária</p><h1>Perfil sem acesso operacional</h1><p className="section-intro">A conta está autenticada, mas precisa de perfil administrador ou técnico para consultar esta área.</p><button className="btn btn-secondary" style={{ marginTop: 24 }} onClick={() => auth.logout()}><LogOut size={14} aria-hidden="true" /> Terminar sessão</button></article></main></div>;
  }

  const canCompleteMaintenance = Boolean(maintenanceDraft?.descriptionWork.trim() && maintenanceDraft?.result.trim());

  return <div className="site-shell">
    <header className="container topbar"><Link href="/" className="brand"><span className="brand-mark"><BarChart3 size={20} aria-hidden="true" /></span><span className="brand-copy"><strong>AquaPonto</strong><span>Gestão operacional</span></span></Link><div className="topnav"><span>{auth.user.name ?? auth.user.email ?? "Utilizador"}</span><button className="btn btn-secondary" onClick={() => auth.logout()}><LogOut size={14} aria-hidden="true" /> Sair</button></div></header>
    <main className="container detail-page">
      <div className="section-heading"><div><p className="section-kicker">Painel operacional</p><h1>Decisões com histórico.</h1><p className="section-intro">Os números abaixo são calculados a partir dos registos persistidos. A sua conta tem perfil <strong>{auth.user.role}</strong>.</p></div><Link className="btn btn-secondary" href="/"><ArrowLeft size={15} aria-hidden="true" /> Consulta pública</Link></div>
      <div className="ops-cards">{cards.map(card => <div className="ops-card" key={card.label}><span>{card.label}</span><strong>{card.value}</strong></div>)}</div>

      <section className="panel ops-panel"><div className="panel-header"><div><h3>Ocorrências recebidas</h3><p>Altere o estado apenas depois de analisar a informação.</p></div><ClipboardList size={19} color="#087E8B" aria-hidden="true" /></div><div className="panel-body">
        {incidents.isLoading ? <div className="loading-state"><Loader2 size={17} className="animate-spin" aria-hidden="true" /> A carregar…</div> : incidents.isError ? <div className="error-state">Não foi possível carregar as ocorrências. Verifique a ligação à base de dados.</div> : incidents.data?.length === 0 ? <div className="empty-state"><div><ClipboardList size={25} aria-hidden="true" /><strong>Ainda não existem ocorrências persistidas</strong><p>As submissões públicas aparecerão aqui depois de verificadas.</p></div></div> : <div className="incident-list">{incidents.data?.map(({ incident, point }) => <div className="incident-row" key={incident.id}><div><strong>{incident.code}</strong><span>{point?.name ?? "Ponto"} · {incident.category}</span><small>{incident.description}</small></div><div className="incident-actions"><span className="status status--neutral">{incidentLabels[incident.state] ?? incident.state}</span><button className="btn btn-secondary" onClick={() => { setSelectedIncident(incident.id); setNextIncidentState(incident.state === "PENDENTE_DE_VERIFICACAO" ? "EM_ANALISE" : "FECHADA"); setAssignedTo(incident.assignedTo ? String(incident.assignedTo) : ""); }}>Actualizar</button>{point?.id && <button className="btn btn-secondary" onClick={() => setNewMaintenanceFor({ pointId: point.id, incidentId: incident.id })}>Criar intervenção</button>}</div></div>)}</div>}
      </div></section>

      <section className="panel ops-panel" style={{ marginTop: 18 }}><div className="panel-header"><div><h3>Manutenções</h3><p>Uma conclusão exige descrição do trabalho e resultado.</p></div><ExternalLink size={18} color="#087E8B" aria-hidden="true" /></div><div className="panel-body">
        {maintenances.isLoading ? <div className="loading-state"><Loader2 size={17} className="animate-spin" aria-hidden="true" /> A carregar…</div> : maintenances.isError ? <div className="error-state">Não foi possível carregar as intervenções.</div> : maintenances.data?.length ? <div className="incident-list">{maintenances.data.map(({ maintenance, point }) => <div className="incident-row" key={maintenance.id}><div><strong>{point?.name ?? "Ponto"}</strong><span>{maintenanceLabels[maintenance.state] ?? maintenance.state}</span><small>{maintenance.descriptionWork ?? "Sem descrição de trabalho."}{maintenance.result ? ` Resultado: ${maintenance.result}` : ""}</small></div><div className="incident-actions"><button className="btn btn-secondary" onClick={() => setMaintenanceDraft({ id: maintenance.id, state: maintenance.state, descriptionWork: maintenance.descriptionWork ?? "", result: maintenance.result ?? "" })}>Actualizar</button></div></div>)}</div> : <div className="empty-state"><div><ClipboardList size={25} aria-hidden="true" /><strong>Sem intervenções registadas</strong><p>Crie uma intervenção a partir de uma ocorrência persistida.</p></div></div>}
      </div></section>

      {selectedIncident && <div className="modal-backdrop"><div className="detail-card modal-card"><p className="section-kicker">Actualizar ocorrência</p><h2>Decisão e observação</h2><div className="form-stack"><div className="field"><label htmlFor="next-state">Novo estado</label><select id="next-state" className="select" value={nextIncidentState} onChange={event => setNextIncidentState(event.target.value)}><option value="EM_ANALISE">Em análise</option><option value="CONFIRMADA">Confirmada</option><option value="ENCAMINHADA">Encaminhada</option><option value="RESOLVIDA">Resolvida</option><option value="REJEITADA">Rejeitada</option><option value="FECHADA">Fechada</option></select></div><div className="field"><label htmlFor="assigned-to">Responsável</label><select id="assigned-to" className="select" value={assignedTo} onChange={event => setAssignedTo(event.target.value)}><option value="">Sem atribuição</option>{technicians.data?.map(technician => <option key={technician.id} value={technician.id}>{technician.name ?? technician.email ?? `Utilizador ${technician.id}`} · {technician.role}</option>)}</select></div><div className="field"><label htmlFor="observation">Observação (obrigatória)</label><textarea id="observation" className="textarea" value={observation} onChange={event => setObservation(event.target.value)} minLength={8} maxLength={1200} placeholder="Registe a decisão e o contexto." /></div></div>{updateIncident.error && <div className="error-state">{updateIncident.error.message}</div>}<div className="modal-actions"><button className="btn btn-secondary" onClick={() => setSelectedIncident(null)}>Cancelar</button><button className="btn btn-primary" disabled={updateIncident.isPending || observation.trim().length < 8} onClick={() => updateIncident.mutate({ id: selectedIncident, nextState: nextIncidentState, observation, assignedTo: assignedTo ? Number(assignedTo) : undefined })}>{updateIncident.isPending ? <Loader2 size={15} className="animate-spin" /> : "Guardar histórico"}</button></div></div></div>}

      {newMaintenanceFor && <div className="modal-backdrop"><div className="detail-card modal-card"><p className="section-kicker">Nova intervenção</p><h2>Registar trabalho planeado</h2><div className="form-stack"><div className="field"><label htmlFor="maintenance-description">Descrição do trabalho</label><textarea id="maintenance-description" className="textarea" value={newMaintenanceDescription} onChange={event => setNewMaintenanceDescription(event.target.value)} minLength={8} maxLength={2000} placeholder="Ex.: inspeccionar bomba, torneira e drenagem." /></div></div>{createMaintenance.error && <div className="error-state">{createMaintenance.error.message}</div>}<div className="modal-actions"><button className="btn btn-secondary" onClick={() => setNewMaintenanceFor(null)}>Cancelar</button><button className="btn btn-primary" disabled={createMaintenance.isPending || newMaintenanceDescription.trim().length < 8} onClick={() => createMaintenance.mutate({ pointId: newMaintenanceFor.pointId, incidentId: newMaintenanceFor.incidentId, descriptionWork: newMaintenanceDescription })}>{createMaintenance.isPending ? <Loader2 size={15} className="animate-spin" /> : "Criar intervenção"}</button></div></div></div>}

      {maintenanceDraft && <div className="modal-backdrop"><div className="detail-card modal-card"><p className="section-kicker">Actualizar intervenção</p><h2>Estado e resultado</h2><div className="form-stack"><div className="field"><label htmlFor="maintenance-state">Estado</label><select id="maintenance-state" className="select" value={maintenanceDraft.state} onChange={event => setMaintenanceDraft({ ...maintenanceDraft, state: event.target.value })}>{maintenanceStates.map(state => <option key={state} value={state}>{maintenanceLabels[state]}</option>)}</select></div><div className="field"><label htmlFor="maintenance-work">Descrição do trabalho</label><textarea id="maintenance-work" className="textarea" value={maintenanceDraft.descriptionWork} onChange={event => setMaintenanceDraft({ ...maintenanceDraft, descriptionWork: event.target.value })} maxLength={2000} /></div><div className="field"><label htmlFor="maintenance-result">Resultado {maintenanceDraft.state === "CONCLUIDA" ? "(obrigatório)" : ""}</label><textarea id="maintenance-result" className="textarea" value={maintenanceDraft.result} onChange={event => setMaintenanceDraft({ ...maintenanceDraft, result: event.target.value })} maxLength={2000} placeholder="Descreva o resultado ou deixe em branco enquanto não terminar." /></div></div>{updateMaintenance.error && <div className="error-state">{updateMaintenance.error.message}</div>}<div className="modal-actions"><button className="btn btn-secondary" onClick={() => setMaintenanceDraft(null)}>Cancelar</button><button className="btn btn-primary" disabled={updateMaintenance.isPending || (maintenanceDraft.state === "CONCLUIDA" && !canCompleteMaintenance)} onClick={() => updateMaintenance.mutate(maintenanceDraft)}>{updateMaintenance.isPending ? <Loader2 size={15} className="animate-spin" /> : "Guardar intervenção"}</button></div></div></div>}
    </main>
  </div>;
}
