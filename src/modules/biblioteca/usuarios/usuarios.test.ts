import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import { app } from '../../../app.js';
import { pool } from '../../../config/db.js';
import {
  buscarResumoUsuario,
  buscarUsuarioPorId,
  listarUsuarios,
} from './usuarios.handler.js';
import { atrasadosSchema, buscaSchema, idSchema } from './usuarios.schemas.js';

const ID_USUARIO_VALIDO = '00000000-0000-0000-0000-000000000001';
const ID_USUARIO_SECUNDARIO = '00000000-0000-0000-0000-000000000002';

function criarRespostaMock() {
  const estado = { status: 200, body: undefined as unknown };
  const res = {
    status(code: number) {
      estado.status = code;
      return this;
    },
    json(value: unknown) {
      estado.body = value;
      return this;
    },
  } as unknown as Response;
  return { res, estado };
}

test('roteador de usuários registra todas as rotas especificadas no contrato', () => {
  const stack = (app as unknown as { router: { stack: any[] } }).router.stack;
  const mount = stack.find(
    (layer) => layer.name === 'router' && layer.match('/api/biblioteca/usuarios'),
  );
  assert.ok(mount);
  const rotas = mount.handle.stack
    .filter((layer: any) => layer.route)
    .map(
      (layer: any) =>
        `${Object.keys(layer.route.methods)[0]} ${layer.route.path}`,
    );
  assert.deepEqual(rotas, ['get /', 'get /:id/resumo', 'get /:id']);
});

test('esquemas de validação verificam identificador GUID, termo de busca e filtro de atrasados', () => {
  assert.equal(idSchema.safeParse(ID_USUARIO_VALIDO).success, true);
  assert.equal(
    idSchema.parse('00000000-0000-0000-0000-0000000000AB'),
    '00000000-0000-0000-0000-0000000000ab',
  );
  assert.equal(idSchema.safeParse('identificador-invalido').success, false);

  assert.equal(buscaSchema.safeParse('  joao  ').success, true);
  assert.equal(buscaSchema.parse('  joao  '), 'joao');
  assert.equal(buscaSchema.safeParse('   ').success, false);

  assert.equal(atrasadosSchema.parse('true'), true);
  assert.equal(atrasadosSchema.parse('false'), false);
  assert.equal(atrasadosSchema.safeParse('valor-invalido').success, false);
});

test('parâmetros de consulta inválidos retornam status 400 sem executar consultas ao banco de dados', async () => {
  const queryOriginal = pool.query;
  let consultouBanco = false;
  (pool as any).query = async () => {
    consultouBanco = true;
    return { rows: [], rowCount: 0 };
  };

  try {
    for (const q of ['', '   ', ['a', 'b']]) {
      const { res, estado } = criarRespostaMock();
      await listarUsuarios({ query: { q } } as unknown as Request, res);
      assert.equal(estado.status, 400);
      assert.equal(estado.body, 'o parâmetro q deve ser um texto não vazio');
    }

    for (const atrasados of ['', 'valor-invalido', '1', ['true', 'false']]) {
      const { res, estado } = criarRespostaMock();
      await listarUsuarios({ query: { atrasados } } as unknown as Request, res);
      assert.equal(estado.status, 400);
      assert.equal(estado.body, 'o parâmetro atrasados deve ser true ou false');
    }

    assert.equal(consultouBanco, false);
  } finally {
    pool.query = queryOriginal;
  }
});

test('listagem padrão sem parâmetros de consulta retorna a estrutura completa com status e endereço', async () => {
  const queryOriginal = pool.query;
  const consultasExecutadas: string[] = [];
  (pool as any).query = async (sql: string) => {
    consultasExecutadas.push(sql);
    return {
      rows: [
        {
          id: ID_USUARIO_VALIDO,
          nome: 'Joao Silva',
          gmail: 'joao@email.com',
          cpf: '12345678900',
          bloqueado: false,
        },
        {
          id: ID_USUARIO_SECUNDARIO,
          nome: 'Maria Souza',
          gmail: 'maria@email.com',
          cpf: '98765432100',
          bloqueado: true,
        },
      ],
      rowCount: 2,
    };
  };

  try {
    const { res, estado } = criarRespostaMock();
    await listarUsuarios({ query: {} } as unknown as Request, res);
    assert.equal(estado.status, 200);
    assert.equal(consultasExecutadas.length, 1);
    assert.ok(consultasExecutadas[0]?.includes('p.data_fim >'));
    assert.ok(!consultasExecutadas[0]?.includes('p.data_fim >='));
    assert.deepEqual(estado.body, [
      {
        id: ID_USUARIO_VALIDO,
        nome: 'Joao Silva',
        gmail: 'joao@email.com',
        telefone: null,
        cpf: '12345678900',
        status: 'Regular',
        endereco: {
          cep: null,
          logradouro: null,
          numero: null,
          complemento: null,
        },
      },
      {
        id: ID_USUARIO_SECUNDARIO,
        nome: 'Maria Souza',
        gmail: 'maria@email.com',
        telefone: null,
        cpf: '98765432100',
        status: 'Bloqueado',
        endereco: {
          cep: null,
          logradouro: null,
          numero: null,
          complemento: null,
        },
      },
    ]);
  } finally {
    pool.query = queryOriginal;
  }
});

