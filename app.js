// =========================
// CONFIGURAÇÃO INICIAL
// =========================
const main = document.querySelector("main");
const navButtons = document.querySelectorAll(".app-nav .btn");
const userNameEl = document.getElementById("userName");
const logoutBtn = document.getElementById("logoutBtn");
let perfilOriginal = {};
let houveAlteracao = false;

let currentUser = null;

async function initUser() {
  const { data } = await supabase.auth.getUser();
  currentUser = data?.user;
}

function requireUser() {
  if (!currentUser) {
    console.warn("Usuário não autenticado");
    return null;
  }
  return currentUser;
}

// =========================
// UTILITÁRIOS
// =========================
function getInitials(nome) {
  if (!nome) return "";
  const partes = nome.trim().split(" ");
  return partes.length >= 2
    ? (partes[0][0] + partes[1][0]).toUpperCase()
    : partes[0].substring(0, 2).toUpperCase();
}

async function checkUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    window.location.replace("start.html");
    return;
  }

  document.body.style.display = "block";

  // Primeiro tenta metadata (busca por "nome" como foi salvo em register.js)
  let nome = user.user_metadata?.nome;

  // Se não existir, busca na tabela profiles
  if (!nome) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("nome")
      .eq("id", user.id)
      .single();

    nome = profile?.nome;
  }

  const primeiroNome = nome ? nome.split(" ")[0] : user.email.split("@")[0];
  userNameEl.textContent = `Olá, ${primeiroNome}`;
  userNameEl.classList.add("avatar");
}

// =========================
// MÁSCARA CPF
// =========================
function aplicarMascaraCPF(valor) {
  return valor
    .replace(/\D/g, "")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2")
    .slice(0, 14);
}

document.addEventListener("input", (e) => {
  if (e.target.id === "cpf") {
    e.target.value = aplicarMascaraCPF(e.target.value);
  }
});

function validarCPF(cpf) {
  cpf = cpf.replace(/\D/g, "");

  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(cpf.charAt(i)) * (10 - i);

  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf.charAt(9))) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(cpf.charAt(i)) * (11 - i);

  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;

  return resto === parseInt(cpf.charAt(10));
}

// =========================
// LOGOUT
// =========================
logoutBtn.addEventListener("click", async () => {
  if (!window.supabase) {
    alert("Supabase não carregado!");
    return;
  }

  const { error } = await window.supabase.auth.signOut();
  if (error) alert("Erro ao sair: " + error.message);
  else {
    localStorage.removeItem("user");
    window.location.href = "login.html";
  }
});

// =========================
// FUNÇÕES DE PÁGINAS
// =========================

// --- HOME / LOCAIS ---

// --- REALIZAR CHECKIN ---
function exibirMensagem(titulo, texto) {
  document.getElementById("mensagemModalTitulo").textContent = titulo;
  document.getElementById("mensagemModalTexto").textContent = texto;

  const modal = bootstrap.Modal.getOrCreateInstance(
    document.getElementById("mensagemModal")
  );

  modal.show();
}

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371000;

  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

async function realizarCheckin(localId) {
  const user = requireUser();
  if (!user) return;

  try {
    const { lat, lng } = await obterLocalizacao();

    const { data: local, error: localError } = await supabase
      .from("locais")
      .select("nome, latitude, longitude")
      .eq("id", localId)
      .single();

    if (localError) throw localError;

    const distancia = calcularDistanciaMetros(
      lat,
      lng,
      local.latitude,
      local.longitude
    );

    const DISTANCIA_MAXIMA = 100;

    if (distancia > DISTANCIA_MAXIMA) {
      exibirMensagem(
        "📍 Fora da área permitida",
        `Você está a ${Math.round(distancia)} metros do local.
        
        Aproxime-se a menos de ${DISTANCIA_MAXIMA} metros para realizar o check-in.`
      );
      return;
    }

    document.getElementById(
      "modalCheckinNomeLocal"
    ).textContent = local.nome;

    document.getElementById(
      "modalCheckinDistancia"
    ).textContent = `${Math.round(distancia)} m`;

    const modalEl = document.getElementById(
      "confirmarCheckinModal"
    );

    const modal =
      bootstrap.Modal.getOrCreateInstance(modalEl);

    modal.show();

    const btn =
      document.getElementById("btnConfirmarCheckin");

    btn.onclick = async () => {
      try {
        btn.disabled = true;

        const { error } = await supabase.rpc(
          "registrar_checkin",
          {
            p_local_id: localId,
            p_user_lat: lat,
            p_user_lng: lng,
          }
        );

        if (error) throw error;

        modal.hide();

        await carregarLocais();
        await carregarResumo();
        await carregarRankingUsuario();

        exibirMensagem(
          "✅ Check-in realizado",
          "Sua visita foi registrada com sucesso."
        );

      } catch (err) {
        console.error(err);

        exibirMensagem(
          "❌ Não foi possível realizar o check-in",
          err.message ||
          "Você precisa estar próximo ao estabelecimento."
        );
      } finally {
        btn.disabled = false;
      }
    };

  } catch (err) {
    console.error(err);

    alert(
      err.message ||
      "Não foi possível obter sua localização."
    );
  }
}

// FUNÇÃO PARA BUSCAR LOCAIS PELO NOME
let todosLocais = [];

