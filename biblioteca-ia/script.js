/**
 * Biblioteca de IA para apoyo académico
 * script.js - Lógica del frontend
 * 
 * Funciones:
 * - Navegación entre secciones (SPA)
 * - Búsqueda inteligente con IA
 * - Gestión de recursos (filtros, favoritos)
 * - Autenticación de usuarios
 * - Historial y recomendaciones
 * - Modo oscuro/claro
 */

// ============================================
// ESTADO GLOBAL DE LA APLICACIÓN
// ============================================
const estado = {
  usuario: null,
  recursos: [],
  favoritos: [],
  tema: localStorage.getItem('tema') || 'light'
};

// ============================================
// INICIALIZACIÓN - Se ejecuta al cargar la página
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  inicializarTema();
  inicializarNavegacion();
  inicializarBusqueda();
  inicializarRecursos();
  inicializarAutenticacion();
  inicializarPerfil();
});

// ============================================
// GESTIÓN DEL TEMA (Claro / Oscuro)
// ============================================
function inicializarTema() {
  const toggle = document.getElementById('themeToggle');
  aplicarTema(estado.tema);

  toggle.addEventListener('click', () => {
    const nuevoTema = estado.tema === 'light' ? 'dark' : 'light';
    estado.tema = nuevoTema;
    localStorage.setItem('tema', nuevoTema);
    aplicarTema(nuevoTema);
  });
}

function aplicarTema(tema) {
  const toggle = document.getElementById('themeToggle');
  document.documentElement.setAttribute('data-theme', tema);
  toggle.textContent = tema === 'light' ? '🌙' : '☀️';
  toggle.setAttribute('aria-label',
    tema === 'light' ? 'Activar modo oscuro' : 'Activar modo claro');
}

// ============================================
// NAVEGACIÓN ENTRE SECCIONES
// ============================================
function inicializarNavegacion() {
  const navBtns = document.querySelectorAll('.nav-btn[data-section]');
  const logoLink = document.getElementById('logoLink');

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => navegarA(btn.dataset.section));
  });

  logoLink.addEventListener('click', () => navegarA('inicio'));
  logoLink.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') navegarA('inicio');
  });
}

function navegarA(seccion) {
  // Actualizar botones de navegación
  document.querySelectorAll('.nav-btn[data-section]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.section === seccion);
  });

  // Mostrar sección correspondiente
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const seccionEl = document.getElementById(`section-${seccion}`);
  if (seccionEl) {
    seccionEl.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Cargar datos según la sección
  if (seccion === 'biblioteca') cargarRecursos();
  if (seccion === 'perfil' && estado.usuario) {
    cargarHistorial();
    cargarFavoritos();
    cargarRecomendaciones();
  }
}

// ============================================
// BÚSQUEDA INTELIGENTE CON IA
// ============================================
function inicializarBusqueda() {
  const form = document.getElementById('searchForm');
  const input = document.getElementById('searchInput');
  const examples = document.querySelectorAll('.example-chip');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const consulta = input.value.trim();
    if (consulta) realizarBusqueda(consulta);
  });

  // Permitir Ctrl+Enter para buscar
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      form.dispatchEvent(new Event('submit'));
    }
  });

  // Chips de ejemplo
  examples.forEach(chip => {
    chip.addEventListener('click', () => {
      input.value = chip.textContent;
      realizarBusqueda(chip.textContent);
    });
  });
}

