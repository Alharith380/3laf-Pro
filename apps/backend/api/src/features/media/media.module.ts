import { Module } from '@nestjs/common';
import { config } from '../../shared/infrastructure/config';
import { MediaService } from './media.service';
import { MediaController } from './media.controller';
import {
  LocalMediaStorage,
  MEDIA_STORAGE,
  MediaStorage,
  S3MediaStorage,
} from './media-storage';

@Module({
  providers: [
    MediaService,
    {
      provide: MEDIA_STORAGE,
      useFactory: (): MediaStorage => {
        if (config.mediaDriver === 's3') {
          return new S3MediaStorage({
            bucket: config.s3Bucket,
            publicBaseUrl: config.s3PublicBaseUrl,
            region: config.s3Region,
            endpoint: config.s3Endpoint,
            forcePathStyle: config.s3ForcePathStyle,
            accessKeyId: config.s3AccessKeyId,
            secretAccessKey: config.s3SecretAccessKey,
          });
        }
        return new LocalMediaStorage(config.mediaLocalDir);
      },
    },
  ],
  controllers: [MediaController],
  exports: [MediaService],
})
export class MediaModule {}
