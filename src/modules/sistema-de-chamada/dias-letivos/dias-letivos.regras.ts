// regras do calendario letivo, compartilhadas com os modulos de alunos e presencas
//
// Semana de nivelamento: acontece no inicio de cada semestre
// O dia de nivelamento so eh dia letivo para o aluno que entrou no mesmo semestre dela, para
// os demais eh dia nao letivo. Semestre: meses 1 a 6 = 1o, 7 a 12 = 2o.
// (a query de listagem do alunos.repository aplica a mesma regra em SQL; manter as duas iguais)

const semestreDe = (data: string): number => (Number(data.slice(5, 7)) > 6 ? 2 : 1);

export function nivelamentoValeParaIngresso(
  dataDoDia: string,
  dataIngresso: string | null | undefined,
): boolean {
  if (!dataIngresso) return true;
  return (
    dataDoDia.slice(0, 4) === dataIngresso.slice(0, 4) &&
    semestreDe(dataDoDia) === semestreDe(dataIngresso)
  );
}