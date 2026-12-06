import { EcoCruzModule, ExtinguishingAgent, FireClass } from '@prisma/client';
import {
  classifyFireByKeywords,
  defaultAgentForFireClass,
  FIRE_CLASS_META,
  parseNfpaFireClass,
  prohibitedAgentsForFireClass,
  resolveFireClass,
  toPrismaFireClass,
} from './fire-class.util';

describe('fire-class.util (NFPA 10 / SIPPCI Ley 449)', () => {
  it('exposes metadata for all 5 official NFPA 10 classes with NFPA 10 · SIPPCI normRef', () => {
    expect(Object.keys(FIRE_CLASS_META)).toEqual(['A', 'B', 'C', 'D', 'K']);
    for (const code of ['A', 'B', 'C', 'D', 'K'] as const) {
      expect(FIRE_CLASS_META[code]).toMatchObject({
        code,
        normRef: 'NFPA 10 · SIPPCI',
      });
      expect(FIRE_CLASS_META[code].label.length).toBeGreaterThan(5);
      expect(FIRE_CLASS_META[code].shortDesc.length).toBeGreaterThan(5);
      expect(FIRE_CLASS_META[code].extinguisher.length).toBeGreaterThan(3);
    }
    expect(FIRE_CLASS_META.C.extinguisher).toContain('NO usar agua');
  });

  it('classifies Spanish fire keywords deterministically and falls back to A', () => {
    expect(classifyFireByKeywords(['Fuego en pastizal y madera seca'])).toBe('A');
    expect(classifyFireByKeywords(['Derrame de gasolina cerca de surtidor'])).toBe('B');
    expect(classifyFireByKeywords(['Cortocircuito en tablero eléctrico'])).toBe('C');
    expect(classifyFireByKeywords(['Fuego de magnesio y polvo metálico'])).toBe('D');
    expect(classifyFireByKeywords(['Aceite hirviendo en freidora de cocina'])).toBe('K');
    expect(classifyFireByKeywords(['Humo intenso en la esquina'])).toBe('A');
    expect(classifyFireByKeywords(['Incendio en vigas de madera'])).toBe('A');
    expect(classifyFireByKeywords(['Episodio de humo en pastizal'])).toBe('A');
    expect(classifyFireByKeywords(['Sólidos combustibles en depósito'])).toBe('A');
    expect(classifyFireByKeywords(['Usar acetato de potasio'])).toBe('K');
    expect(classifyFireByKeywords([])).toBe('A');
  });

  it('respects priority order: explicit > AI > keyword classifier > A, and returns null for non-fire verticals', () => {
    expect(
      resolveFireClass({
        module: EcoCruzModule.eco_incendios,
        explicitFireClass: 'B',
        aiFireClass: 'C',
        textParts: ['Cortocircuito en tablero eléctrico'],
      }),
    ).toMatchObject({
      fireClass: 'B',
      fireClassMeta: FIRE_CLASS_META.B,
    });

    expect(
      resolveFireClass({
        module: EcoCruzModule.eco_incendios,
        explicitFireClass: '',
        aiFireClass: FireClass.C,
        textParts: ['Pastizal seco'],
      }).fireClass,
    ).toBe('C');

    expect(
      resolveFireClass({
        module: EcoCruzModule.eco_incendios,
        aiFireClass: FireClass.none,
        textParts: ['Incendio de aceite en cocina comercial'],
      }).fireClass,
    ).toBe('K');

    expect(
      resolveFireClass({
        module: EcoCruzModule.eco_basura,
        explicitFireClass: 'B',
        aiFireClass: 'A',
        textParts: ['Basura acumulada'],
      }),
    ).toEqual({
      fireClass: null,
      fireClassMeta: null,
    });

    expect(
      resolveFireClass({
        module: EcoCruzModule.eco_alcantarillado,
        aiFireClass: 'none',
        textParts: ['Desagüe tapado'],
      }),
    ).toEqual({
      fireClass: null,
      fireClassMeta: null,
    });
  });

  it('parses valid variants and maps Prisma FireClass and extinguishing agents cleanly', () => {
    expect(parseNfpaFireClass('c')).toBe('C');
    expect(parseNfpaFireClass('class_k')).toBe('K');
    expect(parseNfpaFireClass('none')).toBeNull();
    expect(toPrismaFireClass('D')).toBe(FireClass.D);
    expect(defaultAgentForFireClass('C')).toBe(ExtinguishingAgent.co2);
    expect(defaultAgentForFireClass('K')).toBe(ExtinguishingAgent.wet_chemical_k);
    expect(prohibitedAgentsForFireClass('A')).toEqual([]);
    expect(prohibitedAgentsForFireClass('C')).toContain('water_jet');
  });
});
