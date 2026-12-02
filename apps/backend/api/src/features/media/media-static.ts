import { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync } from 'fs';
import { resolve } from 'path';
import { config } from '../../shared/infrastructure/config';

/**
 * Serves locally stored uploads at /uploads when the local driver is active.
 * Object keys contain a random id and never come from user input. Production
 * deployments that need confidential media should use S3/CDN or restrict this
 * path at the edge.
 */
export function serveLocalUploads(app: NestExpressApplication): void {
  if (config.mediaDriver !== 'local') return;
  const uploadDir = resolve(config.mediaLocalDir);
  mkdirSync(uploadDir, { recursive: true });
  app.use((req: any, res: any, next: any) => {
    if (String(req.path).startsWith('/uploads/')) {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    next();
  });
  app.useStaticAssets(uploadDir, {
    prefix: '/uploads',
    index: false,
    dotfiles: 'deny',
    maxAge: '1y',
    immutable: true,
    redirect: false,
  });
}
