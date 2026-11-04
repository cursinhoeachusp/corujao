import assert from 'node:assert/strict'
import test from 'node:test';
import type {Request, Response} from 'express';
import {pool} from '../../../config/db';
import { criarJustificativa } from './justificativas.handler';

function simularResponse() {
    const res: any = {statusFinal: 200, jsonFinal: null}
    res.status = (code: number) => {
        res.statusFinal = code;
        return res
    };
    res.json = (data: any) => {
        res.jsonFinal = data;
        return res;
    };
   return res;
}

test('POST / - Erro 400: Zod bloqueia requisição sem dados obrigatórios', async () => {
    const req = { body: {}  } as Request
    const res = simularResponse()
    await criarJustificativa(req, res as Response);

    assert.equal(res.statusFinal, 400);
    assert.equal(res.jsonFinal.sucesso, false);
    assert.equal(res.jsonFinal.erro, 'DADOS_OBRIGATORIOS_AUSENTES');

});

test('POST / - Erro 404: Retorna erro se o RA do aluno não existir no banco', async () => {
    const req = {body: {ra: 'RA_INEXISTENTE', datasFalta: ['2026-05-21'], motivo: 'Teste'}} as Request;
    const res = simularResponse();
    await criarJustificativa(req, res as Response);

    assert.equal(res.statusFinal, 404);
    assert.equal(res.jsonFinal.erro, 'ALUNO_NAO_ENCONTRADO');
});


test('POST / - Erro 404: Retorna erro se o dia letivo não existir', async() => {
    const req = {body: {ra: '202601001', datasFalta: ['2099-01-01'], motivo: 'Teste'}} as Request;
    const res = simularResponse();
    await criarJustificativa(req, res as Response);

    assert.equal(res.statusFinal, 404);
    assert.equal(res.jsonFinal.erro, 'DIA_LETIVO_NAO_ENCONTRADO');
});

test('POST / - Sucesso 200 e Erro 409 (Justificativa Duplicada)', async () => {
    const motivoTeste = 'Falta por motivo de teste de integracao real';
    const req = {
        body:{ra:'202601001', datasFalta:['2026-05-21'], motivo: motivoTeste} 
    } as Request;

    try {

        const resSucesso = simularResponse()
        await criarJustificativa(req, resSucesso as Response);
        assert.equal(resSucesso.statusFinal, 200);
        assert.equal(resSucesso.jsonFinal.sucesso, true);

        const verificacaoBd = await pool.query(`SELECT status FROM atenadados.justificativas WHERE motivo = $1`, [motivoTeste]);
        assert.equal(verificacaoBd.rows.length, 1);
        assert.equal(verificacaoBd.rows[0].status, 'pendente');

        const resDuplicado = simularResponse();
        await criarJustificativa(req, resDuplicado as Response);
        assert.equal(resDuplicado.statusFinal, 409);
        assert.equal(resDuplicado.jsonFinal.erro, 'JUSTIFICATIVA_JA_EXISTENTE');

    } finally {
        await pool.query(`
            DELETE FROM atenadados.presencas
            WHERE id IN (
            SELECT id_presenca from atenadados.justificativas WHERE motivo = $1)`, [motivoTeste]);
    }
});

