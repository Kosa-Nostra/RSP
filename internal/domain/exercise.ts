/**
 * Domain Layer: доменная модель упражнения
 */
export interface Exercise {
  id: string;
  name: string;
  muscleGroup: string;
  movementPattern: 'squat' | 'bench' | 'deadlift' | 'ohp' | 'row' | 'pull' | 'accessory';
  equipment: string;
  createdAt: Date;
}

export type CreateExerciseInput = Omit<Exercise, 'id' | 'createdAt'>;
