// Fotos de exemplo desenhadas (não são fotos reais), só para o modo demonstração.
const PAL = [['#f6b7a4', '#f9dcc0'], ['#b9cdf1', '#e7d3f0'], ['#f3cf9a', '#f6e7c8'], ['#c6e2cf', '#eaf1d6'], ['#f0b1c4', '#f6d9d2'], ['#a9c7e6', '#d6eaf0'], ['#e8c0a8', '#f3e1cf']];

export function samplePhoto(i: number, size = 600): string {
  const [a, b] = PAL[i % PAL.length];
  const x = 20 + ((i * 37) % 60), y = 18 + ((i * 23) % 30), cx = 60 - (i % 3) * 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#g)"/><circle cx="${x}" cy="${y}" r="${10 + (i % 3) * 4}" fill="#fff" opacity=".55"/>
<path d="M0 ${70 + (i % 4) * 4} Q30 ${55 + (i % 5) * 3} 55 68 T100 ${62 + (i % 3) * 5} V100 H0Z" fill="#fff" opacity=".35"/>
<ellipse cx="${cx}" cy="76" rx="16" ry="12" fill="#fff" opacity=".55"/><circle cx="${cx}" cy="59" r="9" fill="#fff" opacity=".7"/>
<circle cx="${cx - 3}" cy="58" r="1" fill="#6e5f63"/><circle cx="${cx + 3}" cy="58" r="1" fill="#6e5f63"/><path d="M${cx - 2.5} 62 Q${cx} 64 ${cx + 2.5} 62" stroke="#6e5f63" stroke-width=".7" fill="none"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
