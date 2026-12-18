import { useState } from "react";
import { Link } from "react-router-dom";
import Swal from "sweetalert2";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";

// Leitores (POS) da conta Machine Pay da empresa e se já estão ligados a uma
// máquina do sistema. Os que faltam viram máquinas com um clique (todos ou um a um),
// já com POS ID e conta preenchidos; a leitura automática do monitor também cadastra.
export function LeitoresContaMachinePay({ onCadastradas }) {
  const { usuario } = useAuth();
  const isAdmin = usuario?.role === "ADMIN";
  const [cadastrando, setCadastrando] = useState(null); // "todos" | posId
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = async () => {
    setCarregando(true);
    setErro("");
    try {
      const { data } = await api.get("/machine-pay/conta/leitores");
      setDados(data);
    } catch (error) {
      setErro(error.response?.data?.error || "Erro ao consultar a conta na Machine Pay");
    } finally {
      setCarregando(false);
    }
  };

  const alternar = () => {
    const abrir = !aberto;
    setAberto(abrir);
    if (abrir && !dados) carregar();
  };

  const cadastrar = async (posIds) => {
    setCadastrando(posIds ? posIds[0] : "todos");
    setErro("");
    try {
      const { data } = await api.post("/machine-pay/conta/leitores/importar", posIds ? { posIds } : {});
      await carregar();
      onCadastradas?.();
      Swal.fire({
        icon: data.criadas?.length ? "success" : "info",
        title: data.criadas?.length ? "Máquinas cadastradas" : "Nada novo",
        text: data.mensagem,
        confirmButtonColor: "#2457B1",
      });
    } catch (error) {
      setErro(error.response?.data?.error || "Erro ao cadastrar os leitores como máquinas");
    } finally {
      setCadastrando(null);
    }
  };

  const leitores = (dados?.leitores || []).filter((l) => !l.caixaLivre);
  const semCadastro = leitores.filter((l) => !l.maquina);

  return (
    <div className="card mb-6 border-2 border-accent-yellow">
      <button
        type="button"
        onClick={alternar}
        className="w-full flex flex-wrap items-center justify-between gap-2 text-left"
      >
        <div>
          <p className="text-lg font-bold text-gray-900">
            📡 Leitores da conta {dados?.conta?.nome || dados?.nomeConfigurado || "Machine Pay"}
          </p>
          <p className="text-sm text-gray-600">
            Confira se todos os leitores da conta estão ligados a uma máquina do sistema.
          </p>
        </div>
        <span className="text-primary font-semibold">{aberto ? "▲ Fechar" : "▼ Abrir"}</span>
      </button>

      {aberto && (
        <div className="mt-4">
          {carregando && <p className="text-sm text-gray-500">Consultando o painel Machine Pay...</p>}
          {erro && <p className="text-sm text-red-700 font-semibold">{erro}</p>}

          {dados && !carregando && (
            <>
              <p className="text-sm mb-3">
                <strong>{leitores.length}</strong> leitores na conta ·{" "}
                <strong className={semCadastro.length ? "text-red-700" : "text-green-700"}>
                  {semCadastro.length} sem máquina cadastrada
                </strong>
                <button type="button" onClick={carregar} className="ml-3 text-primary font-semibold">
                  🔄 Atualizar
                </button>
              </p>
              {isAdmin && semCadastro.length > 0 && (
                <div className="mb-3 flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Cadastre os leitores sem máquina para a aba mostrar loja, código e histórico. Eles entram em <b>Máquinas</b> com o POS ID já
                    preenchido.
                  </span>
                  <button
                    type="button"
                    onClick={() => cadastrar(null)}
                    disabled={Boolean(cadastrando)}
                    className="shrink-0 rounded-lg bg-[#2457B1] px-4 py-2 font-bold text-white hover:bg-[#1d4794] disabled:opacity-60"
                  >
                    {cadastrando === "todos" ? "Cadastrando..." : `➕ Cadastrar os ${semCadastro.length} como máquinas`}
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="table-modern">
                  <thead>
                    <tr>
                      <th>Ponto</th>
                      <th>POS</th>
                      <th>Status</th>
                      <th>Máquina no sistema</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leitores.map((leitor) => (
                      <tr key={leitor.posId}>
                        <td>{leitor.nomePonto || "—"}</td>
                        <td className="font-mono">{leitor.posId}</td>
                        <td>{leitor.online ? "🟢 Online" : "🔴 Offline"}</td>
                        <td>
                          {leitor.maquina ? (
                            <Link to={`/maquinas/${leitor.maquina.id}`} className="text-primary font-semibold">
                              {leitor.maquina.nome || leitor.maquina.codigo}
                            </Link>
                          ) : isAdmin ? (
                            <button
                              type="button"
                              onClick={() => cadastrar([leitor.posId])}
                              disabled={Boolean(cadastrando)}
                              className="px-3 py-1 rounded-full text-xs font-bold bg-accent-yellow text-primary-dark disabled:opacity-60"
                            >
                              {cadastrando === leitor.posId ? "Cadastrando..." : "➕ Cadastrar máquina"}
                            </button>
                          ) : (
                            <span className="text-xs text-gray-500">sem máquina no sistema</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
