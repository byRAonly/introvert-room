// Ikon garis 24x24. Dipakai tombol (SVG) dan emote di canvas (Path2D).
export const ICONS = {
  wave: 'M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  coffee: 'M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2.5M12.5 3v2.5',
  heart: 'M12 20.5C6 16.2 3 12.8 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 3.8-3 7.2-9 11.5z',
  nod: 'M17 12a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0zM7 10.5v.5M12 10.5v.5M6.8 14.6q2.7 2 5.4 0M21 6.5v11M19 15.5l2 2 2-2',
  sleepy: 'M3 12h7l-7 8h7M13 4h8l-8 9h8',
  rain: 'M7 15a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 7.5a3.8 3.8 0 0 1 0 7.5M8.5 18l-1 3M12.5 16l-1.5 5M16.5 18l-1 3',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  lamp: 'M8 3h8l4 9H4zM12 12v8M8 21h8',
  note: 'M4 4h16v10l-6 6H4zM14 20v-6h6M8 9h8M8 13h3',
  exit: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  link: 'M9 9h11v11H9zM5 15H4V4h11v1',
  chat: 'M4 5h16v11H11l-5 4v-4H4z',
  send: 'M4 12L20 4l-5 16-3.5-6.5zM11.5 13.5L20 4',
  close: 'M6 6l12 12M18 6L6 18',
};

export const iconSvg = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
