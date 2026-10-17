import { Router } from 'express';
import { excluirExemplar } from './exemplares.handler.js';

const router = Router();
router.delete('/:id', excluirExemplar);

export default router;
