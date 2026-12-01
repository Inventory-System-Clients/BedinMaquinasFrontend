import { useEffect, useState } from "react";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader } from "../components/UIComponents";
import { ToastProvider } from "../components/gestaoContas/ui";
import { ESCOPOS, definirEscopo, escopoFinanceiro, gc } from "../components/gestaoContas/utils";
import ResumoPanel from "../components/gestaoContas/ResumoPanel";
import ContasPanel from "../components/gestaoContas/ContasPanel";
import BancosPanel from "../components/gestaoContas/BancosPanel";
import FluxoCaixaPanel from "../components/gestaoContas/FluxoCaixaPanel";
import WhatsappPanel from "../components/gestaoContas/WhatsappPanel";

// Aba Financeiro (/financeiro) = Gestão de Contas: controle de contas (a pagar, a receber,
// contas bancárias e fluxo de caixa), no mesmo modelo do financeiro da Reblind.
//
// Dois lados que não se misturam, cada um com o financeiro completo: BEDIN MÁQUINAS
// (escopo EMPRESA — tudo que já existia) e PARTICULAR (escopo PARTICULAR). Trocar de lado
// remonta os painéis (key = escopo), então nada de um lado aparece no outro.

const ABAS = [
  ["resumo", "📊 Resumo"],
  ["pagar", "📤 Contas a pagar"],
  ["receber", "📥 Contas a receber"],
  ["bancos", "🏦 Contas bancárias"],
  ["fluxo", "💵 Fluxo de caixa"],
  ["whatsapp", "📲 WhatsApp"],
];

const SUBTITULO = {
  EMPRESA: "Contas da Bedin Máquinas: a pagar e a receber, contas bancárias, fluxo de caixa, análises e avisos no WhatsApp",
  PARTICULAR: "Suas contas particulares, separadas das da empresa: a pagar e a receber, contas bancárias, fluxo de caixa e avisos",
};

/** Bolinha na aba: vermelha piscando com conta vencida, laranja com conta vencendo em breve. */
function Bolinha({ estado }) {
  if (!estado) return null;
  const label = estado === "vencida" ? "Há contas vencidas" : "Há contas vencendo em breve";
  return <span role="img" aria-label={label} title={label} className={`inline-block size-2.5 rounded-full ${estado === "vencida" ? "animate-pulse bg-red-600" : "bg-orange-500"}`} />;
}

function estadoAlerta(a) {
  if (!a) return null;
  if (a.vencidas.count > 0) return "vencida";
  return a.emBreve.count > 0 ? "embreve" : null;
}

/** Pior estado entre pagar e receber (para a bolinha do lado inteiro). */
function estadoDoLado(alertas) {
  const estados = [estadoAlerta(alertas?.PAGAR), estadoAlerta(alertas?.RECEBER)];
  if (estados.includes("vencida")) return "vencida";
  return estados.includes("embreve") ? "embreve" : null;
}

function lerAba() {
  try {
    const salva = sessionStorage.getItem("gestaoContas.aba");
    return ABAS.some(([k]) => k === salva) ? salva : "resumo";
  } catch {
    return "resumo";
  }
}

