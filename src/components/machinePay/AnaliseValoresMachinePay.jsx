import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";

// Aba "💰 Análise de valores" da página Machine Pay (exclusiva do Bedin).
// Fonte: GET /machine-pay/monitor/analise-valores — o faturamento diário que o monitor
// grava a cada leitura do painel. Respeita os mesmos filtros da página (busca, loja,
// região, máquina) e o período escolhido (um dia só vira os últimos 30 dias).

const AZUL = "#2457B1";
const AZUL_CLARO = "#9fb6e3";
const LARANJA = "#eb6834";
const GRADE = "#e5e7eb";
const TEXTO = "#6b7280";
const CORES_PAGAMENTO = { pix: "#0ea5a4", debito: "#2457B1", credito: "#7c3aed" };

const moeda = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const moedaCurta = (v) => {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1000) return `R$ ${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return `R$ ${n.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
};
const inteiro = (v) => Number(v || 0).toLocaleString("pt-BR");
const dataCurta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const somarDias = (dia, n) => new Date(new Date(`${dia}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

function Variacao({ valor, sufixo = "vs. período anterior" }) {
  if (valor === null || valor === undefined) return <span className="text-xs text-gray-400">sem base para comparar</span>;
  const sobe = valor > 0;
  const igual = valor === 0;
  return (
    <span className={`text-xs font-semibold ${igual ? "text-gray-500" : sobe ? "text-emerald-700" : "text-red-600"}`}>
      {igual ? "＝" : sobe ? "▲" : "▼"} {Math.abs(valor).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%{" "}
      <span className="font-normal text-gray-500">{sufixo}</span>
    </span>
  );
}

function Kpi({ titulo, valor, detalhe, icone }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <span aria-hidden="true">{icone}</span>
        {titulo}
      </div>
      <div className="mt-1 text-2xl font-bold text-gray-900">{valor}</div>
      <div className="mt-1 min-h-4">{detalhe}</div>
    </div>
  );
}

function Cartao({ titulo, descricao, children, className = "" }) {
  return (
    <section className={`rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      <h3 className="font-bold text-gray-900">{titulo}</h3>
      {descricao && <p className="mb-3 text-sm text-gray-500">{descricao}</p>}
      {children}
    </section>
  );
}

function Dica({ active, payload, label, formatarRotulo }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold text-gray-900">{formatarRotulo ? formatarRotulo(label, d) : label}</div>
      {d.valor !== undefined && <div className="text-gray-700">Faturamento: <b>{moeda(d.valor)}</b></div>}
      {d.media !== undefined && <div className="text-gray-700">Média: <b>{moeda(d.media)}</b> <span className="text-gray-500">({d.dias} dia(s))</span></div>}
      {d.qtd !== undefined && <div className="text-gray-700">Vendas: <b>{inteiro(d.qtd)}</b></div>}
      {d.ticket !== undefined && d.qtd > 0 && <div className="text-gray-700">Ticket médio: <b>{moeda(d.ticket)}</b></div>}
      {d.participacao !== undefined && <div className="text-gray-700">Participação: <b>{d.participacao.toLocaleString("pt-BR")}%</b></div>}
      {d.parcial && <div className="mt-1 text-amber-700">Hoje: ainda em andamento</div>}
      {d.monitorado === false && <div className="mt-1 text-gray-500">Sem leitura do monitor neste dia</div>}
    </div>
  );
}

function SemDados({ texto = "Sem vendas registradas no período." }) {
  return <div className="flex h-48 items-center justify-center rounded-xl bg-gray-50 text-sm text-gray-500">{texto}</div>;
}