test('busca textual escapa caracteres do operador LIKE e retorna id, nome e cpf', async () => {
  const queryOriginal = pool.query;
  let parametrosConsulta: unknown[] = [];
  const registrosEsperados = [
    { id: ID_USUARIO_VALIDO, nome: 'Joao Silva', cpf: '12345678900' },
  ];
  (pool as any).query = async (_sql: string, valores: unknown[]) => {
    parametrosConsulta = valores;
    return { rows: registrosEsperados, rowCount: 1 };
  };

  try {
    const { res, estado } = criarRespostaMock();
    await listarUsuarios({ query: { q: ' 50%_x ' } } as unknown as Request, res);
    assert.equal(estado.status, 200);
    assert.deepEqual(parametrosConsulta, ['%50\\%\\_x%']);
    assert.deepEqual(estado.body, registrosEsperados);
  } finally {
    pool.query = queryOriginal;
  }
});

test('filtro atrasados=true consulta empréstimos em atraso e retorna usuários com status Bloqueado', async () => {
  const queryOriginal = pool.query;
  let consultaSql = '';
  let parametrosConsulta: unknown[] = [];
  (pool as any).query = async (sql: string, valores: unknown[] = []) => {
    consultaSql = sql;
    parametrosConsulta = valores;
    return {
      rows: [
        {
          id: ID_USUARIO_VALIDO,
          nome: 'Joao Silva',
          gmail: 'joao@email.com',
          cpf: '12345678900',
          bloqueado: true,
        },
      ],
      rowCount: 1,
    };
  };

  try {
    const { res, estado } = criarRespostaMock();
    await listarUsuarios({ query: { atrasados: 'true' } } as unknown as Request, res);
    assert.equal(estado.status, 200);
    assert.ok(consultaSql.includes('FROM emprestimos'));
    assert.deepEqual(parametrosConsulta, []);
    assert.deepEqual(estado.body, [
      {
        id: ID_USUARIO_VALIDO,
        nome: 'Joao Silva',
        gmail: 'joao@email.com',
        telefone: null,
        cpf: '12345678900',
        status: 'Bloqueado',
      },
    ]);
  } finally {
    pool.query = queryOriginal;
  }
});

test('filtros combinados q e atrasados=true restringem a busca textual a usuários com empréstimos atrasados', async () => {
  const queryOriginal = pool.query;
  let consultaSql = '';
  let parametrosConsulta: unknown[] = [];
  (pool as any).query = async (sql: string, valores: unknown[] = []) => {
    consultaSql = sql;
    parametrosConsulta = valores;
    return {
      rows: [
        {
          id: ID_USUARIO_VALIDO,
          nome: 'Joao Silva',
          gmail: 'joao@email.com',
          cpf: '12345678900',
          bloqueado: true,
        },
      ],
      rowCount: 1,
    };
  };

  try {
    const { res, estado } = criarRespostaMock();
    await listarUsuarios(
      { query: { q: 'joao', atrasados: 'true' } } as unknown as Request,
      res,
    );
    assert.equal(estado.status, 200);
    assert.ok(consultaSql.includes('FROM emprestimos'));
    assert.ok(consultaSql.includes('ILIKE $1'));
    assert.deepEqual(parametrosConsulta, ['%joao%']);
    assert.deepEqual(estado.body, [
      {
        id: ID_USUARIO_VALIDO,
        nome: 'Joao Silva',
        gmail: 'joao@email.com',
        telefone: null,
        cpf: '12345678900',
        status: 'Bloqueado',
      },
    ]);
  } finally {
    pool.query = queryOriginal;
  }
});