function renderizarLocais(locais, visitadosMap) {
  const container = document.getElementById("locais");
  container.innerHTML = "";

  locais.forEach((local, index) => {

    const visitadoEm = visitadosMap[local.id];

    const dataFormatada = visitadoEm
      ? new Date(visitadoEm).toLocaleString("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        })
      : null;

    const div = document.createElement("div");

    div.className = "col-12 col-md-6 px-0 mb-3 fade-in-up";
    div.style.animationDelay = `${index * 0.03}s`;

    const imagemLocal =
      local.imagem_url || local.imagem || "https://placehold.co/60x60?text=🧁";

    div.innerHTML = `
      <div class="card clean-card shadow-sm h-100">

        <div class="card-body d-flex flex-column">

          <!-- HEADER COM NOME E IMAGEM OPOSTA -->
          <div class="d-flex justify-content-between align-items-center mb-3">

            <div class="me-2">
              <h6 class="mb-0 fw-bold d-flex align-items-center gap-2">
                ${local.nome}

                ${
                  local.instagram
                    ? `
                    <a href="https://instagram.com/${local.instagram.replace("@", "")}" 
                      target="_blank"
                      rel="noopener noreferrer"
                      class="instagram-link">
                      <i class="bi bi-instagram"></i>
                    </a>
                  `
                    : ""
                }
              </h6>
            </div>

            <!-- IMAGEM DO LOCAL -->
            <img src="${imagemLocal}" 
                 alt="Foto de ${local.nome}" 
                 class="rounded-3 object-fit-cover shadow-sm flex-shrink-0" 
                 style="width: 55px; height: 55px; border: 1px solid rgba(74, 40, 16, 0.08);" />
          </div>

          <!-- PRATOS -->
          ${
            local.sabores
              ? `
              <div class="mb-0">
                <span class="categoria-label">Prato do Festival</span>
                <p class="categoria-text mb-0">
                  ${
                    Array.isArray(local.sabores)
                      ? local.sabores.join(" • ")
                      : local.sabores
                  }
                </p>
              </div>
            `
              : ""
          }

          <!-- DESCRIÇÃO -->
          ${
            local.descricao
              ? `
                <p class="categoria-text mb-2">
                  ${local.descricao}
                </p>
            `
              : ""
          }

          <!-- ENDEREÇO -->
          ${
            local.endereco
              ? `
              <div class="mb-0">
                <span class="categoria-label">Endereço</span>
              <div class="endereco-wrapper mb-3">
                <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(local.endereco)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="endereco-link">
                  <i class="bi bi-geo-alt-fill me-2"></i>
                  ${local.endereco}
                </a>
              </div>
              </div>
            `
              : ""
          }

          <!-- FOOTER -->
          <div class="mt-auto pt-3 border-top d-flex justify-content-between align-items-center">

            <span class="visitado-text ${visitadoEm ? "" : "d-none"}"
              id="status-${local.id}">
              ${visitadoEm ? `Visitado em ${dataFormatada}` : ""}
            </span>

            <button class="btn-checkin ${visitadoEm ? "visited" : ""}"
              onclick="realizarCheckin('${local.id}')">
              ${
                visitadoEm
                  ? `<i class="bi bi-check-circle-fill me-1"></i> Visitado`
                  : `<i class="bi bi-person-plus-fill me-1"></i> Check-in`
              }
            </button>

          </div>

        </div>
      </div>
    `;

    container.appendChild(div);
  });
}

function inicializarBuscaLocais() {
  const input = document.getElementById("buscaLocal");

  if (!input) return;

  input.addEventListener("input", () => {
    const termo = input.value.trim().toLowerCase();

    const filtrados = todosLocais.filter(local =>
      local.nome.toLowerCase().includes(termo)
    );

    renderizarLocais(
      filtrados,
      window.visitadosMap || {}
    );
  });
}

// carregarLocais: mostra checkbox/slider com estado do usuário
async function carregarLocais(limit = 30) {
  if (!window.supabase) return;

  // pega usuário logado
  const user = requireUser();

  // busca locais
  const { data: locais, error: locaisErr } = await supabase
    .from("locais")
    .select("*")
    .order("nome", { ascending: true })
    .limit(limit);
  if (locaisErr) {
    console.error(locaisErr);
    return;
  }

  todosLocais = locais;

  // busca os locais visitados pelo usuário
  let visitadosMap = {};
  if (user) {
    const { data: visitados } = await supabase
      .from("checkins")
      .select("local_id, created_at")
      .eq("user_id", user.id);

    visitadosMap = (visitados || []).reduce((acc, v) => {
      acc[v.local_id] = v.created_at;
      return acc;
    }, {});
  }

  window.visitadosMap = visitadosMap;

  renderizarLocais(locais, visitadosMap);
}

function customConfirm(message) {
  return new Promise((resolve) => {
    const modal = document.getElementById("confirmModal");
    const msg = document.getElementById("modalMessage");
    const confirmBtn = document.getElementById("modalConfirm");
    const cancelBtn = document.getElementById("modalCancel");

    msg.textContent = message;

    modal.classList.add("active");

    function cleanup() {
      modal.classList.remove("active");
      confirmBtn.removeEventListener("click", onConfirm);
      cancelBtn.removeEventListener("click", onCancel);
    }

    function onConfirm() {
      cleanup();
      resolve(true);
    }

    function onCancel() {
      cleanup();
      resolve(false);
    }

    confirmBtn.addEventListener("click", onConfirm);
    cancelBtn.addEventListener("click", onCancel);
  });
}

// toggleVisita: se checked = true => insere uma linha (histórico).
// se checked = false => remove todas as entradas desse usuário para esse local.
async function toggleVisita(localId, checked) {
  const user = requireUser();
  if (!user) {
    await customConfirm("Você precisa estar logado!");
    return;
  }

  if (checked) {
    const confirmar = await customConfirm(
      "Deseja realizar check-in neste local?",
    );

    if (!confirmar) {
      carregarLocais();
      return;
    }

    // Abre scanner QR code para validação
    await abrirScanner(
      localId,
      document.querySelector(
        `input[onchange="toggleVisita('${localId}', this.checked)"]`,
      ),
    );
  } else {
    const confirmar = await customConfirm("Deseja remover este check-in?");

    if (!confirmar) {
      carregarLocais();
      return;
    }

    await supabase
      .from("checkins")
      .delete()
      .eq("user_id", user.id)
      .eq("local_id", localId);

    carregarLocais();
  }
}

// Atualiza número de locais visitados
function atualizarTotalLocais(delta) {
  const locaisEl = document.getElementById("totalLocais");
  let valorAtual = parseInt(locaisEl.textContent) || 0;
  locaisEl.textContent = valorAtual + delta;

  // efeito de animação
  locaisEl.classList.add("animate");
  setTimeout(() => locaisEl.classList.remove("animate"), 500);
}

// Carregar resumo (quantos locais já foram visitados)
async function carregarResumo() {
  if (!window.supabase) return;

  const user = requireUser();
  if (!user) return;

  const { data, error } = await supabase
    .from("ranking_usuarios")
    .select("total_visitas, pontos, posicao")
    .eq("user_id", user.id)
    .single();

  if (error) {
    console.error("Erro ao carregar resumo:", error);
    return;
  }

  const elTotalLocais = document.getElementById("totalLocais");
  if (elTotalLocais) {
    elTotalLocais.textContent = data?.total_visitas || 0;
  }

  const elPontuacao = document.getElementById("pontuacaoUsuario");
  if (elPontuacao) {
    elPontuacao.textContent = data?.pontos || 0;
  }

  const elPosicao = document.getElementById("posicaoUsuario");
  if (elPosicao) {
    elPosicao.textContent = data?.posicao || "-";
  }
}

// --- REGRAS ---
function carregarRegras() {
  const container = document.getElementById("regras");

  const regulamento = [
    {
      titulo: "Capítulo I – Disposições Gerais",
      conteudo: `
      <p>Esta aplicação possui caráter exclusivamente recreativo e informativo, destinada ao registro voluntário de visitas realizadas pelos usuários aos estabelecimentos participantes do Festival Gastronômico de Teresópolis.</p>

      <p>A aplicação é desenvolvida e mantida de forma independente e NÃO possui qualquer vínculo institucional, comercial, operacional ou jurídico com a Prefeitura Municipal de Teresópolis, Secretaria Municipal de Turismo e Lazer, organizadores oficiais do Festival ou quaisquer entidades públicas relacionadas ao evento.</p>

      <p>As informações disponibilizadas na plataforma têm finalidade meramente complementar e não substituem regulamentos, comunicados ou canais oficiais eventualmente disponibilizados pelos organizadores do Festival.</p>

      <p>A utilização da plataforma implica a aceitação integral deste Regulamento.</p>
    `,
    },
    {
      titulo: "Capítulo II – Cadastro e Utilização da Plataforma",
      conteudo: `
      <p>O uso da aplicação é voluntário e gratuito.</p>

      <p>O usuário é responsável pela veracidade das informações fornecidas durante o cadastro e utilização da plataforma.</p>

      <p>Cada usuário deverá utilizar apenas uma conta pessoal, sendo vedado o compartilhamento de credenciais ou a utilização de contas de terceiros.</p>

      <p>O desenvolvedor poderá suspender ou remover contas que apresentem indícios de uso indevido, fraude ou descumprimento deste Regulamento.</p>
    `,
    },
    {
      titulo: "Capítulo III – Registro de Visitas e Check-in",
      conteudo: `
      <p>Os registros de visitas e check-ins realizados na aplicação possuem finalidade exclusivamente recreativa e de acompanhamento pessoal do usuário.</p>

      <p>Os registros efetuados na plataforma não possuem validade oficial perante os organizadores do Festival ou qualquer órgão público.</p>

      <p>O usuário declara que os registros realizados correspondem a visitas efetivamente realizadas.</p>

      <p>O desenvolvedor poderá remover registros considerados inconsistentes, fraudulentos ou realizados em desacordo com as regras da plataforma.</p>
    `,
    },
    {
      titulo: "Capítulo IV – Classificação e Rankings",
      conteudo: `
      <p>Os rankings, classificações ou estatísticas, estes terão caráter exclusivamente recreativo.</p>

      <p>As classificações serão determinadas pelos critérios definidos internamente pela aplicação, podendo considerar data, horário ou quantidade de registros efetuados.</p>

      <p>Registros que afetem a integridade das classificações poderão ser removidos ou revisados.</p>
    `,
    },
    {
      titulo: "Capítulo V – Premiações e Benefícios",
      conteudo: `
      <p>A utilização da aplicação não garante qualquer prêmio, benefício, vantagem econômica ou reconhecimento oficial.</p>

      <p>A participação na plataforma não gera qualquer vínculo com programas, concursos ou premiações eventualmente promovidos pelos organizadores oficiais do Festival.</p>
    `,
    },
    {
      titulo: "Capítulo VI – Das Penalidades",
      conteudo: `
      <p>O usuário que praticar atos que comprometam a segurança, estabilidade ou finalidade da plataforma poderá sofrer sanções administrativas.</p>

      <p>Constituem infrações, dentre outras:</p>

      <ul>
        <li>Fornecimento de informações falsas;</li>
        <li>Criação de múltiplas contas para obtenção de vantagens indevidas;</li>
        <li>Tentativas de manipulação dos rankings ou registros;</li>
        <li>Utilização de robôs, scripts automatizados ou ferramentas destinadas a alterar o funcionamento normal da plataforma;</li>
        <li>Compartilhamento indevido de credenciais de acesso.</li>
      </ul>

      <p>As penalidades poderão incluir advertência, remoção de registros, suspensão temporária da conta ou bloqueio definitivo de acesso.</p>
    `,
    },
    {
      titulo: "Capítulo VII – Proteção de Dados e Privacidade",
      conteudo: `
      <p>Os dados pessoais eventualmente coletados serão tratados em conformidade com a Lei nº 13.709/2018 (Lei Geral de Proteção de Dados - LGPD).</p>

      <p>Serão coletados apenas os dados estritamente necessários para o funcionamento da plataforma, autenticação dos usuários e registro das atividades realizadas.</p>

      <p>Os dados não serão comercializados, alugados ou compartilhados com terceiros para fins publicitários ou comerciais.</p>

      <p>O compartilhamento de informações somente ocorrerá quando exigido por obrigação legal, determinação judicial ou para proteção da segurança da plataforma.</p>

      <p>O usuário poderá solicitar a exclusão de sua conta e dos dados associados, observadas as obrigações legais de retenção eventualmente aplicáveis.</p>
    `,
    },
    {
      titulo: "Capítulo VIII – Limitação de Responsabilidade",
      conteudo: `
      <p>A plataforma é disponibilizada no estado em que se encontra, podendo ocorrer indisponibilidades temporárias, falhas técnicas ou interrupções de funcionamento.</p>

      <p>Não há garantia de disponibilidade contínua e ininterrupta dos serviços.</p>

      <p>Os próprios usuários são responsáveis pelas decisões tomadas com base nas informações disponibilizadas na plataforma.</p>

      <p>A utilização da aplicação não cria qualquer relação contratual com os estabelecimentos participantes do Festival ou com os organizadores oficiais do evento.</p>
    `,
    },
    {
      titulo: "Capítulo IX – Disposições Finais",
      conteudo: `
      <p>Este Regulamento poderá ser alterado a qualquer momento para adequação legal, técnica ou operacional.</p>

      <p>As alterações entrarão em vigor após sua publicação na própria plataforma.</p>

      <p>Os casos omissos serão resolvidos pelo desenvolvedor da aplicação, observada a legislação aplicável.</p>
    `,
    },
  ];

  container.innerHTML = regulamento
    .map(
      (secao) => `
    <div class="col-12">
      <div class="card clean-card shadow-sm border-0" style="border-radius: 24px;">
        <div class="card-body p-2">
          <h6 class="fw-bold mb-2">
            ${secao.titulo}
          </h6>
          <div class="categoria-text" style="font-size: 0.9rem; line-height: 1.6; opacity: 0.9;">
            ${secao.conteudo}
          </div>
        </div>
      </div>
    </div>
  `,
    )
    .join("");
}

// --- RANKING GERAL ---
function animarRanking(index, pontos) {
  const maxPontos = 23;

  const progressBar = document.getElementById(`progress-${index}`);
  const pointsLabel = document.getElementById(`points-${index}`);

  if (!progressBar || !pointsLabel) return;

  const percentual = Math.min((pontos / maxPontos) * 100, 100);

  // anima barra
  progressBar.style.width = percentual + "%";

  // anima contador
  let atual = 0;
  const incremento = Math.max(1, Math.ceil(pontos / 30));

  const intervalo = setInterval(() => {
    atual += incremento;

    if (atual >= pontos) {
      atual = pontos;
      clearInterval(intervalo);
    }

    pointsLabel.textContent = `${atual} pontos`;
  }, 20);
}

async function carregarRanking() {
  const container = document.getElementById("ranking");
  if (!container) return;

  container.innerHTML = `
    <div class="placeholder-glow">
      <span class="placeholder col-12 mb-2"></span>
      <span class="placeholder col-10 mb-2"></span>
      <span class="placeholder col-8"></span>
    </div>
  `;

  try {
    const { data: ranking, error } = await supabase
      .from("ranking_usuarios")
      .select("*")
      .order("posicao", { ascending: true });

    if (error) throw error;

    window.rankingUsuarios = ranking;
    window.rankingMap = new Map(ranking.map((r) => [r.user_id, r]));

    // salvar posição no localstorage
    ranking.forEach((r) => {
      const key = `posicao_${r.user_id}`;
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, r.posicao);
      }
    });

    if (!ranking || ranking.length === 0) {
      container.innerHTML =
        '<div class="text-center p-4 text-muted">Nenhum participante ainda.</div>';
      return;
    }

    let html = '<div class="ranking-list">';

    container.innerHTML = "";
    const list = document.createElement("div");
    list.className = "ranking-list";

    ranking.forEach((r, index) => {
      let rankClass = "";
      let icon = "";

      if (r.posicao === 1) {
        rankClass = "rank-1";
        icon = '<i class="bi bi-trophy-fill text-warning ms-1"></i>';
      } else if (r.posicao === 2) {
        rankClass = "rank-2";
      } else if (r.posicao === 3) {
        rankClass = "rank-3";
      }

      const item = document.createElement("div");
      item.className = `ranking-item ${rankClass} fade-in-up`;

      // efeito cascata
      item.style.animationDelay = `${index * 0.08}s`;

      item.innerHTML = `
        <div class="ranking-pos">${r.posicao}º</div>

        <div class="ranking-info w-100">
          <div class="d-flex justify-content-between align-items-center">
            <span class="ranking-name">
              ${r.nome} ${icon}
            </span>
            <span class="ranking-points" id="points-${index}">
              0 pontos
            </span>
          </div>

          <div class="ranking-progress">
            <div 
              class="ranking-progress-bar" 
              id="progress-${index}">
            </div>
          </div>
        </div>
      `;

      list.appendChild(item);

      setTimeout(() => {
        animarRanking(index, r.pontos);
      }, index * 100);
    });

    container.appendChild(list);
  } catch (error) {
    console.error("Erro ao carregar ranking:", error);
    container.innerHTML =
      '<div class="alert alert-danger">Erro ao carregar ranking.</div>';
  }
}

