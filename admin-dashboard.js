/* ALBB REEVENDAS - DASHBOARD ADMINISTRATIVO
   Dados reais do Supabase
*/

(function () {
    "use strict";

    function formatAOA(value) {
        return Number(value || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }

    function setValue(id, value) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }
    }

    async function updateDashboard() {
        try {
            const client = await window.albbAdminReady;

            if (!client) {
                throw new Error("Administrador não autorizado.");
            }

            // TOTAL DE PRODUTOS
            const productsResult = await client
                .from("products")
                .select("id", {
                    count: "exact",
                    head: true
                });

            if (productsResult.error) {
                throw productsResult.error;
            }

            setValue("statProducts", productsResult.count ?? 0);

            // PRODUTOS ACTIVOS
            const activeProductsResult = await client
                .from("products")
                .select("id", {
                    count: "exact",
                    head: true
                })
                .eq("active", true);

            if (activeProductsResult.error) {
                throw activeProductsResult.error;
            }

            setValue(
                "statActiveProducts",
                activeProductsResult.count ?? 0
            );

            // TOTAL DE UTILIZADORES
            const usersResult = await client
                .from("profiles")
                .select("id", {
                    count: "exact",
                    head: true
                });

            if (usersResult.error) {
                throw usersResult.error;
            }

            setValue("statUsers", usersResult.count ?? 0);

            // TOTAL DE VENDAS CONCLUÍDAS
            let totalSales = 0;
            let offset = 0;
            const pageSize = 1000;

            while (true) {
                const ordersResult = await client
                    .from("orders")
                    .select("total")
                    .eq("status", "completed")
                    .range(offset, offset + pageSize - 1);

                if (ordersResult.error) {
                    throw ordersResult.error;
                }

                const orders = ordersResult.data || [];

                orders.forEach(function (order) {
                    totalSales += Number(order.total || 0);
                });

                if (orders.length < pageSize) {
                    break;
                }

                offset += pageSize;
            }

            setValue("statSales", formatAOA(totalSales));

            // Indicadores ainda não ligados às consultas definitivas.
            setValue("statDeposits", "Não configurado");
            setValue("statWithdrawals", "Não configurado");

            console.log("ALBB Dashboard actualizado:", {
                totalProducts: productsResult.count ?? 0,
                activeProducts: activeProductsResult.count ?? 0,
                totalUsers: usersResult.count ?? 0,
                totalSales: totalSales
            });

        } catch (error) {
            console.error(
                "Erro ao actualizar o dashboard ALBB:",
                error
            );

            setValue("statProducts", "Erro");
            setValue("statActiveProducts", "Erro");
            setValue("statUsers", "Erro");
            setValue("statSales", "Erro");
        }
    }

    // Disponibiliza a actualização para o admin.js
    window.updateALBBDashboard = updateDashboard;

})();
