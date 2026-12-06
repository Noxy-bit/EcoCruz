import { Injectable } from '@nestjs/common';
import { FireClass, IncidentCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FireIntelligenceService {
  constructor(private readonly prisma: PrismaService) {}

  async listLessons(fireClass?: FireClass, category?: IncidentCategory) {
    const all = await this.prisma.fireCaseLesson.findMany({
      where: fireClass ? { fireClass } : undefined,
      orderBy: { code: 'asc' },
    });

    if (!category) return all;

    return all.filter((lesson) => {
      const cats = Array.isArray(lesson.applicableCategories)
        ? (lesson.applicableCategories as string[])
        : [];
      return cats.length === 0 || cats.includes(category);
    });
  }

  async matchLessons(fireClass: FireClass, category: IncidentCategory, contextText: string) {
    if (fireClass === FireClass.none && !category.includes('fire') && category !== 'chemical_spill') {
      return [];
    }

    const all = await this.prisma.fireCaseLesson.findMany({ orderBy: { code: 'asc' } });
    const text = contextText.toLowerCase();

    return all.filter((lesson) => {
      const cats = Array.isArray(lesson.applicableCategories)
        ? (lesson.applicableCategories as string[])
        : [];
      const keywords = Array.isArray(lesson.applicableKeywords)
        ? (lesson.applicableKeywords as string[])
        : [];

      const classMatches = lesson.fireClass === fireClass || lesson.fireClass === FireClass.mixed;
      const categoryMatches = cats.includes(category);
      const keywordMatches = keywords.some((kw) => text.includes(String(kw).toLowerCase()));

      return classMatches || categoryMatches || keywordMatches;
    });
  }
}
