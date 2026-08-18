import dotenv from "dotenv";
dotenv.config({ path: ".env" });

import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

const dados = JSON.parse(
  fs.readFileSync("./estabelecimentos.json", "utf-8")
);

async function seed() {
  const payload = dados.map(local => ({
    nome: local.nome,
    endereco: local.endereco,
    horario: local.horario,
    telefones: local.telefone,
    instagram: local.instagram,
    image_url: local.image_url,
    sabores: local.sabores,
    descricao: local.descricao,
    latitude: local.latitude,
    longitude: local.longitude
  }));

  const { error } = await supabase.from("locais").insert(payload);

  if (error) {
    console.error("Erro ao inserir dados:", error);
    return;
  }

  console.log("Banco populado com sucesso.");
}


seed();