// --- RANKINK DO USUÁRIO ---
async function carregarRankingUsuario() {
  if (!window.supabase) return;

  const user = requireUser();
  if (!user) return;

  const { data, error } = await supabase
    .from("ranking_usuarios")
    .select("posicao, total_visitas")
    .eq("user_id", user.id)
    .maybeSingle();

  const el = document.getElementById("rankingUsuario");

  if (!el) {
    console.warn("Elemento #rankingUsuario não encontrado.");
    return;
  }

  if (error) {
    console.error("Erro ao carregar ranking:", error);
    el.textContent = "Erro ao carregar ranking";
    return;
  }

  if (!data || data.total_visitas === 0) {
    el.textContent = "-";
    return;
  }

  el.textContent = `${data.posicao}º`;
}

// --- RESUMO ---
function atualizarResumo(totalLocais, pontuacao) {
  const locaisEl = document.getElementById("totalLocais");
  const pontosEl = document.getElementById("pontuacaoUsuario");
  const locaisIcon = locaisEl.previousElementSibling;
  const pontosIcon = pontosEl.previousElementSibling;

  locaisEl.textContent = totalLocais;
  pontosEl.textContent = pontuacao;

  locaisIcon.classList.add("animate");
  pontosIcon.classList.add("animate");
  setTimeout(() => {
    locaisIcon.classList.remove("animate");
    pontosIcon.classList.remove("animate");
  }, 600);
}

