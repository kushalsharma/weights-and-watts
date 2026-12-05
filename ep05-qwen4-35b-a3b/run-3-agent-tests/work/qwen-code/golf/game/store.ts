import { create } from 'zustand';
import { HOLES } from './course';

export type Phase = 'aim' | 'rolling' | 'sunk' | 'gameover';

interface GameState {
  holeIndex: number;
  strokes: number;
  scores: (number | null)[];
  phase: Phase;
  toast: { msg: string; id: number } | null;
  beginShot: () => void;
  setRolling: () => void;
  setAiming: () => void;
  penalty: (msg: string) => void;
  sink: () => void;
  nextHole: () => void;
  restart: () => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
}

let toastId = 0;

export const useGame = create<GameState>()((set, get) => ({
  holeIndex: 0,
  strokes: 0,
  scores: HOLES.map(() => null),
  phase: 'aim',
  toast: null,

  beginShot: () => set((s) => ({ strokes: s.strokes + 1, phase: 'rolling' })),

  setRolling: () => set({ phase: 'rolling' }),

  setAiming: () => set({ phase: 'aim' }),

  penalty: (msg) => set((s) => ({ strokes: s.strokes + 1, phase: 'aim', toast: { msg, id: ++toastId } })),

  sink: () =>
    set((s) => {
      const scores = s.scores.slice();
      scores[s.holeIndex] = s.strokes;
      return { scores, phase: 'sunk' };
    }),

  nextHole: () =>
    set((s) => {
      if (s.holeIndex >= HOLES.length - 1) return { phase: 'gameover' };
      return { holeIndex: s.holeIndex + 1, strokes: 0, phase: 'aim', toast: null };
    }),

  restart: () =>
    set({ holeIndex: 0, strokes: 0, scores: HOLES.map(() => null), phase: 'aim', toast: null }),

  showToast: (msg) => set({ toast: { msg, id: ++toastId } }),

  clearToast: () => {
    if (get().toast) set({ toast: null });
  },
}));

/** Live aim power, kept in a separate store so the power bar can update
 *  every frame without re-rendering the 3D scene. */
interface PowerState {
  aiming: boolean;
  power: number;
  setAim: (aiming: boolean, power: number) => void;
}

export const usePower = create<PowerState>()((set) => ({
  aiming: false,
  power: 0,
  setAim: (aiming, power) => set({ aiming, power }),
}));