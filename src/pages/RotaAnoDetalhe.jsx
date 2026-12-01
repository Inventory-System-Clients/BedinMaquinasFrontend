import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { useAuth } from "../contexts/AuthContext";
import { AbasMovimentacoes } from "../components/rotasAno/AbasMovimentacoes";
import { JanelaModal } from "../components/rotasAno/JanelaModal";
import {
  STATUS_ROTA,
  TIPOS_TAREFA,
  diasEntre,
  formatarData,
  formatarDataHora,
  formatarDiaMes,
  nomeDiaSemana,
  ordinal,
} from "../utils/rotasAno";

// Uma rota do ano: checklist (todos dão check) e planejamento (admin escolhe as
// lojas, o que fazer em cada uma e, se quiser, a data de cada tarefa).

const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const TIPOS_RAPIDOS = ["ABASTECER", "RETIRAR_DINHEIRO", "MANUTENCAO"];

export function RotaAnoDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const ehAdmin = usuario?.role === "ADMIN";

  const [dados, setDados] = useState(null);
  const [erroCarga, setErroCarga] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [modoEscolhido, setModo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [lojasDisponiveis, setLojasDisponiveis] = useState([]);

  useEffect(() => {
    let vivo = true;
    api
      .get(`/rotas-ano/rota/${id}`)
      .then((r) => vivo && setDados(r.data))
      .catch((e) => vivo && setErroCarga(e.response?.data?.error || "Erro ao carregar a rota."));
    return () => {
      vivo = false;
    };
  }, [id]);

  useEffect(() => {
    if (!ehAdmin) return undefined;
    let vivo = true;
    api
      .get("/lojas")
      .then((r) => vivo && setLojasDisponiveis((r.data || []).filter((l) => l.ativo !== false)))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [ehAdmin]);

  // Chamada que devolve a rota atualizada. Devolve true se deu certo.
  const executar = async (requisicao, mensagem) => {
    setOcupado(true);
    setErro("");
    try {
      const r = await requisicao();
      setDados(r.data);
      if (mensagem) setSucesso(typeof mensagem === "function" ? mensagem(r.data) : mensagem);
      return true;
    } catch (e) {
      if (e.response?.status === 409 && e.response.data?.precisaConfirmar) {
        if (window.confirm(`${e.response.data.error}\n\nContinuar mesmo assim?`)) {
          return executar(() => requisicao(true), mensagem);
        }
        return false;
      }
      setErro(e.response?.data?.error || "Não foi possível salvar. Tente de novo.");
      return false;
    } finally {
      setOcupado(false);
    }
  };

  if (!dados || dados.rota.id !== id) {
    if (erroCarga)
      return (
        <Tela>
          <AlertBox type="error" message={erroCarga} />
          <Link to="/movimentacoes/rotas" className="font-semibold text-[#2457B1] hover:underline">
            ← Voltar às rotas do ano
          </Link>
        </Tela>
      );
    return <PageLoader />;
  }

  const { rota, anterior, proxima, hoje } = dados;
  const st = STATUS_ROTA[rota.resumo.status];
  const modo = ehAdmin ? modoEscolhido || (rota.resumo.total === 0 ? "planejar" : "checklist") : "checklist";

  const irPara = (outra) => {
    setModo(null);
    setSucesso("");
    setErro("");
    navigate(`/movimentacoes/rotas/${outra.id}`);
  };

  return (
    <Tela>
      <Link to={`/movimentacoes/rotas${rota.ano !== Number(hoje.slice(0, 4)) ? `?ano=${rota.ano}` : ""}`} className="mb-3 inline-block text-sm font-semibold text-[#2457B1] hover:underline">
        ← Rotas de {rota.ano}
      </Link>

      {/* Cabeçalho da rota */}
      <div className="mb-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-2xl font-extrabold text-white shadow ${st.ponto}`}>{ordinal(rota.numero)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold text-gray-900">
              {ordinal(rota.numero)} rota de {rota.ano}
            </h2>
            <p className="font-semibold text-gray-700">
              {maiuscula(nomeDiaSemana(rota.data))}, {formatarData(rota.data)}
              <span className="text-gray-500">
                {" "}
                · {rota.data === hoje ? "hoje" : rota.data > hoje ? `daqui a ${diasEntre(hoje, rota.data)} dia(s)` : `há ${diasEntre(rota.data, hoje)} dia(s)`}
              </span>
            </p>
            <p className="text-xs text-gray-500">
              Período desta rota: {formatarDiaMes(rota.janela.inicio)} {rota.janela.fim ? `a ${formatarDiaMes(rota.janela.fim)} (véspera da ${ordinal(rota.numero + 1)})` : "em diante (última do ano)"}
              {rota.intervaloDias !== null && ` · ${rota.intervaloDias} dias depois da ${ordinal(rota.numero - 1)}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button disabled={!anterior} onClick={() => irPara(anterior)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-30" title={anterior ? `${ordinal(anterior.numero)} rota (${formatarDiaMes(anterior.data)})` : ""}>
              ‹ {anterior ? ordinal(anterior.numero) : ""}
            </button>
            <button disabled={!proxima} onClick={() => irPara(proxima)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-30" title={proxima ? `${ordinal(proxima.numero)} rota (${formatarDiaMes(proxima.data)})` : ""}>
              {proxima ? ordinal(proxima.numero) : ""} ›
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${st.chip}`}>{st.rotulo}</span>
            <span className="font-semibold text-gray-700">
              {rota.resumo.feitas} de {rota.resumo.total} tarefa(s) feita(s)
              {rota.resumo.atrasadas > 0 && <span className="text-red-600"> · {rota.resumo.atrasadas} atrasada(s)</span>}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-gray-200">
            <div className={`h-full rounded-full transition-all ${st.ponto}`} style={{ width: `${rota.resumo.total ? (rota.resumo.feitas / rota.resumo.total) * 100 : 0}%` }} />
          </div>
        </div>
        {rota.observacao && modo === "checklist" && <p className="mt-3 rounded-xl bg-gray-50 p-3 text-sm text-gray-700">📌 {rota.observacao}</p>}

        {ehAdmin && (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
            {[
              ["checklist", "✅ Checklist"],
              ["planejar", "🗺️ Planejar"],
            ].map(([m, rotulo]) => (
              <button key={m} onClick={() => setModo(m)} className={`rounded-lg py-2 text-sm font-bold transition ${modo === m ? "bg-white text-[#2457B1] shadow" : "text-gray-600 hover:text-gray-900"}`}>
                {rotulo}
              </button>
            ))}
          </div>
        )}
      </div>

      {erro && <AlertBox type="error" message={erro} onClose={() => setErro("")} />}
      {sucesso && <AlertBox type="success" message={sucesso} onClose={() => setSucesso("")} />}

      {modo === "checklist" ? (
        <Checklist rota={rota} hoje={hoje} ocupado={ocupado} executar={executar} ehAdmin={ehAdmin} onPlanejar={() => setModo("planejar")} />
      ) : (
        <Planejamento key={rota.id} dados={dados} lojasDisponiveis={lojasDisponiveis} ocupado={ocupado} executar={executar} />
      )}
    </Tela>
  );
}

function Tela({ children }) {
  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <AbasMovimentacoes />
        {children}
      </div>
      <Footer />
    </div>
  );
}

