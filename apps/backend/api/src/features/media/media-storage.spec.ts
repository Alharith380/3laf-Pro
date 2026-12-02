import { PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  contentTypeFor,
  LocalMediaStorage,
  S3MediaStorage,
} from './media-storage';

describe('Media storage', () => {
  it('uploads to S3 with immutable cache headers and returns the public URL', async () => {
    const send = jest.fn().mockResolvedValue({});
    const storage = new S3MediaStorage(
      {
        bucket: 'evidence',
        region: 'us-east-1',
        publicBaseUrl: 'https://cdn.example.com/',
      },
      { send },
    );

    const url = await storage.put({
      key: 'photo.png',
      body: Buffer.from('bytes'),
      contentType: 'image/png',
    });

    expect(url).toBe('https://cdn.example.com/photo.png');
    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'evidence',
      Key: 'photo.png',
      ContentType: 'image/png',
      CacheControl: 'public, max-age=31536000, immutable',
    });
  });

  it('maps S3 failures to MEDIA_STORAGE_UNAVAILABLE', async () => {
    const storage = new S3MediaStorage(
      { bucket: 'evidence', publicBaseUrl: 'https://cdn.example.com' },
      { send: jest.fn().mockRejectedValue(new Error('s3 down')) },
    );

    await expect(
      storage.put({
        key: 'photo.png',
        body: Buffer.from('bytes'),
        contentType: 'image/png',
      }),
    ).rejects.toMatchObject({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
  });

  it('writes local uploads under the configured directory', async () => {
    const directory = join(tmpdir(), `media-${randomUUID()}`);
    const storage = new LocalMediaStorage(directory);

    try {
      const url = await storage.put({
        key: 'photo.png',
        body: Buffer.from('local-bytes'),
        contentType: 'image/png',
      });
      expect(url).toBe('/uploads/photo.png');
      expect(readFileSync(join(directory, 'photo.png'), 'utf8')).toBe(
        'local-bytes',
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('derives content types from the safe file name', () => {
    expect(contentTypeFor('photo.PNG')).toBe('image/png');
    expect(contentTypeFor('contract.pdf')).toBe('application/pdf');
    expect(contentTypeFor('photo.jpeg')).toBe('image/jpeg');
    expect(contentTypeFor('photo')).toBe('application/octet-stream');
    expect(contentTypeFor('photo.exe')).toBe('application/octet-stream');
  });
});