async function realizarBusqueda(consulta) {
  const modal = document.getElementById('resultModal');
  const loader = document.getElementById('modalLoader');
  const result = document.getElementById('modalResult');
  const searchBtn = document.getElementById('searchBtn');
  const input = document.getElementById('searchInput');

  // Mostrar modal con loader
  loader.style.display = 'block';
  result.style.display = 'none';
  result.innerHTML = '';
  modal.classList.add('open');
  searchBtn.disabled = true;
  searchBtn.textContent = '⏳ Pensando...';

  try {
    const respuesta = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mensaje: consulta,
        usuarioId: estado.usuario ? estado.usuario.id : null
      })
    });

    const datos = await respuesta.json();

    loader.style.display = 'none';
    result.style.display = 'block';

    if (respuesta.ok) {
      // Formatear la respuesta de la IA
      const respuestaFormateada = formatearRespuesta(datos.respuesta);
      result.innerHTML = `
        <div class="consulta-original">
          <strong>Tu consulta:</strong> ${escapeHtml(consulta)}
        </div>
        <div class="respuesta-ia">${respuestaFormateada}</div>
      `;
    } else {
      // Mostrar error amigable
      result.innerHTML = `
        <div class="consulta-original">
          <strong>Tu consulta:</strong> ${escapeHtml(consulta)}
        </div>
        <div style="text-align:center; padding: 20px;">
          <p style="font-size: 2rem; margin-bottom: 12px;">😅</p>
          <p style="color: var(--text-secondary);">
            ${escapeHtml(datos.error || 'Hubo un error al procesar tu consulta.')}
          </p>
          ${datos.instrucciones ? `
            <pre style="background: var(--bg-body); padding: 16px; border-radius: 8px; margin-top: 12px; text-align: left; font-size: 0.85rem; white-space: pre-wrap; color: var(--text-secondary);">${escapeHtml(datos.instrucciones)}</pre>
          ` : ''}
          <p style="margin-top: 16px;">
            <button class="btn btn-primary" onclick="document.getElementById('closeModal').click()">
              👍 Entendido
            </button>
          </p>
        </div>
      `;
    }
  } catch (error) {
    loader.style.display = 'none';
    result.style.display = 'block';
    result.innerHTML = `
      <div style="text-align:center; padding: 20px;">
        <p style="font-size: 2rem; margin-bottom: 12px;">🌐</p>
        <p style="color: var(--text-secondary);">
          No se pudo conectar con el servidor. Verifica que el servidor esté funcionando.
        </p>
        <p style="margin-top: 16px;">
          <button class="btn btn-primary" onclick="document.getElementById('closeModal').click()">
            Cerrar
          </button>
        </p>
      </div>
    `;
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = '🔍 Búsqueda inteligente';
  }
}

/**
 * Convierte texto plano de la IA a HTML con formato básico
 */
function formatearRespuesta(texto) {
  if (!texto) return '';

  let html = escapeHtml(texto);

  // Convertir saltos de línea dobles en párrafos
  html = html.split(/\n\n+/).map(parrafo => {
    const trimmed = parrafo.trim();
    if (!trimmed) return '';

    // Detectar líneas que comienzan con - o * (listas)
    if (trimmed.match(/^[-*]\s/m)) {
      const items = trimmed.split(/\n/).map(linea => {
        const l = linea.trim();
        if (l.match(/^[-*]\s/)) {
          return `<li>${l.replace(/^[-*]\s/, '')}</li>`;
        }
        return l;
      }).join('');
      return `<ul>${items}</ul>`;
    }

    // Detectar líneas numeradas
    if (trimmed.match(/^\d+[.)]\s/)) {
      const items = trimmed.split(/\n/).map(linea => {
        const l = linea.trim();
        if (l.match(/^\d+[.)]\s/)) {
          return `<li>${l.replace(/^\d+[.)]\s/, '')}</li>`;
        }
        return l;
      }).join('');
      return `<ol>${items}</ol>`;
    }

    return `<p>${trimmed}</p>`;
  }).join('');

  // Reemplazar **texto** por <strong>texto</strong>
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  return html;
}

/**
 * Escapa caracteres HTML para prevenir XSS
 */
function escapeHtml(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

// ============================================
// CIERRE DEL MODAL
// ============================================
document.getElementById('closeModal').addEventListener('click', () => {
  document.getElementById('resultModal').classList.remove('open');
});

// Cerrar modal al hacer clic fuera del contenido
document.getElementById('resultModal').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('resultModal').classList.remove('open');
  }
});

// Cerrar modal con tecla Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('resultModal').classList.remove('open');
  }
});

// ============================================
// GESTIÓN DE RECURSOS (BIBLIOTECA)
// ============================================
function inicializarRecursos() {
  // Filtros
  document.getElementById('filterSubject').addEventListener('change', cargarRecursos);
  document.getElementById('filterDifficulty').addEventListener('change', cargarRecursos);
  document.getElementById('filterType').addEventListener('change', cargarRecursos);
}