// --- ALBUM DE SELOS ---
function renderLocalCard(local, locaisVisitados = []) {
  const visitado = locaisVisitados.includes(local.id);
  const temImagem = !!local.imagem_url;

  const col = document.createElement("div");
  col.className = "col-4 col-md-3 col-lg-2 text-center mb-3";

  const wrapper = document.createElement("div");
  wrapper.className = "d-flex justify-content-center";

  const circle = document.createElement("div");
  circle.className = `
    selo-card
    shadow-sm border 
    d-flex align-items-center justify-content-center
    ${visitado ? "border-warning border-3" : "border-light"}
  `;
  circle.style.backgroundColor = temImagem ? "transparent" : "#f1f3f5";
  circle.style.fontSize = "0.9rem"; // mesmo tamanho para todos
  circle.style.textAlign = "center";
  circle.style.padding = "5px";
  circle.style.wordBreak = "break-word"; // quebra se for necessário

  if (temImagem) {
    const img = document.createElement("img");
    img.src = local.imagem_url;
    img.className = `w-100 h-100 object-fit-contain ${visitado ? "" : "opacity-50"}`;

    if (!visitado) {
      img.style.filter = "grayscale(100%)";
    }

    img.onerror = () => {
      circle.innerHTML = renderFallback(local.nome);
    };

    circle.appendChild(img);
  } else {
    const nomeEl = document.createElement("span");
    nomeEl.textContent = local.nome;
    nomeEl.style.fontSize = "0.9rem"; // mesmo tamanho fixo
    nomeEl.style.lineHeight = "1.1"; // melhor alinhamento
    nomeEl.style.whiteSpace = "pre-wrap"; // permite quebra de linha se necessário
    nomeEl.style.overflow = "hidden";
    nomeEl.style.textOverflow = "ellipsis";

    circle.appendChild(nomeEl);
  }

  wrapper.appendChild(circle);
  col.appendChild(wrapper);

  return col;
}

