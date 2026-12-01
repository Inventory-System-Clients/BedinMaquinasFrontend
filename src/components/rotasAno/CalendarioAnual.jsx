import { DIAS_SEMANA_CURTOS, MESES, diasDoMes, formatarData, nomeDiaSemana, ordinal, textoData } from "../../utils/rotasAno";

// Calendário do ano inteiro (12 meses de uma vez).
//  - dias:   { "AAAA-MM-DD": { numero, cor, titulo, tracejado } } → dia de rota (1ª, 2ª...)
//  - pontos: { "AAAA-MM-DD": ["bg-..."] } → tarefas com data combinada nesse dia
//  - onDia(data): clique num dia (só fica clicável se `clicavel(data)` for true)
export function CalendarioAnual({ ano, hoje, dias = {}, pontos = {}, onDia, clicavel = () => false }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {MESES.map((nomeMes, mes) => {
        const primeiroDiaSemana = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
        const total = diasDoMes(ano, mes);
        const rotasNoMes = Object.keys(dias).filter((d) => d.slice(5, 7) === String(mes + 1).padStart(2, "0")).length;
        return (
          <section key={mes} className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm" aria-label={`${nomeMes} de ${ano}`}>
            <header className="mb-2 flex items-center justify-between px-1">
              <h3 className="text-sm font-bold uppercase tracking-wide text-gray-800">{nomeMes}</h3>
              {rotasNoMes > 0 && (
                <span className="rounded-full bg-[#2457B1]/10 px-2 py-0.5 text-[11px] font-bold text-[#2457B1]">
                  {rotasNoMes} rota{rotasNoMes > 1 ? "s" : ""}
                </span>
              )}
            </header>
            <div className="grid grid-cols-7 gap-1 text-center">
              {DIAS_SEMANA_CURTOS.map((d, i) => (
                <div key={i} className={`pb-1 text-[10px] font-bold ${i === 0 ? "text-red-400" : "text-gray-400"}`}>
                  {d}
                </div>
              ))}
              {Array.from({ length: primeiroDiaSemana }, (_, i) => (
                <div key={`v${i}`} />
              ))}
              {Array.from({ length: total }, (_, i) => {
                const data = textoData(ano, mes, i + 1);
                const rota = dias[data];
                const pontosDia = pontos[data] || [];
                const podeClicar = clicavel(data);
                const ehHoje = data === hoje;
                const domingo = (primeiroDiaSemana + i) % 7 === 0;
                const titulo = rota
                  ? `${ordinal(rota.numero)} rota — ${nomeDiaSemana(data)}, ${formatarData(data)}${rota.titulo ? ` · ${rota.titulo}` : ""}`
                  : `${nomeDiaSemana(data)}, ${formatarData(data)}${pontosDia.length ? " · tarefa combinada para este dia" : ""}`;
                return (
                  <button
                    key={data}
                    type="button"
                    title={titulo}
                    aria-label={titulo}
                    disabled={!podeClicar}
                    onClick={() => onDia?.(data)}
                    className={[
                      "relative flex aspect-square items-center justify-center rounded-lg text-xs transition",
                      rota
                        ? `${rota.cor} font-bold text-white shadow-sm ${rota.tracejado ? "outline-2 outline-offset-1 outline-dashed outline-[#2457B1]" : ""}`
                        : domingo
                          ? "text-red-400"
                          : "text-gray-700",
                      podeClicar ? (rota ? "cursor-pointer hover:brightness-110" : "cursor-pointer hover:bg-[#2457B1]/10") : "cursor-default",
                      ehHoje ? "ring-2 ring-[#ED3136] ring-offset-1" : "",
                    ].join(" ")}
                  >
                    {i + 1}
                    {rota && (
                      <span className="pointer-events-none absolute -right-1 -top-1.5 rounded-full border border-white bg-gray-900 px-1 text-[9px] font-extrabold leading-3.5 text-white">
                        {ordinal(rota.numero)}
                      </span>
                    )}
                    {pontosDia.length > 0 && (
                      <span className="pointer-events-none absolute bottom-0.5 left-1/2 flex -translate-x-1/2 gap-0.5">
                        {pontosDia.slice(0, 3).map((cor, j) => (
                          <span key={j} className={`h-1.5 w-1.5 rounded-full ${rota ? "bg-white" : cor}`} />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
