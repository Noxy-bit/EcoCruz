import { EventEmitter } from 'events';

/**
 * Jest mock for `pdfkit` to avoid loading `fontkit` (ESM-only in v3) under
 * CommonJS Jest while still exercising `ReportsExportService.buildPdf`.
 */
class MockPDFDocument extends EventEmitter {
  private readonly lines: string[] = [];

  constructor(_options?: Record<string, unknown>) {
    super();
  }

  fontSize(_size: number): this {
    return this;
  }

  font(_name: string): this {
    return this;
  }

  text(content: string, _optionsOrX?: unknown, _optionsOrY?: unknown): this {
    this.lines.push(String(content));
    return this;
  }

  moveDown(_lines?: number): this {
    return this;
  }

  end(): void {
    const payload = `%PDF-1.4\n${this.lines.join('\n')}\n%%EOF\n`;
    this.emit('data', Buffer.from(payload, 'utf8'));
    this.emit('end');
  }
}

export { MockPDFDocument as PDFDocument };
export default MockPDFDocument;