function renderFallback(nome) {
  return `
    <div class="d-flex flex-column align-items-center justify-content-center text-muted px-2">
      <i class="bi bi-geo-alt-fill fs-4"></i>
      <span class="small text-center fw-semibold mt-1">
        ${nome}
      </span>
    </div>
  `;
}

function animarCartela(concluidas, total) {
  const maxCirc = 188; // atualizado
  const percentual = total > 0 ? concluidas / total : 0;

  const circle = document.getElementById("circleProgress");
  const text = document.getElementById("circleText");
  const bar = document.querySelector(".progress-bar");

  if (!circle || !text || !bar) return;

  const offset = maxCirc - maxCirc * percentual;

  circle.style.strokeDashoffset = offset;
  bar.style.width = `${percentual * 100}%`;

  let atual = 0;
  const alvo = Math.round(percentual * 100);

  if (alvo <= 0) {
    text.textContent = "0%";
    circle.style.strokeDashoffset = maxCirc;
    bar.style.width = "0%";
    return;
  }

  const intervalo = setInterval(() => {
    atual++;
    text.textContent = atual + "%";
    if (atual >= alvo) clearInterval(intervalo);
  }, 15);
}

// --- ATUALIZAR PROGRESSO DO USUÁRIO NA PÁGINA INICIAL ---
async function obterProgressoUsuario() {
  const user = requireUser();
  if (!user) return null;

  const [locaisResult, checkinsResult] = await Promise.all([
    supabase.from("locais").select("id, nome, imagem_url").order("nome"),

    supabase.from("checkins").select("local_id").eq("user_id", user.id),
  ]);

  if (locaisResult.error) throw locaisResult.error;
  if (checkinsResult.error) throw checkinsResult.error;

  const locais = locaisResult.data || [];
  const checkins = checkinsResult.data || [];

  const locaisVisitados = checkins.map((c) => c.local_id);

  return {
    locais,
    checkins,
    locaisVisitados,
    total: locais.length,
    concluidas: locaisVisitados.length,
    percentual:
      locais.length > 0 ? (locaisVisitados.length / locais.length) * 100 : 0,
  };
}

async function atualizarProgressoFestival(progresso) {
  const user = requireUser();
  if (!user) return;

  const badge = document.getElementById("festivalBadge");
  const progress = document.getElementById("festivalProgress");
  const texto = document.getElementById("festivalTexto");

  if (!badge || !progress || !texto) return;

  const data = progresso || (await obterProgressoUsuario());
  if (!data) return;

  const { total, concluidas, percentual } = data;

  const faltam = total - concluidas;

  badge.textContent = `${concluidas} de ${total} visitadas`;
  progress.style.width = `${percentual}%`;

  texto.textContent =
    faltam > 0
      ? `Faltam ${faltam} pratos para completar sua jornada.`
      : "🎉 Parabéns! Você completou o festival.";
}

// --- CARREGAR SELOS E PROGRESSO NA TELA SELOS ---
async function carregarSelos(progresso) {
  if (!window.supabase) return;

  const user = requireUser();
  if (!user) return;

  const container = document.getElementById("selo");
  const header = document.getElementById("seloHeader");

  if (!container || !header) return;

  const data = progresso || (await obterProgressoUsuario());
  if (!data) return;

  const { locais, locaisVisitados, total, concluidas } = data;

  header.innerHTML = `
    <div class="d-flex align-items-center justify-content-between">
      <div class="flex-grow-1">
        <h6 class="fw-bold mb-1">
          <i class="bi bi-images me-2"></i> Minhas Conquistas
        </h6>

        <small class="text-muted">
          ${concluidas} de ${total} restaurantes visitados
        </small>

        <div class="progress mt-2" style="height:6px;">
          <div class="progress-bar bg-success" style="width:0%"></div>
        </div>
      </div>

      <div class="progress-circle ms-3">
        <svg width="70" height="70">
          <circle class="progress-bg" cx="35" cy="35" r="30"></circle>
          <circle class="progress-fill" id="circleProgress" cx="35" cy="35" r="30"></circle>
        </svg>
        <div class="progress-text" id="circleText">0%</div>
      </div>
    </div>
  `;

  setTimeout(() => animarCartela(concluidas, total), 100);

  container.innerHTML = "";

  locais.forEach((local, index) => {
    const card = renderLocalCard(local, locaisVisitados);
    card.classList.add("fade-in-up", "selo-anim");
    card.style.animationDelay = `${index * 0.07}s`;
    container.appendChild(card);
  });

  if (concluidas === total && total > 0) {
    header.innerHTML += `
      <div class="mt-2 text-success fw-semibold">
        <i class="bi bi-award-fill me-1"></i>
        Cartela Completa!
      </div>
    `;
  }
}

