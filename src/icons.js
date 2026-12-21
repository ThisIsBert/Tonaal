const paths = {
  music: 'M9 17V5l12-2v12M9 8l12-2M9 17a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0M21 15a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  micOff: 'M2 2l20 20M9 5a3 3 0 016 0v5M9 9v3a3 3 0 004.9 2.3M5 10v2a7 7 0 0011.9 5M19 10v2q0 .9-.3 1.8M12 19v3m-4 0h8',
  mic: 'M9 5a3 3 0 016 0v7a3 3 0 01-6 0zM5 10v2a7 7 0 0014 0v-2M12 19v3m-4 0h8',
  folder: 'M2 6a2 2 0 012-2h5l2 2h9a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2zM2 10h20',
  chevron: 'M6 9l6 6 6-6',
  plus: 'M5 12h14M12 5v14', minus: 'M5 12h14',
  fit: 'M3 5v14M21 5v14M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3',
  full: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  exit: 'M8 3v6H2m20 0h-6V3m0 18v-6h6M2 15h6v6',
  close: 'M6 6l12 12M6 18 18 6',
  back: 'M5 5v14M19 5 9 12l10 7z',
  play: 'M7 4.8q0-1.2 1.2-.5l11.5 7q1 .7 0 1.4l-11.5 7q-1.2.7-1.2-.5z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  repeat: 'M16 2l4 4-4 4m4-4H7a4 4 0 00-4 4v2m5 10-4-4 4-4m-4 4h13a4 4 0 004-4v-2',
  trash: 'M3 6h18M9 6V3h6v3m4 0-1 14a1 1 0 01-1 1H7a1 1 0 01-1-1L5 6m5 4v7m4-7v7',
  save: 'M5 3h12l4 4v12q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM8 3v6h8V3M7 21v-8h10v8',
  sound: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5'
}

function gear() {
  const edge = Array.from({length: 8}, (_, i) => {
    const a = i * Math.PI / 4
    return [[-.37,8],[-.26,8.2],[-.17,10],[.17,10],[.26,8.2]].map(([delta,r]) =>
      [12 + r * Math.cos(a+delta), 12 + r * Math.sin(a+delta)].join(',')).join(' ')
  })
  return 'M' + edge.join(' ') + 'Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0'
}
paths.settings = gear()

export function icon(name) {
  const fill = ['play','pause','back'].includes(name) ? 'currentColor' : 'none'
  return `<svg viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
document.querySelectorAll('[data-icon]').forEach(el => el.replaceWith(document.createRange().createContextualFragment(icon(el.dataset.icon))))
document.querySelectorAll('button[title]').forEach(el => el.setAttribute('aria-label', el.title))