test('buscarUsuarioPorId valida o identificador, retorna 404 quando ausente e devolve os dados completos', async () => {
  const { res: respostaInvalida, estado: estadoInvalido } = criarRespostaMock();
  await buscarUsuarioPorId(
    { params: { id: 'identificador-invalido' } } as unknown as Request,
    respostaInvalida,
  );
  assert.equal(estadoInvalido.status, 400);
  assert.equal(estadoInvalido.body, 'id do usuário inválido');

  const queryOriginal = pool.query;
  try {
    (pool as any).query = async () => ({ rows: [], rowCount: 0 });
    const { res: respostaNaoEncontrada, estado: estadoNaoEncontrado } = criarRespostaMock();
    await buscarUsuarioPorId(
      { params: { id: ID_USUARIO_VALIDO } } as unknown as Request,
      respostaNaoEncontrada,
    );
    assert.equal(estadoNaoEncontrado.status, 404);
    assert.equal(estadoNaoEncontrado.body, 'Usuário não encontrado');

    (pool as any).query = async () => ({
      rows: [
        {
          id: ID_USUARIO_VALIDO,
          nome: 'Joao Silva',
          gmail: 'joao@email.com',
          cpf: '12345678900',
          bloqueado: false,
        },
      ],
      rowCount: 1,
    });
    const { res: respostaSucesso, estado: estadoSucesso } = criarRespostaMock();
    await buscarUsuarioPorId(
      { params: { id: ID_USUARIO_VALIDO } } as unknown as Request,
      respostaSucesso,
    );
    assert.equal(estadoSucesso.status, 200);
    assert.deepEqual(estadoSucesso.body, {
      id: ID_USUARIO_VALIDO,
      nome: 'Joao Silva',
      gmail: 'joao@email.com',
      telefone: null,
      cpf: '12345678900',
      status: 'Regular',
      endereco: {
        cep: null,
        logradouro: null,
        numero: null,
        complemento: null,
      },
    });
  } finally {
    pool.query = queryOriginal;
  }
});

