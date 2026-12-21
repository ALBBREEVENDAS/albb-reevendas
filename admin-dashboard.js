
/* =========================================
   ALBB REEVENDAS
   MÓDULO DO DASHBOARD ADMINISTRATIVO
========================================= */

(function () {
    "use strict";

    const formatKz = (value) => {
        return Number(value || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " Kz";
    };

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

            /* TOTAL DE PRODUTOS */

            const productsResult = await client
                .from("products")
                .select("id", { count: "exact", head: true });

            if (productsResult.error) {
                throw productsResult.error;
            }

            setValue(
                "statProducts",
                productsResult.count ?? 0
            );

            /* PRODUTOS ACTIVOS */

            const activeProductsResult = await client
                .from("products")
                .select("id", { count: "exact", head: true })
                .eq("active", true);

            if (activeProductsResult.error) {
                throw activeProductsResult.error;
            }

            setValue(
                "statActiveProducts",
                activeProductsResult.count ?? 0
            );

            /* TOTAL DE UTILIZADORES */

            const usersResult = await client
                .from("profiles")
                .select("id", { count: "exact", head: true });

            if (usersResult.error) {
                throw usersResult.error;
            }

            setValue(
                "statUsers",
                usersResult.count ?? 0
            );

            /* VENDAS CONCLUÍDAS */

            let totalSales = 0;
            let completedOrders = 0;
            let offset = 0;
            const pageSize = 1000;

            while (true) {
                const ordersResult = await client
                    .from("orders")
                    .select("total", { count: "exact" })
                    .eq("status", "completed")
                    .range(offset, offset + pageSize - 1);

                if (ordersResult.error) {
                    throw ordersResult.error;
                }

                const orders = ordersResult.data || [];

                completedOrders += orders.length;

                orders.forEach(order => {
                    totalSales += Number(order.total || 0);
                });

                if (orders.length < pageSize) {
                    break;
                }

                offset += pageSize;
            }

            setValue(
                "statSales",
                formatKz(totalSales)
            );

            /* DEPÓSITOS E LEVANTAMENTOS */

            setValue(
                "statDeposits",
                "Não configurado"
            );

            setValue(
                "statWithdrawals",
                "Não configurado"
            );

            console.log(
                "Dashboard actualizado:",
                {
                    produtos: productsResult.count,
                    produtosActivos: activeProductsResult.count,
                    utilizadores: usersResult.count,
                    vendasConcluidas: completedOrders,
                    valorVendas: totalSales
                }
            );

        } catch (error) {
            console.error(
                "Erro ao actualizar Dashboard:",
                error
            );

            setValue("statProducts", "Erro");
            setValue("statActiveProducts", "Erro");
            setValue("statUsers", "Erro");
            setValue("statSales", "Erro");
        }
    }

    /* DISPONIBILIZAR FUNÇÃO */

    window.updateALBBDashboard = updateDashboard;

})();