async function cargarRecursos() {
  const grid = document.getElementById('resourcesGrid');

  try {
    const materia = document.getElementById('filterSubject').value;
    const dificultad = document.getElementById('filterDifficulty').value;
    const tipo = document.getElementById('filterType').value;

    const params = new URLSearchParams({ materia, dificultad, tipo });
    const respuesta = await fetch(`/api/resources?${params}`);
    estado.recursos = await respuesta.json();

    if (estado.recursos.length === 0) {
      grid.innerHTML = `
        <div class="no-resources">
          <div class="big-icon">📭</div>
          <p>No se encontraron recursos con esos filtros.</p>
          <p style="margin-top: 8px; font-size: 0.85rem;">Intenta con otros filtros o selecciona "Todas las materias".</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = estado.recursos.map(recurso => crearCardRecurso(recurso)).join('');

    // Agregar eventos a los botones de las cards
    estado.recursos.forEach(recurso => {
      const verMasBtn = document.querySelector(`.ver-mas-${recurso.id}`);
      if (verMasBtn) {
        verMasBtn.addEventListener('click', () => mostrarDetalleRecurso(recurso));
      }

      const favBtn = document.querySelector(`.fav-btn-${recurso.id}`);
      if (favBtn) {
        favBtn.addEventListener('click', () => toggleFavorito(recurso.id, favBtn));
      }
    });

  } catch (error) {
    grid.innerHTML = `
      <div class="no-resources">
        <div class="big-icon">⚠️</div>
        <p>Error al cargar los recursos. Verifica que el servidor esté funcionando.</p>
      </div>
    `;
  }
}

function crearCardRecurso(recurso) {
  const iconosTipo = {
    'articulo': '📄',
    'video': '🎬',
    'interactivo': '🖱️',
    'curso': '📚',
    'guia': '📋'
  };

  const etiquetaDificultad = recurso.difficulty.charAt(0).toUpperCase() + recurso.difficulty.slice(1);
  const esFavorito = estado.usuario && (estado.favoritos || []).some(f => f.id === recurso.id);
  const nombreMateria = {
    'ciencias': 'Ciencias',
    'matematicas': 'Matemáticas',
    'historia': 'Historia',
    'lenguaje': 'Lenguaje'
  };

  return `
    <article class="resource-card" role="listitem">
      <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px;">
        <span class="resource-badge badge-type">
          ${iconosTipo[recurso.type] || '📄'} ${nombreMateria[recurso.subject] || recurso.subject}
        </span>
        <span class="resource-badge badge-difficulty ${recurso.difficulty}">
          ${etiquetaDificultad}
        </span>
      </div>
      <h3>${escapeHtml(recurso.title)}</h3>
      <p>${escapeHtml(recurso.description)}</p>
      <div class="card-footer">
        <button class="btn-sm btn-primary-sm ver-mas-${recurso.id}">
          📖 Ver más
        </button>
        ${estado.usuario ? `
          <button class="btn-sm ${esFavorito ? 'btn-outline-sm favorito-activo' : 'btn-outline-sm'} fav-btn-${recurso.id}">
            ${esFavorito ? '⭐' : '☆'} Favorito
          </button>
        ` : ''}
      </div>
    </article>
  `;
}

function mostrarDetalleRecurso(recurso) {
  const modal = document.getElementById('resultModal');
  const loader = document.getElementById('modalLoader');
  const result = document.getElementById('modalResult');

  loader.style.display = 'none';
  result.style.display = 'block';

  const iconosTipo = {
    'articulo': '📄',
    'video': '🎬',
    'interactivo': '🖱️',
    'curso': '📚',
    'guia': '📋'
  };

  const etiquetaDificultad = recurso.difficulty.charAt(0).toUpperCase() + recurso.difficulty.slice(1);

  result.innerHTML = `
    <div style="margin-bottom: 20px;">
      <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px;">
        <span class="resource-badge badge-type">${iconosTipo[recurso.type] || '📄'} ${recurso.type}</span>
        <span class="resource-badge badge-difficulty ${recurso.difficulty}">${etiquetaDificultad}</span>
      </div>
      <h2 style="font-size: var(--font-size-xl); margin-bottom: 12px;">${escapeHtml(recurso.title)}</h2>
      <p style="color: var(--text-secondary); margin-bottom: 16px; line-height: 1.6;">
        ${escapeHtml(recurso.description)}
      </p>
      <div style="background: var(--bg-body); padding: 16px; border-radius: 8px; margin-bottom: 16px;">
        <p style="font-size: 0.85rem; font-weight: 600; margin-bottom: 4px;">📝 Cita APA:</p>
        <p style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic;">
          ${escapeHtml(recurso.apa)}
        </p>
      </div>
      <div style="display: flex; gap: 12px; flex-wrap: wrap;">
        <a href="${escapeHtml(recurso.url)}" target="_blank" rel="noopener" class="btn btn-primary">
          🔗 Ir al recurso
        </a>
        ${estado.usuario ? `
          <button class="btn btn-secondary" onclick="toggleFavorito(${recurso.id}, this)">
            ${(estado.favoritos || []).some(f => f.id === recurso.id) ? '⭐ Quitar de favoritos' : '☆ Agregar a favoritos'}
          </button>
        ` : ''}
      </div>
    </div>
  `;

  modal.classList.add('open');
}

// ============================================
// FAVORITOS
// ============================================
async function toggleFavorito(recursoId, btnElement) {
  if (!estado.usuario) {
    mostrarToast('Inicia sesión para guardar favoritos', 'info');
    return;
  }

  try {
    const esFavorito = (estado.favoritos || []).some(f => f.id === recursoId);

    if (esFavorito) {
      // Eliminar de favoritos
      const respuesta = await fetch(`/api/favorites/${estado.usuario.id}/${recursoId}`, {
        method: 'DELETE'
      });
      const datos = await respuesta.json();

      if (datos.exito) {
        estado.favoritos = estado.favoritos.filter(f => f.id !== recursoId);
        mostrarToast('Recurso eliminado de favoritos', 'info');
        if (btnElement) {
          btnElement.textContent = '☆ Favorito';
          btnElement.classList.remove('favorito-activo');
        }
        if (document.getElementById('section-perfil').classList.contains('active')) {
          cargarFavoritos();
        }
      }
    } else {
      // Agregar a favoritos
      const respuesta = await fetch(`/api/favorites/${estado.usuario.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recursoId })
      });
      const datos = await respuesta.json();

      if (datos.exito) {
        const recurso = estado.recursos.find(r => r.id === recursoId);
        if (recurso) {
          estado.favoritos.push(recurso);
        }
        mostrarToast('⭐ Recurso guardado en favoritos', 'success');
        if (btnElement) {
          btnElement.textContent = '⭐ Favorito';
          btnElement.classList.add('favorito-activo');
        }
        if (document.getElementById('section-perfil').classList.contains('active')) {
          cargarFavoritos();
        }
      }
    }

    // Actualizar vista detalle si está abierta
    const modalResult = document.getElementById('modalResult');
    const favoritoBtn = modalResult.querySelector('.btn-secondary');
    if (favoritoBtn) {
      const esFavAhora = (estado.favoritos || []).some(f => f.id === recursoId);
      favoritoBtn.textContent = esFavAhora ? '⭐ Quitar de favoritos' : '☆ Agregar a favoritos';
    }
  } catch (error) {
    mostrarToast('Error al actualizar favoritos', 'error');
  }
}

