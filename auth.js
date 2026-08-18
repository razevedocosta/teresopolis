import supabase from "../backend/supabaseClient.js";

// ---- LOGIN ----
export async function login(email, senha) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: senha,
  });

  if (error) {
    alert("Erro no login: " + error.message);
    return null;
  } else {
    localStorage.setItem("user", JSON.stringify(data.user));
    window.location.href = "index.html"; // redireciona para a home
    return data.user;
  }
}

// ---- CADASTRO ----
export async function signup(nome, email, senha) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password: senha,
    options: { data: { nome } },
  });

  console.log('DATA:', data);
  console.log('ERROR:', error);

  if (error) {
    alert("Erro no cadastro: " + error.message);
    return null;
  } else {
    alert("Cadastro realizado! Confirme seu e-mail antes de logar.");
    return data.user;
  }
}

// ---- LOGOUT ----
export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    alert("Erro ao sair: " + error.message);
  } else {
    localStorage.removeItem("user");
    window.location.href = "login.html"; // volta para a tela de login
  }
}

// ---- USUÁRIO ATUAL ----
export function getUser() {
  const user = localStorage.getItem("user");
  return user ? JSON.parse(user) : null;
}
