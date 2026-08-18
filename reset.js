/*
// valida os dados
// procura o usuário
// se encontrar, redireciona para a tela de nova senha
*/

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("resetForm");
  const phoneInput = document.getElementById("phone");
  const emailInput = document.getElementById("email");
  const button = document.getElementById("resetButton");
  const errorBox = document.getElementById("resetError");
  const successBox = document.getElementById("resetSuccess");

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove("d-none");
    successBox.classList.add("d-none");
  }

  function showSuccess(msg) {
    successBox.textContent = msg;
    successBox.classList.remove("d-none");
    errorBox.classList.add("d-none");
  }

  function normalizePhone(v) {
    return v.replace(/\D/g, "");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const phone = normalizePhone(phoneInput.value);
    const email = emailInput.value.trim().toLowerCase();

    button.disabled = true;
    button.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> Verificando...`;

    try {
      const { data: profile, error } = await window.supabase
        .from("profiles")
        .select("id")
        .eq("phone", phone)
        .eq("email", email)
        .maybeSingle();

      if (error) throw error;

      if (!profile) {
        showError("Usuário não encontrado.");
        return;
      }

      showSuccess(`Usuário encontrado. Redirecionando...`);
      setTimeout(() => {
        window.location.href = `novasenha.html?userId=${profile.id}`;
      }, 1000);
    } catch (err) {
      showError("Erro ao verificar usuário.");
      console.error(err);
    } finally {
      button.disabled = false;
      button.innerHTML = "Recuperar senha";
    }
  });
});
