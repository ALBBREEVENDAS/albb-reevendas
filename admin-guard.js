
/* =====================================
   ALBB REEVENDAS
   PROTECCAO DO PAINEL ADMINISTRATIVO
===================================== */

(async function () {

    const SUPABASE_URL =
        "https://vkjflnijfmwihpqtredc.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_uxQwLgdhjjMYMYdx_DDEZA_qLSdBYoc";

    const LOGIN_PAGE = "./admin-login.html";

    try {

        const client = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_KEY
        );

        // Verificar sessão
        const { data: sessionData, error: sessionError } =
            await client.auth.getSession();

        if (sessionError) throw sessionError;

        const session = sessionData.session;

        if (!session) {
            window.location.replace(LOGIN_PAGE);
            return;
        }

        // Verificar autorização administrativa
        const { data: admin, error: adminError } =
            await client
                .from("admin_users")
                .select("user_id")
                .eq("user_id", session.user.id)
                .eq("active", true)
                .maybeSingle();

        if (adminError) throw adminError;

        if (!admin) {
            await client.auth.signOut();
            window.location.replace(LOGIN_PAGE);
            return;
        }

        // Acesso autorizado
        document.body.style.visibility = "visible";

        // Guardar cliente para utilização posterior
        window.albbSupabase = client;

        console.log("ALBB REEVENDAS: administrador autorizado.");

    } catch (error) {

        console.error("Erro na protecção administrativa:", error);

        window.location.replace(LOGIN_PAGE);

    }

})();
