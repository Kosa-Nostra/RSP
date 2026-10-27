/**
 * Domain Layer: доменная модель тренировочной программы
 */
export interface Program {
  id: string;
  title: string;
  authorId: string | null;
  durationWeeks: number;
  daysPerWeek: number;
  progressionType: 'linear' | 'undulating' | 'block' | 'conjugate';
  isPublic: boolean;
  createdAt: Date;
}

export type CreateProgramInput = Omit<Program, 'id' | 'createdAt'>;