export function GestaoContas() {
  const [escopo, setEscopo] = useState(escopoFinanceiro);
  const [aba, setAba] = useState(lerAba);
  const [classificacoes, setClassificacoes] = useState(null);
  const [bancos, setBancos] = useState([]);
  // Alertas dos dois lados: { EMPRESA, PARTICULAR } (bolinhas nas abas de cima e de baixo).
  const [alertas, setAlertas] = useState({});
  const [versao, setVersao] = useState(0);

  // Sugestões e contas bancárias do lado aberto + alertas dos dois lados — de novo a cada 5 min e a cada alteração.
  useEffect(() => {
    let vivo = true;
    const buscar = () =>
      Promise.allSettled([gc.classificacoes(), gc.bancos(), gc.alertas("EMPRESA"), gc.alertas("PARTICULAR")]).then(([cls, bcs, alE, alP]) => {
        if (!vivo) return;
        if (cls.status === "fulfilled") setClassificacoes(cls.value);
        if (bcs.status === "fulfilled") setBancos(bcs.value.contas);
        setAlertas((atual) => ({
          EMPRESA: alE.status === "fulfilled" ? alE.value : atual.EMPRESA,
          PARTICULAR: alP.status === "fulfilled" ? alP.value : atual.PARTICULAR,
        }));
      });
    buscar();
    const id = setInterval(buscar, 5 * 60 * 1000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, [versao, escopo]);

  function trocarAba(chave) {
    setAba(chave);
    try {
      sessionStorage.setItem("gestaoContas.aba", chave);
    } catch {
      /* sem storage: só não lembra a aba */
    }
  }

  function trocarEscopo(novo) {
    if (novo === escopo) return;
    // Primeiro o lado das chamadas da API, depois a tela: os painéis remontam já no lado novo.
    definirEscopo(novo);
    setClassificacoes(null);
    setBancos([]);
    setEscopo(novo);
  }

  // Algo mudou numa aba: atualiza sugestões, saldos e alertas (e o resumo, se voltar a ele).
  function alterado() {
    setVersao((v) => v + 1);
  }

  const alertasLado = alertas[escopo];
  const bolinhas = { pagar: estadoAlerta(alertasLado?.PAGAR), receber: estadoAlerta(alertasLado?.RECEBER) };
  const props = { classificacoes, bancos, onAlterado: alterado };
  const particular = escopo === "PARTICULAR";

  return (
    <ToastProvider>
      <div className="min-h-screen bg-linear-to-br from-gray-50 to-gray-100">
        <Navbar />
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <PageHeader title="Financeiro" subtitle={SUBTITULO[escopo]} icon="📒" />

          {/* Lado do financeiro: Bedin Máquinas × Particular */}
          <div role="tablist" aria-label="Lado do financeiro" className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-gray-200 sm:inline-grid sm:min-w-md">
            {Object.entries(ESCOPOS).map(([chave, info]) => {
              const ativo = escopo === chave;
              const cor = chave === "PARTICULAR" ? "bg-violet-600" : "bg-[#2457B1]";
              return (
                <button
                  key={chave}
                  type="button"
                  role="tab"
                  aria-selected={ativo}
                  onClick={() => trocarEscopo(chave)}
                  className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2.5 text-xs font-extrabold uppercase tracking-wide transition sm:gap-2 sm:px-4 sm:text-sm ${
                    ativo ? `${cor} text-white shadow` : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                  }`}
                >
                  <span aria-hidden="true">{info.icone}</span>
                  {info.label}
                  <Bolinha estado={estadoDoLado(alertas[chave])} />
                </button>
              );
            })}
          </div>

          <div
            className={`mb-6 flex flex-wrap gap-1 border-b ${particular ? "border-violet-200" : "border-gray-200"}`}
            aria-label={`Seções do financeiro ${ESCOPOS[escopo].label}`}
          >
            {ABAS.map(([chave, label]) => (
              <button
                key={chave}
                type="button"
                onClick={() => trocarAba(chave)}
                className={`-mb-px rounded-t-lg px-4 py-2.5 text-sm font-semibold transition ${
                  aba === chave
                    ? `border-b-2 bg-white ${particular ? "border-violet-600 text-violet-700" : "border-[#2457B1] text-[#2457B1]"}`
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {label}
                  <Bolinha estado={bolinhas[chave]} />
                </span>
              </button>
            ))}
          </div>

          {/* key = escopo: trocar de lado remonta tudo, sem sobrar dado do outro lado. */}
          <div key={escopo}>
            {aba === "resumo" && <ResumoPanel {...props} irPara={trocarAba} versao={versao} />}
            {aba === "pagar" && <ContasPanel key="PAGAR" tipo="PAGAR" {...props} />}
            {aba === "receber" && <ContasPanel key="RECEBER" tipo="RECEBER" {...props} />}
            {aba === "bancos" && <BancosPanel onAlterado={alterado} />}
            {aba === "fluxo" && <FluxoCaixaPanel {...props} />}
            {aba === "whatsapp" && <WhatsappPanel />}
          </div>
        </div>
        <Footer />
      </div>
    </ToastProvider>
  );
}
