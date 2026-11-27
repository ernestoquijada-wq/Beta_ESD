import 'react';

declare module 'react' {
  interface HTMLAttributes<T> {
    popover?: 'auto' | 'manual' | 'hint' | '';
  }

  interface ButtonHTMLAttributes<T> {
    popoverTarget?: string;
    popoverTargetAction?: 'hide' | 'show' | 'toggle';
  }
}

export {};