export default function AnaliseValoresMachinePay({ filtrosQuery, periodo, onAbrirMaquina }) {
  // Um dia só não dá análise: usa os 30 dias até a data final.
  const periodoAnalise = useMemo(
    () => (periodo.inicio === periodo.fim ? { inicio: somarDias(periodo.fim, -29), fim: periodo.fim, expandido: true } : periodo),
    [periodo],
  );
  const params = useMemo(
    () => ({ ...filtrosQuery, dataInicio: periodoAnalise.inicio, dataFim: periodoAnalise.fim }),
    [filtrosQuery, periodoAnalise],
  );
  const chave = JSON.stringify(params);
  const [estado, setEstado] = useState({ chave: null, dados: null, erro: "" });
  const [verTodas, setVerTodas] = useState(false);

  useEffect(() => {
    let vivo = true;
    api
      .get("/machine-pay/monitor/analise-valores", { params: JSON.parse(chave) })
      .then((r) => vivo && setEstado({ chave, dados: r.data, erro: "" }))
      .catch((e) => vivo && setEstado((a) => ({ chave, dados: a.dados, erro: e?.response?.data?.error || "Erro ao carregar a análise de valores." })));
    return () => {
      vivo = false;
    };
  }, [chave]);

  const carregando = estado.chave !== chave;
  const d = estado.dados;

  if (!d && carregando) return <p className="py-12 text-center text-gray-500">Calculando a análise de valores...</p>;
  if (!d) return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{estado.erro}</p>;

  const t = d.totais;
  const serie = d.serie.map((s) => ({ ...s, rotulo: dataCurta(s.data) }));
  const melhorSemana = Math.max(...d.porDiaSemana.map((s) => s.media));
  const lojas = d.porLoja.filter((l) => l.valor > 0).slice(0, 10);
  const pagamentos = [
    { chave: "pix", nome: "PIX", valor: d.acumuladoPainel.pix },
    { chave: "debito", nome: "Débito", valor: d.acumuladoPainel.debito },
    { chave: "credito", nome: "Crédito", valor: d.acumuladoPainel.credito },
  ];
  const totalPagamentos = pagamentos.reduce((s, p) => s + p.valor, 0);
  const maquinas = verTodas ? d.porMaquina : d.porMaquina.slice(0, 15);
  const maiorMaquina = Math.max(1, ...d.porMaquina.map((m) => m.valor));
  const semVenda = d.porMaquina.filter((m) => m.qtd === 0 && m.valor === 0);
  const semHistorico = !d.inicioHistorico;

  return (
    <div className={`space-y-5 ${carregando ? "opacity-60" : ""}`}>
      {estado.erro && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{estado.erro}</p>}

      <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <b>
          {dataCurta(d.periodo.inicio)} a {dataCurta(d.periodo.fim)}
        </b>{" "}
        ({d.periodo.dias} dias{periodoAnalise.expandido ? ", últimos 30 dias porque o filtro era de um dia só" : ""}) · comparado com{" "}
        {dataCurta(d.periodoAnterior.inicio)} a {dataCurta(d.periodoAnterior.fim)}.{" "}
        {semHistorico
          ? "O monitor ainda não gravou nenhum dia: os valores aparecem depois das primeiras leituras do painel."
          : `Histórico gravado desde ${dataCurta(d.inicioHistorico)} (a Machine Pay só informa o dia atual, então o sistema guarda dia a dia).`}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icone="💰" titulo="Faturamento" valor={moeda(t.valor)} detalhe={<Variacao valor={t.variacaoValor} />} />
        <Kpi icone="🧾" titulo="Vendas" valor={inteiro(t.qtd)} detalhe={<Variacao valor={t.variacaoQtd} />} />
        <Kpi icone="🎯" titulo="Ticket médio" valor={moeda(t.ticket)} detalhe={<span className="text-xs text-gray-500">valor médio por venda</span>} />
        <Kpi
          icone="📅"
          titulo="Média por dia"
          valor={moeda(t.mediaDia)}
          detalhe={
            <span className="text-xs text-gray-500">
              {t.melhorDia ? `melhor dia: ${dataCurta(t.melhorDia.data)} (${moedaCurta(t.melhorDia.valor)})` : "dias fechados, sem contar hoje"}
            </span>
          }
        />
      </div>

      <Cartao titulo="📈 Faturamento por dia" descricao="Quanto as máquinas venderam pela Machine Pay em cada dia. A barra mais clara é hoje (ainda em andamento).">
        {t.valor > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={GRADE} vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: TEXTO }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
              <YAxis tick={{ fontSize: 11, fill: TEXTO }} tickLine={false} axisLine={false} tickFormatter={moedaCurta} width={72} />
              <Tooltip content={<Dica formatarRotulo={(_l, x) => new Date(`${x.data}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })} />} cursor={{ fill: "#f3f4f6" }} />
              <Bar dataKey="valor" radius={[4, 4, 0, 0]} maxBarSize={36}>
                {serie.map((s) => (
                  <Cell key={s.data} fill={s.parcial ? AZUL_CLARO : AZUL} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <SemDados />
        )}
      </Cartao>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Cartao titulo="🗓️ Média por dia da semana" descricao="Em que dia da semana as máquinas mais faturam (média em R$ dos dias fechados). Laranja = melhor dia.">
          {melhorSemana > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={d.porDiaSemana} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={GRADE} vertical={false} />
                <XAxis dataKey="nome" tick={{ fontSize: 12, fill: TEXTO }} tickLine={false} axisLine={false} />
                <YAxis hide />
                <Tooltip content={<Dica />} cursor={{ fill: "#f3f4f6" }} />
                <Bar dataKey="media" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  <LabelList dataKey="media" position="top" formatter={(v) => (v > 0 ? Math.round(v).toLocaleString("pt-BR") : "")} style={{ fontSize: 11, fill: TEXTO }} />
                  {d.porDiaSemana.map((s) => (
                    <Cell key={s.dia} fill={s.media === melhorSemana ? LARANJA : AZUL} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <SemDados texto="Ainda não há dias fechados no período." />
          )}
        </Cartao>

        <Cartao titulo="💳 Formas de pagamento" descricao="Acumulado que o painel mostra hoje para as máquinas filtradas (desde o último fechamento de cada uma).">
          {totalPagamentos > 0 ? (
            <div className="space-y-4 pt-2">
              <div className="flex h-5 overflow-hidden rounded-full bg-gray-100" role="img" aria-label="Divisão por forma de pagamento">
                {pagamentos
                  .filter((p) => p.valor > 0)
                  .map((p) => (
                    <div key={p.chave} style={{ width: `${(p.valor / totalPagamentos) * 100}%`, background: CORES_PAGAMENTO[p.chave] }} className="border-r-2 border-white last:border-r-0" />
                  ))}
              </div>
              <ul className="space-y-2">
                {pagamentos.map((p) => (
                  <li key={p.chave} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 text-gray-700">
                      <span className="size-3 rounded-sm" style={{ background: CORES_PAGAMENTO[p.chave] }} aria-hidden="true" />
                      {p.nome}
                    </span>
                    <span className="font-semibold text-gray-900">
                      {moeda(p.valor)}{" "}
                      <span className="font-normal text-gray-500">({totalPagamentos ? Math.round((p.valor / totalPagamentos) * 100) : 0}%)</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-gray-100 pt-2 text-sm text-gray-600">
                Total no painel: <b className="text-gray-900">{moeda(d.acumuladoPainel.total)}</b> em {inteiro(d.acumuladoPainel.qtd)} vendas
              </p>
            </div>
          ) : (
            <SemDados texto="O painel não mostra valores acumulados para estas máquinas." />
          )}
        </Cartao>
      </div>

      <Cartao titulo="🏬 Faturamento por loja" descricao="Soma das máquinas de cada loja do sistema no período (leitores sem máquina cadastrada ficam em “Sem loja no sistema”).">
        {lojas.length ? (
          <ResponsiveContainer width="100%" height={Math.max(160, lojas.length * 40)}>
            <BarChart data={lojas} layout="vertical" margin={{ top: 0, right: 90, left: 0, bottom: 0 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="loja" width={150} tick={{ fontSize: 12, fill: "#374151" }} tickLine={false} axisLine={false} />
              <Tooltip content={<Dica />} cursor={{ fill: "#f3f4f6" }} />
              <Bar dataKey="valor" fill={AZUL} radius={[0, 4, 4, 0]} maxBarSize={24}>
                <LabelList dataKey="valor" position="right" formatter={moedaCurta} style={{ fontSize: 11, fill: "#374151" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <SemDados />
        )}
      </Cartao>

      <Cartao
        titulo="🏆 Ranking das máquinas por faturamento"
        descricao="Clique no nome para abrir a máquina (extrato, enviar crédito, devolver compra). A seta compara com o período anterior."
      >
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Máquina</th>
                <th className="px-3 py-2 text-right">Faturamento</th>
                <th className="hidden px-3 py-2 sm:table-cell">Participação</th>
                <th className="px-3 py-2 text-right">Vendas</th>
                <th className="hidden px-3 py-2 text-right md:table-cell">Ticket</th>
                <th className="hidden px-3 py-2 text-right md:table-cell">Média/dia</th>
                <th className="px-3 py-2 text-right">Variação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {maquinas.map((m, i) => (
                <tr key={m.posId} className={m.qtd === 0 && m.valor === 0 ? "bg-amber-50/60" : ""}>
                  <td className="px-3 py-2 text-gray-400">{i + 1}</td>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => onAbrirMaquina?.(m.posId)} className="text-left font-semibold text-[#2457B1] hover:underline">
                      {m.nomePonto}
                    </button>
                    <div className="text-xs text-gray-500">
                      {[m.codigo, m.loja].filter(Boolean).join(" · ") || "sem máquina cadastrada no sistema"}
                      {m.online === false && !m.pontoFechado && <span className="ml-1 font-semibold text-red-600">· offline</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-gray-900">{moeda(m.valor)}</td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-[#2457B1]" style={{ width: `${(m.valor / maiorMaquina) * 100}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{m.participacao.toLocaleString("pt-BR")}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right text-gray-700">{inteiro(m.qtd)}</td>
                  <td className="hidden px-3 py-2 text-right text-gray-700 md:table-cell">{m.qtd ? moeda(m.ticket) : "—"}</td>
                  <td className="hidden px-3 py-2 text-right text-gray-700 md:table-cell">{moeda(m.mediaDia)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {m.variacao === null ? (
                      <span className="text-xs text-gray-400">—</span>
                    ) : (
                      <span className={`text-xs font-semibold ${m.variacao > 0 ? "text-emerald-700" : m.variacao < 0 ? "text-red-600" : "text-gray-500"}`}>
                        {m.variacao > 0 ? "▲" : m.variacao < 0 ? "▼" : "＝"} {Math.abs(m.variacao).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {!maquinas.length && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500">
                    Nenhuma máquina com os filtros escolhidos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {d.porMaquina.length > 15 && (
          <button type="button" onClick={() => setVerTodas((v) => !v)} className="mt-3 text-sm font-semibold text-[#2457B1] hover:underline">
            {verTodas ? "Mostrar só as 15 primeiras" : `Ver todas as ${d.porMaquina.length} máquinas`}
          </button>
        )}
        {semVenda.length > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            ⚠️ <b>{semVenda.length}</b> máquina(s) sem nenhuma venda pela Machine Pay no período (destacadas em amarelo). Vale conferir se estão
            ligadas e com o leitor funcionando.
          </p>
        )}
      </Cartao>
    </div>
  );
}