// ============================================
// AUTENTICACIÓN (LOGIN / REGISTRO)
// ============================================
function inicializarAutenticacion() {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const userBtn = document.getElementById('userBtn');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      const respuesta = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const datos = await respuesta.json();

      if (respuesta.ok) {
        estado.usuario = datos.usuario;
        mostrarPerfil();
        mostrarToast(`¡Bienvenido de nuevo, ${datos.usuario.nombre}!`, 'success');
        userBtn.textContent = `👤 ${datos.usuario.nombre}`;
        userBtn.classList.add('logged-in');
      } else {
        mostrarToast(datos.error || 'Credenciales incorrectas', 'error');
      }
    } catch (error) {
      mostrarToast('Error al conectar con el servidor', 'error');
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = document.getElementById('registerName').value.trim();
    const email = document.getElementById('registerEmail').value.trim();
    const password = document.getElementById('registerPassword').value;

    if (!nombre || !email || !password) {
      mostrarToast('Completa todos los campos', 'warning');
      return;
    }

    if (password.length < 6) {
      mostrarToast('La contraseña debe tener al menos 6 caracteres', 'warning');
      return;
    }

    try {
      const respuesta = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, email, password })
      });

      const datos = await respuesta.json();

      if (respuesta.ok) {
        estado.usuario = datos.usuario;
        mostrarPerfil();
        mostrarToast(`¡Cuenta creada! Bienvenido, ${datos.usuario.nombre}`, 'success');
        userBtn.textContent = `👤 ${datos.usuario.nombre}`;
        userBtn.classList.add('logged-in');
      } else {
        mostrarToast(datos.error || 'Error al crear la cuenta', 'error');
      }
    } catch (error) {
      mostrarToast('Error al conectar con el servidor', 'error');
    }
  });

  // Botón de usuario en el header
  userBtn.addEventListener('click', () => {
    if (estado.usuario) {
      navegarA('perfil');
    } else {
      navegarA('perfil');
    }
  });

  // Cerrar sesión
  document.getElementById('logoutBtn').addEventListener('click', () => {
    estado.usuario = null;
    estado.favoritos = [];
    document.getElementById('authView').style.display = 'block';
    document.getElementById('profileView').style.display = 'none';
    document.getElementById('userBtn').textContent = '🔑 Entrar';
    document.getElementById('userBtn').classList.remove('logged-in');
    mostrarToast('Sesión cerrada', 'info');
    navegarA('inicio');
  });
}

