import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { useAuth } from "../contexts/AuthContext";
import { AbasMovimentacoes } from "../components/rotasAno/AbasMovimentacoes";
import { CalendarioAnual } from "../components/rotasAno/CalendarioAnual";
import { JanelaModal } from "../components/rotasAno/JanelaModal";
import {
  STATUS_ROTA,
  TIPOS_TAREFA,
  diasEntre,
  formatarData,
  formatarDiaMes,
  gerarDistribuido,
  gerarPorIntervalo,
  hojeSaoPaulo,
  intervaloMedio,
  nomeDiaSemana,
  ordinal,
} from "../utils/rotasAno";

// Movimentações → Rotas do ano.
// 1) O admin define quantas rotas o ano terá e marca os dias no calendário anual
//    (clicando, "a cada X dias" ou "distribuir no ano"). A numeração 1ª, 2ª, 3ª...
//    segue a ordem das datas.
// 2) Em cada rota escolhe as lojas e o que fazer em cada uma (RotaAnoDetalhe).
// 3) No dia, o Painel avisa e a equipe vai dando check.

const MODOS = [
  { id: "calendario", rotulo: "Clicar no calendário", icone: "👆" },
  { id: "intervalo", rotulo: "A cada X dias", icone: "🔁" },
  { id: "distribuir", rotulo: "Distribuir no período", icone: "📏" },
];

