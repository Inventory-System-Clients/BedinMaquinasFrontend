import { Link, useLocation } from "react-router-dom";

// Abas da tela de Movimentações: máquinas (registro do dia a dia) e o plano anual de rotas.
const ABAS = [
  { to: "/movimentacoes", rotulo: "Máquinas", icone: "🎰", ativa: (p) => p === "/movimentacoes" },
  { to: "/movimentacoes/rotas", rotulo: "Rotas do ano", icone: "📅", ativa: (p) => p.startsWith("/movimentacoes/rotas") },
];

export function AbasMovimentacoes() {
  const { pathname } = useLocation();
  return (
    <nav className="mb-6 flex gap-1 rounded-2xl border border-gray-200 bg-white/80 p-1 shadow-sm" aria-label="Seções de Movimentações">
      {ABAS.map((aba) => {
        const ativa = aba.ativa(pathname);
        return (
          <Link
            key={aba.to}
            to={aba.to}
            aria-current={ativa ? "page" : undefined}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
              ativa ? "bg-[#2457B1] text-white shadow" : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <span aria-hidden="true">{aba.icone}</span>
            {aba.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