function mostrarPerfil() {
  document.getElementById('authView').style.display = 'none';
  document.getElementById('profileView').style.display = 'block';

  document.getElementById('profileName').textContent = estado.usuario.nombre;
  document.getElementById('profileEmail').textContent = estado.usuario.email;
  document.getElementById('profileAvatar').textContent = estado.usuario.nombre.charAt(0).toUpperCase();

  navegarA('perfil');
  cargarHistorial();
  cargarFavoritos();
  cargarRecomendaciones();
}

// ============================================
// PERFIL - Pestañas
// ============================================
function inicializarPerfil() {
  const tabs = document.querySelectorAll('.profile-tab');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      document.querySelectorAll('.profile-tab-content').forEach(c => c.classList.remove('active'));
      const content = document.getElementById(`tab-${tab.dataset.tab}`);
      if (content) content.classList.add('active');
    });
  });

  // Limpiar historial
  document.getElementById('clearHistoryBtn').addEventListener('click', async () => {
    if (!confirm('¿Estás seguro de eliminar todo tu historial de búsquedas?')) return;

    try {
      await fetch(`/api/history/${estado.usuario.id}`, { method: 'DELETE' });
      mostrarToast('Historial eliminado', 'info');
      cargarHistorial();
    } catch (error) {
      mostrarToast('Error al limpiar historial', 'error');
    }
  });
}

// ============================================
// HISTORIAL
// ============================================
async function cargarHistorial() {
  const list = document.getElementById('historyList');

  if (!estado.usuario) {
    list.innerHTML = `<div class="history-empty">
      <div class="empty-icon">🔒</div>
      <p>Inicia sesión para ver tu historial.</p>
    </div>`;
    return;
  }

  try {
    const respuesta = await fetch(`/api/history/${estado.usuario.id}`);
    const historial = await respuesta.json();

    if (historial.length === 0) {
      list.innerHTML = `<div class="history-empty">
        <div class="empty-icon">🔍</div>
        <p>Aún no has realizado búsquedas. ¡Prueba la Búsqueda Inteligente!</p>
      </div>`;
      return;
    }

    list.innerHTML = historial.map(item => `
      <li class="history-item">
        <span class="query-text">${escapeHtml(item.consulta)}</span>
        <span class="query-date">${formatearFecha(item.fecha)}</span>
      </li>
    `).join('');
  } catch (error) {
    list.innerHTML = `<div class="history-empty">
      <p>Error al cargar el historial.</p>
    </div>`;
  }
}

