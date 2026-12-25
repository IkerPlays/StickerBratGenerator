/* Animaciones. p va de 0 a 1 en cada vuelta, así todas hacen bucle sin saltos. */
const Animation = (() => {
  const TAU = Math.PI * 2;

  const LIST = {
    none: 'Sin animar',
    words: 'Palabra a palabra',
    shake: 'Temblor',
    pulse: 'Latido',
    bounce: 'Rebote',
    swing: 'Balanceo',
    spin: 'Giro',
    focus: 'Enfocar',
    blink: 'Parpadeo',
    zoom: 'Zoom',
    slide: 'Desfile',
    flip: 'Voltereta',
  };

  /* Devuelve cómo colocar el contenido en ese instante. */
  function frame(id, p, speed, intensity) {
    const f = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, blur: 0, visible: true, reveal: 1, wrap: false };
    const k = intensity / 5;
    const c = (p * speed) % 1; // fase dentro de cada repetición
    const wave = Math.sin(c * TAU);
    switch (id) {
      case 'words':
        f.reveal = c;
        break;
      case 'shake':
        f.x = Math.sin(c * TAU * 4) * 14 * k;
        f.y = Math.cos(c * TAU * 6) * 9 * k;
        f.rot = Math.sin(c * TAU * 4) * 2 * k;
        break;
      case 'pulse':
        // Se encoge un poco al empezar para que al crecer no se corte.
        f.sx = f.sy = (1 - 0.07 * Math.min(1, k)) * (1 + Math.max(0, wave) * 0.14 * k);
        break;
      case 'bounce':
        f.sx = f.sy = 1 - 0.12 * Math.min(1, k);
        f.y = (0.5 - Math.abs(Math.sin(c * Math.PI))) * 56 * k;
        break;
      case 'swing':
        f.rot = wave * 12 * k;
        f.sx = f.sy = 1 - 0.1 * Math.min(1, k);
        break;
      case 'spin':
        f.rot = c * 360;
        break;
      case 'focus':
        f.blur = ((Math.cos(c * TAU) + 1) / 2) * 14 * k;
        break;
      case 'blink':
        f.visible = c < 0.65;
        break;
      case 'zoom':
        f.sx = f.sy = 1 + ((1 - Math.cos(c * TAU)) / 2) * 0.35 * k;
        break;
      case 'slide':
        f.x = -c * 512;
        f.wrap = true;
        break;
      case 'flip':
        f.sx = Math.cos(c * TAU);
        break;
      default:
    }
    return f;
  }

  return { LIST, frame };
})();
