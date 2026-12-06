import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TrashItem { name: string; recyclable: boolean; material?: string }
export interface TrashAnalysis { items: TrashItem[]; summary: string }

/** Cliente mínimo de la API de Gemini (capa gratuita). Sin dependencias extra. */
@Injectable()
export class GeminiService {
  constructor(private config: ConfigService) {}

  private async generate(parts: any[], json = false): Promise<string> {
    const key = this.config.get('GEMINI_API_KEY');
    if (!key) throw new ServiceUnavailableException('Falta GEMINI_API_KEY');
    const model = this.config.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: json ? { responseMimeType: 'application/json' } : {},
        }),
      },
    );
    if (!res.ok) throw new ServiceUnavailableException(`Gemini respondió ${res.status}`);
    const data: any = await res.json();
    return data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') ?? '';
  }

  /** Identifica los elementos de basura de la foto y los marca reciclable / no reciclable. */
  async analyzeTrash(mime: string, base64: string): Promise<TrashAnalysis> {
    const prompt =
      'Analiza la foto de residuos. Lista cada elemento de basura visible (agrupa los iguales, ' +
      'repite el elemento si hay varios) e indica si es reciclable. Responde solo JSON: ' +
      '{"items":[{"name":string,"recyclable":boolean,"material":string}],"summary":string}. ' +
      'summary: una frase en español.';
    const text = await this.generate([{ text: prompt }, { inline_data: { mime_type: mime, data: base64 } }], true);
    try {
      const parsed = JSON.parse(text);
      return { items: Array.isArray(parsed.items) ? parsed.items : [], summary: parsed.summary ?? '' };
    } catch {
      throw new ServiceUnavailableException('La IA devolvió una respuesta no válida');
    }
  }

  /** Redacta el resumen del periodo para el documento exportado. */
  async summarizePeriod(stats: unknown, label: string): Promise<string> {
    const prompt =
      `Redacta en español, en un párrafo breve y formal, el resumen ambiental del periodo "${label}" ` +
      `a partir de estos datos (reportes de basura, incendios y desagües): ${JSON.stringify(stats)}`;
    try {
      return (await this.generate([{ text: prompt }])).trim();
    } catch {
      return 'Resumen automático no disponible.';
    }
  }
}
