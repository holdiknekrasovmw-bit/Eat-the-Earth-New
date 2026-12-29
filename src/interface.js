// All interface marks share a 24-unit drawing grid. Keep stroke and color
// in CSS so they work at HUD, panel and touch sizes.
const paths={
  trophy:'<path d="M6.5 3h11v6.3a5.5 5.5 0 1 1-11 0zM6.5 5H2v1.4a6 6 0 0 0 5.5 6m10-7.4H22v1.4a6 6 0 0 1-5.5 6M12 15v3.5M7 21h10l-2-2.5H9z"/>',
  flame:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M13 1.2c.4 4.8-4 6-3.9 10.7C7.7 11 7.1 9.3 7 8c-2.2 2.4-3.5 4.8-3.5 7.2a8.5 8.5 0 0 0 17 0C20.5 9 15.4 6 13 1.2ZM12.3 11c-.6 3.4-4 4.3-4 7a3.8 3.8 0 1 0 7.6 0c0-2.4-1.8-4.6-3.6-7Z"/>',
  height:'<path d="M4 20h16M12 16V3M6.7 8.6 12 3l5.3 5.6"/>',
  globe:'<circle cx="12" cy="12" r="9.1"/><ellipse cx="12" cy="12" rx="4.1" ry="9.1"/><path d="M3 12h18"/>',
  growth:'<path d="M3 17l9-6 9 6v4l-9-6-9 6zm0-9 9-6 9 6v4l-9-6-9 6Z" stroke="none" fill="currentColor"/>',
  body:'<circle cx="12" cy="4.5" r="2"/><path d="M3.5 8.3 9 9h6l5.5-.7M9 9l.8 5.2L8.2 21M15 9l-.8 5.2 1.6 6.8M10 14h4"/>',
  fork:'<path d="M4 2.5v5a3.3 3.3 0 0 0 6.6 0v-5M7.3 2.5v19M19.3 21.5v-19C16 4.2 15 9.6 15 13.5h4"/>',
  next:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  tick:'<path d="m4.5 12 5 5L20 6.5"/>',
  back:'<path d="m8.5 4.5-5 5 5 5M4 9.5h10a5.2 5.2 0 1 1 0 10.4h-3.4"/>',
  hear:'<path d="M2 9v6h4l5 4V5L6 9Z"/><path d="M15 8.5a5 5 0 0 1 0 7M18 5a9 9 0 0 1 0 14"/>',
  muted:'<path d="M2 9v6h4l5 4V5L6 9Z"/><path d="m16 9.4 5.5 5.5m0-5.5L16 15"/>',
  menu:'<path d="M6 4h4v16H6zM14 4h4v16h-4z" stroke-width="1.4" fill="currentColor"/>',
  settings:'<path d="M3 6.5h4m5 0h9M3 17.5h9m5 0h4"/><circle cx="9.5" cy="6.5" r="2.5"/><circle cx="14.5" cy="17.5" r="2.5"/>',
  gear:'<path d="M10 2h4l.6 2.6 2 .9 2.4-1.4 2.9 4.8-2.2 1.8v2.6l2.2 1.8-2.9 4.8-2.4-1.4-2 .9L14 22h-4l-.6-2.6-2-.9L5 19.9l-2.9-4.8 2.2-1.8v-2.6L2.1 8.9 5 4.1l2.4 1.4 2-.9Z"/><circle cx="12" cy="12" r="3.5"/>',
  pad:'<path d="M8 5.5h8c3 0 4.3 2.6 5 6.5s1.1 6.5-1 6.5c-2 0-3-3-5-3H9c-2 0-3 3-5 3-2.1 0-1.7-2.6-1-6.5s2-6.5 5-6.5ZM6 10.5h4M8 8.5v4M14.5 11.5h.2m2.1-2.1h.2"/>',
  x:'<path d="m5.5 5.5 13 13m0-13-13 13"/>',
  book:'<path d="M12 6.1C9.8 4.6 6.3 4 2.5 4.5v14C6 18 9.8 18.7 12 20c2.2-1.3 6-2 9.5-1.5v-14C17.7 4 14.2 4.6 12 6.1zM12 6v14M17 5v5.5"/>',
  again:'<path d="M3.5 11a8.5 8.5 0 1 0 2.8-5.4L4 8M4 3v5h5"/>',
  bite:'<rect x="5" y="1.5" width="14" height="21" rx="7"/><path d="M5 10h14M12 2v8"/>',
  lock:'<path d="M7 10V7a5 5 0 1 1 10 0v3"/><rect x="4.5" y="10" width="15" height="11" rx="2"/><path d="M12 14.4v2.2"/>',
  down:'<path d="m5 9 7 7 7-7"/>',
  sight:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  pin:'<path d="M19.5 9.4C19.5 15.4 12 22 12 22S4.5 15.4 4.5 9.4a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="9.4" r="2.6"/>',
  save:'<path d="M4 3h13l4 4v14H3V3h1zm3 18v-8h10v8M7 3v5h9V3"/>',
  clock:'<circle cx="12" cy="12" r="9.1"/><path d="M12 6.5V12l3.5 2"/>',
  warn:'<path d="m12 2 10 18H2ZM12 9v4M12 16v.2"/>',
};
export const icon=key=>'<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">'+paths[key]+'</svg>';
export const button=(id,name,content)=>'<button id="'+id+'" type="button" aria-label="'+name+'" title="'+name+'">'+content+'</button>';
export const keycap=code=>'<kbd aria-hidden="true">'+code+'</kbd>';
