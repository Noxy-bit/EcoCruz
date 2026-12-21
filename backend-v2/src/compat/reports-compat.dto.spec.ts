import { ValidationPipe } from '@nestjs/common';
import { LegacyCreateReportDto, LegacyExportQueryDto, LegacyUpdateStatusDto } from './reports-compat.dto';
import { AnalyzeVisionDto } from '../vision/vision.dto';

const pipe = new ValidationPipe({ whitelist: true, transform: true });
const valid = { image: 'data:image/png;base64,iVBORw0KGgo=', latitude: '-17.78', longitude: '-63.18' };

describe('compatibility input validation', () => {
  it('accepts decimal coordinates and normalizes the supported fire class aliases', async () => {
    await expect(pipe.transform({ ...valid, fire_class: ' a ' }, { type: 'body', metatype: LegacyCreateReportDto }))
      .resolves.toMatchObject({ latitude: -17.78, longitude: -63.18, fire_class: 'A' });
  });

  it.each([
    { image: undefined }, { image: 'data:text/html;base64,abcd' }, { latitude: '' },
    { latitude: true }, { latitude: 91 }, { longitude: -181 }, { description: 'x'.repeat(501) }, { fireClass: 'Z' },
  ])('rejects malformed report fields: %p', async patch => {
    await expect(pipe.transform({ ...valid, ...patch }, { type: 'body', metatype: LegacyCreateReportDto })).rejects.toMatchObject({ status: 400 });
  });

  it('rejects invalid status, missing export format and repeated export query values', async () => {
    await expect(pipe.transform({ status: 'verified_closed' }, { type: 'body', metatype: LegacyUpdateStatusDto })).rejects.toMatchObject({ status: 400 });
    await expect(pipe.transform({ period: 'daily' }, { type: 'query', metatype: LegacyExportQueryDto })).rejects.toMatchObject({ status: 400 });
    await expect(pipe.transform({ period: ['daily', 'weekly'], format: 'pdf' }, { type: 'query', metatype: LegacyExportQueryDto })).rejects.toMatchObject({ status: 400 });
  });

  it('validates vision numbers and base64 without requiring base64 for multipart uploads', async () => {
    await expect(pipe.transform({ longitude: '-63.01' }, { type: 'body', metatype: AnalyzeVisionDto })).resolves.toMatchObject({ longitude: -63.01 });
    await expect(pipe.transform({ longitude: [] }, { type: 'body', metatype: AnalyzeVisionDto })).rejects.toMatchObject({ status: 400 });
    await expect(pipe.transform({ image_base64: '../../bad' }, { type: 'body', metatype: AnalyzeVisionDto })).rejects.toMatchObject({ status: 400 });
  });
});
