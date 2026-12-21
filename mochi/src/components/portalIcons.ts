// Two layers keep the inset visible at rail sizes and inherit each link's state.
import { createLucideIcon } from 'lucide-react';

function glyph(name: string, outline: string, inset: string) {
  return createLucideIcon(name, [
    ['path', { d: inset, fill: 'currentColor', fillOpacity: '.18', stroke: 'none', key: 'wash' }],
    ['path', { d: outline, strokeWidth: '1.8', key: 'line' }]
  ]);
}

export const Home = glyph('Home',
  'M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z',
  'M3 10 12 3l9 7v3H3Z');
export const Compass = glyph('Compass',
  'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 1 0 0-19ZM16.5 7.5l-3 6-6 3 3-6Z',
  'M12 2.5a9.5 9.5 0 0 1 0 19L7.5 16.5l6-3 3-6Z');
export const Shirt = glyph('Shirt',
  'M8 3a4 4 0 0 0 8 0l6 4-3 5-2-1v10H7V11l-2 1-3-5Z',
  'M7 11h10v10H7Z');
export const Users = glyph('Users',
  'M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7ZM2 20a7 6 0 0 1 14 0ZM16 4a3.5 3.5 0 0 1 0 7m1 3q5 1 5 6h-2',
  'M2 20a7 6 0 0 1 14 0Z');
export const MessageSquare = glyph('MessageSquare',
  'M6 3h12q3 0 3 3v9q0 3-3 3h-7l-6 4v-4q-2 0-2-3V6q0-3 3-3ZM8 9h8m-8 4h5',
  'M3 12h18v4l-3 2h-7l-6 4v-4l-2-2Z');
export const ShoppingBag = glyph('ShoppingBag',
  'M4 8h16l1 11q0 2-2 2H5q-2 0-2-2ZM8 10V7a4 4 0 1 1 8 0v3',
  'M4 8h16l1 11q0 2-2 2H5q-2 0-2-2Z');
export const StudioCube = glyph('StudioCube',
  'M12 2 21 7v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10',
  'M12 12l9-5v10l-9 5Z');
