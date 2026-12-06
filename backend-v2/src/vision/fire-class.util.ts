import { EcoCruzModule, ExtinguishingAgent, FireClass } from '@prisma/client';

export type NfpaFireClass = 'A' | 'B' | 'C' | 'D' | 'K';

export interface FireClassMeta {
  code: NfpaFireClass;
  label: string;
  shortName: string;
  shortDesc: string;
  extinguisher: string;
  warning?: string;
  normRef: string;
}

export const NFPA_FIRE_CLASSES: readonly NfpaFireClass[] = ['A', 'B', 'C', 'D', 'K'];

export const FIRE_CLASS_META: Record<NfpaFireClass, FireClassMeta> = {
  A: {
    code: 'A',
    label: 'Clase A — Sólidos combustibles',
    shortName: 'Sólidos',
    shortDesc: 'Madera, papel, basura, pastizales, mobiliario',
    extinguisher: 'Agua / PQS ABC',
    normRef: 'NFPA 10 · SIPPCI',
  },
  B: {
    code: 'B',
    label: 'Clase B — Líquidos inflamables y gases',
    shortName: 'Líquidos',
    shortDesc: 'Combustibles, solventes, pinturas, gas',
    extinguisher: 'Espuma AFFF / CO2 / PQS BC',
    warning: 'NO usar agua a chorro',
    normRef: 'NFPA 10 · SIPPCI',
  },
  C: {
    code: 'C',
    label: 'Clase C — Equipos eléctricos energizados',
    shortName: 'Eléctrico',
    shortDesc: 'Tableros, cables, transformadores, electrodomésticos',
    extinguisher: 'CO2 / PQS (NO usar agua)',
    warning: 'NO usar agua',
    normRef: 'NFPA 10 · SIPPCI',
  },
  D: {
    code: 'D',
    label: 'Clase D — Metales combustibles',
    shortName: 'Metales',
    shortDesc: 'Magnesio, sodio, aluminio en polvo, talleres metálicos',
    extinguisher: 'Polvo seco especial Clase D',
    warning: 'NO usar agua',
    normRef: 'NFPA 10 · SIPPCI',
  },
  K: {
    code: 'K',
    label: 'Clase K — Aceites y grasas de cocina',
    shortName: 'Cocina',
    shortDesc: 'Freidoras, cocinas comerciales, aceites vegetales/animales',
    extinguisher: 'Químico húmedo (Acetato de potasio)',
    warning: 'NO usar agua',
    normRef: 'NFPA 10 · SIPPCI',
  },
};

