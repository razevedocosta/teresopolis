const supabase = window.supabase;

function traduzirErroAuth(error) {
  if (!error) return "Erro desconhecido";

  const msg = (error.message || "").toLowerCase();
  const code = error.status || error.code;

  if (error.name === "AuthWeakPasswordError") {
    return "A senha é muito fraca. Use pelo menos 6 caracteres.";
  }

  if (msg.includes("user already registered")) {
    return "Este e-mail já está cadastrado.";
  }

  if (msg.includes("invalid email")) {
    return "E-mail inválido.";
  }

  if (code === 429) {
    return "Muitas tentativas. Aguarde alguns segundos e tente novamente.";
  }

  return error.message || "Erro ao criar conta.";
}

const phoneInput = document.getElementById("phone");

if (phoneInput) {
  phoneInput.addEventListener("input", (e) => {
    let value = e.target.value.replace(/\D/g, "").slice(0, 11);

    if (value.length <= 2) {
      value = value.replace(/^(\d{0,2})/, "($1");
    } else if (value.length <= 7) {
      value = value.replace(/^(\d{2})(\d{0,5})/, "($1) $2");
    } else {
      value = value.replace(/^(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
    }

    e.target.value = value;
  });
}

const form = document.getElementById("registerForm");
const errorEl = document.getElementById("registerError");
const button = document.getElementById("registerButton");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.textContent = "";

  const btnContent = button.querySelector(".btn-content");
  const btnLoading = button.querySelector(".btn-loading");
  const btnSuccess = button.querySelector(".btn-success");

  // Estado loading
  btnContent.classList.add("d-none");
  btnLoading.classList.remove("d-none");
  button.disabled = true;

  const phone = document.getElementById("phone").value.replace(/\D/g, "");
  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  // validação local de senha
  if (password.length < 6) {
    errorEl.textContent = "A senha deve ter no mínimo 6 caracteres.";

    btnLoading.classList.add("d-none");
    btnContent.classList.remove("d-none");
    button.disabled = false;
    return;
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { nome: name },
      },
    });

    console.log("SIGNUP ERROR:", error);
    console.log("SIGNUP DATA:", data);

    // erro real do Supabase
    if (error) {
      errorEl.textContent = traduzirErroAuth(error);

      btnLoading.classList.add("d-none");
      btnContent.classList.remove("d-none");
      button.disabled = false;
      return;
    }

    // Supabase pode retornar sucesso mas sem usuário (email já existe / segurança)
    if (!data?.user) {
      errorEl.textContent =
        "Não foi possível criar a conta. Verifique o e-mail ou tente novamente.";

      btnLoading.classList.add("d-none");
      btnContent.classList.remove("d-none");
      button.disabled = false;
      return;
    }

    const user = data.user;

    const { error: profileError } = await supabase.from("profiles").upsert({
      id: user.id,
      nome: name,
      phone,
    });

    if (profileError) {
      console.error("PROFILE ERROR:", profileError);
      errorEl.textContent =
        "Conta criada, mas houve um problema ao salvar seu perfil. Tente novamente.";

      btnLoading.classList.add("d-none");
      btnContent.classList.remove("d-none");
      button.disabled = false;
      return;
    }

    // ✅ SUCESSO
    btnLoading.classList.add("d-none");
    btnSuccess.classList.remove("d-none");
    button.classList.remove("btn-primary");
    button.classList.add("btn-success");

    const toastEl = document.getElementById("emailToast");
    const toast = new bootstrap.Toast(toastEl);
    toast.show();

    setTimeout(() => {
      btnSuccess.innerHTML = `
        <span class="spinner-border spinner-border-sm me-2"></span>
        Redirecionando...
      `;
    }, 2000);

    setTimeout(() => {
      document.body.classList.add("fade-out");

      setTimeout(() => {
        window.location.href = "login.html";
      }, 400);
    }, 3000);
  } catch (err) {
    console.error(err);

    errorEl.textContent = "Erro inesperado. Tente novamente.";

    btnLoading.classList.add("d-none");
    btnContent.classList.remove("d-none");
    button.disabled = false;
  }
});