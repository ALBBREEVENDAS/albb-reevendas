
/* =====================================
   ALBB REEVENDAS
   PROTECCAO DO PAINEL ADMINISTRATIVO
   VERSAO CORRIGIDA
===================================== */

window.albbAdminReady = (async function () {

    const SUPABASE_URL =
        "https://vkjflnijfmwihpqtredc.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_uxQwLgdhjjMYMYdx_DDEZA_qLSdBYoc";

    const LOGIN_PAGE = "./admin-login.html";

    try {

        // Confirmar se a biblioteca Supabase existe
        if (!window.supabase) {
            throw new Error("Biblioteca Supabase não carregada.");
        }

        // Criar cliente Supabase
        const client = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_KEY
        );

        // Verificar sessão
        const {
            data: sessionData,
            error: sessionError
        } = await client.auth.getSession();

        if (sessionError) throw sessionError;

        const session = sessionData.session;

        if (!session) {
            window.location.replace(LOGIN_PAGE);
            return null;
        }

        // Verificar autorização administrativa
        const {
            data: admin,
            error: adminError
        } = await client
            .from("admin_users")
            .select("user_id")
            .eq("user_id", session.user.id)
            .eq("active", true)
            .maybeSingle();

        if (adminError) throw adminError;

        if (!admin) {
            await client.auth.signOut();
            window.location.replace(LOGIN_PAGE);
            return null;
        }

        // Disponibilizar cliente globalmente
        window.albbSupabase = client;

        // Acesso autorizado
        document.body.style.visibility = "visible";

        console.log(
            "ALBB REEVENDAS: administrador autorizado."
        );

        return client;

    } catch (error) {

        console.error(
            "Erro na protecção administrativa:",
            error
        );

        window.location.replace(LOGIN_PAGE);

        return null;
    }

})();
