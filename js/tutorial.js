/* Guía con imágenes. Se abre sola la primera vez. */
const Tutorial = (() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'stickerbrat.tutorial';
  const STEPS = [
    ['1-escribe.png', 'Escribe', 'Toca el sticker o la pestaña Texto y escribe. La letra se ajusta sola al cuadrado.'],
    ['2-estilo.png', 'Dale estilo', 'En Estilo eliges color, desenfoque y pixelado. En Letra, la fuente y el tamaño.'],
    ['3-animar.png', 'Anímalo', 'En Animar elige un movimiento. ▶ pone o para la vista previa.'],
    ['4-sonido.png', 'Ponle sonido', 'Graba tu voz, sube un archivo o busca uno libre. "Pasar a texto" escribe lo que se dice y las palabras salen al ritmo de la voz. "Marcar a toques" sirve para ajustarlo.'],
    ['5-exportar.png', 'Exporta', 'Pulsa Exportar y elige: imagen, GIF animado o vídeo con sonido.'],
    ['6-whatsapp.svg', 'Animado en WhatsApp', 'Guarda el GIF. En un chat: stickers → Crear → elige el GIF → enviar.'],
    ['7-sonido-whatsapp.svg', 'Con sonido en WhatsApp', 'Guarda el vídeo. Stickers → Crear → elige el vídeo → botón de sonido → audio original. WhatsApp lo está activando poco a poco: si no ves el botón, actualiza o espera.'],
  ];
  let index = 0;

  function show(i) {
    index = Math.max(0, Math.min(STEPS.length - 1, i));
    const [image, title, text] = STEPS[index];
    $('stepImage').src = `img/tutorial/${image}`;
    $('stepImage').alt = title;
    $('stepTitle').textContent = `${index + 1}/${STEPS.length} · ${title}`;
    $('stepText').textContent = text;
    $('btnPrev').disabled = index === 0;
    $('btnNext').textContent = index === STEPS.length - 1 ? 'Empezar' : 'Siguiente';
  }

  function open() {
    show(0);
    $('tutorial').showModal();
  }

  function init() {
    $('btnHelp').addEventListener('click', open);
    $('btnPrev').addEventListener('click', () => show(index - 1));
    $('btnNext').addEventListener('click', () => {
      if (index === STEPS.length - 1) $('tutorial').close();
      else show(index + 1);
    });
    $('btnSkip').addEventListener('click', () => $('tutorial').close());
    $('tutorial').addEventListener('close', () => {
      try { localStorage.setItem(KEY, '1'); } catch { /* sin almacenamiento */ }
    });
    let seen = true;
    try { seen = localStorage.getItem(KEY) === '1'; } catch { /* sin almacenamiento */ }
    if (!seen) open();
  }

  return { init };
})();
