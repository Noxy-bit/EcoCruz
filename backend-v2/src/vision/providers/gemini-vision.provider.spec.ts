import { GoogleGenAI } from '@google/genai';
import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrganizationType } from '@prisma/client';
import { GeminiVisionProvider } from './gemini-vision.provider';

jest.mock('@google/genai', () => ({
  ...jest.requireActual('@google/genai'),
  GoogleGenAI: jest.fn(),
}));

describe('Gemini vision error handling', () => {
  const generateContent = jest.fn();
  const input = {
    buffer: Buffer.from('image'),
    mimeType: 'image/jpeg',
    organizationName: 'Municipio',
    organizationType: Object.values(OrganizationType)[0],
    zoneName: 'Centro',
    zoneType: 'public',
    availableRegulations: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(GoogleGenAI).mockImplementation(() => ({ models: { generateContent } }) as unknown as GoogleGenAI);
  });

  it('sets a bounded SDK timeout and does not leak upstream errors', async () => {
    const provider = new GeminiVisionProvider(new ConfigService({ GEMINI_API_KEY: 'test', GEMINI_TIMEOUT_MS: '3700' }));
    generateContent.mockRejectedValueOnce(new Error('upstream details'));
    await expect(provider.analyze(input)).rejects.toThrow('No se pudo completar el análisis de Gemini');
    expect(GoogleGenAI).toHaveBeenCalledWith({
      apiKey: 'test', httpOptions: { timeout: 3700, retryOptions: { attempts: 1 } },
    });
  });

  it.each(['', '{}', 'null', '{"is_valid_report":"false","title":"Fuego","confidence":0.5}'])(
    'rejects an empty, malformed or incomplete result: %s',
    async (text) => {
      generateContent.mockResolvedValueOnce({ text });
      const provider = new GeminiVisionProvider(new ConfigService({ GEMINI_API_KEY: 'test' }));
      await expect(provider.analyze(input)).rejects.toBeInstanceOf(ServiceUnavailableException);
    },
  );
});
