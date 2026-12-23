
/* =========================================
   ALBB REEVENDAS
   DASHBOARD ADMINISTRATIVO
   VERSÃO 2
========================================= */

(function () {
    "use strict";

    function elemento(id) {
        return document.getElementById(id);
    }

    function mostrar(id, valor) {
        const campo = elemento(id);

        if (campo) {
            campo.textContent = valor;
        }
    }

    function formatarNumero(valor) {
        return Number(valor || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatarAOA(valor) {
        return formatarNumero(valor) + " AOA";
    }

    async function contarTabela(supabase, tabela, filtros = []) {
        let consulta = supabase
            .from(tabela)
            .select("id", {
                count: "exact",
                head: true
            });

        for (const filtro of filtros) {
            consulta = consulta.eq(filtro.coluna, filtro.valor);
        }

        const { count, error } = await consulta;

        if (error) {
            throw error;
        }

        return Number(count || 0);
    }

    async function calcularTotalVendas(supabase) {
        let total = 0;
        let inicio = 0;
        const limite = 1000;

        while (true) {
            const { data, error } = await supabase
                .from("orders")
                .select("total")
                .eq("status", "paid")
                .order("created_at", {
                    ascending: true
                })
                .range(inicio, inicio + limite - 1);

            if (error) {
                throw error;
            }

            const pedidos = data || [];

            for (const pedido of pedidos) {
                total += Number(pedido.total || 0);
            }

            if (pedidos.length < limite) {
                break;
            }

            inicio += limite;
        }

        return total;
    }

    async function atualizarDashboard() {
        try {
            if (window.albbAdminReady) {
                await window.albbAdminReady;
            }

            const supabase = window.albbSupabase;

            if (!supabase) {
                throw new Error(
                    "Ligação ao Supabase indisponível."
                );
            }

            const resultados = await Promise.all([
                contarTabela(supabase, "products"),

                contarTabela(supabase, "products", [
                    {
                        coluna: "active",
                        valor: true
                    }
                ]),

                contarTabela(supabase, "profiles"),

                contarTabela(supabase, "deposit_requests", [
                    {
                        coluna: "status",
                        valor: "pending"
                    }
                ]),

                contarTabela(supabase, "withdrawal_requests", [
                    {
                        coluna: "status",
                        valor: "pending"
                    }
                ]),

                calcularTotalVendas(supabase)
            ]);

            const [
                produtos,
                produtosActivos,
                utilizadores,
                depositosPendentes,
                levantamentosPendentes,
                totalVendas
            ] = resultados;

            mostrar("statProducts", produtos);
            mostrar("statActiveProducts", produtosActivos);
            mostrar("statUsers", utilizadores);
            mostrar("statDeposits", depositosPendentes);
            mostrar("statWithdrawals", levantamentosPendentes);
            mostrar("statSales", formatarAOA(totalVendas));

            console.log("Dashboard ALBB REEVENDAS actualizado.");

            return true;

        } catch (error) {
            console.error(
                "Erro ao actualizar dashboard:",
                error
            );

            mostrar("statDeposits", "Erro");
            mostrar("statWithdrawals", "Erro");
            mostrar("statSales", "Erro");

            return false;
        }
    }

    window.updateALBBDashboard = atualizarDashboard;

})();
