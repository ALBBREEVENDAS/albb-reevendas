
/* =====================================
   ALBB REEVENDAS
   AUTENTICAÇÃO ADMINISTRATIVA - V4
===================================== */

(function () {

    const form = document.getElementById("adminLoginForm");
    const emailInput = document.getElementById("adminEmail");
    const passwordInput = document.getElementById("adminPassword");
    const message = document.getElementById("adminLoginMessage");
    const button = document.getElementById("adminLoginButton");

    // Verificar se o formulário existe
    if (!form || !emailInput || !passwordInput || !message || !button) {
        console.error("ALBB: Elementos do formulário não encontrados.");
        return;
    }

    function showMessage(text, color) {
        message.textContent = text;
        message.style.color = color;
    }

    // Esta mensagem confirma que o ficheiro foi carregado
    showMessage(
        "Sistema de acesso carregado. Pode iniciar sessão.",
        "#16a34a"
    );

    form.addEventListener("submit", async function (event) {

        event.preventDefault();

        const email = emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;

        if (!email || !password) {
            showMessage("Preencha o e-mail e a senha.", "#dc2626");
            return;
        }

        if (email !== "henryboano@gmail.com") {
            showMessage("E-mail não autorizado.", "#dc2626");
            return;
        }

        if (!window.supabase || !window.supabase.createClient) {
            showMessage(
                "Erro: serviço Supabase não carregado. Verifique a internet.",
                "#dc2626"
            );
            return;
        }

        button.disabled = true;
        button.textContent = "A VERIFICAR...";

        showMessage("A validar as credenciais...", "#718096");

        try {

            const client = window.supabase.createClient(
                "https://vkjflnijfmwihpqtredc.supabase.co",
                "sb_publishable_uxQwLgdhjjMYMYdx_DDEZA_qLSdBYoc"
            );

            const { data, error } = await client.auth.signInWithPassword({
                email: email,
                password: password
            });

            if (error) throw error;

            const { data: admin, error: adminError } = await client
                .from("admin_users")
                .select("user_id")
                .eq("user_id", data.user.id)
                .eq("active", true)
                .maybeSingle();

            if (adminError) throw adminError;

            if (!admin) {
                await client.auth.signOut();
                throw new Error("Conta sem autorização administrativa.");
            }

            showMessage(
                "Acesso autorizado! A abrir o painel...",
                "#16a34a"
            );

            window.location.replace("./admin.html");

        } catch (error) {

            console.error("Erro no acesso:", error);

            let msg = error.message || "Erro desconhecido.";

            if (error.message === "Invalid login credentials") {
                msg = "E-mail ou senha incorrectos.";
            }

            if (error.message === "Email not confirmed") {
                msg = "O e-mail ainda não foi confirmado.";
            }

            showMessage("Não foi possível entrar: " + msg, "#dc2626");

            button.disabled = false;
            button.textContent = "ENTRAR NO PAINEL";

        }

    });

    console.log("ALBB: admin-auth.js carregado correctamente.");

})();
