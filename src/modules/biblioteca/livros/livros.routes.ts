import { Router } from 'express';
import multer from 'multer';
import * as livros from './livros.handler.js';
import { listarExemplares, adicionarExemplares } from '../exemplares/exemplares.handler.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const router = Router();

router.get('/', livros.listarLivros);
router.get('/isbn/:isbn', livros.buscarLivroPorISBN);
router.post('/', livros.criarLivro);
router.post('/import', upload.single('arquivo'), livros.tratarErroUpload, livros.importarLivros);
router.put('/:id', livros.atualizarLivro);
router.delete('/:id', livros.excluirLivro);
router.get('/:id/exemplares', listarExemplares);
router.post('/:id/exemplares', adicionarExemplares);

export default router;