// Texto da data de uma tarefa, pela situação.
function DataTarefa({ tarefa, rota }) {
  if (tarefa.concluida) return null;
  const combinada = !!tarefa.dataPrevista;
  const base = combinada ? `📅 combinada para ${formatarDiaMes(tarefa.dataEfetiva)}` : `📅 no dia da rota (${formatarDiaMes(rota.data)})`;
  const cor =
    tarefa.situacao === "atrasada" ? "bg-red-100 text-red-800" : tarefa.situacao === "hoje" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600";
  const sufixo = tarefa.situacao === "atrasada" ? " · atrasada" : tarefa.situacao === "hoje" ? " · hoje" : "";
  return (
    <span className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${cor}`}>
      {base}
      {sufixo}
    </span>
  );
}

function Checklist({ rota, hoje, ocupado, executar, ehAdmin, onPlanejar }) {
  const navigate = useNavigate();
  const [anotando, setAnotando] = useState(null);
  const [textoNota, setTextoNota] = useState("");

  if (!rota.lojas.length) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
        <div className="text-4xl">🗺️</div>
        <p className="mt-2 font-bold text-gray-800">Esta rota ainda não tem lojas nem tarefas.</p>
        {ehAdmin ? (
          <button onClick={onPlanejar} className="btn-primary mt-3 py-2!">
            Planejar esta rota
          </button>
        ) : (
          <p className="text-sm text-gray-600">Peça a um administrador para planejar.</p>
        )}
      </div>
    );
  }

  const marcar = (tarefa) =>
    executar(() => api.patch(`/rotas-ano/tarefa/${tarefa.id}/check`, { concluida: !tarefa.concluida }));

  const salvarNota = async (tarefa) => {
    const ok = await executar(() => api.patch(`/rotas-ano/tarefa/${tarefa.id}/check`, { concluida: tarefa.concluida, observacao: textoNota }));
    if (ok) setAnotando(null);
  };

  return (
    <div className="space-y-4">
      {rota.lojas.map((loja, indice) => {
        const feitas = loja.tarefas.filter((t) => t.concluida).length;
        const completa = loja.tarefas.length > 0 && feitas === loja.tarefas.length;
        const temMovimentacao = loja.tarefas.some((t) => ["ABASTECER", "RETIRAR_DINHEIRO"].includes(t.tipo));
        return (
          <section key={loja.lojaId} className={`overflow-hidden rounded-2xl border-2 bg-white shadow-sm ${completa ? "border-emerald-300" : "border-gray-200"}`}>
            <header className={`flex flex-wrap items-center gap-3 px-4 py-3 ${completa ? "bg-emerald-50" : "bg-gray-50"}`}>
              <span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-extrabold ${completa ? "bg-emerald-500 text-white" : "bg-white text-gray-700 ring-1 ring-gray-300"}`}>
                {completa ? "✓" : indice + 1}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-bold text-gray-900">🏪 {loja.nome}</h3>
                {(loja.cidade || loja.zona) && <p className="text-xs text-gray-500">{[loja.cidade, loja.zona].filter(Boolean).join(" · ")}</p>}
              </div>
              <span className="text-sm font-semibold text-gray-600">
                {feitas}/{loja.tarefas.length}
              </span>
              {temMovimentacao && (
                <button onClick={() => navigate(`/movimentacoes?loja=${loja.lojaId}`)} className="w-full rounded-lg bg-[#2457B1] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4794] sm:w-auto" title="Abrir as máquinas desta loja para registrar a movimentação">
                  🎰 Movimentar máquinas
                </button>
              )}
            </header>
            {loja.tarefas.length === 0 ? (
              <p className="px-4 py-3 text-sm text-gray-500">Nenhuma tarefa nesta loja.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {loja.tarefas.map((t) => {
                  const tipo = TIPOS_TAREFA[t.tipo] || TIPOS_TAREFA.OUTRO;
                  return (
                    <li key={t.id} className={`px-4 py-3 ${t.concluida ? "bg-emerald-50/40" : ""}`}>
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => marcar(t)}
                          disabled={ocupado}
                          role="checkbox"
                          aria-checked={t.concluida}
                          aria-label={`${t.concluida ? "Desmarcar" : "Marcar como feito"}: ${tipo.rotulo} em ${loja.nome}`}
                          className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 text-lg font-bold transition disabled:opacity-60 ${
                            t.concluida ? "border-emerald-500 bg-emerald-500 text-white" : "border-gray-300 bg-white text-transparent hover:border-emerald-400"
                          }`}
                        >
                          ✓
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className={`font-semibold ${t.concluida ? "text-gray-500 line-through" : "text-gray-900"}`}>
                            {tipo.icone} {t.tipo === "OUTRO" ? t.descricao : tipo.rotulo}
                          </div>
                          {t.tipo !== "OUTRO" && t.descricao && <div className="text-sm text-gray-600">{t.descricao}</div>}
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <DataTarefa tarefa={t} rota={rota} />
                            {t.concluida && (
                              <span className="text-xs font-semibold text-emerald-700">
                                ✓ Feito em {formatarDataHora(t.concluidaEm)}
                                {t.concluidaPor && ` por ${t.concluidaPor.nome}`}
                              </span>
                            )}
                          </div>
                          {t.observacao && anotando !== t.id && <p className="mt-1 text-sm italic text-gray-600">“{t.observacao}”</p>}
                          {anotando === t.id ? (
                            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                              <input value={textoNota} onChange={(e) => setTextoNota(e.target.value)} placeholder="Ex.: garra trocada, faltou pelúcia..." className="input-field py-2! text-sm" autoFocus />
                              <div className="flex gap-2">
                                <button onClick={() => salvarNota(t)} disabled={ocupado} className="rounded-lg bg-[#2457B1] px-3 py-2 text-sm font-bold text-white">
                                  Salvar
                                </button>
                                <button onClick={() => setAnotando(null)} className="rounded-lg px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100">
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setAnotando(t.id);
                                setTextoNota(t.observacao || "");
                              }}
                              className="mt-1 text-xs font-semibold text-[#2457B1] hover:underline"
                            >
                              {t.observacao ? "Editar anotação" : "+ Anotação"}
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      {rota.resumo.total > 0 && rota.resumo.feitas === rota.resumo.total && (
        <p className="rounded-2xl bg-emerald-50 p-4 text-center font-bold text-emerald-800">🎉 Rota concluída! Todas as tarefas foram feitas.</p>
      )}
      {rota.data > hoje && rota.resumo.total > 0 && (
        <p className="text-center text-xs text-gray-500">Dá para marcar antes do dia: fica registrada a data em que o check foi dado.</p>
      )}
    </div>
  );
}

function Planejamento({ dados, lojasDisponiveis, ocupado, executar }) {
  const { rota } = dados;
  const [novaData, setNovaData] = useState(rota.data);
  const [observacao, setObservacao] = useState(rota.observacao || "");
  const [escolhendoLojas, setEscolhendoLojas] = useState(rota.lojas.length === 0);
  const [selecionadas, setSelecionadas] = useState([]);
  const [busca, setBusca] = useState("");
  const [outraTarefa, setOutraTarefa] = useState({});
  const [copiando, setCopiando] = useState(false);

  const idsNaRota = new Set(rota.lojas.map((l) => l.lojaId));
  const foraDaRota = lojasDisponiveis
    .filter((l) => !idsNaRota.has(String(l.id)))
    .filter((l) => !busca.trim() || `${l.nome} ${l.cidade || ""} ${l.zona || ""}`.toLowerCase().includes(busca.trim().toLowerCase()))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const mudarData = () => {
    if (!novaData || novaData === rota.data) return;
    executar(() => api.patch(`/rotas-ano/rota/${rota.id}`, { data: novaData }), (d) => `Rota movida para ${formatarData(novaData)}. Agora ela é a ${ordinal(d.rota.numero)} do ano.`);
  };

  const salvarObservacao = () => {
    if ((rota.observacao || "") === observacao.trim()) return;
    executar(() => api.patch(`/rotas-ano/rota/${rota.id}`, { observacao }), "Observação salva.");
  };

  const adicionarLojas = async () => {
    if (!selecionadas.length) return;
    const ok = await executar(() => api.post(`/rotas-ano/rota/${rota.id}/lojas`, { lojaIds: selecionadas }), `${selecionadas.length} loja(s) adicionada(s). Agora escolha o que fazer em cada uma.`);
    if (ok) {
      setSelecionadas([]);
      setBusca("");
      setEscolhendoLojas(false);
    }
  };

  const mover = (indice, direcao) => {
    const ids = rota.lojas.map((l) => l.lojaId);
    const destino = indice + direcao;
    if (destino < 0 || destino >= ids.length) return;
    [ids[indice], ids[destino]] = [ids[destino], ids[indice]];
    executar(() => api.put(`/rotas-ano/rota/${rota.id}/lojas/ordem`, { lojaIds: ids }));
  };

  const removerLoja = (loja) => {
    if (loja.tarefas.length && !window.confirm(`Tirar ${loja.nome} desta rota? As ${loja.tarefas.length} tarefa(s) dela nesta rota serão apagadas.`)) return;
    executar((confirmar) => api.delete(`/rotas-ano/rota/${rota.id}/lojas/${loja.lojaId}`, { params: confirmar ? { confirmar: "true" } : {} }), `${loja.nome} saiu da rota.`);
  };

  const adicionarTarefa = (lojaId, tipo, descricao) =>
    executar(() => api.post(`/rotas-ano/rota/${rota.id}/tarefas`, { lojaId, tipo, descricao }));

  const adicionarOutra = async (lojaId) => {
    const texto = (outraTarefa[lojaId] || "").trim();
    if (!texto) return;
    const ok = await adicionarTarefa(lojaId, "OUTRO", texto);
    if (ok) setOutraTarefa({ ...outraTarefa, [lojaId]: "" });
  };

  const atualizarTarefa = (tarefa, campos) => executar(() => api.patch(`/rotas-ano/tarefa/${tarefa.id}`, campos));

  const excluirTarefa = (tarefa) =>
    executar((confirmar) => api.delete(`/rotas-ano/tarefa/${tarefa.id}`, { params: confirmar ? { confirmar: "true" } : {} }));

  return (
    <div className="space-y-5">
      {/* Dados da rota */}
      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
          <div>
            <label htmlFor="data-rota" className="mb-1 block text-sm font-bold text-gray-800">
              Dia da rota
            </label>
            <div className="flex gap-2">
              <input id="data-rota" type="date" value={novaData} min={`${rota.ano}-01-01`} max={`${rota.ano}-12-31`} onChange={(e) => setNovaData(e.target.value)} className="input-field py-2!" />
              <button onClick={mudarData} disabled={ocupado || !novaData || novaData === rota.data} className="shrink-0 rounded-xl bg-[#2457B1] px-3 text-sm font-bold text-white disabled:opacity-40">
                Mudar
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="obs-rota" className="mb-1 block text-sm font-bold text-gray-800">
              Observação da rota (opcional)
            </label>
            <input id="obs-rota" value={observacao} onChange={(e) => setObservacao(e.target.value)} onBlur={salvarObservacao} placeholder="Ex.: levar garras reserva; região oeste" className="input-field py-2!" />
          </div>
        </div>
      </section>

      {/* Lojas e tarefas */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-gray-900">
            Lojas desta rota <span className="text-gray-500">({rota.lojas.length})</span>
          </h3>
          <div className="flex gap-2">
            {rota.lojas.length > 0 && dados.totalNoAno > 1 && (
              <button onClick={() => setCopiando(true)} className="rounded-xl border-2 border-[#2457B1] px-3 py-2 text-sm font-bold text-[#2457B1] hover:bg-[#2457B1]/5">
                📋 Copiar para outras rotas
              </button>
            )}
            <button onClick={() => setEscolhendoLojas((v) => !v)} className="rounded-xl bg-[#2457B1] px-3 py-2 text-sm font-bold text-white hover:bg-[#1d4794]">
              {escolhendoLojas ? "Fechar" : "+ Adicionar lojas"}
            </button>
          </div>
        </div>

        {escolhendoLojas && (
          <div className="mb-4 rounded-2xl border-2 border-[#2457B1]/30 bg-[#2457B1]/5 p-4">
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar loja por nome, cidade ou zona" className="input-field mb-3 py-2!" />
            {foraDaRota.length === 0 ? (
              <p className="text-sm text-gray-600">{lojasDisponiveis.length ? "Todas as lojas encontradas já estão nesta rota." : "Carregando lojas..."}</p>
            ) : (
              <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {foraDaRota.map((l) => {
                  const marcada = selecionadas.includes(String(l.id));
                  return (
                    <label key={l.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 bg-white px-3 py-2 transition ${marcada ? "border-[#2457B1]" : "border-transparent"}`}>
                      <input
                        type="checkbox"
                        checked={marcada}
                        onChange={() => setSelecionadas(marcada ? selecionadas.filter((x) => x !== String(l.id)) : [...selecionadas, String(l.id)])}
                        className="h-5 w-5"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-gray-900">{l.nome}</span>
                        {(l.cidade || l.zona) && <span className="block text-xs text-gray-500">{[l.cidade, l.zona].filter(Boolean).join(" · ")}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            <div className="mt-3 flex justify-end">
              <button onClick={adicionarLojas} disabled={ocupado || !selecionadas.length} className="btn-primary py-2! disabled:opacity-40">
                Adicionar {selecionadas.length ? `(${selecionadas.length})` : ""}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {rota.lojas.map((loja, indice) => {
            const tiposUsados = new Set(loja.tarefas.map((t) => t.tipo));
            return (
              <article key={loja.lojaId} className="rounded-2xl border border-gray-200 bg-white shadow-sm">
                <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gray-100 text-sm font-bold text-gray-700">{indice + 1}</span>
                  <h4 className="min-w-0 flex-1 truncate font-bold text-gray-900">🏪 {loja.nome}</h4>
                  <button onClick={() => mover(indice, -1)} disabled={ocupado || indice === 0} className="rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100 disabled:opacity-25" aria-label={`Subir ${loja.nome} na ordem de visita`}>
                    ↑
                  </button>
                  <button onClick={() => mover(indice, 1)} disabled={ocupado || indice === rota.lojas.length - 1} className="rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100 disabled:opacity-25" aria-label={`Descer ${loja.nome} na ordem de visita`}>
                    ↓
                  </button>
                  <button onClick={() => removerLoja(loja)} disabled={ocupado} className="rounded-lg px-2 py-1 text-sm font-semibold text-red-600 hover:bg-red-50" aria-label={`Tirar ${loja.nome} da rota`}>
                    ✕
                  </button>
                </header>

                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap gap-2">
                    {TIPOS_RAPIDOS.map((tipo) => {
                      const usado = tiposUsados.has(tipo);
                      return (
                        <button
                          key={tipo}
                          onClick={() => !usado && adicionarTarefa(loja.lojaId, tipo)}
                          disabled={ocupado || usado}
                          className={`rounded-full border-2 px-3 py-1.5 text-sm font-bold transition ${usado ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-dashed border-gray-300 text-gray-700 hover:border-[#2457B1] hover:text-[#2457B1]"}`}
                        >
                          {usado ? "✓" : "+"} {TIPOS_TAREFA[tipo].icone} {TIPOS_TAREFA[tipo].rotulo}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={outraTarefa[loja.lojaId] || ""}
                      onChange={(e) => setOutraTarefa({ ...outraTarefa, [loja.lojaId]: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && adicionarOutra(loja.lojaId)}
                      placeholder="📝 Outra tarefa (ex.: trocar placa da máquina 3)"
                      maxLength={200}
                      className="input-field py-2! text-sm"
                    />
                    <button onClick={() => adicionarOutra(loja.lojaId)} disabled={ocupado || !(outraTarefa[loja.lojaId] || "").trim()} className="shrink-0 rounded-xl bg-gray-800 px-3 text-sm font-bold text-white disabled:opacity-30">
                      Incluir
                    </button>
                  </div>

                  {loja.tarefas.length > 0 && (
                    <ul className="space-y-2">
                      {loja.tarefas.map((t) => (
                        <LinhaTarefa key={`${t.id}-${t.dataPrevista}-${t.descricao}`} tarefa={t} rota={rota} ocupado={ocupado} onSalvar={(c) => atualizarTarefa(t, c)} onExcluir={() => excluirTarefa(t)} />
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {copiando && <CopiarRota dados={dados} onFechar={() => setCopiando(false)} executar={executar} />}
    </div>
  );
}

function LinhaTarefa({ tarefa, rota, ocupado, onSalvar, onExcluir }) {
  const tipo = TIPOS_TAREFA[tarefa.tipo] || TIPOS_TAREFA.OUTRO;
  const [descricao, setDescricao] = useState(tarefa.descricao || "");
  const [data, setData] = useState(tarefa.dataPrevista || "");

  const salvarDescricao = () => {
    if (descricao.trim() === (tarefa.descricao || "")) return;
    if (tarefa.tipo === "OUTRO" && !descricao.trim()) {
      setDescricao(tarefa.descricao || "");
      return;
    }
    onSalvar({ descricao }).then((ok) => !ok && setDescricao(tarefa.descricao || ""));
  };

  // Salva ao sair do campo (digitando o ano, o campo passa por datas incompletas).
  const salvarData = () => {
    if (data === (tarefa.dataPrevista || "")) return;
    onSalvar({ dataPrevista: data || null }).then((ok) => !ok && setData(tarefa.dataPrevista || ""));
  };

  return (
    <li className={`rounded-xl border p-3 ${tarefa.foraDaJanela ? "border-amber-300 bg-amber-50" : tarefa.concluida ? "border-emerald-200 bg-emerald-50/50" : "border-gray-200 bg-gray-50"}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="w-40 shrink-0 font-semibold text-gray-900">
          {tipo.icone} {tipo.rotulo}
          {tarefa.concluida && <span className="ml-1 text-xs text-emerald-700">✓ feita</span>}
        </span>
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          onBlur={salvarDescricao}
          placeholder={tarefa.tipo === "OUTRO" ? "O que fazer" : "Detalhe (opcional)"}
          maxLength={200}
          className="input-field min-w-0 flex-1 py-1.5! text-sm"
        />
        <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-gray-600">
          Fazer em
          <input type="date" value={data} min={rota.janela.inicio} max={rota.janela.fim || `${rota.ano + 1}-12-31`} onChange={(e) => setData(e.target.value)} onBlur={salvarData} disabled={ocupado} className="rounded-lg border-2 border-gray-200 bg-white px-2 py-1 text-sm" title="Vazio = no dia da rota" />
        </label>
        <button onClick={onExcluir} disabled={ocupado} className="shrink-0 self-end rounded-lg px-2 py-1 text-sm font-semibold text-red-600 hover:bg-red-100 sm:self-auto" aria-label={`Excluir tarefa ${tipo.rotulo}`}>
          Excluir
        </button>
      </div>
      <p className="mt-1 text-[11px] text-gray-500">
        {tarefa.dataPrevista ? `Combinada para ${nomeDiaSemana(tarefa.dataPrevista)}, ${formatarDiaMes(tarefa.dataPrevista)}.` : `Sem data combinada: vale o dia da rota (${formatarDiaMes(rota.data)}).`}
        {tarefa.foraDaJanela && <b className="text-amber-800"> ⚠️ A rota mudou de data e esta data ficou fora do período dela — ajuste.</b>}
      </p>
    </li>
  );
}

function CopiarRota({ dados, onFechar, executar }) {
  const { rota } = dados;
  const [rotasAno, setRotasAno] = useState(null);
  const [destinos, setDestinos] = useState([]);
  const [resultado, setResultado] = useState(null);

  useEffect(() => {
    let vivo = true;
    api
      .get("/rotas-ano", { params: { ano: rota.ano } })
      .then((r) => vivo && setRotasAno(r.data.rotas.filter((x) => x.id !== rota.id)))
      .catch(() => vivo && setRotasAno([]));
    return () => {
      vivo = false;
    };
  }, [rota.ano, rota.id]);

  const marcarTodas = (filtro) => setDestinos((rotasAno || []).filter(filtro).map((r) => r.id));
  const copiar = async () => {
    let copia = null;
    const ok = await executar(async () => {
      const r = await api.post(`/rotas-ano/rota/${rota.id}/copiar`, { destinoIds: destinos });
      copia = r.data.copia;
      return r;
    });
    if (ok) setResultado(copia);
  };

  return (
    <JanelaModal aberta titulo={`Copiar a ${ordinal(rota.numero)} rota para outras`} onFechar={onFechar}>
      {resultado ? (
        <div className="space-y-3 text-sm text-gray-700">
          <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">
            Copiado para {resultado.rotas} rota(s): {resultado.lojas} loja(s) e {resultado.tarefas} tarefa(s) acrescentadas.
          </p>
          {resultado.jaExistiam > 0 && <p>{resultado.jaExistiam} tarefa(s) já existiam no destino e foram mantidas como estavam.</p>}
          {resultado.semDataCombinada > 0 && <p>{resultado.semDataCombinada} tarefa(s) ficaram sem data combinada (cairia fora do período da rota de destino) e valem o dia da rota.</p>}
          <div className="flex justify-end">
            <button onClick={onFechar} className="btn-primary py-2!">
              Fechar
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-700">
            Leva as <b>{rota.lojas.length} loja(s)</b> e o checklist desta rota para as rotas escolhidas. Só acrescenta o que falta — nada é apagado nem desmarcado. Datas combinadas mantêm a mesma distância do dia da rota.
          </p>
          <div className="my-3 flex flex-wrap gap-2 text-xs">
            <button onClick={() => marcarTodas((r) => r.data > rota.data)} className="rounded-full bg-gray-100 px-3 py-1 font-semibold hover:bg-gray-200">
              Todas as seguintes
            </button>
            <button onClick={() => marcarTodas(() => true)} className="rounded-full bg-gray-100 px-3 py-1 font-semibold hover:bg-gray-200">
              Todas
            </button>
            <button onClick={() => setDestinos([])} className="rounded-full bg-gray-100 px-3 py-1 font-semibold hover:bg-gray-200">
              Nenhuma
            </button>
          </div>
          {!rotasAno ? (
            <p className="text-sm text-gray-500">Carregando rotas...</p>
          ) : (
            <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {rotasAno.map((r) => {
                const marcada = destinos.includes(r.id);
                return (
                  <label key={r.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm ${marcada ? "border-[#2457B1] bg-[#2457B1]/5" : "border-gray-200"}`}>
                    <input type="checkbox" checked={marcada} onChange={() => setDestinos(marcada ? destinos.filter((x) => x !== r.id) : [...destinos, r.id])} className="h-4 w-4" />
                    <span>
                      <b>{ordinal(r.numero)}</b> {formatarDiaMes(r.data)}
                      <span className="block text-[11px] text-gray-500">{r.resumo.total} tarefa(s)</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={onFechar} className="btn-secondary py-2!">
              Cancelar
            </button>
            <button onClick={copiar} disabled={!destinos.length} className="btn-primary py-2! disabled:opacity-40">
              Copiar para {destinos.length || ""} rota(s)
            </button>
          </div>
        </>
      )}
    </JanelaModal>
  );
}
