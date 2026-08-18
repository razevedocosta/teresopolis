const supabase = window.supabase;
const form = document.getElementById("loginForm");
const errorEl = document.getElementById("loginError");
const button = document.getElementById("loginButton");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const btnContent = button.querySelector(".btn-content");
  const btnLoading = button.querySelector(".btn-loading");

  btnContent.classList.add("d-none");
  btnLoading.classList.remove("d-none");
  button.disabled = true;

  errorEl.innerHTML = "";

  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    let message = "Erro ao realizar login.";

    switch (error.message) {
      case "Invalid login credentials":
        message = "E-mail ou senha inválidos.";
        break;
      case "Email not confirmed":
        message = "Confirme seu e-mail antes de entrar.";
        break;
      case "Too many requests":
        message = "Muitas tentativas. Aguarde alguns minutos.";
        break;
    }

    errorEl.innerHTML = `
      <div class="alert alert-danger py-2 small">
        ${message}
      </div>
    `;

    btnContent.classList.remove("d-none");
    btnLoading.classList.add("d-none");
    button.disabled = false;

    return; // IMPORTANTE
  }

  // ✅ SUCESSO
  window.location.replace("/");
});
