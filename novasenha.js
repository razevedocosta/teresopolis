const newPassword = document.getElementById("newPassword");
const confirmPassword = document.getElementById("confirmNewPassword");

const strengthBar = document.getElementById("passwordStrengthBar");
const strengthText = document.getElementById("passwordStrengthText");
const matchText = document.getElementById("matchText");

// --------------------
// TOGGLE VISIBILITY
// --------------------
function togglePassword(input, btn) {
  const icon = btn.querySelector("i");

  btn.addEventListener("click", () => {
    const isPassword = input.type === "password";
    input.type = isPassword ? "text" : "password";

    icon.classList.toggle("bi-eye");
    icon.classList.toggle("bi-eye-slash");
  });
}

togglePassword(newPassword, document.getElementById("toggleNewPassword"));
togglePassword(confirmPassword, document.getElementById("toggleConfirmPassword"));

// --------------------
// PASSWORD STRENGTH
// --------------------
function getStrength(password) {
  let score = 0;

  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  return score;
}

confirmPassword.addEventListener("input", matchPassword);

function matchPassword() {
  if (!confirmPassword.value) {
    matchText.textContent = "";
    return;
  }

  if (newPassword.value === confirmPassword.value) {
    matchText.textContent = "✔ Senhas conferem";
    matchText.style.color = "green";
  } else {
    matchText.textContent = "✖ Senhas não conferem";
    matchText.style.color = "red";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("newPasswordForm");

  const errorBox = document.getElementById("novaSenhaError");
  const successBox = document.getElementById("novaSenhaSuccess");

  const button = document.getElementById("resetButton");
  const btnContent = button.querySelector(".btn-content");
  const btnLoading = button.querySelector(".btn-loading");

  function setLoading(isLoading) {
    if (isLoading) {
      btnContent.classList.add("d-none");
      btnLoading.classList.remove("d-none");
      button.disabled = true;
    } else {
      btnContent.classList.remove("d-none");
      btnLoading.classList.add("d-none");
      button.disabled = false;
    }
  }

  function showSuccess(msg) {
    successBox.textContent = msg;
    successBox.classList.remove("d-none");
    errorBox.classList.add("d-none");
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove("d-none");
    successBox.classList.add("d-none");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const password = document.getElementById("newPassword").value.trim();
    const confirm = document.getElementById("confirmNewPassword").value.trim();

    if (password !== confirm) {
      showError("As senhas não conferem.");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const userId = params.get("userId");

    if (!userId) {
      showError("Usuário não identificado.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(
        "https://xrqvoxfsgsfaolmadfje.supabase.co/functions/v1/reset-password",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId,
            newPassword: password,
          }),
        },
      );

      const text = await res.text();

      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (e) {
        console.error("Resposta não é JSON válido:", text);
      }

      if (!res.ok) {
        showError(data.error || "Erro ao redefinir senha");
        return;
      }

      showSuccess("Senha atualizada com sucesso...");

      setTimeout(() => {
        window.location.href = "login.html";
      }, 1000);
    } catch (err) {
      console.error(err);
      showError("Falha ao conectar com a função de redefinição.");
    } finally {
      setLoading(false);
    }
  });
});
