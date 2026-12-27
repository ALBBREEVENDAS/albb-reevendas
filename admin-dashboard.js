
/* =========================================
   ALBB REEVENDAS
   DASHBOARD ADMINISTRATIVO
   VERSÃO 3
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

        if (error) throw error;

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

            if (error) throw error;

            const pedidos = data || [];

            for (const pedido of pedidos) {
                total += Number(pedido.total || 0);
            }

            if (pedidos.length < limite) break;

            inicio += limite;
        }

        return total;
    }

    async function executarIndicador(id, operacao, formatar = false) {
        try {
            const valor = await operacao();

            mostrar(
                id,
                formatar ? formatarAOA(valor) : valor
            );

            return {
                sucesso: true,
                valor
            };

        } catch (error) {
            console.error("Erro no indicador " + id + ":", error);

            mostrar(id, "Erro");

            return {
                sucesso: false,
                erro: error
            };
        }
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
                executarIndicador(
                    "statProducts",
                    () => contarTabela(supabase, "products")
                ),

                executarIndicador(
                    "statActiveProducts",
                    () => contarTabela(supabase, "products", [
                        {
                            coluna: "active",
                            valor: true
                        }
                    ])
                ),

                executarIndicador(
                    "statUsers",
                    () => contarTabela(supabase, "profiles")
                ),

                executarIndicador(
                    "statDeposits",
                    () => contarTabela(supabase, "deposit_requests", [
                        {
                            coluna: "status",
                            valor: "pending"
                        }
                    ])
                ),

                executarIndicador(
                    "statWithdrawals",
                    () => contarTabela(supabase, "withdrawal_requests", [
                        {
                            coluna: "status",
                            valor: "pending"
                        }
                    ])
                ),

                executarIndicador(
                    "statSales",
                    () => calcularTotalVendas(supabase),
                    true
                )
            ]);

            const falhas = resultados.filter(
                resultado => !resultado.sucesso
            );

            if (falhas.length > 0) {
                console.warn(
                    "Alguns indicadores do dashboard não foram carregados:",
                    falhas.length
                );
            } else {
                console.log(
                    "Dashboard ALBB REEVENDAS actualizado com sucesso."
                );
            }

            return falhas.length === 0;

        } catch (error) {
            console.error(
                "Erro geral ao actualizar dashboard:",
                error
            );

            [
                "statProducts",
                "statActiveProducts",
                "statUsers",
                "statDeposits",
                "statWithdrawals",
                "statSales"
            ].forEach(id => mostrar(id, "Erro"));

            return false;
        }
    }

    window.updateALBBDashboard = atualizarDashboard;

})();
