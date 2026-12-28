
document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const $ = id => document.getElementById(id);

    try {
        if (!window.albbAdminReady) {
            throw new Error("Ligação administrativa não iniciada.");
        }

        await window.albbAdminReady;

        const supabase = window.albbSupabase;

        if (!supabase) {
            throw new Error("Cliente Supabase indisponível.");
        }

        let products = [];
        let users = [];
        let editingProductId = null;
        let selectedImageFile = null;
        let previewObjectUrl = null;

        const productForm = $("productForm");
        const productType = $("productType");
        const productMargin = $("productMargin");
        const marginField = $("marginField");
        const marginInformation = $("marginInformation");
        const productImage = $("productImage");
        const imagePreview = $("imagePreview");
        const adminProducts = $("adminProducts");
        const searchProducts = $("searchProducts");
        const saveBtn = $("saveBtn");
        const cancelEdit = $("cancelEdit");
        const formMessage = $("formMessage");

        // ==========================================
        // 1. FUNÇÕES AUXILIARES
        // ==========================================

        function escapeHTML(value) {
            return String(value ?? "").replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[char]);
        }

        function formatAOA(value) {
            return Number(value || 0).toLocaleString("pt-AO", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }) + " AOA";
        }

        function formatDate(value) {
            if (!value) return "—";

            const date = new Date(value);

            if (Number.isNaN(date.getTime())) {
                return "—";
            }

            return date.toLocaleString("pt-AO");
        }

        function showMessage(message, type = "success") {
            if (formMessage) {
                formMessage.textContent = message;
                formMessage.className = "form-message " + type;
                formMessage.style.display = "block";
            }

            const toast = $("adminToast");

            if (toast) {
                toast.textContent = message;
                toast.className = "admin-toast " + type;
                toast.style.display = "block";

                clearTimeout(toast._hideTimer);

                toast._hideTimer = setTimeout(() => {
                    toast.style.display = "none";
                }, 4000);
            }
        }

        function clearMessage() {
            if (formMessage) {
                formMessage.textContent = "";
                formMessage.style.display = "none";
            }
        }

        function setButtonLoading(
            button,
            loading,
            loadingText,
            normalText
        ) {
            if (!button) return;

            button.disabled = loading;
            button.textContent = loading ? loadingText : normalText;
        }

        function createIdempotencyKey(prefix = "admin") {
            const randomPart = crypto.randomUUID
                ? crypto.randomUUID()
                : Date.now() + "-" + Math.random().toString(36).slice(2);

            return prefix + "-" + randomPart;
        }

        // ==========================================
        // 2. MARGENS DOS PRODUTOS
        // ==========================================

        function updateMarginField() {
            if (!productType || !marginField) return;

            const exclusive = productType.value === "exclusive";

            marginField.style.display = exclusive ? "block" : "none";

            if (productMargin) {
                productMargin.required = exclusive;
                productMargin.disabled = !exclusive;
            }

            if (marginInformation) {
                marginInformation.textContent = exclusive
                    ? "A margem é calculada sobre o preço do produto. Exemplo: 15% de 100.000 AOA corresponde a 15.000 AOA."
                    : "Os produtos do catálogo continuam a utilizar a comissão de revenda de 0,50%.";
            }
        }

        function showExclusiveLinkPanel(show) {
            const panel = $("exclusiveLinkPanel");

            if (panel) {
                panel.style.display = show ? "block" : "none";
            }
        }

        // ==========================================
        // 3. GESTÃO DE IMAGENS
        // ==========================================

        function clearImagePreview() {
            if (previewObjectUrl) {
                URL.revokeObjectURL(previewObjectUrl);
                previewObjectUrl = null;
            }

            if (imagePreview) {
                imagePreview.innerHTML = "";
                imagePreview.style.display = "none";
            }
        }

        async function uploadProductImage(file) {
            if (!file) return null;

            const extension = file.name.includes(".")
                ? file.name.split(".").pop().toLowerCase()
                : "jpg";

            const fileName = crypto.randomUUID() + "." + extension;
            const filePath = "products/" + fileName;

            const { error } = await supabase.storage
                .from("products")
                .upload(filePath, file, {
                    cacheControl: "3600",
                    upsert: false
                });

            if (error) throw error;

            const { data } = supabase.storage
                .from("products")
                .getPublicUrl(filePath);

            if (!data?.publicUrl) {
                throw new Error(
                    "Não foi possível obter o endereço da imagem."
                );
            }

            return data.publicUrl;
        }

        // ==========================================
        // 4. CARREGAR PRODUTOS
        // ==========================================

        async function loadProducts() {
            if (!adminProducts) return;

            adminProducts.innerHTML = "<p>A carregar produtos...</p>";

            const { data, error } = await supabase
                .from("products")
                .select("*")
                .order("created_at", { ascending: false });

            if (error) {
                console.error("Erro ao carregar produtos:", error);

                adminProducts.innerHTML =
                    "<p class='error-message'>Não foi possível carregar os produtos.</p>";

                return;
            }

            products = data || [];

            renderProducts();
        }

        // ==========================================
        // 5. MOSTRAR E PESQUISAR PRODUTOS
        // ==========================================

        function renderProducts() {
            if (!adminProducts) return;

            const search = (searchProducts?.value || "")
                .toLowerCase()
                .trim();

            const filtered = products.filter(product => {
                return (
                    String(product.name || "").toLowerCase().includes(search) ||
                    String(product.category || "").toLowerCase().includes(search)
                );
            });

            if (!filtered.length) {
                adminProducts.innerHTML =
                    "<p class='empty-message'>Nenhum produto encontrado.</p>";

                return;
            }

            adminProducts.innerHTML = filtered.map(product => {
                const exclusive = product.product_type === "exclusive";
                const margin = Number(product.margin_rate || 0);
                const gain = Number(product.price || 0) * margin / 100;

                const image = product.image_url
                    ? `<img src="${escapeHTML(product.image_url)}"
                        alt="${escapeHTML(product.name)}">`
                    : `<div class="product-placeholder">Sem imagem</div>`;

                return `
                    <article class="admin-product-card">

                        ${image}

                        <div class="product-info">

                            <h3>${escapeHTML(product.name)}</h3>

                            <p class="product-price">
                                ${formatAOA(product.price)}
                            </p>

                            <p>
                                ${escapeHTML(product.category || "Geral")}
                            </p>

                            <p>
                                Tipo:
                                <strong>
                                    ${exclusive ? "Produto exclusivo" : "Catálogo"}
                                </strong>
                            </p>

                            ${exclusive ? `
                                <p>
                                    Margem:
                                    <strong>${margin.toFixed(2)}%</strong>
                                </p>

                                <p>
                                    Ganho estimado:
                                    <strong>${formatAOA(gain)}</strong>
                                </p>
                            ` : `
                                <p>
                                    Comissão de revenda:
                                    <strong>0,50%</strong>
                                </p>
                            `}

                            <span class="status ${
                                product.active ? "active" : "inactive"
                            }">
                                ${product.active ? "Activo" : "Inactivo"}
                            </span>

                            <div class="product-actions">

                                <button
                                    type="button"
                                    data-action="edit"
                                    data-id="${product.id}">
                                    Editar
                                </button>

                                <button
                                    type="button"
                                    data-action="toggle"
                                    data-id="${product.id}">
                                    ${product.active ? "Desactivar" : "Activar"}
                                </button>

                                <button
                                    type="button"
                                    class="delete-product-btn"
                                    data-action="delete"
                                    data-id="${product.id}">
                                    Eliminar
                                </button>

                            </div>

                        </div>

                    </article>
                `;
            }).join("");
        }

        // ==========================================
        // 6. REINICIAR FORMULÁRIO DE PRODUTOS
        // ==========================================

        function resetProductForm() {
            productForm?.reset();

            editingProductId = null;
            selectedImageFile = null;

            if ($("productId")) {
                $("productId").value = "";
            }

            if ($("productImageUrl")) {
                $("productImageUrl").value = "";
            }

            if (productMargin) {
                productMargin.value = "";
            }

            if (productImage) {
                productImage.value = "";
            }

            clearImagePreview();

            if (cancelEdit) {
                cancelEdit.style.display = "none";
            }

            if (saveBtn) {
                saveBtn.textContent = "Adicionar produto";
                saveBtn.disabled = false;
            }

            if ($("exclusiveLinkResult")) {
                $("exclusiveLinkResult").style.display = "none";
            }

            if ($("exclusiveLinkUrl")) {
                $("exclusiveLinkUrl").value = "";
            }

            if ($("exclusiveLinkMessage")) {
                $("exclusiveLinkMessage").textContent = "";
            }

            showExclusiveLinkPanel(false);

            clearMessage();
            updateMarginField();
        }

        // ==========================================
        // 7. GUARDAR PRODUTO
        // ==========================================

        async function saveProduct(event) {
            event.preventDefault();
            clearMessage();

            const name = $("productName")?.value.trim();
            const price = Number($("productPrice")?.value);

            const description =
                $("productDescription")?.value.trim() || "";

            const category =
                $("productCategory")?.value.trim() || "Geral";

            const active =
                $("productActive")?.checked ?? true;

            const type = productType?.value || "catalog";

            const margin = type === "exclusive"
                ? Number(productMargin?.value)
                : 0;

            if (!name || !Number.isFinite(price) || price <= 0) {
                showMessage(
                    "Preencha correctamente o nome e o preço.",
                    "error"
                );

                return;
            }

            if (
                type === "exclusive" &&
                (!Number.isFinite(margin) || margin <= 0 || margin > 100)
            ) {
                showMessage(
                    "Defina uma margem superior a 0% e até 100%.",
                    "error"
                );

                return;
            }

            const wasEditing = Boolean(editingProductId);
            const currentEditingId = editingProductId;

            setButtonLoading(
                saveBtn,
                true,
                "A guardar...",
                wasEditing ? "Guardar alterações" : "Adicionar produto"
            );

            try {
                let imageUrl = $("productImageUrl")?.value || "";

                if (selectedImageFile) {
                    imageUrl = await uploadProductImage(selectedImageFile);
                }

                const productData = {
                    name,
                    price,
                    description,
                    category,
                    image_url: imageUrl,
                    active,
                    product_type: type,
                    margin_rate: margin,
                    updated_at: new Date().toISOString()
                };

                let result;

                if (currentEditingId) {
                    result = await supabase
                        .from("products")
                        .update(productData)
                        .eq("id", currentEditingId)
                        .select()
                        .single();
                } else {
                    result = await supabase
                        .from("products")
                        .insert(productData)
                        .select()
                        .single();
                }

                if (result.error) {
                    throw result.error;
                }

                const savedProduct = result.data;

                resetProductForm();

                await loadProducts();

                showMessage(
                    wasEditing
                        ? "Produto actualizado com sucesso."
                        : "Produto criado com sucesso."
                );

                if (savedProduct?.product_type === "exclusive") {
                    editProduct(savedProduct.id);
                }

            } catch (error) {
                console.error("Erro ao guardar produto:", error);

                showMessage(
                    error.message || "Não foi possível guardar o produto.",
                    "error"
                );

            } finally {
                if (saveBtn) {
                    saveBtn.disabled = false;

                    if (!editingProductId) {
                        saveBtn.textContent = "Adicionar produto";
                    }
                }
            }
        }

        // ==========================================
        // 8. EDITAR PRODUTO
        // ==========================================

        function editProduct(id) {
            const product = products.find(item => item.id === id);

            if (!product) return;

            editingProductId = id;

            $("productId").value = product.id;
            $("productName").value = product.name || "";
            $("productPrice").value = product.price ?? "";

            $("productDescription").value =
                product.description || "";

            $("productCategory").value =
                product.category || "Geral";

            $("productActive").checked =
                product.active !== false;

            if (productType) {
                productType.value = product.product_type || "catalog";
            }

            if (productMargin) {
                productMargin.value = product.margin_rate ?? 0;
            }

            if ($("productImageUrl")) {
                $("productImageUrl").value = product.image_url || "";
            }

            selectedImageFile = null;

            clearImagePreview();

            if (product.image_url && imagePreview) {
                imagePreview.innerHTML = `
                    <img
                        src="${escapeHTML(product.image_url)}"
                        alt="Imagem do produto">
                `;

                imagePreview.style.display = "block";
            }

            updateMarginField();

            if (cancelEdit) {
                cancelEdit.style.display = "inline-flex";
            }

            if (saveBtn) {
                saveBtn.textContent = "Guardar alterações";
            }

            showExclusiveLinkPanel(
                product.product_type === "exclusive"
            );

            $("products")?.scrollIntoView({
                behavior: "smooth"
            });
        }


    async function toggleProduct(productId, currentStatus) {
        const newStatus = !currentStatus;

        const { error } = await supabase
            .from("products")
            .update({ active: newStatus })
            .eq("id", productId);

        if (error) {
            console.error("Erro ao alterar estado do produto:", error);
            showMessage(error.message, "error");
            return;
        }

        showMessage(
            newStatus ? "Produto activado com sucesso." : "Produto desactivado com sucesso.",
            "success"
        );

        await loadProducts();
    }

    async function deleteProduct(productId) {
        const confirmed = window.confirm(
            "Tem a certeza de que pretende eliminar este produto? Se já existir histórico associado, poderá ser necessário desactivá-lo."
        );

        if (!confirmed) return;

        const { error } = await supabase
            .from("products")
            .delete()
            .eq("id", productId);

        if (error) {
            console.error("Erro ao eliminar produto:", error);
            showMessage(
                "Não foi possível eliminar. Se o produto tiver histórico de operações, desactive-o em vez de o eliminar.",
                "error"
            );
            return;
        }

        showMessage("Produto eliminado com sucesso.", "success");
        await loadProducts();
    }

    async function generateExclusiveLink(productId) {
        try {
            showMessage("A gerar link exclusivo...", "info");

            const { data: linkId, error: createError } = await supabase.rpc(
                "admin_create_exclusive_link",
                {
                    p_product_id: productId
                }
            );

            if (createError) throw createError;

            if (!linkId) {
                throw new Error("A base de dados não devolveu o identificador do link.");
            }

            const { data: linkData, error: linkError } = await supabase
                .from("resale_links")
                .select("token")
                .eq("id", linkId)
                .eq("link_type", "exclusive")
                .maybeSingle();

            if (linkError) throw linkError;

            if (!linkData || !linkData.token) {
                throw new Error("Não foi possível localizar o token do link exclusivo.");
            }

            const publicUrl = `${window.location.origin}/albb-reevendas/produto-exclusivo.html?token=${encodeURIComponent(linkData.token)}`;

            showExclusiveLinkPanel(publicUrl);
            showMessage("Link exclusivo criado com sucesso.", "success");

            return publicUrl;
        } catch (error) {
            console.error("Erro ao gerar link exclusivo:", error);
            showMessage(error.message || "Erro ao gerar o link exclusivo.", "error");
            return null;
        }
    }

    async function copyExclusiveLink() {
        const linkInput = document.getElementById("exclusiveLinkOutput");

        if (!linkInput || !linkInput.value) {
            showMessage("Nenhum link disponível para copiar.", "error");
            return;
        }

        try {
            await navigator.clipboard.writeText(linkInput.value);
            showMessage("Link copiado com sucesso.", "success");
        } catch (error) {
            linkInput.focus();
            linkInput.select();

            const copied = document.execCommand("copy");

            if (copied) {
                showMessage("Link copiado com sucesso.", "success");
            } else {
                showMessage("Não foi possível copiar automaticamente. Copie o link manualmente.", "error");
            }
        }
    }

    async function loadUsers() {
        const table = $("adminUsers");
        if (!table) return;

        table.innerHTML = `
            <tr>
                <td colspan="5">A carregar utilizadores...</td>
            </tr>
        `;

        const { data, error } = await supabase
            .from("profiles")
            .select("id, full_name, email, phone, active, created_at")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro ao carregar utilizadores:", error);
            table.innerHTML = `
                <tr>
                    <td colspan="5">Erro ao carregar utilizadores.</td>
                </tr>
            `;
            return;
        }

        users = data || [];
        renderUsers();
    }

    function renderUsers() {
        const table = $("adminUsers");
        if (!table) return;

        if (!users.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="5">Nenhum utilizador encontrado.</td>
                </tr>
            `;
            return;
        }

        table.innerHTML = users.map(user => {
            const name = escapeHTML(user.full_name || "Sem nome");
            const email = escapeHTML(user.email || "Sem e-mail");
            const phone = escapeHTML(user.phone || "Não informado");
            const active = user.active !== false;

            return `
                <tr>
                    <td>${name}</td>
                    <td>${email}</td>
                    <td>${phone}</td>
                    <td>
                        <span class="status-badge ${active ? "status-approved" : "status-rejected"}">
                            ${active ? "Activo" : "Inactivo"}
                        </span>
                    </td>
                    <td>
                        <button
                            class="btn btn-secondary btn-sm"
                            data-user-details="${user.id}">
                            Detalhes
                        </button>

                        <button
                            class="btn ${active ? "btn-danger" : "btn-success"} btn-sm"
                            data-user-status="${user.id}"
                            data-current-status="${active}">
                            ${active ? "Desactivar" : "Activar"}
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    async function showUserDetails(userId) {
        try {
            const user = users.find(item => item.id === userId);

            if (!user) {
                showMessage("Utilizador não encontrado.", "error");
                return;
            }

            const { data: wallet, error } = await supabase
                .from("wallets")
                .select("balance, reserved_balance")
                .eq("user_id", userId)
                .maybeSingle();

            if (error) throw error;

            const balance = Number(wallet?.balance || 0);
            const reserved = Number(wallet?.reserved_balance || 0);

            const details = [
                `Nome: ${user.full_name || "Não informado"}`,
                `E-mail: ${user.email || "Não informado"}`,
                `Telefone: ${user.phone || "Não informado"}`,
                `Saldo: ${formatAOA(balance)}`,
                `Saldo reservado: ${formatAOA(reserved)}`,
                `Estado: ${user.active === false ? "Inactivo" : "Activo"}`,
                `Registado em: ${formatDate(user.created_at)}`
            ].join("\n");

            window.alert(details);
        } catch (error) {
            console.error("Erro ao consultar detalhes:", error);
            showMessage(error.message || "Não foi possível consultar os detalhes.", "error");
        }
    }

    async function adjustUserWallet(userId) {
        const user = users.find(item => item.id === userId);

        if (!user) {
            showMessage("Utilizador não encontrado.", "error");
            return;
        }

        const amountInput = window.prompt(
            "Introduza o valor do ajuste em AOA.\nUse um valor positivo para adicionar ou negativo para retirar."
        );

        if (amountInput === null) return;

        const amount = Number(
            amountInput.trim().replace(/\s/g, "").replace(",", ".")
        );

        if (!Number.isFinite(amount) || amount === 0) {
            showMessage("Introduza um valor válido diferente de zero.", "error");
            return;
        }

        const reason = window.prompt(
            "Indique o motivo do ajuste de saldo:"
        );

        if (reason === null || !reason.trim()) {
            showMessage("O motivo do ajuste é obrigatório.", "error");
            return;
        }

        const confirmed = window.confirm(
            `Confirma o ajuste de ${formatAOA(amount)} na carteira de ${user.full_name || user.email}?`
        );

        if (!confirmed) return;

        try {
            const { error } = await supabase.rpc("admin_adjust_wallet", {
                p_user_id: userId,
                p_amount: amount,
                p_reason: reason.trim()
            });

            if (error) throw error;

            showMessage("Saldo ajustado com sucesso.", "success");

            await loadUsers();
        } catch (error) {
            console.error("Erro ao ajustar carteira:", error);
            showMessage(error.message || "Não foi possível ajustar o saldo.", "error");
        }
    }

    async function changeUserStatus(userId, currentStatus) {
        const newStatus = !currentStatus;

        const confirmed = window.confirm(
            `Confirma que pretende ${newStatus ? "activar" : "desactivar"} esta conta?`
        );

        if (!confirmed) return;

        try {
            const { error } = await supabase.rpc("admin_set_user_status", {
                p_user_id: userId,
                p_active: newStatus
            });

            if (error) throw error;

            showMessage(
                newStatus ? "Conta activada com sucesso." : "Conta desactivada com sucesso.",
                "success"
            );

            await loadUsers();
        } catch (error) {
            console.error("Erro ao alterar estado do utilizador:", error);
            showMessage(error.message || "Não foi possível alterar o estado da conta.", "error");
        }
    }
    
    async function loadDeposits() {
        const table = $("adminDeposits");
        if (!table) return;

        table.innerHTML = `
            <tr>
                <td colspan="7">A carregar depósitos...</td>
            </tr>
        `;

        let query = supabase
            .from("deposits")
            .select("*")
            .order("created_at", { ascending: false });

        const statusFilter = $("depositStatusFilter")?.value;

        if (statusFilter && statusFilter !== "all") {
            query = query.eq("status", statusFilter);
        }

        const { data, error } = await query;

        if (error) {
            console.error("Erro ao carregar depósitos:", error);
            table.innerHTML = `
                <tr>
                    <td colspan="7">Erro ao carregar depósitos.</td>
                </tr>
            `;
            return;
        }

        renderDeposits(data || []);
    }

    function renderDeposits(deposits) {
        const table = $("adminDeposits");
        if (!table) return;

        if (!deposits.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="7">Nenhum depósito encontrado.</td>
                </tr>
            `;
            return;
        }

        table.innerHTML = deposits.map(deposit => {
            const name = escapeHTML(
                deposit.full_name ||
                deposit.user_name ||
                deposit.email ||
                deposit.user_id ||
                "Cliente"
            );

            const amount = formatAOA(deposit.amount || 0);
            const method = escapeHTML(
                deposit.payment_method ||
                deposit.method ||
                "Não informado"
            );

            const reference = escapeHTML(
                deposit.reference ||
                deposit.transaction_reference ||
                "Não informado"
            );

            const status = String(deposit.status || "pending").toLowerCase();
            const date = formatDate(deposit.created_at);

            let statusLabel = "Pendente";
            let statusClass = "status-pending";

            if (status === "approved" || status === "confirmed") {
                statusLabel = "Aprovado";
                statusClass = "status-approved";
            } else if (status === "rejected" || status === "cancelled") {
                statusLabel = "Rejeitado";
                statusClass = "status-rejected";
            }

            const proof = deposit.proof_url
                ? `<a href="${escapeHTML(deposit.proof_url)}" target="_blank" rel="noopener noreferrer">Ver comprovativo</a>`
                : "Sem comprovativo";

            const actions = status === "pending"
                ? `
                    <button
                        class="btn btn-success btn-sm"
                        data-deposit-review="${deposit.id}"
                        data-deposit-action="approve">
                        Aprovar
                    </button>

                    <button
                        class="btn btn-danger btn-sm"
                        data-deposit-review="${deposit.id}"
                        data-deposit-action="reject">
                        Rejeitar
                    </button>
                `
                : "Sem acções";

            return `
                <tr>
                    <td>${name}</td>
                    <td>${amount}</td>
                    <td>${method}</td>
                    <td>${reference}<br>${proof}</td>
                    <td>
                        <span class="status-badge ${statusClass}">
                            ${statusLabel}
                        </span>
                    </td>
                    <td>${date}</td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join("");
    }

    async function reviewDeposit(depositId, action) {
        const actionLabel = action === "approve" ? "aprovar" : "rejeitar";

        const confirmed = window.confirm(
            `Confirma que pretende ${actionLabel} este depósito?`
        );

        if (!confirmed) return;

        try {
            const { error } = await supabase.rpc("admin_review_deposit", {
                p_deposit_id: depositId,
                p_action: action
            });

            if (error) throw error;

            showMessage(
                action === "approve"
                    ? "Depósito aprovado com sucesso."
                    : "Depósito rejeitado com sucesso.",
                "success"
            );

            await loadDeposits();
        } catch (error) {
            console.error("Erro ao analisar depósito:", error);
            showMessage(error.message || "Não foi possível analisar o depósito.", "error");
        }
    }

    async function loadWithdrawals() {
        const table = $("adminWithdrawals");
        if (!table) return;

        table.innerHTML = `
            <tr>
                <td colspan="7">A carregar levantamentos...</td>
            </tr>
        `;

        let query = supabase
            .from("withdrawals")
            .select("*")
            .order("created_at", { ascending: false });

        const statusFilter = $("withdrawalStatusFilter")?.value;

        if (statusFilter && statusFilter !== "all") {
            query = query.eq("status", statusFilter);
        }

        const { data, error } = await query;

        if (error) {
            console.error("Erro ao carregar levantamentos:", error);
            table.innerHTML = `
                <tr>
                    <td colspan="7">Erro ao carregar levantamentos.</td>
                </tr>
            `;
            return;
        }

        renderWithdrawals(data || []);
    }

    function renderWithdrawals(withdrawals) {
        const table = $("adminWithdrawals");
        if (!table) return;

        if (!withdrawals.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="7">Nenhum levantamento encontrado.</td>
                </tr>
            `;
            return;
        }

        table.innerHTML = withdrawals.map(withdrawal => {
            const name = escapeHTML(
                withdrawal.full_name ||
                withdrawal.user_name ||
                withdrawal.email ||
                withdrawal.user_id ||
                "Cliente"
            );

            const amount = formatAOA(withdrawal.amount || 0);

            const holder = escapeHTML(
                withdrawal.account_holder ||
                withdrawal.holder_name ||
                "Não informado"
            );

            const iban = escapeHTML(
                withdrawal.iban ||
                withdrawal.bank_iban ||
                "Não informado"
            );

            const status = String(withdrawal.status || "pending").toLowerCase();
            const date = formatDate(withdrawal.created_at);

            let statusLabel = "Pendente";
            let statusClass = "status-pending";

            if (status === "approved" || status === "paid" || status === "completed") {
                statusLabel = "Aprovado";
                statusClass = "status-approved";
            } else if (status === "rejected" || status === "cancelled") {
                statusLabel = "Rejeitado";
                statusClass = "status-rejected";
            }

            const actions = status === "pending"
                ? `
                    <button
                        class="btn btn-success btn-sm"
                        data-withdrawal-review="${withdrawal.id}"
                        data-withdrawal-action="approve">
                        Aprovar
                    </button>

                    <button
                        class="btn btn-danger btn-sm"
                        data-withdrawal-review="${withdrawal.id}"
                        data-withdrawal-action="reject">
                        Rejeitar
                    </button>
                `
                : "Sem acções";

            return `
                <tr>
                    <td>${name}</td>
                    <td>${amount}</td>
                    <td>${holder}</td>
                    <td>${iban}</td>
                    <td>
                        <span class="status-badge ${statusClass}">
                            ${statusLabel}
                        </span>
                    </td>
                    <td>${date}</td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join("");
    }

    async function reviewWithdrawal(withdrawalId, action) {
        const actionLabel = action === "approve" ? "aprovar" : "rejeitar";

        const confirmed = window.confirm(
            `Confirma que pretende ${actionLabel} este levantamento?`
        );

        if (!confirmed) return;

        try {
            const { error } = await supabase.rpc("admin_review_withdrawal", {
                p_withdrawal_id: withdrawalId,
                p_action: action
            });

            if (error) throw error;

            showMessage(
                action === "approve"
                    ? "Levantamento aprovado com sucesso."
                    : "Levantamento rejeitado com sucesso.",
                "success"
            );

            await loadWithdrawals();
        } catch (error) {
            console.error("Erro ao analisar levantamento:", error);
            showMessage(error.message || "Não foi possível analisar o levantamento.", "error");
        }
    }
    
    async function loadResales() {
        const table = $("adminResales");
        if (!table) return;

        table.innerHTML = `
            <tr>
                <td colspan="7">A carregar revendas...</td>
            </tr>
        `;

        const statusFilter = $("resaleStatusFilter")?.value;

        let query = supabase
            .from("resales")
            .select(`
                id,
                seller_id,
                buyer_id,
                product_id,
                product_name,
                product_price,
                sale_price,
                commission_rate,
                commission_amount,
                mode,
                status,
                created_at
            `)
            .order("created_at", { ascending: false });

        if (statusFilter && statusFilter !== "all") {
            query = query.eq("status", statusFilter);
        }

        const { data, error } = await query;

        if (error) {
            console.error("Erro ao carregar revendas:", error);
            table.innerHTML = `
                <tr>
                    <td colspan="7">Erro ao carregar revendas.</td>
                </tr>
            `;
            return;
        }

        renderResales(data || []);
        updateCommissionStats(data || []);
    }

    function updateCommissionStats(resales) {
        const generated = resales.reduce((total, resale) => {
            if (resale.status === "pending" || resale.status === "confirmed") {
                return total + Number(resale.commission_amount || 0);
            }

            return total;
        }, 0);

        const paid = resales.reduce((total, resale) => {
            if (resale.status === "confirmed") {
                return total + Number(resale.commission_amount || 0);
            }

            return total;
        }, 0);

        const pending = resales.reduce((total, resale) => {
            if (resale.status === "pending") {
                return total + Number(resale.commission_amount || 0);
            }

            return total;
        }, 0);

        const totalElement = $("totalCommissions");
        const paidElement = $("paidCommissions");
        const pendingElement = $("pendingCommissions");

        if (totalElement) totalElement.textContent = formatAOA(generated);
        if (paidElement) paidElement.textContent = formatAOA(paid);
        if (pendingElement) pendingElement.textContent = formatAOA(pending);
    }

    function renderResales(resales) {
        const table = $("adminResales");
        if (!table) return;

        if (!resales.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="7">Nenhuma revenda encontrada.</td>
                </tr>
            `;
            return;
        }

        table.innerHTML = resales.map(resale => {
            const seller = escapeHTML(resale.seller_id || "Não identificado");
            const product = escapeHTML(resale.product_name || resale.product_id || "Produto");
            const modeLabels = {
                catalog: "Catálogo",
                link: "Link personalizado",
                exclusive: "Link exclusivo"
            };

            const mode = modeLabels[resale.mode] || "Não identificado";
            const price = formatAOA(resale.product_price || 0);
            const rate = Number(resale.commission_rate || 0);
            const commission = formatAOA(resale.commission_amount || 0);

            const status = String(resale.status || "pending").toLowerCase();

            let statusLabel = "Pendente";
            let statusClass = "status-pending";

            if (status === "confirmed") {
                statusLabel = "Aprovada";
                statusClass = "status-approved";
            } else if (status === "cancelled") {
                statusLabel = "Rejeitada";
                statusClass = "status-rejected";
            }

            const actions = status === "pending"
                ? `
                    <button
                        class="btn btn-success btn-sm"
                        data-resale-review="${resale.id}"
                        data-resale-action="approve">
                        Aprovar
                    </button>

                    <button
                        class="btn btn-danger btn-sm"
                        data-resale-review="${resale.id}"
                        data-resale-action="reject">
                        Rejeitar
                    </button>
                `
                : "Sem acções";

            return `
                <tr>
                    <td>${seller}</td>
                    <td>${product}</td>
                    <td>${mode}</td>
                    <td>${price}</td>
                    <td>${rate.toFixed(2)}% — ${commission}</td>
                    <td>
                        <span class="status-badge ${statusClass}">
                            ${statusLabel}
                        </span>
                    </td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join("");
    }

    async function reviewResale(resaleId, action) {
        const actionLabel = action === "approve" ? "aprovar" : "rejeitar";

        const confirmed = window.confirm(
            `Confirma que pretende ${actionLabel} esta revenda?`
        );

        if (!confirmed) return;

        try {
            const { error } = await supabase.rpc("admin_review_resale", {
                p_resale_id: resaleId,
                p_action: action
            });

            if (error) throw error;

            showMessage(
                action === "approve"
                    ? "Revenda aprovada com sucesso."
                    : "Revenda rejeitada com sucesso.",
                "success"
            );

            await loadResales();
        } catch (error) {
            console.error("Erro ao analisar revenda:", error);
            showMessage(error.message || "Não foi possível analisar a revenda.", "error");
        }
    }

    async function loadOrders() {
        const table = $("adminOrders");
        if (!table) return;

        table.innerHTML = `
            <tr>
                <td colspan="6">A carregar compras...</td>
            </tr>
        `;

        const statusFilter = $("orderStatusFilter")?.value;

        let query = supabase
            .from("orders")
            .select("*")
            .order("created_at", { ascending: false });

        if (statusFilter && statusFilter !== "all") {
            query = query.eq("status", statusFilter);
        }

        const { data, error } = await query;

        if (error) {
            console.error("Erro ao carregar compras:", error);
            table.innerHTML = `
                <tr>
                    <td colspan="6">Erro ao carregar compras.</td>
                </tr>
            `;
            return;
        }

        const orders = data || [];

        if (!orders.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="6">Nenhuma compra encontrada.</td>
                </tr>
            `;
            return;
        }

        const userIds = [...new Set(orders.map(order => order.user_id).filter(Boolean))];

        let profiles = [];

        if (userIds.length) {
            const { data: profileData, error: profileError } = await supabase
                .from("profiles")
                .select("id, full_name, email")
                .in("id", userIds);

            if (profileError) {
                console.error("Erro ao consultar compradores:", profileError);
            } else {
                profiles = profileData || [];
            }
        }

        table.innerHTML = orders.map(order => {
            const profile = profiles.find(item => item.id === order.user_id);

            const customer = escapeHTML(
                profile?.full_name ||
                profile?.email ||
                order.user_id ||
                "Cliente"
            );

            const orderNumber = escapeHTML(
                order.order_number ||
                order.id ||
                "—"
            );

            const amount = formatAOA(order.total || order.total_amount || 0);

            const method = escapeHTML(
                order.payment_method || "Não informado"
            );

            const status = String(order.status || "pending").toLowerCase();

            let statusLabel = "Pendente";
            let statusClass = "status-pending";

            if (["paid", "completed", "confirmed", "approved"].includes(status)) {
                statusLabel = "Concluída";
                statusClass = "status-approved";
            } else if (["cancelled", "rejected", "failed"].includes(status)) {
                statusLabel = "Cancelada";
                statusClass = "status-rejected";
            }

            return `
                <tr>
                    <td>${orderNumber}</td>
                    <td>${customer}</td>
                    <td>${amount}</td>
                    <td>${method}</td>
                    <td>
                        <span class="status-badge ${statusClass}">
                            ${statusLabel}
                        </span>
                    </td>
                    <td>${formatDate(order.created_at)}</td>
                </tr>
            `;
        }).join("");
    }

    function setupNavigation() {
        const menuItems = document.querySelectorAll(
            ".menu-item[data-section], .menu-item[data-target]"
        );

        menuItems.forEach(item => {
            item.addEventListener("click", () => {
                const target = item.dataset.section || item.dataset.target;

                if (!target) return;

                const section = document.getElementById(target);

                if (!section) {
                    console.warn("Secção não encontrada:", target);
                    return;
                }

                document.querySelectorAll(".admin-section").forEach(element => {
                    element.classList.remove("active");
                });

                document.querySelectorAll(".menu-item").forEach(element => {
                    element.classList.remove("active");
                });

                section.classList.add("active");
                item.classList.add("active");

                const title = $("pageTitle");
                if (title) {
                    title.textContent = item.textContent.trim();
                }

                if (target === "products") {
                    loadProducts();
                } else if (target === "users") {
                    loadUsers();
                } else if (target === "deposits") {
                    loadDeposits();
                } else if (target === "withdrawals") {
                    loadWithdrawals();
                } else if (target === "commissions") {
                    loadResales();
                } else if (target === "orders") {
                    loadOrders();
                }

                closeMobileMenu();
            });
        });
    }
    
    function closeMobileMenu() {
        const sidebar = $("sidebar");
        const overlay = $("sidebarOverlay");
        const menuButton = $("mobileMenuBtn");

        sidebar?.classList.remove("open");
        overlay?.classList.remove("show");

        if (menuButton) {
            menuButton.setAttribute("aria-expanded", "false");
        }
    }

    function openMobileMenu() {
        const sidebar = $("sidebar");
        const overlay = $("sidebarOverlay");
        const menuButton = $("mobileMenuBtn");

        sidebar?.classList.add("open");
        overlay?.classList.add("show");

        if (menuButton) {
            menuButton.setAttribute("aria-expanded", "true");
        }
    }

    function setupMobileMenu() {
        const menuButton = $("mobileMenuBtn");
        const overlay = $("sidebarOverlay");
        const closeButton = $("closeSidebar");

        menuButton?.addEventListener("click", () => {
            const sidebar = $("sidebar");

            if (sidebar?.classList.contains("open")) {
                closeMobileMenu();
            } else {
                openMobileMenu();
            }
        });

        overlay?.addEventListener("click", closeMobileMenu);
        closeButton?.addEventListener("click", closeMobileMenu);

        window.addEventListener("resize", () => {
            if (window.innerWidth > 900) {
                closeMobileMenu();
            }
        });
    }

    function setupEventListeners() {
        $("productForm")?.addEventListener("submit", saveProduct);

        $("cancelProductEdit")?.addEventListener("click", resetProductForm);

        $("productImage")?.addEventListener("change", event => {
            const file = event.target.files?.[0];
            const preview = $("imagePreview");

            if (!preview) return;

            if (previewObjectUrl) {
                URL.revokeObjectURL(previewObjectUrl);
                previewObjectUrl = null;
            }

            if (!file) {
                preview.innerHTML = "";
                selectedImageFile = null;
                return;
            }

            if (!file.type.startsWith("image/")) {
                showMessage("Seleccione um ficheiro de imagem válido.", "error");
                event.target.value = "";
                preview.innerHTML = "";
                selectedImageFile = null;
                return;
            }

            selectedImageFile = file;
            previewObjectUrl = URL.createObjectURL(file);

            preview.innerHTML = `
                <img
                    src="${previewObjectUrl}"
                    alt="Pré-visualização do produto"
                    style="max-width:180px;max-height:180px;object-fit:contain;border-radius:10px;">
            `;
        });

        $("productType")?.addEventListener("change", updateMarginField);

        $("adminProducts")?.addEventListener("click", async event => {
            const editButton = event.target.closest("[data-edit-product]");
            const toggleButton = event.target.closest("[data-toggle-product]");
            const deleteButton = event.target.closest("[data-delete-product]");
            const exclusiveButton = event.target.closest("[data-exclusive-link]");

            if (editButton) {
                await editProduct(editButton.dataset.editProduct);
                return;
            }

            if (toggleButton) {
                const productId = toggleButton.dataset.toggleProduct;
                const currentStatus = toggleButton.dataset.currentStatus === "true";

                await toggleProduct(productId, currentStatus);
                return;
            }

            if (deleteButton) {
                await deleteProduct(deleteButton.dataset.deleteProduct);
                return;
            }

            if (exclusiveButton) {
                await generateExclusiveLink(exclusiveButton.dataset.exclusiveLink);
            }
        });

        $("copyExclusiveLink")?.addEventListener("click", copyExclusiveLink);

        $("adminUsers")?.addEventListener("click", async event => {
            const detailsButton = event.target.closest("[data-user-details]");
            const statusButton = event.target.closest("[data-user-status]");
            const adjustButton = event.target.closest("[data-user-adjust]");

            if (detailsButton) {
                await showUserDetails(detailsButton.dataset.userDetails);
                return;
            }

            if (statusButton) {
                const userId = statusButton.dataset.userStatus;
                const currentStatus = statusButton.dataset.currentStatus === "true";

                await changeUserStatus(userId, currentStatus);
                return;
            }

            if (adjustButton) {
                await adjustUserWallet(adjustButton.dataset.userAdjust);
            }
        });

        $("depositStatusFilter")?.addEventListener("change", loadDeposits);

        $("adminDeposits")?.addEventListener("click", async event => {
            const button = event.target.closest("[data-deposit-review]");

            if (!button) return;

            await reviewDeposit(
                button.dataset.depositReview,
                button.dataset.depositAction
            );
        });

        $("withdrawalStatusFilter")?.addEventListener("change", loadWithdrawals);

        $("adminWithdrawals")?.addEventListener("click", async event => {
            const button = event.target.closest("[data-withdrawal-review]");

            if (!button) return;

            await reviewWithdrawal(
                button.dataset.withdrawalReview,
                button.dataset.withdrawalAction
            );
        });

        $("resaleStatusFilter")?.addEventListener("change", loadResales);

        $("adminResales")?.addEventListener("click", async event => {
            const button = event.target.closest("[data-resale-review]");

            if (!button) return;

            await reviewResale(
                button.dataset.resaleReview,
                button.dataset.resaleAction
            );
        });

        $("orderStatusFilter")?.addEventListener("change", loadOrders);

        $("logoutBtn")?.addEventListener("click", async () => {
            const confirmed = window.confirm("Deseja terminar a sessão administrativa?");

            if (!confirmed) return;

            try {
                const { error } = await supabase.auth.signOut();

                if (error) throw error;

                window.location.replace("./admin-login.html");
            } catch (error) {
                console.error("Erro ao terminar sessão:", error);
                showMessage(error.message || "Não foi possível terminar a sessão.", "error");
            }
        });

        $("adjustUserWalletBtn")?.addEventListener("click", async () => {
            const userId = $("adjustUserWalletBtn").dataset.userId;

            if (userId) {
                await adjustUserWallet(userId);
            }
        });
    }

    setupNavigation();
    setupMobileMenu();
    setupEventListeners();

    updateMarginField();

    await loadProducts();

    } catch (error) {
        console.error("Erro na inicialização do painel administrativo:", error);

        const message = document.getElementById("adminMessage");

        if (message) {
            message.textContent = error.message || "Ocorreu um erro ao iniciar o painel.";
            message.className = "message error";
        } else {
            window.alert(
                error.message || "Ocorreu um erro ao iniciar o painel administrativo."
            );
        }
    }
});