function formatearFecha(fechaISO) {
  if (!fechaISO) return '';
  const fecha = new Date(fechaISO);
  const ahora = new Date();
  const diff = ahora - fecha;
  const minutos = Math.floor(diff / 60000);
  const horas = Math.floor(diff / 3600000);
  const dias = Math.floor(diff / 86400000);

  if (minutos < 1) return 'Ahora';
  if (minutos < 60) return `Hace ${minutos} min`;
  if (horas < 24) return `Hace ${horas}h`;
  if (dias < 7) return `Hace ${dias}d`;

  return fecha.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// ============================================
// FAVORITOS (GRID)
// ============================================
async function cargarFavoritos() {
  const grid = document.getElementById('favoritesGrid');

  if (!estado.usuario) {
    grid.innerHTML = `<div class="no-resources">
      <div class="big-icon">🔒</div>
      <p>Inicia sesión para ver tus favoritos.</p>
    </div>`;
    return;
  }

  try {
    const respuesta = await fetch(`/api/favorites/${estado.usuario.id}`);
    estado.favoritos = await respuesta.json();

    if (estado.favoritos.length === 0) {
      grid.innerHTML = `<div class="no-resources">
        <div class="big-icon">⭐</div>
        <p>No tienes recursos guardados todavía.</p>
        <p style="margin-top: 8px; font-size: 0.85rem;">Explora la Biblioteca y guarda tus recursos favoritos.</p>
      </div>`;
      return;
    }

    grid.innerHTML = estado.favoritos.map(recurso => crearCardRecurso(recurso)).join('');

    estado.favoritos.forEach(recurso => {
      const verMasBtn = document.querySelector(`.ver-mas-${recurso.id}`);
      if (verMasBtn) {
        verMasBtn.addEventListener('click', () => mostrarDetalleRecurso(recurso));
      }
    });
  } catch (error) {
    grid.innerHTML = `<div class="no-resources">
      <p>Error al cargar favoritos.</p>
    </div>`;
  }
}

// ============================================
// RECOMENDACIONES
// ============================================
async function cargarRecomendaciones() {
  const grid = document.getElementById('recommendationsGrid');

  if (!estado.usuario) {
    grid.innerHTML = `<div class="no-resources">
      <div class="big-icon">🔒</div>
      <p>Inicia sesión para recibir recomendaciones personalizadas.</p>
    </div>`;
    return;
  }

  try {
    const respuesta = await fetch(`/api/recommendations/${estado.usuario.id}`);
    const recomendaciones = await respuesta.json();

    if (recomendaciones.length === 0) {
      grid.innerHTML = `<div class="no-resources">
        <div class="big-icon">🎯</div>
        <p>Realiza algunas búsquedas para recibir recomendaciones personalizadas.</p>
      </div>`;
      return;
    }

    grid.innerHTML = recomendaciones.map(recurso => crearCardRecurso(recurso)).join('');

    recomendaciones.forEach(recurso => {
      const verMasBtn = document.querySelector(`.ver-mas-${recurso.id}`);
      if (verMasBtn) {
        verMasBtn.addEventListener('click', () => mostrarDetalleRecurso(recurso));
      }
    });
  } catch (error) {
    grid.innerHTML = `<div class="no-resources">
      <p>Error al cargar recomendaciones.</p>
    </div>`;
  }
}

// ============================================
// SISTEMA DE NOTIFICACIONES (TOAST)
// ============================================
function mostrarToast(mensaje, tipo = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${tipo}`;
  toast.setAttribute('role', 'alert');

  const iconos = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️'
  };

  toast.innerHTML = `${iconos[tipo] || ''} ${escapeHtml(mensaje)}`;
  container.appendChild(toast);

  // Eliminar después de 4 segundos
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}
