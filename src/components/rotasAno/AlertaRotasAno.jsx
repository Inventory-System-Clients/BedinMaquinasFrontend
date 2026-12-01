import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { formatarDiaMes, ordinal } from "../../utils/rotasAno";

// Aviso no Painel: rota do dia, tarefas combinadas para hoje e tarefas atrasadas
// das Rotas do ano. Sem nada pendente, mostra só a próxima rota numa linha discreta.
export function AlertaRotasAno() {
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let vivo = true;
    const carregar = () =>
      api
        .get("/rotas-ano/alertas")
        .then((r) => vivo && setDados(r.data))
        .catch(() => {});
    carregar();
    const intervalo = setInterval(carregar, 10 * 60 * 1000);
    return () => {
      vivo = false;
      clearInterval(intervalo);
    };
  }, []);

  if (!dados) return null;
  const { alertas, proxima } = dados;

  if (!alertas.length) {
    if (!proxima) return null;
    return (
      <Link
        to={`/movimentacoes/rotas/${proxima.id}`}
        className="mb-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 text-sm text-slate-700 shadow-sm transition hover:border-[#2457B1]/40"
      >
        <span className="text-xl" aria-hidden="true">📅</span>
        <span className="min-w-0 flex-1">
          Próxima rota: <b>{ordinal(proxima.numero)}</b> em {formatarDiaMes(proxima.data)}
          {proxima.diasAte === 1 ? " (amanhã)" : ` (daqui a ${proxima.diasAte} dias)`}
          {proxima.tarefas === 0 && <span className="text-amber-700"> · ainda sem tarefas planejadas</span>}
        </span>
        <span className="font-semibold text-[#2457B1]">Ver →</span>
      </Link>
    );
  }

  return (
    <div className="mb-5 space-y-2" role="alert">
      {alertas.map((a) => {
        const atrasada = a.atrasadas > 0;
        const pendentesAgora = a.atrasadas + a.paraHoje;
        let titulo;
        let detalhe;
        if (atrasada) {
          titulo = `${ordinal(a.numero)} rota (${formatarDiaMes(a.data)}) tem tarefa atrasada`;
          detalhe = `${a.atrasadas} atrasada(s)${a.paraHoje ? ` e ${a.paraHoje} para hoje` : ""} em ${a.lojasPendentes} loja(s).`;
        } else if (a.ehHoje) {
          titulo = `Hoje é dia da ${ordinal(a.numero)} rota`;
          detalhe = a.total
            ? `${pendentesAgora} tarefa(s) para hoje em ${a.lojasPendentes} loja(s)${a.feitas ? ` · ${a.feitas} de ${a.total} já feitas` : ""}.`
            : "Ela ainda não tem lojas nem tarefas planejadas.";
        } else {
          titulo = `Tarefas da ${ordinal(a.numero)} rota combinadas para hoje`;
          detalhe = `${a.paraHoje} tarefa(s) em ${a.lojasPendentes} loja(s).`;
        }
        const semPendencia = a.ehHoje && a.total > 0 && pendentesAgora === 0;
        if (semPendencia) {
          titulo = `Hoje é dia da ${ordinal(a.numero)} rota`;
          detalhe = a.feitas === a.total ? "Tudo feito! ✓" : `Nada para hoje; ${a.pendentes} tarefa(s) combinada(s) para os próximos dias.`;
        }
        const cores = atrasada
          ? "border-red-200 bg-red-50 text-red-900"
          : semPendencia
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-amber-200 bg-amber-50 text-amber-900";
        const icone = atrasada ? "⚠️" : semPendencia ? "✅" : "📅";
        return (
          <div key={a.id} className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-sm sm:flex-row sm:items-center ${cores}`}>
            <span className="text-2xl" aria-hidden="true">{icone}</span>
            <div className="min-w-0 flex-1">
              <div className="font-bold">{titulo}</div>
              <div className="text-sm opacity-90">{detalhe}</div>
            </div>
            <Link
              to={`/movimentacoes/rotas/${a.id}`}
              className={`shrink-0 rounded-xl px-4 py-2 text-center text-sm font-bold text-white shadow ${atrasada ? "bg-red-600 hover:bg-red-700" : semPendencia ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#2457B1] hover:bg-[#1d4794]"}`}
            >
              {a.total === 0 ? "Planejar rota" : semPendencia ? "Ver rota" : "Fazer rota →"}
            </Link>
          </div>
        );
      })}
    </div>
  );
}
