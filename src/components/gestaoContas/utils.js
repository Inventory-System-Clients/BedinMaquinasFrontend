import api from "../../services/api";

// Utilitários da Gestão de Contas (Financeiro → Gestão de Contas).

export const brl = (value) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Hoje no horário de Brasília, "YYYY-MM-DD". */
export function hoje() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function primeiroDiaDoMes() {
  return `${hoje().slice(0, 7)}-01`;
}

/** "2026-11-16" -> "16/11/2026" (sem passar por Date, que erraria o dia pelo fuso). */
export function dataBR(dia) {
  if (!dia) return "—";
  const [a, m, d] = String(dia).slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export function somarMeses(dia, meses) {
  const [ano, mes, d] = dia.split("-").map(Number);
  const alvo = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

export function somarDias(dia, dias) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Divide o valor em N parcelas exatas em centavos (diferença na última). */
export function gerarParcelas(valor, quantidade, primeiroVencimento, intervaloDias = 0) {
  const total = Math.max(1, Math.min(120, Math.floor(quantidade) || 1));
  const centavos = Math.round(Number(valor) * 100);
  const base = Math.floor(centavos / total);
  return Array.from({ length: total }, (_, i) => ({
    vencimento: intervaloDias > 0 ? somarDias(primeiroVencimento, i * intervaloDias) : somarMeses(primeiroVencimento, i),
    valor: (i === total - 1 ? centavos - base * (total - 1) : base) / 100,
  }));
}

export function mesCurto(chave) {
  const [ano, mes] = chave.split("-").map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "");
}

export function erroApi(err, fallback) {
  return err?.response?.data?.error || fallback;
}

export const TEXTOS = {
  PAGAR: {
    titulo: "Contas a pagar",
    pessoa: "Fornecedor / beneficiário",
    quitar: "Pagar",
    quitada: "Paga",
    quitadas: "Pagas",
    dataQuitacao: "Data do pagamento",
    valorQuitado: "Valor pago",
    quitadoEm: "Pago em",
    aberto: "Em aberto a pagar",
    totalQuitado: "Total já pago",
    nova: "Nova conta a pagar",
    verbo: "pagas",
  },
  RECEBER: {
    titulo: "Contas a receber",
    pessoa: "Cliente / pagador",
    quitar: "Receber",
    quitada: "Recebida",
    quitadas: "Recebidas",
    dataQuitacao: "Data do recebimento",
    valorQuitado: "Valor recebido",
    quitadoEm: "Recebido em",
    aberto: "Em aberto a receber",
    totalQuitado: "Total já recebido",
    nova: "Nova conta a receber",
    verbo: "recebidas",
  },
};

export const SITUACAO = {
  PENDENTE: { label: "Pendente", classe: "bg-amber-50 text-amber-800 border-amber-200" },
  VENCIDA: { label: "Vencida", classe: "bg-red-100 text-red-700 border-red-300 animate-pulse" },
  QUITADA: { label: "Quitada", classe: "bg-green-100 text-green-700 border-green-200" },
  CANCELADA: { label: "Cancelada", classe: "bg-gray-100 text-gray-500 border-gray-200" },
};

// ------------------------------------------------------------------ Lado do Financeiro

/**
 * O Financeiro tem dois lados que não se misturam: EMPRESA (aba "Bedin Máquinas") e
 * PARTICULAR. Toda chamada do `gc` leva o lado atual em ?escopo=; a página troca o lado com
 * definirEscopo() ANTES de remontar os painéis, então cada painel já nasce no lado certo.
 */
export const ESCOPOS = {
  EMPRESA: { label: "Bedin Máquinas", icone: "🏢", arquivo: "bedin" },
  PARTICULAR: { label: "Particular", icone: "🏠", arquivo: "particular" },
};
const CHAVE_ESCOPO = "gestaoContas.escopo";

function escopoSalvo() {
  try {
    const salvo = sessionStorage.getItem(CHAVE_ESCOPO);
    return ESCOPOS[salvo] ? salvo : "EMPRESA";
  } catch {
    return "EMPRESA";
  }
}

let escopoAtual = escopoSalvo();

export const escopoFinanceiro = () => escopoAtual;

export function definirEscopo(escopo) {
  escopoAtual = ESCOPOS[escopo] ? escopo : "EMPRESA";
  try {
    sessionStorage.setItem(CHAVE_ESCOPO, escopoAtual);
  } catch {
    /* sem storage: só não lembra o lado */
  }
}

// ------------------------------------------------------------------ API

const base = "/gestao-contas";
const cfg = (params) => ({ params: { ...params, escopo: escopoAtual } });
export const gc = {
  resumo: (params) => api.get(`${base}/resumo`, cfg(params)).then((r) => r.data.resumo),
  fluxo: (params) => api.get(`${base}/fluxo-caixa`, cfg(params)).then((r) => r.data.fluxo),
  classificacoes: () => api.get(`${base}/classificacoes`, cfg()).then((r) => r.data),
  contas: (params) => api.get(`${base}/contas`, cfg(params)).then((r) => r.data),
  resumoContas: (params) => api.get(`${base}/contas/resumo`, cfg(params)).then((r) => r.data.resumo),
  // `escopo` opcional: a página pede os alertas dos dois lados para pôr a bolinha em cada aba.
  alertas: (escopo) => api.get(`${base}/contas/alertas`, { params: { escopo: escopo ?? escopoAtual } }).then((r) => r.data.alertas),
  criarContas: (body) => api.post(`${base}/contas`, body, cfg()).then((r) => r.data.contas),
  atualizarConta: (id, body) => api.put(`${base}/contas/${id}`, body, cfg()).then((r) => r.data.conta),
  quitar: (id, body) => api.post(`${base}/contas/${id}/quitar`, body, cfg()).then((r) => r.data.conta),
  quitarLote: (body) => api.post(`${base}/contas/quitar-lote`, body, cfg()).then((r) => r.data.quitadas),
  reabrir: (id) => api.post(`${base}/contas/${id}/reabrir`, undefined, cfg()).then((r) => r.data.conta),
  cancelar: (id) => api.post(`${base}/contas/${id}/cancelar`, undefined, cfg()).then((r) => r.data.conta),
  excluir: (id, parcelasFuturas) => api.delete(`${base}/contas/${id}`, cfg(parcelasFuturas ? { parcelasFuturas: 1 } : {})).then((r) => r.data),
  bancos: (arquivadas) => api.get(`${base}/bancos`, cfg(arquivadas ? { arquivadas: 1 } : {})).then((r) => r.data),
  criarBanco: (body) => api.post(`${base}/bancos`, body, cfg()).then((r) => r.data.conta),
  atualizarBanco: (id, body) => api.put(`${base}/bancos/${id}`, body, cfg()).then((r) => r.data.conta),
  arquivarBanco: (id) => api.delete(`${base}/bancos/${id}`, cfg()).then((r) => r.data.conta),
  lancamentos: (params) => api.get(`${base}/lancamentos`, cfg(params)).then((r) => r.data.lancamentos),
  criarLancamento: (body) => api.post(`${base}/lancamentos`, body, cfg()).then((r) => r.data.lancamento),
  atualizarLancamento: (id, body) => api.put(`${base}/lancamentos/${id}`, body, cfg()).then((r) => r.data.lancamento),
  excluirLancamento: (id) => api.delete(`${base}/lancamentos/${id}`, cfg()),
  // WhatsApp (avisos de vencimento)
  whatsapp: () => api.get(`${base}/whatsapp`, cfg()).then((r) => r.data),
  whatsappPrevia: () => api.get(`${base}/whatsapp/previa`, cfg()).then((r) => r.data.previa),
  whatsappConfig: (body) => api.put(`${base}/whatsapp/config`, body, cfg()).then((r) => r.data.config),
  whatsappConectar: () => api.post(`${base}/whatsapp/conectar`, undefined, cfg()).then((r) => r.data),
  whatsappDesconectar: () => api.post(`${base}/whatsapp/desconectar`, undefined, cfg()).then((r) => r.data.conexao),
  whatsappTeste: (telefone) => api.post(`${base}/whatsapp/teste`, { telefone }, cfg()).then((r) => r.data),
  whatsappEnviarAgora: () => api.post(`${base}/whatsapp/enviar-agora`, undefined, cfg()).then((r) => r.data.resultado),
  criarDestinatario: (body) => api.post(`${base}/whatsapp/destinatarios`, body, cfg()).then((r) => r.data.destinatario),
  atualizarDestinatario: (id, body) => api.put(`${base}/whatsapp/destinatarios/${id}`, body, cfg()).then((r) => r.data.destinatario),
  excluirDestinatario: (id) => api.delete(`${base}/whatsapp/destinatarios/${id}`, cfg()),
};

/** "5511987654321" → "(11) 98765-4321" */
export function telefoneBR(numero) {
  const d = String(numero || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return numero || "";
}

// ------------------------------------------------------------------ Exportação

/** Planilha CSV (abre no Excel): separador ";" e BOM pra acentuação. */
export function exportarCsv(nomeArquivo, colunas, linhas) {
  const celula = (v) => {
    if (v === null || v === undefined) return "";
    const t = typeof v === "number" ? v.toFixed(2).replace(".", ",") : String(v);
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  nomeArquivo = `${nomeArquivo}-${ESCOPOS[escopoAtual].arquivo}`;
  const csv = [colunas.map((c) => c.titulo).join(";"), ...linhas.map((l) => colunas.map((c) => celula(c.valor(l))).join(";"))].join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nomeArquivo}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Abre uma janela de impressão (Salvar como PDF) com o relatório. */
export function abrirRelatorio(titulo, corpo) {
  const janela = window.open("", "_blank");
  if (!janela) {
    alert("Permita pop-ups para gerar o PDF.");
    return;
  }
  janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(`${titulo} · ${ESCOPOS[escopoAtual].label}`)}</title>
<style>
  .lado{display:inline-block;font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:.06em;color:#2457B1;margin-bottom:6px}
  body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;font-size:12px}
  h1{font-size:20px;margin:0 0 4px} h2{font-size:14px;margin:20px 0 6px;border-bottom:1px solid #ddd;padding-bottom:4px}
  .muted{color:#666;margin-bottom:12px}
  .summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}
  .box{border:1px solid #ddd;border-radius:6px;padding:8px}
  table{width:100%;border-collapse:collapse;margin-bottom:10px} th,td{border:1px solid #ddd;padding:4px 6px;text-align:left} th{background:#f3f4f6}
  td.num,th.num{text-align:right} .total{font-weight:bold;font-size:14px;margin-top:12px;text-align:right}
  @media print{button{display:none}}
</style></head><body><div class="lado">Financeiro · ${escapeHtml(ESCOPOS[escopoAtual].label)}</div>${corpo}<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`);
  janela.document.close();
}
