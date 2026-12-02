// Filepath: src/types/work-unit.ts

export interface WorkUnit {
  id: string;
  name: string;
  code: string;
  address: string;
  location: {
    latitude: number;
    longitude: number;
  };
  radius: number; // dalam meter
  createdAt: any;
  updatedAt: any;
}