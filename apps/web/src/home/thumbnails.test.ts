import { describe, expect, it } from 'vitest';
import { awaitThumbnail, getThumbnails, isThumbnailMissing } from './thumbnails';

describe('pictures of the editor', () => {
  it('asks again for one that was cut short, but not forever', async () => {
    const failed = () => awaitThumbnail('sofa', Promise.reject(new Error('device lost')));
    await failed();
    expect(isThumbnailMissing('sofa')).toBe(true);
    await failed();
    await failed();
    expect(isThumbnailMissing('sofa')).toBe(false);
    expect(getThumbnails().get('sofa')).toBe('');
  });

  it('does not ask again for a product without a picture', async () => {
    await awaitThumbnail('lamp', Promise.resolve(null));
    expect(isThumbnailMissing('lamp')).toBe(false);
  });
});
