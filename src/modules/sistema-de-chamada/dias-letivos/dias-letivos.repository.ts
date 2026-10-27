import type {
  IDiaLetivoResponse,
  StatusDiaLetivo,
  TurnoDiaLetivo,
} from "./dias-letivos.types";

import db = require("../../../config/db");
const { pool } = db;

const STATUS_PARA_BANCO: Record<StatusDiaLetivo, string> = {
  Normal: "normal",
  Feriado: "feriado",
  Cancelado: "cancelado",
  Nivelamento: "nivelamento",
};

const STATUS_DO_BANCO: Record<string, StatusDiaLetivo> = {
  normal: "Normal",
  feriado: "Feriado",
  cancelado: "Cancelado",
  nivelamento: "Nivelamento",
};

const TURNO_DO_BANCO: Record<string, TurnoDiaLetivo> = {
  vespertino: "Vespertino",
  noturno: "Noturno",
};

// valor desconhecido no banco (ex.: dado inserido a mao) vira erro explicito, e nao um dado errado na tela
function converterStatus(valor: string | null): StatusDiaLetivo {
  const status = valor ? STATUS_DO_BANCO[valor.toLowerCase()] : undefined;
  if (!status)
    throw new Error(`Status de dia letivo desconhecido no banco: ${valor}`);
  return status;
}

function converterTurno(valor: string | null): TurnoDiaLetivo {
  const turno = valor ? TURNO_DO_BANCO[valor.toLowerCase()] : undefined;
  if (!turno)
    throw new Error(`Turno de dia letivo desconhecido no banco: ${valor}`);
  return turno;
}

// queries

// `data::text` devolve "YYYY-MM-DD", sem isso o pg entrega um objeto Date (com horario e fuso)
// $1 (mes) e $2 (ano) sao opcionais: quando NULL, nao filtram
const LISTAR_DIAS_LETIVOS = `
  SELECT id, data::text AS data, turno, status
  FROM atenadados.dias_letivos
  WHERE lower(turno) IN ('vespertino', 'noturno')
    AND ($1::int IS NULL OR EXTRACT(MONTH FROM data) = $1::int)
    AND ($2::int IS NULL OR EXTRACT(YEAR FROM data) = $2::int)
  ORDER BY data, turno
`;

const ATUALIZAR_STATUS_DIA_LETIVO = `
  UPDATE atenadados.dias_letivos
  SET status = $2
  WHERE id = $1
`;

// lista os dias letivos, opcionalmente filtrando por mes (1-12) e/ou ano
async function listarDiasLetivos(
  mes?: number,
  ano?: number,
): Promise<IDiaLetivoResponse[]> {
  const { rows } = await pool.query(LISTAR_DIAS_LETIVOS, [
    mes ?? null,
    ano ?? null,
  ]);

  return rows.map((linha) => ({
    id: linha.id,
    data: linha.data,
    turno: converterTurno(linha.turno),
    status: converterStatus(linha.status),
  }));
}

// atualiza o status de um dia letivo. devolve false se nao existe dia com esse id.
// o id precisa ser um uuid valido, senao o Postgres rejeita a query
async function atualizarStatusDiaLetivo(
  id: string,
  status: StatusDiaLetivo,
): Promise<boolean> {
  const { rowCount } = await pool.query(ATUALIZAR_STATUS_DIA_LETIVO, [
    id,
    STATUS_PARA_BANCO[status],
  ]);
  return rowCount === 1;
}

export = { listarDiasLetivos, atualizarStatusDiaLetivo };