export function parseNfpaFireClass(value: unknown): NfpaFireClass | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toUpperCase();
  if (trimmed === 'A' || trimmed === 'CLASS_A' || trimmed === 'CLASE A') return 'A';
  if (trimmed === 'B' || trimmed === 'CLASS_B' || trimmed === 'CLASE B') return 'B';
  if (trimmed === 'C' || trimmed === 'CLASS_C' || trimmed === 'CLASE C') return 'C';
  if (trimmed === 'D' || trimmed === 'CLASS_D' || trimmed === 'CLASE D') return 'D';
  if (trimmed === 'K' || trimmed === 'CLASS_K' || trimmed === 'CLASE K') return 'K';
  return null;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasAnyKeyword(haystack: string, keywords: readonly string[]): boolean {
  return keywords.some((kw) => {
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(kw)}(?:$|[^a-z0-9])`);
    return pattern.test(haystack);
  });
}

const EXPLICIT_CLASS_PATTERNS: ReadonlyArray<readonly [NfpaFireClass, RegExp]> = [
  ['K', /(?:^|[^a-z0-9])clase\s*k(?:$|[^a-z0-9])/],
  ['C', /(?:^|[^a-z0-9])clase\s*c(?:$|[^a-z0-9])/],
  ['D', /(?:^|[^a-z0-9])clase\s*d(?:$|[^a-z0-9])/],
  ['B', /(?:^|[^a-z0-9])clase\s*b(?:$|[^a-z0-9])/],
  ['A', /(?:^|[^a-z0-9])clase\s*a(?:$|[^a-z0-9])/],
];

const KEYWORDS_K = [
  'acetato de potasio',
  'aceite vegetal',
  'aceite de cocina',
  'aceite caliente',
  'aceite',
  'aceites',
  'grasa',
  'grasas',
  'freidora',
  'freidoras',
  'cocina',
  'cocinas',
  'restaurante',
  'restaurantes',
  'parrilla',
  'sarten',
  'manteca',
  'fritura',
  'clase k',
] as const;

const KEYWORDS_C = [
  'tablero electrico',
  'tableros electricos',
  'tablero',
  'tableros',
  'electrico',
  'electrica',
  'electricidad',
  'cable',
  'cables',
  'transformador',
  'transformadores',
  'cortocircuito',
  'cortocircuitos',
  'corto circuito',
  'arco electrico',
  'enchufe',
  'enchufes',
  'electrodomestico',
  'electrodomesticos',
  'medidor',
  'subestacion',
  'poste de luz',
  'bateria',
  'baterias',
  'clase c',
] as const;

const KEYWORDS_D = [
  'magnesio',
  'sodio',
  'potasio',
  'litio',
  'titanio',
  'aluminio en polvo',
  'polvo de aluminio',
  'polvo metalico',
  'metal combustible',
  'metales combustibles',
  'viruta metalica',
  'taller metal',
  'clase d',
] as const;

const KEYWORDS_B = [
  'gasolina',
  'gasolinera',
  'surtidor',
  'diesel',
  'diessel',
  'combustible',
  'combustibles',
  'solvente',
  'solventes',
  'pintura',
  'pinturas',
  'thinner',
  'aguarras',
  'alcohol',
  'kerosene',
  'glp',
  'garrafa',
  'garrafas',
  'fuga de gas',
  'tanque de gas',
  'gas',
  'gases',
  'hidrocarburo',
  'hidrocarburos',
  'petroleo',
  'liquido inflamable',
  'liquidos inflamables',
  'inflamable',
  'inflamables',
  'clase b',
] as const;

const KEYWORDS_A = [
  'solido combustible',
  'solidos combustibles',
  'madera',
  'papel',
  'carton',
  'basura',
  'pastizal',
  'pastizales',
  'maleza',
  'pasto',
  'hojarasca',
  'monte',
  'arbol',
  'arboles',
  'llanta',
  'llantas',
  'neumatico',
  'neumaticos',
  'mueble',
  'muebles',
  'mobiliario',
  'ropa',
  'tela',
  'vivienda',
  'galpon',
  'lote baldio',
  'quema',
  'clase a',
] as const;

export function classifyFireByKeywords(textParts: Array<string | null | undefined>): NfpaFireClass {
  const combined = normalizeText(textParts.filter(Boolean).join(' '));
  if (!combined.trim()) return 'A';

  for (const [cls, pattern] of EXPLICIT_CLASS_PATTERNS) {
    if (pattern.test(combined)) return cls;
  }

  // Check K before D ("acetato de potasio") and A-specific solids ("solidos combustibles") before generic "combustibles" in B.
  if (hasAnyKeyword(combined, KEYWORDS_K)) return 'K';
  if (hasAnyKeyword(combined, KEYWORDS_C)) return 'C';
  if (hasAnyKeyword(combined, KEYWORDS_D)) return 'D';
  if (hasAnyKeyword(combined, ['solido combustible', 'solidos combustibles'])) return 'A';
  if (hasAnyKeyword(combined, KEYWORDS_B)) return 'B';
  if (hasAnyKeyword(combined, KEYWORDS_A)) return 'A';
  return 'A';
}

export interface ResolveFireClassInput {
  module?: EcoCruzModule | string | null;
  explicitFireClass?: unknown;
  aiFireClass?: unknown;
  textParts?: Array<string | null | undefined>;
}

export interface ResolvedFireClass {
  fireClass: NfpaFireClass | null;
  fireClassMeta: FireClassMeta | null;
}

export function resolveFireClass(input: ResolveFireClassInput): ResolvedFireClass {
  const isFire =
    input.module === EcoCruzModule.eco_incendios ||
    input.module === 'eco_incendios' ||
    input.module === 'incendio';

  if (!isFire) {
    return { fireClass: null, fireClassMeta: null };
  }

  const resolved =
    parseNfpaFireClass(input.explicitFireClass) ??
    parseNfpaFireClass(input.aiFireClass) ??
    classifyFireByKeywords(input.textParts ?? []);

  return {
    fireClass: resolved,
    fireClassMeta: FIRE_CLASS_META[resolved],
  };
}

export function getFireClassMeta(fireClass: NfpaFireClass | null): FireClassMeta | null {
  return fireClass ? FIRE_CLASS_META[fireClass] : null;
}

export function toPrismaFireClass(fireClass: NfpaFireClass | null): FireClass {
  if (!fireClass) return FireClass.none;
  return FireClass[fireClass];
}

export function defaultAgentForFireClass(fireClass: NfpaFireClass): ExtinguishingAgent {
  switch (fireClass) {
    case 'A':
      return ExtinguishingAgent.water_fog;
    case 'B':
      return ExtinguishingAgent.afff_foam;
    case 'C':
      return ExtinguishingAgent.co2;
    case 'D':
      return ExtinguishingAgent.class_d_powder;
    case 'K':
      return ExtinguishingAgent.wet_chemical_k;
  }
}

export function prohibitedAgentsForFireClass(fireClass: NfpaFireClass): string[] {
  if (fireClass === 'A') return [];
  return ['water_jet'];
}
