/**
 * Servidor de la Biblioteca de IA para apoyo académico
 * 
 * Tecnologías: Node.js + Express
 * Funciones:
 *   - Sirve archivos estáticos (HTML, CSS, JS)
 *   - Proxy a API de IA (OpenAI, Groq, Hugging Face)
 *   - Gestión de usuarios (registro/login simple)
 *   - Historial de búsquedas y recursos guardados
 *   - Filtro de palabras inapropiadas
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ============================================
// CONFIGURACIÓN DE LA IA
// ============================================
const AI_API_URL = process.env.AI_API_URL || 'https://api.groq.com/openai/v1';
const AI_API_KEY = process.env.AI_API_KEY || '';
const AI_MODEL = process.env.AI_MODEL || 'llama3-70b-8192';

// ============================================
// PALABRAS INAPROPIADAS - Filtro básico
// ============================================
const PALABRAS_INAPROPIADAS = [
  'puto', 'puta', 'mierda', 'pendejo', 'pendeja', 'culero', 'culera',
  'verga', 'chinguen', 'chinga', 'cabron', 'cabrona', 'pito', 'pija',
  'marica', 'maricon', 'hijueputa', 'hp', 'gtfo', 'fuck', 'shit',
  'asshole', 'bastard', 'bitch', 'dick', 'motherfucker'
];

// ============================================
// RUTAS DE ARCHIVOS DE DATOS
// ============================================
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const RESOURCES_FILE = path.join(__dirname, 'public', 'resources.json');

// ============================================
// FUNCIONES AUXILIARES
// ============================================

/** Lee un archivo JSON */
function leerJSON(ruta) {
  try {
    if (!fs.existsSync(ruta)) return [];
    const data = fs.readFileSync(ruta, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    console.error('Error leyendo JSON:', e.message);
    return [];
  }
}

/** Escribe un archivo JSON */
function escribirJSON(ruta, datos) {
  try {
    fs.writeFileSync(ruta, JSON.stringify(datos, null, 2), 'utf8');
    return true;
  } catch (e) {
    console.error('Error escribiendo JSON:', e.message);
    return false;
  }
}

/** Filtra palabras inapropiadas de un texto */
function filtrarInapropiado(texto) {
  let resultado = texto;
  for (const palabra of PALABRAS_INAPROPIADAS) {
    const regex = new RegExp(palabra, 'gi');
    resultado = resultado.replace(regex, '***');
  }
  return resultado;
}

/** Verifica si el texto contiene palabras inapropiadas */
function tieneInapropiado(texto) {
  for (const palabra of PALABRAS_INAPROPIADAS) {
    const regex = new RegExp('\\b' + palabra + '\\b', 'i');
    if (regex.test(texto)) return true;
  }
  return false;
}

/** Genera un ID único simple */
function generarId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// ============================================
// SISTEMA DE PROMPT PARA LA IA
// ============================================
const PROMPT_SISTEMA = `Eres un tutor académico amigable para estudiantes de 15 a 17 años. Tus respuestas deben ser:

1. **Lenguaje claro y sencillo**: Explica como si hablaras con un adolescente. Sin tecnicismos innecesarios. Usa ejemplos cotidianos.

2. **Estructura tus respuestas así**:
   - Resumen del tema (2-3 párrafos máximo)
   - Datos bibliográficos en formato APA (si aplica)
   - Sugerencias de fuentes confiables (libros, artículos, videos)
   - Guía paso a paso (si la consulta es sobre cómo hacer algo)

3. **Formato**: Usa texto plano con emojis ocasionales para hacerlo amigable. Separa secciones con líneas.

4. **Seguridad**: Si te preguntan sobre temas peligrosos (drogas, violencia, autolesión), responde con amabilidad sugiriendo hablar con un adulto de confianza o un profesor.

5. **Siempre incluye**: Al final de cada respuesta, añade:
   "📚 ¿Necesitas ayuda con otro tema? ¡Estoy aquí para apoyarte!"
   
   Y también: "⚠️ Recuerda: Siempre verifica la información con tus profesores o fuentes académicas. La IA puede cometer errores."`;

// ============================================
// RUTAS DE LA API
// ============================================

/**
 * POST /api/chat
 * Envía una consulta a la IA y devuelve la respuesta educativa
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { mensaje, usuarioId } = req.body;

    // Validar que el mensaje no esté vacío
    if (!mensaje || mensaje.trim().length === 0) {
      return res.status(400).json({ error: 'Por favor escribe una pregunta o tema de investigación.' });
    }

    // Validar longitud máxima
    if (mensaje.length > 2000) {
      return res.status(400).json({ error: 'Tu mensaje es muy largo. Por favor, escribe máximo 2000 caracteres.' });
    }

    // Filtro de palabras inapropiadas
    const mensajeFiltrado = filtrarInapropiado(mensaje);
    if (tieneInapropiado(mensaje)) {
      return res.status(400).json({
        error: 'Por favor, usa un lenguaje respetuoso. Esta es una plataforma educativa. 🙏'
      });
    }

    // Verificar que la API Key esté configurada
    if (!AI_API_KEY || AI_API_KEY === 'tu_api_key_aqui') {
      return res.status(503).json({
        error: '⏳ La conexión con la IA no está configurada todavía.',
        instrucciones: 'Para configurar la IA, el administrador debe:\n1. Obtener una API Key gratuita en https://console.groq.com/keys\n2. Crear un archivo .env basado en .env.example\n3. Colocar la API Key en AI_API_KEY\n\nMientras tanto, puedes explorar los recursos educativos en la sección "Biblioteca".'
      });
    }

    // Guardar en historial (si hay usuario)
    if (usuarioId) {
      const historial = leerJSON(path.join(DATA_DIR, `historial_${usuarioId}.json`));
      historial.push({
        id: generarId(),
        consulta: mensajeFiltrado,
        fecha: new Date().toISOString()
      });
      // Mantener solo los últimos 50 registros
      if (historial.length > 50) historial.shift();
      escribirJSON(path.join(DATA_DIR, `historial_${usuarioId}.json`), historial);
    }

    // Construir el cuerpo de la solicitud a la API
    const cuerpoAPI = {
      model: AI_MODEL,
      messages: [
        { role: 'system', content: PROMPT_SISTEMA },
        { role: 'user', content: mensajeFiltrado }
      ],
      max_tokens: 2000,
      temperature: 0.7
    };

    // Enviar solicitud a la API
    const respuesta = await llamarAPI(cuerpoAPI);

    // Devolver la respuesta al frontend
    res.json({
      respuesta: respuesta,
      consulta: mensajeFiltrado
    });

  } catch (error) {
    console.error('Error en /api/chat:', error.message);
    res.status(500).json({
      error: 'Hubo un error al conectar con la IA. Por favor, intenta de nuevo en unos segundos.',
      detalle: error.message
    });
  }
});

/**
 * Función para llamar a la API de IA
 * Compatible con OpenAI, Groq, y cualquier API compatible
 */
function llamarAPI(cuerpo) {
  return new Promise((resolve, reject) => {
    const url = new URL('/chat/completions', AI_API_URL);
    
    const opciones = {
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AI_API_KEY}`
      },
      timeout: 30000
    };

    const req = https.request(opciones, (res) => {
      let datos = '';

      res.on('data', (chunk) => {
        datos += chunk;
      });

      res.on('end', () => {
        try {
          const json = JSON.parse(datos);
          if (json.error) {
            reject(new Error(json.error.message || 'Error de la API'));
          } else if (json.choices && json.choices[0] && json.choices[0].message) {
            resolve(json.choices[0].message.content);
          } else {
            reject(new Error('Formato de respuesta inesperado'));
          }
        } catch (e) {
          reject(new Error('Error al procesar la respuesta: ' + e.message));
        }
      });
    });

    req.on('error', (e) => {
      reject(new Error('Error de conexión con la API: ' + e.message));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('La API tardó demasiado en responder. Intenta de nuevo.'));
    });

    req.write(JSON.stringify(cuerpo));
    req.end();
  });
}

/**
 * GET /api/resources
 * Devuelve todos los recursos educativos
 */
app.get('/api/resources', (req, res) => {
  try {
    const recursos = leerJSON(RESOURCES_FILE);
    const { materia, dificultad, tipo } = req.query;

    let filtrados = [...recursos];

    // Filtrar por materia
    if (materia && materia !== 'todas') {
      filtrados = filtrados.filter(r => r.subject === materia);
    }

    // Filtrar por dificultad
    if (dificultad && dificultad !== 'todas') {
      filtrados = filtrados.filter(r => r.difficulty === dificultad);
    }

    // Filtrar por tipo
    if (tipo && tipo !== 'todos') {
      filtrados = filtrados.filter(r => r.type === tipo);
    }

    res.json(filtrados);
  } catch (error) {
    console.error('Error en /api/resources:', error.message);
    res.status(500).json({ error: 'Error al cargar los recursos.' });
  }
});

/**
 * GET /api/resources/:id
 * Devuelve un recurso específico
 */
app.get('/api/resources/:id', (req, res) => {
  try {
    const recursos = leerJSON(RESOURCES_FILE);
    const recurso = recursos.find(r => r.id === parseInt(req.params.id));
    
    if (!recurso) {
      return res.status(404).json({ error: 'Recurso no encontrado.' });
    }
    
    res.json(recurso);
  } catch (error) {
    res.status(500).json({ error: 'Error al cargar el recurso.' });
  }
});

// ============================================
// RUTAS DE USUARIOS
// ============================================

/**
 * POST /api/register
 * Registra un nuevo usuario
 */
app.post('/api/register', (req, res) => {
  try {
    const { nombre, email, password } = req.body;

    // Validaciones básicas
    if (!nombre || !email || !password) {
      return res.status(400).json({ error: 'Todos los campos son obligatorios.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    if (!email.includes('@')) {
      return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
    }

    const usuarios = leerJSON(USERS_FILE);

    // Verificar si el correo ya está registrado
    if (usuarios.find(u => u.email === email)) {
      return res.status(400).json({ error: 'Este correo ya está registrado. ¿Quieres iniciar sesión?' });
    }

    const nuevoUsuario = {
      id: generarId(),
      nombre,
      email,
      password, // NOTA: En producción, usa bcrypt para hashear contraseñas
      fechaRegistro: new Date().toISOString(),
      favoritos: []
    };

    usuarios.push(nuevoUsuario);
    escribirJSON(USERS_FILE, usuarios);

    // Crear archivo de historial vacío
    escribirJSON(path.join(DATA_DIR, `historial_${nuevoUsuario.id}.json`), []);

    res.json({
      exito: true,
      usuario: {
        id: nuevoUsuario.id,
        nombre: nuevoUsuario.nombre,
        email: nuevoUsuario.email
      }
    });

  } catch (error) {
    console.error('Error en /api/register:', error.message);
    res.status(500).json({ error: 'Error al registrar. Intenta de nuevo.' });
  }
});

/**
 * POST /api/login
 * Inicia sesión de usuario
 */
app.post('/api/login', (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Correo y contraseña son obligatorios.' });
    }

    const usuarios = leerJSON(USERS_FILE);
    const usuario = usuarios.find(u => u.email === email && u.password === password);

    if (!usuario) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    res.json({
      exito: true,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email
      }
    });

  } catch (error) {
    console.error('Error en /api/login:', error.message);
    res.status(500).json({ error: 'Error al iniciar sesión.' });
  }
});

// ============================================
// RUTAS DE HISTORIAL
// ============================================

/**
 * GET /api/history/:userId
 * Obtiene el historial de búsquedas de un usuario
 */
app.get('/api/history/:userId', (req, res) => {
  try {
    const historial = leerJSON(path.join(DATA_DIR, `historial_${req.params.userId}.json`));
    res.json(historial.reverse().slice(0, 30));
  } catch (error) {
    res.status(500).json({ error: 'Error al cargar el historial.' });
  }
});

/**
 * DELETE /api/history/:userId
 * Elimina el historial de un usuario
 */
app.delete('/api/history/:userId', (req, res) => {
  try {
    escribirJSON(path.join(DATA_DIR, `historial_${req.params.userId}.json`), []);
    res.json({ exito: true, mensaje: 'Historial eliminado.' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar el historial.' });
  }
});

// ============================================
// RUTAS DE FAVORITOS
// ============================================

/**
 * POST /api/favorites/:userId
 * Guarda un recurso como favorito
 */
app.post('/api/favorites/:userId', (req, res) => {
  try {
    const { recursoId } = req.body;
    const usuarios = leerJSON(USERS_FILE);
    const usuario = usuarios.find(u => u.id === req.params.userId);

    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    if (!usuario.favoritos) {
      usuario.favoritos = [];
    }

    if (!usuario.favoritos.includes(recursoId)) {
      usuario.favoritos.push(recursoId);
      escribirJSON(USERS_FILE, usuarios);
    }

    res.json({ exito: true, favoritos: usuario.favoritos });
  } catch (error) {
    res.status(500).json({ error: 'Error al guardar favorito.' });
  }
});

/**
 * DELETE /api/favorites/:userId/:recursoId
 * Elimina un recurso de favoritos
 */
app.delete('/api/favorites/:userId/:recursoId', (req, res) => {
  try {
    const usuarios = leerJSON(USERS_FILE);
    const usuario = usuarios.find(u => u.id === req.params.userId);

    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const recursoId = parseInt(req.params.recursoId);
    usuario.favoritos = (usuario.favoritos || []).filter(f => f !== recursoId);
    escribirJSON(USERS_FILE, usuarios);

    res.json({ exito: true, favoritos: usuario.favoritos });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar favorito.' });
  }
});

/**
 * GET /api/favorites/:userId
 * Obtiene los favoritos de un usuario (con datos completos de recursos)
 */
app.get('/api/favorites/:userId', (req, res) => {
  try {
    const usuarios = leerJSON(USERS_FILE);
    const usuario = usuarios.find(u => u.id === req.params.userId);

    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const recursos = leerJSON(RESOURCES_FILE);
    const favoritos = recursos.filter(r => (usuario.favoritos || []).includes(r.id));

    res.json(favoritos);
  } catch (error) {
    res.status(500).json({ error: 'Error al cargar favoritos.' });
  }
});

// ============================================
// RUTAS DE RECOMENDACIONES
// ============================================

/**
 * GET /api/recommendations/:userId
 * Recomienda recursos basados en el historial de búsquedas
 */
app.get('/api/recommendations/:userId', (req, res) => {
  try {
    const historial = leerJSON(path.join(DATA_DIR, `historial_${req.params.userId}.json`));
    const recursos = leerJSON(RESOURCES_FILE);

    if (historial.length === 0) {
      // Si no hay historial, recomendar recursos variados
      return res.json(recursos.sort(() => Math.random() - 0.5).slice(0, 4));
    }

    // Analizar palabras clave del historial para recomendar
    const palabrasClave = historial
      .map(h => h.consulta.toLowerCase())
      .join(' ');

    // Mapear palabras clave a materias
    const mapaMaterias = {
      'ciencias': ['ciencia', 'biología', 'química', 'física', 'adn', 'genética', 'célula', 'fotosíntesis', 'ecosistema', 'energía', 'átomo', 'elemento'],
      'matematicas': ['matemática', 'álgebra', 'cálculo', 'derivada', 'ecuación', 'geometría', 'trigonometría', 'estadística', 'número', 'función'],
      'historia': ['historia', 'revolución', 'guerra', 'civilización', 'imperio', 'renacimiento', 'edad', 'antiguo', 'moderno', 'política'],
      'lenguaje': ['lenguaje', 'literatura', 'poesía', 'novela', 'cuento', 'gramática', 'redacción', 'ensayo', 'ortografía', 'lectura']
    };

    let mejorMateria = 'todas';
    let maxPuntaje = 0;

    for (const [materia, palabras] of Object.entries(mapaMaterias)) {
      let puntaje = 0;
      for (const palabra of palabras) {
        if (palabrasClave.includes(palabra)) {
          puntaje += 1;
        }
      }
      if (puntaje > maxPuntaje) {
        maxPuntaje = puntaje;
        mejorMateria = materia;
      }
    }

    let recomendados = mejorMateria !== 'todas'
      ? recursos.filter(r => r.subject === mejorMateria)
      : recursos;

    // No recomendar los que ya están en favoritos
    const usuarios = leerJSON(USERS_FILE);
    const usuario = usuarios.find(u => u.id === req.params.userId);
    const favoritosIds = (usuario?.favoritos || []);

    recomendados = recomendados.filter(r => !favoritosIds.includes(r.id));

    // Mezclar y limitar
    res.json(recomendados.sort(() => Math.random() - 0.5).slice(0, 4));

  } catch (error) {
    console.error('Error en recomendaciones:', error.message);
    res.json([]);
  }
});

// ============================================
// RUTA DE VERIFICACIÓN DE SALUD
// ============================================
app.get('/api/health', (req, res) => {
  res.json({
    estado: 'ok',
    iaConfigurada: AI_API_KEY && AI_API_KEY !== 'tu_api_key_aqui',
    proveedor: process.env.AI_PROVIDER || 'no configurado'
  });
});

// Todas las demás rutas -> index.html (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ============================================
// INICIALIZAR SERVIDOR
// ============================================
const PORT = process.env.PORT || 10000;

app.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('==================================================');
  console.log('  📚 Biblioteca de IA para apoyo académico');
  console.log('==================================================');
  console.log(`  🌐 Servidor escuchando en el puerto: ${PORT}`); 
  console.log(`  🤖 IA: ${AI_API_KEY && AI_API_KEY !== 'tu_api_key_aqui' ? 'Configurada ✅' : 'No configurada ⚠️'}`);
  console.log(`  📁 Recursos: ${leerJSON(RESOURCES_FILE).length} disponibles`);
  console.log('==================================================');
  console.log('');
});