test('buscarResumoUsuario valida o identificador, retorna 404 quando ausente e devolve empréstimos e reservas ativos', async () => {
  const { res: respostaInvalida, estado: estadoInvalido } = criarRespostaMock();
  await buscarResumoUsuario(
    { params: { id: 'identificador-invalido' } } as unknown as Request,
    respostaInvalida,
  );
  assert.equal(estadoInvalido.status, 400);
  assert.equal(estadoInvalido.body, 'id do usuário inválido');

  const queryOriginal = pool.query;
  try {
    let quantidadeConsultas = 0;
    (pool as any).query = async () => {
      quantidadeConsultas++;
      return { rows: [], rowCount: 0 };
    };
    const { res: respostaNaoEncontrada, estado: estadoNaoEncontrado } = criarRespostaMock();
    await buscarResumoUsuario(
      { params: { id: ID_USUARIO_VALIDO } } as unknown as Request,
      respostaNaoEncontrada,
    );
    assert.equal(estadoNaoEncontrado.status, 404);
    assert.equal(estadoNaoEncontrado.body, 'Usuário não encontrado');
    assert.equal(quantidadeConsultas, 1);

    (pool as any).query = async (sql: string) => {
      if (sql.includes('FROM alunos')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
      if (sql.includes('FROM emprestimos')) {
        return {
          rows: [{ titulo: 'Dom Casmurro', data_limite: '2026-06-30' }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM reservas')) {
        return {
          rows: [{ titulo: 'Capitaes da Areia', data_efetuacao: '2026-06-21' }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    };

    const { res: respostaSucesso, estado: estadoSucesso } = criarRespostaMock();
    await buscarResumoUsuario(
      { params: { id: ID_USUARIO_VALIDO } } as unknown as Request,
      respostaSucesso,
    );
    assert.equal(estadoSucesso.status, 200);
    assert.deepEqual(estadoSucesso.body, {
      emprestimos: [{ titulo: 'Dom Casmurro', data_limite: '2026-06-30' }],
      reservas: [{ titulo: 'Capitaes da Areia', data_efetuacao: '2026-06-21' }],
    });
  } finally {
    pool.query = queryOriginal;
  }
});

test('endpoints HTTP respondem conforme o contrato para listagem, busca, atrasados, consulta por id e resumo', async () => {
  const queryOriginal = pool.query;
  (pool as any).query = async (sql: string) => {
    if (sql.includes('FROM emprestimos em')) {
      return { rows: [{ titulo: 'Dom Casmurro', data_limite: '2026-06-30' }], rowCount: 1 };
    }
    if (sql.includes('FROM reservas r')) {
      return { rows: [{ titulo: 'Capitaes da Areia', data_efetuacao: '2026-06-21' }], rowCount: 1 };
    }
    if (sql.includes('u.email AS gmail')) {
      return {
        rows: [
          {
            id: ID_USUARIO_VALIDO,
            nome: 'Joao Silva',
            gmail: 'joao@email.com',
            cpf: '12345678900',
            bloqueado: sql.includes('true AS bloqueado'),
          },
        ],
        rowCount: 1,
      };
    }
    if (sql.includes('SELECT 1') && !sql.includes('LEFT JOIN usuarios')) {
      return { rows: [{ '?column?': 1 }], rowCount: 1 };
    }
    return {
      rows: [{ id: ID_USUARIO_VALIDO, nome: 'Joao Silva', cpf: '12345678900' }],
      rowCount: 1,
    };
  };

  const servidor = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
  });

  try {
    const enderecoServidor = servidor.address();
    assert.ok(enderecoServidor && typeof enderecoServidor === 'object');
    const urlBase = `http://127.0.0.1:${enderecoServidor.port}/api/biblioteca/usuarios`;

    const respostaListagem = await fetch(urlBase);
    assert.equal(respostaListagem.status, 200);
    const usuariosListados = (await respostaListagem.json()) as any[];
    assert.equal(usuariosListados[0].status, 'Regular');
    assert.ok('endereco' in usuariosListados[0]);

    const respostaBusca = await fetch(`${urlBase}?q=joao`);
    assert.equal(respostaBusca.status, 200);
    assert.deepEqual(await respostaBusca.json(), [
      { id: ID_USUARIO_VALIDO, nome: 'Joao Silva', cpf: '12345678900' },
    ]);

    const respostaAtrasados = await fetch(`${urlBase}?atrasados=true`);
    assert.equal(respostaAtrasados.status, 200);
    const usuariosAtrasados = (await respostaAtrasados.json()) as any[];
    assert.equal(usuariosAtrasados[0].status, 'Bloqueado');
    assert.equal('endereco' in usuariosAtrasados[0], false);

    const respostaDetalhe = await fetch(`${urlBase}/${ID_USUARIO_VALIDO}`);
    assert.equal(respostaDetalhe.status, 200);
    assert.equal(((await respostaDetalhe.json()) as any).id, ID_USUARIO_VALIDO);

    const respostaResumo = await fetch(`${urlBase}/${ID_USUARIO_VALIDO}/resumo`);
    assert.equal(respostaResumo.status, 200);
    assert.deepEqual(await respostaResumo.json(), {
      emprestimos: [{ titulo: 'Dom Casmurro', data_limite: '2026-06-30' }],
      reservas: [{ titulo: 'Capitaes da Areia', data_efetuacao: '2026-06-21' }],
    });
  } finally {
    pool.query = queryOriginal;
    await new Promise<void>((resolve, reject) =>
      servidor.close((err) => (err ? reject(err) : resolve())),
    );
  }
});

test('filtro atrasados=false mantém o fluxo padrão e erros inesperados do banco retornam status 500', async () => {
  const queryOriginal = pool.query;
  let consultaSql = '';
  (pool as any).query = async (sql: string) => {
    consultaSql = sql;
    return {
      rows: [{ id: ID_USUARIO_VALIDO, nome: 'Joao Silva', cpf: '12345678900' }],
      rowCount: 1,
    };
  };

  try {
    const { res: resBusca, estado: estadoBusca } = criarRespostaMock();
    await listarUsuarios(
      { query: { q: 'joao', atrasados: 'false' } } as unknown as Request,
      resBusca,
    );
    assert.equal(estadoBusca.status, 200);
    assert.ok(!consultaSql.includes('FROM emprestimos'));
    assert.deepEqual(estadoBusca.body, [
      { id: ID_USUARIO_VALIDO, nome: 'Joao Silva', cpf: '12345678900' },
    ]);

    const consoleErroOriginal = console.error;
    console.error = () => {};
    try {
      (pool as any).query = async () => {
        throw new Error('falha simulada de conexão');
      };

      const { res: resErroLista, estado: estadoErroLista } = criarRespostaMock();
      await listarUsuarios({ query: {} } as unknown as Request, resErroLista);
      assert.equal(estadoErroLista.status, 500);
      assert.equal(estadoErroLista.body, 'Erro ao buscar usuários. Verificar logs.');

      const { res: resErroResumo, estado: estadoErroResumo } = criarRespostaMock();
      await buscarResumoUsuario(
        { params: { id: ID_USUARIO_VALIDO } } as unknown as Request,
        resErroResumo,
      );
      assert.equal(estadoErroResumo.status, 500);
      assert.equal(estadoErroResumo.body, 'Erro ao buscar resumo do usuário. Verificar logs.');
    } finally {
      console.error = consoleErroOriginal;
    }
  } finally {
    pool.query = queryOriginal;
  }
});