// --- PERFIL ---
function monitorarAlteracoesPerfil() {
  const nomeInput = document.getElementById("nomeCompleto");
  const cpfInput = document.getElementById("cpf");
  const instagramInput = document.getElementById("instagram");
  const btnSalvar = document.getElementById("btnSalvar");

  function verificarAlteracoes() {
    const nome = nomeInput.value.trim();
    const cpf = cpfInput.value.trim();
    const instagram = instagramInput.value.trim().replace("@", "");

    houveAlteracao =
      nome !== perfilOriginal.nome ||
      cpf !== perfilOriginal.cpf ||
      instagram !== perfilOriginal.instagram;

    btnSalvar.disabled = !houveAlteracao;
  }

  nomeInput.addEventListener("input", verificarAlteracoes);
  cpfInput.addEventListener("input", verificarAlteracoes);
  instagramInput.addEventListener("input", verificarAlteracoes);
}

async function carregarPerfil() {
  if (!window.supabase) return;

  const user = requireUser();
  if (!user) return;

  document.getElementById("email").value = user.email || "";

  const { data: detalhes } = await supabase
    .from("profiles")
    .select("nome, cpf, instagram")
    .eq("id", user.id)
    .single();

  if (detalhes) {
    document.getElementById("nomeCompleto").value = detalhes.nome || "";
    document.getElementById("cpf").value = detalhes.cpf || "";
    document.getElementById("instagram").value = detalhes.instagram || "";

    perfilOriginal = {
      nome: detalhes.nome || "",
      cpf: detalhes.cpf || "",
      instagram: detalhes.instagram || "",
    };
  } else {
    perfilOriginal = {
      nome: "",
      cpf: "",
      instagram: "",
    };
  }

  monitorarAlteracoesPerfil();
}

async function salvarPerfil(event) {
  event.preventDefault();

  if (!window.supabase) return;

  const btnSalvar = document.getElementById("btnSalvar");
  const nomeInput = document.getElementById("nomeCompleto");
  const cpfInput = document.getElementById("cpf");
  const instagramInput = document.getElementById("instagram");

  const nome = nomeInput.value.trim();
  const cpf = cpfInput.value.trim();
  const instagram = instagramInput.value.trim().replace("@", "");

  // ===== VALIDAÇÕES =====
  let valido = true;

  if (nome.length < 3) {
    nomeInput.classList.add("is-invalid");
    valido = false;
  } else {
    nomeInput.classList.remove("is-invalid");
    nomeInput.classList.add("is-valid");
  }

  if (cpf && !validarCPF(cpf)) {
    cpfInput.classList.add("is-invalid");
    valido = false;
  } else {
    cpfInput.classList.remove("is-invalid");
    if (cpf) cpfInput.classList.add("is-valid");
  }

  if (!valido) return;

  // ===== UX BOTÃO LOADING =====
  btnSalvar.disabled = true;
  btnSalvar.innerHTML = `
    <span class="spinner-border spinner-border-sm me-2"></span>
    Salvando...
  `;

  const user = requireUser();
  if (!user) return mostrarErroBotao(btnSalvar);

  try {
    const { error } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        nome,
        cpf,
        instagram,
      },
      { onConflict: "id" },
    );

    if (error) throw error;

    // ===== SUCESSO =====
    btnSalvar.classList.remove("btn-primary");
    btnSalvar.classList.add("btn-success");
    btnSalvar.innerHTML = `
      <i class="bi bi-check-lg me-2"></i>
      Sucesso
    `;

    perfilOriginal = {
      nome,
      cpf,
      instagram,
    };

    houveAlteracao = false;
  } catch (err) {
    console.error(err);
    mostrarErroBotao(btnSalvar);
    return;
  }

  setTimeout(() => {
    btnSalvar.disabled = false;
    btnSalvar.classList.remove("btn-success");
    btnSalvar.classList.add("btn-primary");
    btnSalvar.innerHTML = `
      <i class="bi bi-save me-2"></i>
      Salvar
    `;

    btnSalvar.disabled = true;
  }, 2500);
}

function mostrarErroBotao(btn) {
  btn.classList.remove("btn-primary");
  btn.classList.add("btn-danger");
  btn.innerHTML = `
    <i class="bi bi-x-lg me-2"></i>
    Erro ao salvar
  `;

  setTimeout(() => {
    btn.disabled = false;
    btn.classList.remove("btn-danger");
    btn.classList.add("btn-primary");
    btn.innerHTML = `
      <i class="bi bi-save me-2"></i>
      Salvar
    `;
  }, 2500);
}

function mostrarErro(btn) {
  btn.classList.remove("btn-secondary");
  btn.classList.add("btn-danger");
  btn.innerHTML = `
    <i class="bi bi-x-lg me-2"></i>
    Erro ao salvar
  `;

  setTimeout(() => {
    btn.disabled = false;
    btn.classList.remove("btn-danger");
    btn.classList.add("btn-primary");
    btn.innerHTML = `
      <i class="bi bi-save me-2"></i>
      Salvar
    `;
  }, 3000);
}

// --- ULTIMAS ATIVIDADES ---
async function carregarAtividades(limit = 10) {
  if (!window.supabase) return;

  const { data, error } = await supabase
    .from("checkins")
    .select(`
      created_at,
      user_id,
      local_id,
      locais ( nome ),
      profiles ( nome )
    `)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Erro ao carregar atividades:", error);
    return;
  }

  const container = document.getElementById("ultimasAtividades");

  if (!container) return;

  container.innerHTML = "";

  (data || []).forEach((atividade, index) => {
    const usuario = atividade.profiles?.nome || "Usuário";

    const local =
      atividade.locais?.nome ||
      `Local #${atividade.local_id}`;

    const dataVisita = new Date(
      atividade.created_at
    ).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });

    const div = document.createElement("div");

    div.className =
      "atividade anim-card d-flex align-items-start gap-2 border-bottom p-2 mb-1 fade-in-up";

    div.style.animationDelay = `${index * 0.05}s`;

    div.innerHTML = `
      <div>
        <div>
          <strong>${escapeHtml(usuario)}</strong> visitou
          <strong>${escapeHtml(local)}</strong>
        </div>

        <div>
          <small class="text-muted">
            ${dataVisita}
          </small>
        </div>
      </div>
    `;

    container.appendChild(div);
  });

  carregarResumo();
  carregarRankingUsuario();
}

