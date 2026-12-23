export interface Origin {
  name: string;
  file: string;
  line: number;
  column: number;
}

export interface Ghost {
  id: number;
  label: string;
  element: Element;
  parent: Element | null;
  time: number;
  method: string;
  origin: Origin | null;
  component: string | null;
  error: Error;
}

export interface HauntOptions {
  fade?: number;
  limit?: number;
  ignore?: string;
  panel?: boolean;
  onVanish?: (ghost: Ghost) => void;
}

export interface Haunting {
  readonly ghosts: readonly Ghost[];
  show(): void;
  hide(): void;
  clear(): void;
  stop(): void;
}

export interface Capture extends Ghost {
  box: { x: number; y: number; width: number; height: number };
  offset: { x: number; y: number };
  picture: Element | null;
  siblings: Set<Element>;
}
