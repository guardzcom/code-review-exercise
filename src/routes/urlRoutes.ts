import { Router, Request, Response } from 'express';
import { UrlController } from '../controllers/UrlController';

const router = Router();
const urlController = new UrlController();

router.get('/', (req: Request, res: Response) => urlController.getUrls(req, res));
router.post('/', (req: Request, res: Response) => urlController.postUrls(req, res));

export default router;