// --- LOCAIS MAIS VISITADOS ---
async function carregarLocaisMaisVisitados(limit = 5) {
  const { data, error } = await supabase
    .from("ranking_locais")
    .select("*")
    .limit(limit);

  if (error) {
    console.error(error);
    return;
  }

  const container = document.getElementById("ultimosLocais");
  if (!container) return;

  container.innerHTML = "";

  data.forEach((local, index) => {
    const div = document.createElement("div");

    div.className =
      "anim-card d-flex justify-content-between align-items-center border-bottom p-2 mb-1 fade-in-up";

    // atraso progressivo
    div.style.animationDelay = `${index * 0.08}s`;

    div.innerHTML = `
      <div>
        <strong>${index + 1}º</strong> ${escapeHtml(local.nome)}
      </div>
      <span class="badge bg-primary rounded-pill">
        ${local.total_visitas} visita(s)
      </span>
    `;

    container.appendChild(div);
  });
}

// pequena função para escapar texto (evita injeção)
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function obterLocalizacao() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocalização não suportada"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        reject(err);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  });
}

async function processarQRCode(qrContent, localId) {
  console.log("Conteúdo lido:", qrContent);
  const user = requireUser();
  if (!user) return;

  let parsed;

  try {
    parsed = JSON.parse(qrContent);
    console.log("JSON convertido:", parsed);
  } catch (e) {
    console.error("Erro ao converter JSON:", e);
    alert("QR inválido.");
    return;
  }

  if (parsed.type !== "checkin") {
    alert("QR inválido.");
    return;
  }

  if (parsed.localId !== localId) {
    alert("Este QR não pertence a este local.");
    return;
  }

  try {
    // pega geolocalização antes de registrar
    const { lat, lng } = await obterLocalizacao();

    const { error } = await supabase.rpc("registrar_checkin", {
      p_local_id: localId,
      p_user_lat: lat,
      p_user_lng: lng,
    });

    if (error) throw error;

    // atualiza UI a partir do servidor (fonte da verdade)
    await carregarLocais();
    await carregarResumo?.();
    await carregarRankingUsuario?.();
  } catch (err) {
    console.error("Erro no check-in:", err);
    alert(err.message || "Não foi possível realizar check-in");
  }
}

let qrScanner = null;

async function abrirScanner(localId) {
  const modal = new bootstrap.Modal(document.getElementById("qrModal"));
  modal.show();

  const reader = new Html5Qrcode("qr-reader");
  qrScanner = reader;

  try {
    await reader.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: 250 },

      async (decodedText) => {
        try {
          await reader.stop();
        } catch (e) {
          console.warn("Erro ao parar scanner:", e);
        }

        modal.hide();

        await processarQRCode(decodedText, localId);
      },

      () => {
        // ignora erros de leitura contínua
      },
    );
  } catch (err) {
    console.error("Erro ao iniciar câmera:", err);
    modal.hide();
  }
}