const mesmaLista = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function RotasAno() {
  const { usuario } = useAuth();
  const ehAdmin = usuario?.role === "ADMIN";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const hoje = hojeSaoPaulo();
  const anoAtual = Number(hoje.slice(0, 4));
  const ano = Number(params.get("ano")) || anoAtual;

  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  // Edição das datas (rascunho até clicar em Salvar).
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState([]);
  const [quantidade, setQuantidade] = useState("");
  const [modo, setModo] = useState("calendario");
  const [gerador, setGerador] = useState({ primeira: "", ultima: "", intervalo: "", pularDomingos: true });
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confirmarRemocao, setConfirmarRemocao] = useState(null);

  useEffect(() => {
    let vivo = true;
    api
      .get("/rotas-ano", { params: { ano } })
      .then((r) => vivo && setDados(r.data))
      .catch((e) => vivo && setErro(e.response?.data?.error || "Erro ao carregar as rotas do ano."));
    return () => {
      vivo = false;
    };
  }, [ano]);

  const rotas = useMemo(() => (dados?.ano === ano ? dados.rotas : []), [dados, ano]);
  const datasSalvas = useMemo(() => rotas.map((r) => r.data), [rotas]);
  const rotaPorData = useMemo(() => Object.fromEntries(rotas.map((r) => [r.data, r])), [rotas]);

  if (!dados || dados.ano !== ano) {
    return erro ? (
      <Tela>
        <AlertBox type="error" message={erro} onClose={() => setErro("")} />
      </Tela>
    ) : (
      <PageLoader />
    );
  }

  const trocarAno = (novo) => {
    if (editando && !window.confirm("Sair sem salvar as datas alteradas?")) return;
    setEditando(false);
    setParams(novo === anoAtual ? {} : { ano: String(novo) });
  };

  // --- Edição ---
  const qtdNum = Number(quantidade);
  const qtdValida = Number.isInteger(qtdNum) && qtdNum >= 1 && qtdNum <= 366;

  const comecarEdicao = () => {
    const sugestao = dados.quantidade ?? Math.max(rotas.length, 12);
    const primeira = ano === anoAtual ? hoje : `${ano}-01-01`;
    setRascunho(datasSalvas);
    setQuantidade(String(sugestao));
    setGerador({
      primeira,
      ultima: `${ano}-12-31`,
      intervalo: String(Math.max(1, Math.floor(diasEntre(primeira, `${ano}-12-31`) / Math.max(1, sugestao)))),
      pularDomingos: true,
    });
    setModo("calendario");
    setAviso("");
    setEditando(true);
  };

  const cancelarEdicao = () => {
    if (!mesmaLista(rascunho, datasSalvas) && !window.confirm("Descartar as datas alteradas?")) return;
    setEditando(false);
    setAviso("");
  };

  const clicarDia = (data) => {
    if (!editando) {
      const rota = rotaPorData[data];
      if (rota) navigate(`/movimentacoes/rotas/${rota.id}`);
      return;
    }
    setAviso("");
    if (rascunho.includes(data)) {
      setRascunho(rascunho.filter((d) => d !== data));
      return;
    }
    if (!qtdValida) {
      setAviso("Informe primeiro quantas rotas o ano terá.");
      return;
    }
    if (rascunho.length >= qtdNum) {
      setAviso(`Você já marcou as ${qtdNum} rotas do plano. Desmarque um dia ou aumente a quantidade.`);
      return;
    }
    setRascunho([...rascunho, data].sort());
  };

  // Gerador: mantém as rotas antes da 1ª data escolhida (as que já passaram, por
  // exemplo) e gera as demais a partir dela até completar a quantidade.
  const mantidas = rascunho.filter((d) => gerador.primeira && d < gerador.primeira);
  const faltam = qtdValida ? qtdNum - mantidas.length : 0;
  const intervaloNum = Number(gerador.intervalo);
  let previa = null;
  let problemaGerador = "";
  if (modo !== "calendario") {
    if (!qtdValida) problemaGerador = "Informe quantas rotas o ano terá.";
    else if (!gerador.primeira || !gerador.primeira.startsWith(`${ano}-`)) problemaGerador = `Escolha a data da primeira rota (em ${ano}).`;
    else if (faltam <= 0) problemaGerador = `Já existem ${mantidas.length} rota(s) antes de ${formatarData(gerador.primeira)}. Aumente a quantidade para gerar mais.`;
    else if (modo === "intervalo" && !(Number.isInteger(intervaloNum) && intervaloNum >= 1 && intervaloNum <= 366)) problemaGerador = "O intervalo deve ser de 1 a 366 dias.";
    else if (modo === "distribuir" && (!gerador.ultima || gerador.ultima < gerador.primeira || !gerador.ultima.startsWith(`${ano}-`)))
      problemaGerador = `A última data deve ser em ${ano} e depois da primeira.`;
    else {
      const geradas =
        modo === "intervalo"
          ? gerarPorIntervalo({ ano, primeira: gerador.primeira, intervalo: intervaloNum, quantidade: faltam, pularDomingos: gerador.pularDomingos })
          : gerarDistribuido({ ano, primeira: gerador.primeira, ultima: gerador.ultima, quantidade: faltam, pularDomingos: gerador.pularDomingos });
      previa = { geradas, cabem: geradas.length === faltam };
    }
  }

  const aplicarGerador = () => {
    if (!previa) return;
    setRascunho([...mantidas, ...previa.geradas].sort());
    setAviso("");
  };

  const removidasComTarefas = rotas.filter((r) => !rascunho.includes(r.data) && r.resumo.total > 0);
  const alterado = editando && (!mesmaLista(rascunho, datasSalvas) || qtdNum !== dados.quantidade);
  const excesso = qtdValida && rascunho.length > qtdNum;

  const salvar = async (confirmar = false) => {
    if (!qtdValida) {
      setAviso("A quantidade de rotas deve ser de 1 a 366.");
      return;
    }
    if (excesso) {
      setAviso(`Há ${rascunho.length} dias marcados para um plano de ${qtdNum} rotas. Desmarque ${rascunho.length - qtdNum} dia(s) ou aumente a quantidade.`);
      return;
    }
    setSalvando(true);
    try {
      const r = await api.put(`/rotas-ano/plano/${ano}`, { quantidade: qtdNum, datas: rascunho, confirmarRemocao: confirmar });
      setDados(r.data);
      setEditando(false);
      setConfirmarRemocao(null);
      setSucesso(`Plano de ${ano} salvo: ${r.data.rotas.length} de ${qtdNum} rota(s) marcada(s).`);
    } catch (e) {
      if (e.response?.status === 409 && e.response.data?.precisaConfirmar) {
        setConfirmarRemocao(e.response.data.removidas || []);
      } else {
        setAviso(e.response?.data?.error || "Erro ao salvar o plano.");
      }
    } finally {
      setSalvando(false);
    }
  };

  // --- Dados do calendário ---
  const diasCalendario = {};
  const pontos = {};
  if (editando) {
    rascunho.forEach((d, i) => {
      diasCalendario[d] = {
        numero: i + 1,
        cor: "bg-[#2457B1]",
        tracejado: !datasSalvas.includes(d),
        titulo: datasSalvas.includes(d) ? "" : "nova (salve para confirmar)",
      };
    });
  } else {
    rotas.forEach((r) => {
      diasCalendario[r.data] = {
        numero: r.numero,
        cor: STATUS_ROTA[r.resumo.status].ponto,
        titulo: `${STATUS_ROTA[r.resumo.status].rotulo} · ${r.resumo.feitas}/${r.resumo.total} tarefas`,
      };
      r.lojas.forEach((l) =>
        l.tarefas.forEach((t) => {
          if (!t.dataPrevista) return;
          const cor = t.concluida ? "bg-emerald-500" : t.situacao === "atrasada" ? "bg-red-500" : "bg-indigo-500";
          (pontos[t.dataPrevista] ||= []).push(cor);
        }),
      );
    });
  }

  const proxima = rotas.find((r) => r.data >= hoje);
  const totalTarefas = rotas.reduce((s, r) => s + r.resumo.total, 0);
  const feitas = rotas.reduce((s, r) => s + r.resumo.feitas, 0);

  return (
    <Tela>
      {erro && <AlertBox type="error" message={erro} onClose={() => setErro("")} />}
      {sucesso && <AlertBox type="success" message={sucesso} onClose={() => setSucesso("")} />}

      {/* Ano + resumo */}
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => trocarAno(ano - 1)} className="grid h-10 w-10 place-items-center rounded-xl border border-gray-200 text-xl font-bold text-gray-600 hover:bg-gray-100" aria-label="Ano anterior">
            ‹
          </button>
          <div className="min-w-24 text-center text-3xl font-extrabold text-gray-900">{ano}</div>
          <button onClick={() => trocarAno(ano + 1)} className="grid h-10 w-10 place-items-center rounded-xl border border-gray-200 text-xl font-bold text-gray-600 hover:bg-gray-100" aria-label="Próximo ano">
            ›
          </button>
          {ano !== anoAtual && (
            <button onClick={() => trocarAno(anoAtual)} className="ml-1 text-sm font-semibold text-[#2457B1] hover:underline">
              voltar a {anoAtual}
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-gray-600">
          <span>
            <b className="text-gray-900">{rotas.length}</b>
            {dados.quantidade ? ` de ${dados.quantidade}` : ""} rota(s) marcada(s)
          </span>
          {totalTarefas > 0 && (
            <span>
              <b className="text-gray-900">{feitas}</b> de {totalTarefas} tarefas feitas
            </span>
          )}
          {proxima && (
            <span>
              Próxima: <b className="text-gray-900">{ordinal(proxima.numero)}</b> {proxima.data === hoje ? "é hoje" : `em ${diasEntre(hoje, proxima.data)} dia(s)`} ({formatarDiaMes(proxima.data)})
            </span>
          )}
          {ehAdmin && !editando && (
            <button onClick={comecarEdicao} className="btn-primary px-4! py-2! text-sm">
              {rotas.length ? "✏️ Editar datas" : "📅 Planejar o ano"}
            </button>
          )}
        </div>
      </div>

      {/* Painel de planejamento */}
      {editando && (
        <div className="mb-5 rounded-2xl border-2 border-[#2457B1]/30 bg-[#2457B1]/5 p-4 sm:p-5">
          <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
            <div>
              <label htmlFor="qtd-rotas" className="mb-1 block text-sm font-bold text-gray-800">
                Quantas rotas em {ano}?
              </label>
              <input
                id="qtd-rotas"
                type="number"
                min={1}
                max={366}
                inputMode="numeric"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                className="input-field text-lg font-bold"
              />
              <p className={`mt-2 text-sm font-semibold ${excesso ? "text-red-600" : rascunho.length === qtdNum ? "text-emerald-700" : "text-gray-600"}`}>
                {rascunho.length} de {qtdValida ? qtdNum : "?"} dias marcados
                {qtdValida && !excesso && rascunho.length < qtdNum && ` · faltam ${qtdNum - rascunho.length}`}
                {excesso && ` · ${rascunho.length - qtdNum} a mais`}
              </p>
              {rascunho.length >= 2 && <p className="text-xs text-gray-500">Intervalo médio: {intervaloMedio(rascunho)} dias</p>}
            </div>

            <div>
              <p className="mb-1 text-sm font-bold text-gray-800">Como escolher os dias</p>
              <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {MODOS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModo(m.id)}
                    className={`rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${
                      modo === m.id ? "border-[#2457B1] bg-white text-[#2457B1] shadow" : "border-transparent bg-white/60 text-gray-600 hover:bg-white"
                    }`}
                  >
                    {m.icone} {m.rotulo}
                  </button>
                ))}
              </div>

              {modo === "calendario" ? (
                <p className="rounded-xl bg-white p-3 text-sm text-gray-700">
                  Clique nos dias do calendário abaixo. Cada dia marcado ganha o número da rota na ordem das datas (1ª, 2ª, 3ª...). Clique de novo para desmarcar.
                </p>
              ) : (
                <div className="rounded-xl bg-white p-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-sm font-semibold text-gray-700">
                      Data da {ordinal(mantidas.length + 1)} rota
                      <input type="date" value={gerador.primeira} min={`${ano}-01-01`} max={`${ano}-12-31`} onChange={(e) => setGerador({ ...gerador, primeira: e.target.value })} className="input-field mt-1 py-2!" />
                    </label>
                    {modo === "intervalo" ? (
                      <label className="text-sm font-semibold text-gray-700">
                        Intervalo (dias)
                        <input type="number" min={1} max={366} inputMode="numeric" value={gerador.intervalo} onChange={(e) => setGerador({ ...gerador, intervalo: e.target.value })} className="input-field mt-1 py-2!" />
                      </label>
                    ) : (
                      <label className="text-sm font-semibold text-gray-700">
                        Última rota até
                        <input type="date" value={gerador.ultima} min={gerador.primeira || `${ano}-01-01`} max={`${ano}-12-31`} onChange={(e) => setGerador({ ...gerador, ultima: e.target.value })} className="input-field mt-1 py-2!" />
                      </label>
                    )}
                    <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold text-gray-700">
                      <input type="checkbox" checked={gerador.pularDomingos} onChange={(e) => setGerador({ ...gerador, pularDomingos: e.target.checked })} className="h-5 w-5" />
                      Domingo passa para segunda
                    </label>
                  </div>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-gray-700">
                      {problemaGerador ? (
                        <span className="text-amber-700">{problemaGerador}</span>
                      ) : previa ? (
                        <>
                          {mantidas.length > 0 && <>Mantém {mantidas.length} rota(s) antes de {formatarDiaMes(gerador.primeira)} e gera </>}
                          {mantidas.length === 0 && <>Gera </>}
                          <b>{previa.geradas.length}</b> rota(s)
                          {previa.geradas.length > 0 && (
                            <>
                              : {formatarDiaMes(previa.geradas[0])} → {formatarDiaMes(previa.geradas[previa.geradas.length - 1])}
                              {previa.geradas.length > 1 && <> (média de {intervaloMedio(previa.geradas)} dias)</>}
                            </>
                          )}
                          .
                          {!previa.cabem && (
                            <span className="block font-semibold text-amber-700">
                              Só cabem {previa.geradas.length} de {faltam} até 31/12 com esse intervalo — diminua o intervalo ou adiante a 1ª data.
                            </span>
                          )}
                        </>
                      ) : null}
                    </p>
                    <button type="button" disabled={!previa || !previa.geradas.length} onClick={aplicarGerador} className="shrink-0 rounded-xl bg-[#2457B1] px-4 py-2 text-sm font-bold text-white shadow hover:bg-[#1d4794] disabled:opacity-40">
                      Marcar no calendário
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sequência e intervalos, como no caderno: 1ª 18/01 → 43 dias → 2ª 02/03 ... */}
          {rascunho.length > 0 && (
            <div className="mt-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">Sequência</p>
              <div className="flex flex-wrap items-center gap-1 text-sm">
                {rascunho.map((d, i) => (
                  <span key={d} className="flex items-center gap-1">
                    {i > 0 && <span className="px-1 text-xs font-semibold text-gray-500">→ {diasEntre(rascunho[i - 1], d)}d →</span>}
                    <span className={`rounded-lg px-2 py-0.5 font-semibold ${datasSalvas.includes(d) ? "bg-[#2457B1] text-white" : "border border-dashed border-[#2457B1] bg-white text-[#2457B1]"}`}>
                      {ordinal(i + 1)} {formatarDiaMes(d)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {removidasComTarefas.length > 0 && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              ⚠️ Desmarcadas com tarefas planejadas:{" "}
              {removidasComTarefas.map((r) => `${ordinal(r.numero)} (${formatarDiaMes(r.data)}, ${r.resumo.total} tarefa(s))`).join(", ")}. Ao salvar, essas rotas e as tarefas delas serão apagadas.
            </p>
          )}
          {aviso && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{aviso}</p>}

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {rascunho.length > 0 && (
              <button type="button" onClick={() => window.confirm("Desmarcar todos os dias?") && setRascunho([])} className="mr-auto rounded-xl px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
                Limpar tudo
              </button>
            )}
            <button type="button" onClick={cancelarEdicao} className="btn-secondary py-2!" disabled={salvando}>
              Cancelar
            </button>
            <button type="button" onClick={() => salvar(false)} className="btn-primary py-2!" disabled={salvando || !alterado}>
              {salvando ? "Salvando..." : "Salvar datas"}
            </button>
          </div>
        </div>
      )}

      {/* Sem plano */}
      {!editando && rotas.length === 0 && (
        <div className="mb-5 rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
          <div className="text-4xl">📅</div>
          <p className="mt-2 font-bold text-gray-800">Nenhuma rota planejada para {ano}.</p>
          <p className="text-sm text-gray-600">
            {ehAdmin ? "Clique em “Planejar o ano” para escolher quantas rotas e em quais dias." : "Peça a um administrador para planejar as rotas do ano."}
          </p>
        </div>
      )}

      {/* Legenda */}
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {editando ? (
          <>
            <Legenda cor="bg-[#2457B1]" texto="Rota salva" />
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded outline-2 outline-dashed outline-[#2457B1]" /> Nova (ainda não salva)
            </span>
          </>
        ) : (
          <>
            {Object.entries(STATUS_ROTA).map(([k, s]) => (
              <Legenda key={k} cor={s.ponto} texto={s.rotulo} />
            ))}
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" /> Tarefa com data combinada
            </span>
          </>
        )}
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded ring-2 ring-[#ED3136]" /> Hoje
        </span>
      </div>

      <CalendarioAnual
        ano={ano}
        hoje={hoje}
        dias={diasCalendario}
        pontos={pontos}
        onDia={clicarDia}
        clicavel={(d) => editando || !!rotaPorData[d]}
      />

      {!editando && rotas.length > 0 && (
        <>
          <ListaRotas rotas={rotas} hoje={hoje} />
          <MatrizLojas rotas={rotas} onAbrir={(id) => navigate(`/movimentacoes/rotas/${id}`)} />
        </>
      )}

      <JanelaModal aberta={!!confirmarRemocao} titulo="Apagar rotas com tarefas?" onFechar={() => setConfirmarRemocao(null)}>
        <p className="text-sm text-gray-700">Estas rotas foram desmarcadas e já têm tarefas planejadas. Salvar vai apagar as rotas e o checklist delas:</p>
        <ul className="my-3 space-y-1 text-sm">
          {(confirmarRemocao || []).map((r) => (
            <li key={r.data} className="rounded-lg bg-red-50 px-3 py-2 text-red-900">
              <b>{ordinal(r.numero)}</b> de {formatarData(r.data)} — {r.tarefas} tarefa(s)
              {r.feitas > 0 && <b> ({r.feitas} já feita(s): o registro do check também será apagado)</b>}
            </li>
          ))}
        </ul>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirmarRemocao(null)} className="btn-secondary py-2!">
            Voltar
          </button>
          <button onClick={() => salvar(true)} disabled={salvando} className="rounded-xl bg-red-600 px-5 py-2 font-bold text-white hover:bg-red-700 disabled:opacity-50">
            Apagar e salvar
          </button>
        </div>
      </JanelaModal>
    </Tela>
  );
}

function Tela({ children }) {
  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader title="Movimentações" subtitle="Plano anual de rotas e o checklist de cada loja" icon="🔄" />
        <AbasMovimentacoes />
        {children}
      </div>
      <Footer />
    </div>
  );
}

function Legenda({ cor, texto }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded ${cor}`} /> {texto}
    </span>
  );
}

function BarraProgresso({ feitas, total, status }) {
  const pct = total ? Math.round((feitas / total) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${STATUS_ROTA[status]?.ponto || "bg-sky-500"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function ListaRotas({ rotas, hoje }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xl font-bold text-gray-900">Rotas do ano</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rotas.map((r) => {
          const st = STATUS_ROTA[r.resumo.status];
          return (
            <Link
              key={r.id}
              to={`/movimentacoes/rotas/${r.id}`}
              className={`group rounded-2xl border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${r.data === hoje ? "border-amber-400 ring-2 ring-amber-200" : "border-gray-200"}`}
            >
              <div className="flex items-start gap-3">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-extrabold text-white ${st.ponto}`}>{ordinal(r.numero)}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-gray-900">
                    {(([c, ...resto]) => c.toUpperCase() + resto.join(""))(nomeDiaSemana(r.data).replace("-feira", ""))}, {formatarData(r.data)}
                  </div>
                  <div className="text-xs text-gray-500">
                    {r.intervaloDias !== null ? `${r.intervaloDias} dias depois da ${ordinal(r.numero - 1)}` : "primeira do ano"}
                    {r.data >= hoje && r.data !== hoje && ` · faltam ${diasEntre(hoje, r.data)} dia(s)`}
                    {r.data === hoje && " · hoje"}
                  </div>
                </div>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${st.chip}`}>{st.rotulo}</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-gray-600">
                <span>
                  {r.lojas.length} loja(s) · {r.resumo.total} tarefa(s)
                </span>
                {r.resumo.total > 0 && (
                  <span className="font-semibold">
                    {r.resumo.feitas}/{r.resumo.total} feitas
                  </span>
                )}
              </div>
              {r.resumo.total > 0 && (
                <div className="mt-1.5">
                  <BarraProgresso feitas={r.resumo.feitas} total={r.resumo.total} status={r.resumo.status} />
                </div>
              )}
              {r.lojas.length > 0 && (
                <div className="mt-2 truncate text-xs text-gray-500" title={r.lojas.map((l) => l.nome).join(", ")}>
                  🏪 {r.lojas.map((l) => l.nome).join(" · ")}
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// Visão geral: lojas (linhas) × rotas (colunas), com o que se faz em cada visita.
function MatrizLojas({ rotas, onAbrir }) {
  const lojas = [];
  const vistas = new Set();
  rotas.forEach((r) =>
    r.lojas.forEach((l) => {
      if (vistas.has(l.lojaId)) return;
      vistas.add(l.lojaId);
      lojas.push({ id: l.lojaId, nome: l.nome });
    }),
  );
  if (!lojas.length) return null;
  lojas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const corTarefa = (t) =>
    t.concluida ? "bg-emerald-100 ring-emerald-300" : t.situacao === "atrasada" ? "bg-red-100 ring-red-300" : t.situacao === "hoje" ? "bg-amber-100 ring-amber-300" : "bg-gray-100 ring-gray-200";

  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold text-gray-900">Lojas × rotas</h2>
      <p className="mb-3 text-sm text-gray-600">
        O que está planejado para cada loja em cada rota. {Object.values(TIPOS_TAREFA).map((t) => `${t.icone} ${t.rotulo}`).join(" · ")}. Verde = feito, vermelho = atrasado.
      </p>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="sticky left-0 z-10 bg-gray-50 px-3 py-2 text-left font-bold text-gray-700">Loja</th>
              {rotas.map((r) => (
                <th key={r.id} className="px-2 py-2 text-center font-bold text-gray-700">
                  <button onClick={() => onAbrir(r.id)} className="rounded-lg px-1 hover:bg-gray-200" title={`Abrir a ${ordinal(r.numero)} rota`}>
                    {ordinal(r.numero)}
                    <span className="block text-[10px] font-normal text-gray-500">{formatarDiaMes(r.data)}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lojas.map((loja) => (
              <tr key={loja.id} className="border-t border-gray-100">
                <th className="sticky left-0 z-10 max-w-44 truncate bg-white px-3 py-2 text-left font-semibold text-gray-800" title={loja.nome}>
                  {loja.nome}
                </th>
                {rotas.map((r) => {
                  const naRota = r.lojas.find((l) => l.lojaId === loja.id);
                  return (
                    <td key={r.id} className="px-1 py-1.5 text-center">
                      {naRota ? (
                        <button onClick={() => onAbrir(r.id)} className="inline-flex flex-wrap justify-center gap-0.5 rounded-lg p-0.5 hover:bg-gray-100" title={naRota.tarefas.map((t) => `${TIPOS_TAREFA[t.tipo]?.rotulo}${t.descricao ? `: ${t.descricao}` : ""}${t.concluida ? " ✓" : ""}`).join("\n") || "Na rota, sem tarefas"}>
                          {naRota.tarefas.length ? (
                            naRota.tarefas.map((t) => (
                              <span key={t.id} className={`grid h-6 w-6 place-items-center rounded-md text-xs ring-1 ${corTarefa(t)}`}>
                                {TIPOS_TAREFA[t.tipo]?.icone}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-gray-400">•</span>
                          )}
                        </button>
                      ) : (
                        <span className="text-gray-200">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
