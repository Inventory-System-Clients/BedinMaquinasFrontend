// Ajudantes das "Rotas do ano" (Movimentações → Rotas do ano).
// Datas são sempre "AAAA-MM-DD" (sem hora), iguais às do backend.

export const TIPOS_TAREFA = {
  ABASTECER: { rotulo: "Abastecer", icone: "🧸" },
  RETIRAR_DINHEIRO: { rotulo: "Retirar dinheiro", icone: "💰" },
  MANUTENCAO: { rotulo: "Manutenção", icone: "🔧" },
  OUTRO: { rotulo: "Outra tarefa", icone: "📝" },
};

// Cores por situação da rota (calendário, lista, matriz e alertas usam as mesmas).
export const STATUS_ROTA = {
  concluida: { rotulo: "Concluída", ponto: "bg-emerald-500", chip: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  atrasada: { rotulo: "Atrasada", ponto: "bg-red-500", chip: "bg-red-100 text-red-800 border-red-200" },
  hoje: { rotulo: "Para hoje", ponto: "bg-amber-500", chip: "bg-amber-100 text-amber-800 border-amber-200" },
  andamento: { rotulo: "Em andamento", ponto: "bg-sky-500", chip: "bg-sky-100 text-sky-800 border-sky-200" },
  planejada: { rotulo: "Planejada", ponto: "bg-indigo-500", chip: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  sem_tarefas: { rotulo: "Sem tarefas", ponto: "bg-slate-400", chip: "bg-slate-100 text-slate-700 border-slate-200" },
};

export const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
export const DIAS_SEMANA_CURTOS = ["D", "S", "T", "Q", "Q", "S", "S"];
const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

const meioDia = (texto) => new Date(`${texto}T12:00:00Z`);

export function somarDias(texto, dias) {
  const d = meioDia(texto);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function diasEntre(de, ate) {
  return Math.round((meioDia(ate) - meioDia(de)) / 86400000);
}

export const diaDaSemana = (texto) => meioDia(texto).getUTCDay();
export const nomeDiaSemana = (texto) => DIAS_SEMANA[diaDaSemana(texto)];
export const formatarData = (texto) => (texto ? texto.split("-").reverse().join("/") : "");
export const formatarDiaMes = (texto) => (texto ? `${texto.slice(8, 10)}/${texto.slice(5, 7)}` : "");
export const ordinal = (n) => `${n}ª`;

export function hojeSaoPaulo() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function diasDoMes(ano, mesIndice) {
  return new Date(Date.UTC(ano, mesIndice + 1, 0)).getUTCDate();
}

export function textoData(ano, mesIndice, dia) {
  return `${ano}-${String(mesIndice + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function formatarDataHora(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Ajusta uma data gerada: pula domingo (vai para segunda) e garante que fique
// depois da anterior. Devolve null se passar do fim do ano.
function ajustar(data, anterior, ano, pularDomingos) {
  let d = data;
  if (anterior && d <= anterior) d = somarDias(anterior, 1);
  if (pularDomingos && diaDaSemana(d) === 0) d = somarDias(d, 1);
  return d.startsWith(`${ano}-`) ? d : null;
}

// "A cada X dias": a partir da 1ª data, soma o intervalo até completar a quantidade
// ou acabar o ano. `couberam` < quantidade avisa que o intervalo não cabe no ano.
export function gerarPorIntervalo({ ano, primeira, intervalo, quantidade, pularDomingos }) {
  const datas = [];
  for (let i = 0; i < quantidade; i += 1) {
    const d = ajustar(somarDias(primeira, i * intervalo), datas[datas.length - 1], ano, pularDomingos);
    if (!d) break;
    datas.push(d);
  }
  return datas;
}

// "Distribuir no ano": espalha a quantidade por igual entre a 1ª e a última data.
export function gerarDistribuido({ ano, primeira, ultima, quantidade, pularDomingos }) {
  if (quantidade === 1) return [ajustar(primeira, null, ano, pularDomingos)].filter(Boolean);
  const total = diasEntre(primeira, ultima);
  const datas = [];
  for (let i = 0; i < quantidade; i += 1) {
    const d = ajustar(somarDias(primeira, Math.round((i * total) / (quantidade - 1))), datas[datas.length - 1], ano, pularDomingos);
    if (!d) break;
    datas.push(d);
  }
  return datas;
}

export function intervaloMedio(datas) {
  if (datas.length < 2) return null;
  return Math.round(diasEntre(datas[0], datas[datas.length - 1]) / (datas.length - 1));
}