// --- RECOMENDAÇÕES DE PRÓXIMA PADARIA ---
function calcularDistancia(lat1, lon1, lat2, lon2) {
  const R = 6371;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

async function carregarProximaPadaria() {
  const user = requireUser();
  if (!user) return;

  const { lat, lng } = await obterLocalizacao();

  const [{ data: locais }, { data: checkins }] = await Promise.all([
    supabase.from("locais").select("*"),

    supabase.from("checkins").select("local_id").eq("user_id", user.id),
  ]);

  const visitados = new Set(checkins.map((c) => c.local_id));

  if (visitados.size === 0) {
    renderizarPrimeiraVisita();
    return;
  }

  const naoVisitados = locais.filter((local) => !visitados.has(local.id));

  if (!naoVisitados.length) {
    renderizarFestivalCompleto();
    return;
  }

  const ordenados = naoVisitados
    .map((local) => ({
      ...local,
      distancia: calcularDistancia(lat, lng, local.latitude, local.longitude),
    }))
    .sort((a, b) => a.distancia - b.distancia);

  renderizarRecomendacao(ordenados[0]);
}

function renderizarRecomendacao(local) {
  document.getElementById("proximaPadariaNome").textContent = local.nome;

  document.getElementById("proximaPadariaDistancia").textContent =
    `Aproximadamente ${local.distancia.toFixed(1)} km de você`;

  document.getElementById("proximaPadariaImagem").src =
    local.imagem_url || "pin.png";

  document.getElementById("btnLocalizacao").onclick = () => {
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${local.latitude},${local.longitude}`,
    );
  };
}

function renderizarPrimeiraVisita() {
  document.getElementById("recomendacaoLabel").textContent = "Bem-vindo";

  document.getElementById("proximaPadariaNome").textContent =
    "Comece sua jornada!";

  document.getElementById("proximaPadariaDistancia").textContent =
    "Visite sua primeira padaria participante e faça seu primeiro check-in.";

  document.getElementById("proximaPadariaImagem").src = "pin.png";

  const btn = document.getElementById("btnLocalizacao");

  btn.textContent = "Explorar Restaurantes";

  btn.onclick = () => {
    loadPage("locais");
  };
}

async function carregarComunidade() {
  if (!window.supabase) return;

  try {
    const [
      { count: participantes },
      { count: visitas },
      { count: locais },
      { count: visitasHoje },
    ] = await Promise.all([
      supabase.from("profiles").select("*", { count: "exact", head: true }),

      supabase.from("checkins").select("*", { count: "exact", head: true }),

      supabase.from("locais").select("*", { count: "exact", head: true }),

      supabase
        .from("checkins")
        .select("*", { count: "exact", head: true })
        .gte(
          "created_at",
          new Date().toISOString().split("T")[0] + "T00:00:00",
        ),
    ]);

    document.getElementById("totalParticipantes").textContent =
      participantes || 0;

    document.getElementById("totalVisitas").textContent = visitas || 0;

    document.getElementById("totalLocaisComunidade").textContent = locais || 0;

    document.getElementById("visitasHoje").textContent = visitasHoje || 0;
  } catch (err) {
    console.error("Erro ao carregar comunidade:", err);
  }
}

// --- COMPARTILHAMENTO POR WHATSAPP ---
let compartilhamentoInicializado = false;

function inicializarCompartilhamento() {
  const fabWrapper = document.getElementById("fabCompartilharWrapper");
  const btn = document.getElementById("btnCompartilhar");
  const modalEl = document.getElementById("modalCompartilhar");

  if (!fabWrapper || !btn || !modalEl) return;

  btn.onclick = () => {
    preencherModalCompartilhamento();

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
  };

  let lastScroll = window.scrollY;

  window.addEventListener("scroll", () => {
    const currentScroll = window.scrollY;

    if (currentScroll > lastScroll && currentScroll > 80) {
      fabWrapper.classList.add("hide");
    } else {
      fabWrapper.classList.remove("hide");
    }

    lastScroll = currentScroll;
  });
}

function preencherModalCompartilhamento() {
  if (!window.rankingMap || !currentUser) return;

  const participante = window.rankingMap.get(currentUser.id);

  if (!participante) return;

  const posicaoAtual = participante.posicao;

  const chavePosicaoAnterior = `posicao_${currentUser.id}`;
  const posicaoAnterior = Number(localStorage.getItem(chavePosicaoAnterior));

  let textoFooter = "Sem variação hoje";

  if (posicaoAnterior) {
    const diff = posicaoAnterior - posicaoAtual;

    if (diff > 0) {
      textoFooter = `📈 Subiu no ranking hoje +${diff} posição${diff > 1 ? "es" : ""}`;
    } else if (diff < 0) {
      textoFooter = `📉 Caiu no ranking ${Math.abs(diff)} posição${Math.abs(diff) > 1 ? "es" : ""}`;
    } else {
      textoFooter = `➡️ Manteve a posição`;
    }
  }

  document.getElementById("sharePosicao").textContent = `${posicaoAtual}º`;

  document.getElementById("shareNome").textContent = participante.nome;

  document.getElementById("sharePontos").textContent =
    `${participante.pontos} pontos`;

  document.getElementById("shareLocaisVisitados").textContent =
    `${participante.total_visitas} locais visitados`;

  document.querySelector(".share-footer").textContent = textoFooter;

  // salva posição atual para próxima comparação
  localStorage.setItem(chavePosicaoAnterior, posicaoAtual);
}

function compartilharWhatsApp() {
  if (!window.rankingMap || !currentUser) return;

  const participante = window.rankingMap.get(currentUser.id);
  if (!participante) return;

  const texto = `🏆 Festival Gastronômico 2026

  📍 Minha colocação: ${participante.posicao}º
  ⭐ Pontos: ${participante.pontos}
  🍰 Locais visitados: ${participante.total_visitas}

  Confira o ranking do festival!`;

  const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;

  window.open(url, "_blank");
}

async function compartilharImagem() {
  const card = document.querySelector(".share-preview");

  const canvas = await html2canvas(card, {
    scale: 3,
  });

  canvas.toBlob(async (blob) => {
      const file = new File([blob], "ranking-festival-gastronomico-2026.png", {
      type: "image/png",
    });

    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        title: "Festival Gastronômico 2026",
        files: [file],
      });
    }
  });
}

// =========================
// SPA - NAVEGAÇÃO
// =========================
function atualizarNavAtiva(page) {
  const navButtons = document.querySelectorAll(".app-nav .btn");

  navButtons.forEach((btn) => btn.classList.remove("active"));

  const activeBtn = document.querySelector(
    `.app-nav .btn[data-page="${page}"]`,
  );

  if (activeBtn) activeBtn.classList.add("active");
}

async function executarPagina(page) {
  const pages = {
    home: async () => {
      const progresso = await obterProgressoUsuario();

      await Promise.all([
        carregarSelos(progresso),
        atualizarProgressoFestival(progresso),
        carregarAtividades(),
        carregarLocaisMaisVisitados(),
        carregarProximaPadaria(),
        carregarComunidade(),
      ]);
    },

    locais: async () => {
      await carregarLocais();
      inicializarBuscaLocais();
    },

    regras: carregarRegras,

    ranking: async () => {
      await carregarRanking();
      inicializarCompartilhamento();
    },

    selos: carregarSelos,
    
    profile: async () => {
      await carregarPerfil();
      const form = document.getElementById("formPerfil");
      if (form) form.addEventListener("submit", salvarPerfil);
    },
  };

  if (pages[page]) {
    await pages[page]();
  }
}

let currentPage = null;
let pageController = null;
const pageCache = {};

async function loadPage(page, addToHistory = true) {
  const appMain = document.getElementById("appMain");
  if (!appMain || currentPage === page) return;

  try {
    pageController?.abort();
    pageController = new AbortController();
    const signal = pageController.signal;

    let html = pageCache[page];

    if (!html) {
      const res = await fetch(`${page}.html`, { signal });
      if (!res.ok) throw new Error("Erro ao buscar página");
      html = await res.text();
      pageCache[page] = html;
    }

    // troca instantânea
    appMain.innerHTML = html;
    atualizarNavAtiva(page);

    if (addToHistory) {
      history.pushState({ page }, "", page === "home" ? "/" : `/${page}`);
    }

    currentPage = page;

    // NÃO espera dados
    executarPagina(page);
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Erro ao carregar página:", err);
    }
  }
}

navButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const page = btn.getAttribute("data-page");
    loadPage(page);
  });
});

window.addEventListener("popstate", () => {
  const path = window.location.pathname.replace("/", "") || "home";
  loadPage(path, false);
});

// =========================
// INICIALIZAÇÃO
// =========================
document.addEventListener("DOMContentLoaded", async () => {
  if (!window.supabase) {
    console.error("Supabase não carregado");
    return;
  }

  await initUser(); // inicializa o usuário

  await checkUser();

  let path = window.location.pathname.replace("/", "");

  if (!path || path === "index.html") {
    path = "home";
  }

  await loadPage(path, false);
});
