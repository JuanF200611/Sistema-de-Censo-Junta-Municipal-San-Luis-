// ============================================================
// CONFIGURACIÓN FIREBASE (API KEY REAL)
// ============================================================
const firebaseConfig = {
    apiKey: "AIzaSyCbHE8G6_ORPGvVs9C8sCANgcIfNXVmaRQ",
    authDomain: "departamentoasuntoscomunitario.firebaseapp.com",
    databaseURL: "https://departamentoasuntoscomunitario-default-rtdb.firebaseio.com",
    projectId: "departamentoasuntoscomunitario",
    storageBucket: "departamentoasuntoscomunitario.firebasestorage.app",
    messagingSenderId: "381465471430",
    appId: "1:381465471430:web:2a3a7e60b969a5ce1eeac7",
    measurementId: "G-JYHD71MZSK"
};

let firebaseInicializado = false;
try {
    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
        firebaseInicializado = true;
        console.log('✅ Firebase inicializado correctamente');
    } else {
        firebaseInicializado = true;
    }
} catch (error) {
    console.error('❌ Error al inicializar Firebase:', error);
    firebaseInicializado = false;
}

const db = firebaseInicializado ? firebase.database() : null;

// ============================================================
// LIMPIEZA AUTOMÁTICA DE LOCALSTORAGE (NO SE USA RESPALDO LOCAL)
// ============================================================
(function limpiarLocalStorage() {
    try {
        var claves = Object.keys(localStorage).filter(function(k) {
            return k.indexOf('censo_') === 0;
        });
        claves.forEach(function(k) {
            localStorage.removeItem(k);
        });
        if (claves.length > 0) {
            console.log('🧹 LocalStorage limpiado (' + claves.length + ' claves eliminadas)');
        }
    } catch (e) {
        console.warn('No se pudo limpiar localStorage:', e);
    }
})();

// Stubs de compatibilidad (ya no se usa respaldo local)
function guardarEnLocal(clave, datos) { /* deshabilitado */ }
function guardarEnLocalSeguro(clave, datos) { /* deshabilitado */ }
function obtenerDeLocal(clave) { return null; }

// ============================================================
// CONFIGURACIÓN CLOUDINARY
// ============================================================
const CLOUDINARY_CLOUD_NAME = 'foj2whcu';
const CLOUDINARY_UPLOAD_PRESET = 'censo_fotos';

async function subirImagenCloudinary(file) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    
    try {
        const response = await fetch(
            `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
            { method: 'POST', body: formData }
        );
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || 'Error al subir imagen');
        }
        
        const data = await response.json();
        return data.secure_url;
    } catch (error) {
        console.error('Error Cloudinary:', error);
        throw error;
    }
}

// ============================================================
// UTILIDADES DE SEGURIDAD
// ============================================================
function normalizar(str) {
    return (str || '').toString().trim().toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function safeString(val) {
    if (val === null || val === undefined) return '';
    return String(val);
}

function snapshotTieneDatos(snapshot) {
    if (!snapshot) return false;
    if (typeof snapshot.exists === 'function' && !snapshot.exists()) return false;
    const val = snapshot.val();
    return val !== null && val !== undefined && typeof val === 'object' && Object.keys(val).length > 0;
}

function actualizarIndicadorConexion(conectado) {
    let indicador = document.getElementById('indicadorConexion');
    if (!indicador) {
        indicador = document.createElement('div');
        indicador.id = 'indicadorConexion';
        indicador.style.cssText = [
            'position: fixed',
            'bottom: 20px',
            'left: 20px',
            'z-index: 9998',
            'padding: 8px 14px',
            'border-radius: 20px',
            "font-family: 'Poppins', sans-serif",
            'font-size: 0.75rem',
            'font-weight: 600',
            'display: flex',
            'align-items: center',
            'gap: 6px',
            'box-shadow: 0 4px 12px rgba(0,0,0,0.15)',
            'transition: all 0.3s ease',
            'pointer-events: none'
        ].join(';');
        document.body.appendChild(indicador);
    }
    
    if (conectado) {
        indicador.style.background = '#27ae60';
        indicador.style.color = 'white';
        indicador.style.opacity = '1';
        indicador.innerHTML = '<i class="fas fa-wifi"></i> En línea';
        setTimeout(function() {
            if (indicador.style.background === 'rgb(39, 174, 96)') {
                indicador.style.opacity = '0';
            }
        }, 3000);
    } else {
        indicador.style.background = '#e74c3c';
        indicador.style.color = 'white';
        indicador.style.opacity = '1';
        indicador.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Sin conexión';
    }
}

// ============================================================
// VARIABLES GLOBALES
// ============================================================
let currentUser = null;
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'admin123';
let bloquesCache = {};
let callesCache = {};
let encuestadoresCache = {};
let presidentesCache = {};
let censoCache = {};
let votantesCache = {};
let listenersActivos = false;
let selectoresInicializados = false;
let cropper = null;
let mediaStream = null;
let eleccionActiva = false;
let usandoFirebase = firebaseInicializado;
let marcaDeAguaActiva = false;

// ============================================================
// REFERENCIAS EN TIEMPO REAL
// ============================================================
let bloquesListener = null;
let callesListener = null;
let encuestadoresListener = null;
let presidentesListener = null;
let censoListener = null;
let votantesListener = null;
let connectedListener = null;

// ============================================================
// FORMATOS AUTOMÁTICOS
// ============================================================
function formatearCedula(input) {
    const tipoDocumento = document.getElementById('tipoDocumento')?.value;

    // Para pasaporte, permitir letras y números
    if (tipoDocumento === 'pasaporte') {
        let valor = input.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        if (valor.length > 20) valor = valor.substring(0, 20);
        input.value = valor;
        return valor;
    }

    // Para cédula y carnet, solo números con formato
    let valor = input.value.replace(/\D/g, '');
    if (valor.length > 11) valor = valor.substring(0, 11);
    let resultado = '';
    if (valor.length > 0) {
        resultado = valor.substring(0, 3);
        if (valor.length > 3) {
            resultado += '-' + valor.substring(3, 10);
            if (valor.length > 10) {
                resultado += '-' + valor.substring(10, 11);
            }
        }
    }
    input.value = resultado;
    return resultado;
}

function formatearTelefono(input) {
    let valor = input.value.replace(/\D/g, '');
    if (valor.length > 10) valor = valor.substring(0, 10);
    let resultado = '';
    if (valor.length > 0) {
        resultado = '(' + valor.substring(0, 3);
        if (valor.length > 3) {
            resultado += ') ' + valor.substring(3, 6);
            if (valor.length > 6) {
                resultado += '-' + valor.substring(6, 10);
            }
        }
    }
    input.value = resultado;
    return resultado;
}

function limpiarCedula(cedula) {
    return (cedula || '').replace(/\D/g, '');
}

// ============================================================
// SISTEMA DE NOTIFICACIONES
// ============================================================
function showNotification(mensaje, tipo = 'success', duracion = 3000) {
    const notificacionAnterior = document.querySelector('.custom-notification');
    if (notificacionAnterior) notificacionAnterior.remove();
    
    const colors = {
        success: '#27ae60',
        error: '#e74c3c',
        warning: '#f39c12',
        info: '#3498db'
    };
    const iconos = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    
    const notification = document.createElement('div');
    notification.className = 'custom-notification';
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        background: white;
        padding: 16px 24px;
        border-radius: 12px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.2);
        border-left: 5px solid ${colors[tipo] || colors.success};
        display: flex;
        align-items: center;
        gap: 14px;
        min-width: 280px;
        max-width: 450px;
        animation: slideInRight 0.4s ease;
        font-family: 'Poppins', sans-serif;
        font-size: 0.95rem;
    `;
    notification.innerHTML = `
        <i class="fas ${iconos[tipo] || iconos.success}" style="color: ${colors[tipo] || colors.success}; font-size: 1.5rem;"></i>
        <div style="flex:1;"><span style="color: #2c3e50;">${mensaje}</span></div>
        <button onclick="this.parentElement.remove()" style="background: none; border: none; cursor: pointer; color: #999; font-size: 1.2rem;">
            <i class="fas fa-times"></i>
        </button>
    `;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentElement) {
            notification.style.animation = 'slideOutRight 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }
    }, duracion);
}

const styleNotificaciones = document.createElement('style');
styleNotificaciones.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOutRight {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
    @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
    }
    @keyframes fadeOut {
        from { opacity: 1; }
        to { opacity: 0; }
    }
    @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
    }
`;
document.head.appendChild(styleNotificaciones);

// ============================================================
// LOADING OVERLAY
// ============================================================
function showLoading(mensaje = 'Guardando datos...') {
    const overlayAnterior = document.getElementById('loadingOverlay');
    if (overlayAnterior) overlayAnterior.remove();
    
    const overlay = document.createElement('div');
    overlay.className = 'loading-overlay active';
    overlay.id = 'loadingOverlay';
    overlay.style.cssText = `
        position: fixed;
        top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0,0,0,0.5);
        display: flex; justify-content: center; align-items: center;
        z-index: 9999; backdrop-filter: blur(4px);
        animation: fadeIn 0.3s ease;
    `;
    overlay.innerHTML = `
        <div style="background:white;padding:40px 50px;border-radius:12px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.3);">
            <div style="width:60px;height:60px;margin:0 auto 20px;border:5px solid #f5f7fa;border-top:5px solid #B8860B;border-radius:50%;animation:spin 0.8s linear infinite;"></div>
            <h3 style="color:#1a3c5e;margin-bottom:8px;">${mensaje}</h3>
            <p style="color:#6b7a8f;font-size:0.9rem;">Por favor espere...</p>
        </div>
    `;
    document.body.appendChild(overlay);
}

function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
        overlay.style.animation = 'fadeOut 0.3s ease';
        setTimeout(() => { if (overlay.parentElement) overlay.remove(); }, 300);
    }
}

function ejecutarConLoading(callback, mensaje = 'Guardando datos...') {
    showLoading(mensaje);
    setTimeout(() => {
        callback();
        setTimeout(hideLoading, 600);
    }, 400);
}

// ============================================================
// NÚMERO DE SECUENCIA POR SECTOR
// ============================================================
function obtenerUltimoNumeroSecuenciaPorSector(sector) {
    var items = Object.values(censoCache);
    var itemsSector = items.filter(function(item) { return item && item.sector === sector; });
    
    if (itemsSector.length === 0) return 0;
    
    var maxNumero = 0;
    itemsSector.forEach(function(item) {
        if (item.numeroSecuencia && parseInt(item.numeroSecuencia) > maxNumero) {
            maxNumero = parseInt(item.numeroSecuencia);
        }
    });
    
    if (maxNumero === 0) {
        return itemsSector.length;
    }
    return maxNumero;
}

function asignarNumeroSecuencia(sector) {
    var ultimoNumero = obtenerUltimoNumeroSecuenciaPorSector(sector);
    return ultimoNumero + 1;
}

// ============================================================
// CÁMARA
// ============================================================
async function abrirCamara() {
    const videoContainer = document.getElementById('videoContainer');
    const video = document.getElementById('videoCamara');
    
    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
        });
        video.srcObject = mediaStream;
        videoContainer.style.display = 'block';
        await video.play();
    } catch (error) {
        showNotification('❌ No se pudo acceder a la cámara: ' + error.message, 'error');
    }
}

function capturarFoto() {
    const video = document.getElementById('videoCamara');
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    canvas.toBlob(function(blob) {
        const file = new File([blob], 'foto_camara.jpg', { type: 'image/jpeg' });
        const input = document.getElementById('fotoCedula');
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        cerrarCamara();
        previsualizarFoto();
        showNotification('✅ Foto capturada correctamente', 'success');
    }, 'image/jpeg', 0.92);
}

function cerrarCamara() {
    const videoContainer = document.getElementById('videoContainer');
    const video = document.getElementById('videoCamara');
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
    if (video) video.srcObject = null;
    if (videoContainer) videoContainer.style.display = 'none';
}

// ============================================================
// CROPPER
// ============================================================
function previsualizarFoto() {
    const fileInput = document.getElementById('fotoCedula');
    const previewDiv = document.getElementById('previewFoto');
    const previewImg = document.getElementById('previewImg');
    const cropContainer = document.getElementById('cropContainer');
    
    if (fileInput.files && fileInput.files.length > 0) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const imageToCrop = document.getElementById('imageToCrop');
            imageToCrop.src = e.target.result;
            cropContainer.style.display = 'block';
            previewDiv.style.display = 'none';
            
            if (cropper) {
                cropper.destroy();
                cropper = null;
            }
            
            cropper = new Cropper(imageToCrop, {
                aspectRatio: 1,
                viewMode: 1,
                autoCropArea: 0.8,
                minCropBoxWidth: 100,
                minCropBoxHeight: 100,
                movable: true,
                zoomable: true,
                rotatable: true,
                scalable: true
            });
        };
        reader.readAsDataURL(fileInput.files[0]);
    } else {
        previewDiv.style.display = 'none';
        cropContainer.style.display = 'none';
    }
}

function rotarImagen(degrees) {
    if (cropper) {
        cropper.rotate(degrees);
    }
}

function aplicarCrop() {
    if (!cropper) return;
    
    const croppedCanvas = cropper.getCroppedCanvas({
        width: 300,
        height: 300,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high'
    });
    
    if (!croppedCanvas) {
        showNotification('❌ Error al recortar la imagen', 'error');
        return;
    }
    
    croppedCanvas.toBlob(function(blob) {
        const file = new File([blob], 'foto_recortada.jpg', { type: 'image/jpeg' });
        const input = document.getElementById('fotoCedula');
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        
        const previewImg = document.getElementById('previewImg');
        previewImg.src = croppedCanvas.toDataURL('image/jpeg', 0.85);
        document.getElementById('previewFoto').style.display = 'block';
        document.getElementById('cropContainer').style.display = 'none';
        document.getElementById('fotoInfo').textContent = `📷 Foto: ${Math.round(file.size / 1024)} KB (optimizada)`;
        
        if (cropper) {
            cropper.destroy();
            cropper = null;
        }
        showNotification('✅ Foto recortada y optimizada correctamente', 'success');
    }, 'image/jpeg', 0.85);
}

function cancelarCrop() {
    if (cropper) {
        cropper.destroy();
        cropper = null;
    }
    document.getElementById('cropContainer').style.display = 'none';
    document.getElementById('fotoCedula').value = '';
}

function eliminarFotoSeleccionada() {
    const fileInput = document.getElementById('fotoCedula');
    const previewDiv = document.getElementById('previewFoto');
    fileInput.value = '';
    previewDiv.style.display = 'none';
    document.getElementById('cropContainer').style.display = 'none';
    if (cropper) {
        cropper.destroy();
        cropper = null;
    }
}

// ============================================================
// OCR - EXTRACCIÓN DE DATOS DE CÉDULA AL PEGAR FOTO
// ============================================================
let ocrWorker = null;
let ocrInProgress = false;

async function inicializarOCR() {
    if (ocrWorker) return ocrWorker;
    if (typeof Tesseract === 'undefined') {
        console.warn('⚠️ Tesseract.js no está cargado');
        return null;
    }

    try {
        showNotification('🔄 Cargando OCR (primera vez)...', 'info');
        ocrWorker = await Tesseract.createWorker('spa', 1, {
            logger: m => {
                if (m.status === 'recognizing text') {
                    const progress = Math.round(m.progress * 100);
                    showNotification(`🔍 OCR: ${progress}%`, 'info');
                }
            }
        });
        showNotification('✅ OCR listo', 'success');
        return ocrWorker;
    } catch (error) {
        console.error('❌ Error inicializando OCR:', error);
        showNotification('❌ Error cargando OCR', 'error');
        return null;
    }
}

async function extraerTextoDeImagen(imageSrc) {
    const worker = await inicializarOCR();
    if (!worker) return null;

    if (ocrInProgress) {
        showNotification('⚠️ OCR en progreso, espere...', 'warning');
        return null;
    }

    ocrInProgress = true;
    showLoading('🔍 Leyendo texto de la cédula...');

    try {
        const { data: { text } } = await worker.recognize(imageSrc);
        hideLoading();
        ocrInProgress = false;
        console.log('📝 Texto OCR extraído:', text);
        return text;
    } catch (error) {
        hideLoading();
        ocrInProgress = false;
        console.error('❌ Error en OCR:', error);
        showNotification('❌ Error leyendo la imagen', 'error');
        return null;
    }
}

function parsearDatosCedula(texto) {
    if (!texto) return {};

    const resultado = {};
    const lineas = texto.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const textoCompleto = texto.toUpperCase();

    // Buscar cédula (formato: 000-0000000-0 o 0000000000)
    const cedulaRegex = /(\d{3}[-\s]?\d{7}[-\s]?\d{1})/g;
    const cedulaMatch = textoCompleto.match(cedulaRegex);
    if (cedulaMatch) {
        resultado.cedula = cedulaMatch[0].replace(/\s/g, '-');
    }

    // Buscar pasaporte (alfanumérico 6-12 chars)
    const pasaporteRegex = /([A-Z]{1,3}\d{6,9})/g;
    const pasaporteMatch = textoCompleto.match(pasaporteRegex);
    if (pasaporteMatch && !resultado.cedula) {
        resultado.cedula = pasaporteMatch[0];
        resultado.tipoDocumento = 'pasaporte';
    }

    // Buscar nombre - líneas que parecen nombres (mayúsculas, sin números, longitud razonable)
    const nombresPosibles = lineas.filter(l => {
        const upper = l.toUpperCase();
        return upper.length >= 5 &&
               upper.length <= 50 &&
               /^[A-ZÁÉÍÓÚÑ\s]+$/.test(upper) &&
               !upper.includes('CEDULA') &&
               !upper.includes('IDENTIDAD') &&
               !upper.includes('REPUBLICA') &&
               !upper.includes('DOMINICANA') &&
               !upper.includes('APELLIDOS') &&
               !upper.includes('NOMBRES') &&
               !upper.includes('NACIONALIDAD') &&
               !upper.includes('SEXO') &&
               !upper.includes('FECHA') &&
               !upper.includes('LUGAR') &&
               !upper.includes('SANGRE') &&
               !upper.includes('FIRMA') &&
               !upper.includes('DOMINICANO');
    });

    if (nombresPosibles.length > 0) {
        // Tomar la línea más larga que parezca nombre completo
        resultado.nombre = nombresPosibles.reduce((a, b) => a.length > b.length ? a : b);
    }

    // Buscar nacionalidad
    if (textoCompleto.includes('DOMINICANA') || textoCompleto.includes('DOMINICANO')) {
        resultado.nacionalidad = 'dominicana';
    } else if (textoCompleto.includes('HAITIANA') || textoCompleto.includes('HAITIANO')) {
        resultado.nacionalidad = 'haitiana';
    } else if (textoCompleto.includes('VENEZOLANA') || textoCompleto.includes('VENEZOLANO')) {
        resultado.nacionalidad = 'venezolana';
    }

    // Buscar sexo
    if (textoCompleto.includes('MASCULINO') || /\bM\b/.test(textoCompleto)) {
        resultado.sexo = 'Masculino';
    } else if (textoCompleto.includes('FEMENINO') || /\bF\b/.test(textoCompleto)) {
        resultado.sexo = 'Femenino';
    }

    // Buscar fecha de nacimiento (varios formatos)
    const fechaRegex = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/g;
    const fechaMatch = textoCompleto.match(fechaRegex);
    if (fechaMatch) {
        resultado.fechaNacimiento = fechaMatch[0];
    }

    return resultado;
}

async function procesarFotoOCR(imageSrc) {
    const texto = await extraerTextoDeImagen(imageSrc);
    if (!texto) return;

    const datos = parsearDatosCedula(texto);
    console.log('📋 Datos extraídos:', datos);

    if (Object.keys(datos).length === 0) {
        showNotification('⚠️ No se pudieron extraer datos legibles. Intente con mejor iluminación.', 'warning');
        return;
    }

    // Llenar formulario
    let camposLlenados = 0;

    if (datos.cedula) {
        document.getElementById('cedula').value = datos.cedula;
        formatearCedula(document.getElementById('cedula'));
        camposLlenados++;
    }

    if (datos.tipoDocumento) {
        document.getElementById('tipoDocumento').value = datos.tipoDocumento;
        camposLlenados++;
    }

    if (datos.nombre) {
        document.getElementById('nombreCompleto').value = datos.nombre;
        camposLlenados++;
    }

    if (datos.nacionalidad) {
        document.getElementById('nacionalidad').value = datos.nacionalidad;
        camposLlenados++;
    }

    if (datos.sexo) {
        document.getElementById('sexo').value = datos.sexo;
        camposLlenados++;
    }

    if (camposLlenados > 0) {
        showNotification(`✅ OCR completado: ${camposLlenados} campo(s) llenado(s) automáticamente`, 'success');
    } else {
        showNotification('⚠️ Texto detectado pero no se reconocieron campos válidos', 'warning');
    }
}

// Agregar event listener para pegar imagen en el área de foto
function configurarPasteOCR() {
    const fotoSection = document.getElementById('fotoSection');
    const fileInput = document.getElementById('fotoCedula');
    const cropContainer = document.getElementById('cropContainer');
    const imageToCrop = document.getElementById('imageToCrop');

    // Escuchar pegado en toda el área de foto
    const areaFoto = document.querySelector('#fotoSection, #cropContainer');
    if (!areaFoto) return;

    // Escuchar pegado en el document cuando el área de foto está visible
    document.addEventListener('paste', async function(e) {
        // Solo procesar si estamos en el formulario de censo y el área de foto está visible
        const censusForm = document.getElementById('censusForm');
        if (!censusForm || censusForm.style.display === 'none') return;

        const fotoSectionVisible = document.getElementById('fotoSection');
        if (!fotoSectionVisible || fotoSectionVisible.style.display === 'none') return;

        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith('image/')) {
                e.preventDefault();
                const blob = items[i].getAsFile();
                const reader = new FileReader();
                reader.onload = function(event) {
                    const imageSrc = event.target.result;

                    // Poner la imagen en el input de archivo
                    const file = new File([blob], 'pasted_image.jpg', { type: blob.type });
                    const dt = new DataTransfer();
                    dt.items.add(file);
                    fileInput.files = dt.files;

                    // Mostrar en cropper
                    imageToCrop.src = imageSrc;
                    cropContainer.style.display = 'block';
                    document.getElementById('previewFoto').style.display = 'none';

                    if (cropper) {
                        cropper.destroy();
                        cropper = null;
                    }

                    cropper = new Cropper(imageToCrop, {
                        aspectRatio: 1,
                        viewMode: 1,
                        autoCropArea: 0.8,
                        minCropBoxWidth: 100,
                        minCropBoxHeight: 100,
                        movable: true,
                        zoomable: true,
                        rotatable: true,
                        scalable: true
                    });

                    // Hacer OCR automáticamente
                    setTimeout(() => {
                        procesarFotoOCR(imageSrc);
                    }, 500);

                    showNotification('📋 Imagen pegada - Analizando con OCR...', 'info');
                };
                reader.readAsDataURL(blob);
                break;
            }
        }
    });

    // También agregar botón para OCR manual en el cropper
    const cropButtons = document.querySelector('#cropContainer div[style*="flex"]');
    if (cropButtons && !document.getElementById('btnOCR')) {
        const btnOCR = document.createElement('button');
        btnOCR.id = 'btnOCR';
        btnOCR.type = 'button';
        btnOCR.className = 'btn-action';
        btnOCR.style.padding = '8px 12px';
        btnOCR.innerHTML = '<i class="fas fa-eye"></i> Leer con OCR';
        btnOCR.onclick = function() {
            if (imageToCrop.src) {
                procesarFotoOCR(imageToCrop.src);
            }
        };
        cropButtons.appendChild(btnOCR);
    }
}

// ============================================================
// OCR ADMIN - PEGAR FOTO EN GESTIÓN DE FOTOS Y BUSCAR AUTOMÁTICO
// ============================================================
function configurarPasteOCRAdmin() {
    const fileInput = document.getElementById('fotoCedulaAdmin');
    const cropContainer = document.getElementById('cropContainerAdmin');
    const imageToCrop = document.getElementById('imageToCropAdmin');
    const tabFotos = document.getElementById('tabFotos');

    if (!tabFotos || !tabFotos.classList.contains('active')) return;

    // Escuchar pegado en el document cuando la pestaña de fotos está activa
    document.addEventListener('paste', async function pasteHandler(e) {
        // Solo procesar si la pestaña de fotos está activa
        const tabActiva = document.getElementById('tabFotos');
        if (!tabActiva || !tabActiva.classList.contains('active')) {
            document.removeEventListener('paste', pasteHandler);
            return;
        }

        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith('image/')) {
                e.preventDefault();
                const blob = items[i].getAsFile();
                const reader = new FileReader();
                reader.onload = function(event) {
                    const imageSrc = event.target.result;

                    // Poner la imagen en el input de archivo
                    const file = new File([blob], 'pasted_image_admin.jpg', { type: blob.type });
                    const dt = new DataTransfer();
                    dt.items.add(file);
                    fileInput.files = dt.files;

                    // Mostrar en cropper
                    imageToCrop.src = imageSrc;
                    cropContainer.style.display = 'block';
                    document.getElementById('previewFotoAdmin').style.display = 'none';

                    if (cropperAdmin) {
                        cropperAdmin.destroy();
                        cropperAdmin = null;
                    }

                    cropperAdmin = new Cropper(imageToCrop, {
                        aspectRatio: 1,
                        viewMode: 1,
                        autoCropArea: 0.8,
                        minCropBoxWidth: 100,
                        minCropBoxHeight: 100,
                        movable: true,
                        zoomable: true,
                        rotatable: true,
                        scalable: true
                    });

                    // Hacer OCR automáticamente y buscar por cédula
                    setTimeout(() => {
                        procesarFotoOCRAdmin(imageSrc);
                    }, 500);

                    showNotification('📋 Imagen pegada - Analizando con OCR...', 'info');
                };
                reader.readAsDataURL(blob);
                break;
            }
        }
    });

    // También agregar botón para OCR manual en el cropper admin
    setTimeout(() => {
        const cropButtons = document.querySelector('#cropContainerAdmin div[style*="flex"]');
        if (cropButtons && !document.getElementById('btnOCRAdmin')) {
            const btnOCR = document.createElement('button');
            btnOCR.id = 'btnOCRAdmin';
            btnOCR.type = 'button';
            btnOCR.className = 'btn-action';
            btnOCR.style.padding = '8px 12px';
            btnOCR.innerHTML = '<i class="fas fa-eye"></i> Leer cédula con OCR';
            btnOCR.onclick = function() {
                if (imageToCrop.src) {
                    procesarFotoOCRAdmin(imageToCrop.src);
                }
            };
            cropButtons.appendChild(btnOCR);
        }
    }, 100);
}

// Configurar OCR por pegado en la SECCIÓN DE BÚSQUEDA (antes de buscar)
function configurarPasteOCRBuscar() {
    const tabFotos = document.getElementById('tabFotos');
    const pasteSection = document.getElementById('pasteOcrSearchSection');
    const previewImg = document.getElementById('pasteOcrSearchImg');
    const previewDiv = document.getElementById('pasteOcrSearchPreview');

    if (!tabFotos || !tabFotos.classList.contains('active')) return;
    if (!pasteSection) return;

    // Escuchar pegado en el document cuando la pestaña de fotos está activa
    document.addEventListener('paste', async function pasteHandlerBuscar(e) {
        // Solo procesar si la pestaña de fotos está activa
        const tabActiva = document.getElementById('tabFotos');
        if (!tabActiva || !tabActiva.classList.contains('active')) {
            document.removeEventListener('paste', pasteHandlerBuscar);
            return;
        }

        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith('image/')) {
                e.preventDefault();
                const blob = items[i].getAsFile();
                const reader = new FileReader();
                reader.onload = function(event) {
                    const imageSrc = event.target.result;

                    // Mostrar preview en la sección de búsqueda
                    previewImg.src = imageSrc;
                    previewDiv.style.display = 'block';

                    // Hacer OCR automáticamente y buscar por cédula
                    setTimeout(() => {
                        procesarFotoOCRBuscar(imageSrc);
                    }, 500);

                    showNotification('📋 Imagen pegada - Analizando con OCR para buscar...', 'info');
                };
                reader.readAsDataURL(blob);
                break;
            }
        }
    });
}

// Procesar foto con OCR en la BÚSQUEDA: extrae cédula y busca automáticamente
async function procesarFotoOCRBuscar(imageSrc) {
    const texto = await extraerTextoDeImagen(imageSrc);
    if (!texto) return;

    const datos = parsearDatosCedula(texto);
    console.log('📋 Datos OCR Búsqueda extraídos:', datos);

    if (!datos.cedula) {
        showNotification('⚠️ No se detectó número de cédula en la imagen', 'warning');
        document.getElementById('pasteOcrSearchPreview').style.display = 'none';
        return;
    }

    // Buscar automáticamente en censoCache
    showNotification('🔍 Buscando cédula: ' + datos.cedula + '...', 'info');

    var encontrado = null;
    var encontradoKey = null;

    Object.keys(censoCache).forEach(function(key) {
        var d = censoCache[key];
        if (!d) return;

        var cedulaLimpia = limpiarCedula(d.cedula);
        var busquedaLimpia = limpiarCedula(datos.cedula);
        if (cedulaLimpia === busquedaLimpia) {
            encontrado = d;
            encontradoKey = key;
        }
    });

    if (encontrado) {
        ciudadanoParaFoto = { key: encontradoKey, data: encontrado };
        mostrarInfoCiudadanoFoto(encontrado);
        document.getElementById('resultadoBusquedaFoto').style.display = 'block';
        document.getElementById('manualCedulaSection').style.display = 'none';
        showNotification('✅ Ciudadano encontrado automáticamente: ' + encontrado.nombre, 'success');

        if (encontrado.fotoUrl) {
            document.getElementById('previewImgAdmin').src = encontrado.fotoUrl;
            document.getElementById('previewFotoAdmin').style.display = 'block';
            document.getElementById('fotoInfoAdmin').textContent = '📷 Foto actual del registro';
        } else {
            document.getElementById('previewFotoAdmin').style.display = 'none';
            document.getElementById('fotoInfoAdmin').textContent = '';
        }
        document.getElementById('pasteOcrSearchPreview').style.display = 'none';
        // Limpiar inputs de búsqueda
        document.getElementById('buscarCedulaFoto').value = '';
        document.getElementById('buscarNombreFoto').value = '';
        cargarListaFotosAsignadas();
    } else {
        // No se encontró - mostrar sección de ingreso manual con la cédula detectada
        document.getElementById('manualCedulaFoto').value = datos.cedula;
        document.getElementById('manualCedulaSection').style.display = 'block';
        document.getElementById('pasteOcrSearchPreview').style.display = 'none';
        showNotification('❌ No se encontró ciudadano con cédula: ' + datos.cedula + '. Ingrésela manualmente.', 'warning');
    }
}

// Procesar foto con OCR en admin: extrae cédula y busca automáticamente
async function procesarFotoOCRAdmin(imageSrc) {
    const texto = await extraerTextoDeImagen(imageSrc);
    if (!texto) return;

    const datos = parsearDatosCedula(texto);
    console.log('📋 Datos OCR Admin extraídos:', datos);

    if (!datos.cedula) {
        showNotification('⚠️ No se detectó número de cédula en la imagen', 'warning');
        return;
    }

    // Buscar automáticamente en censoCache
    showNotification('🔍 Buscando cédula: ' + datos.cedula + '...', 'info');

    var encontrado = null;
    var encontradoKey = null;

    Object.keys(censoCache).forEach(function(key) {
        var d = censoCache[key];
        if (!d) return;

        var cedulaLimpia = limpiarCedula(d.cedula);
        var busquedaLimpia = limpiarCedula(datos.cedula);
        if (cedulaLimpia === busquedaLimpia) {
            encontrado = d;
            encontradoKey = key;
        }
    });

    if (encontrado) {
        ciudadanoParaFoto = { key: encontradoKey, data: encontrado };
        mostrarInfoCiudadanoFoto(encontrado);
        document.getElementById('resultadoBusquedaFoto').style.display = 'block';
        showNotification('✅ Ciudadano encontrado automáticamente: ' + encontrado.nombre, 'success');

        if (encontrado.fotoUrl) {
            document.getElementById('previewImgAdmin').src = encontrado.fotoUrl;
            document.getElementById('previewFotoAdmin').style.display = 'block';
            document.getElementById('fotoInfoAdmin').textContent = '📷 Foto actual del registro';
        } else {
            document.getElementById('previewFotoAdmin').style.display = 'none';
            document.getElementById('fotoInfoAdmin').textContent = '';
        }
        // Ocultar sección de ingreso manual si estaba visible
        document.getElementById('manualCedulaSection').style.display = 'none';
        cargarListaFotosAsignadas();
    } else {
        // No se encontró - mostrar sección de ingreso manual
        document.getElementById('manualCedulaFoto').value = datos.cedula;
        document.getElementById('manualCedulaSection').style.display = 'block';
        showNotification('❌ No se encontró ciudadano con cédula: ' + datos.cedula + '. Ingrésela manualmente.', 'warning');
    }
}

// Buscar ciudadano manualmente por cédula (cuando OCR no encuentra)
function buscarManualCedulaFoto() {
    var cedula = document.getElementById('manualCedulaFoto')?.value?.trim() || '';

    if (!cedula) {
        showNotification('⚠️ Ingrese un número de cédula', 'warning');
        return;
    }

    var cedulaLimpia = limpiarCedula(cedula);
    var encontrado = null;
    var encontradoKey = null;

    Object.keys(censoCache).forEach(function(key) {
        var d = censoCache[key];
        if (!d) return;
        var dCedulaLimpia = limpiarCedula(d.cedula);
        if (dCedulaLimpia === cedulaLimpia) {
            encontrado = d;
            encontradoKey = key;
        }
    });

    if (!encontrado) {
        showNotification('❌ No se encontró ningún ciudadano con cédula: ' + cedula, 'error');
        return;
    }

    ciudadanoParaFoto = { key: encontradoKey, data: encontrado };
    mostrarInfoCiudadanoFoto(encontrado);
    document.getElementById('resultadoBusquedaFoto').style.display = 'block';
    document.getElementById('manualCedulaSection').style.display = 'none';

    if (encontrado.fotoUrl) {
        document.getElementById('previewImgAdmin').src = encontrado.fotoUrl;
        document.getElementById('previewFotoAdmin').style.display = 'block';
        document.getElementById('fotoInfoAdmin').textContent = '📷 Foto actual del registro';
    } else {
        document.getElementById('previewFotoAdmin').style.display = 'none';
        document.getElementById('fotoInfoAdmin').textContent = '';
    }

    showNotification('✅ Ciudadano encontrado: ' + encontrado.nombre, 'success');
    cargarListaFotosAsignadas();
}

// Cancelar ingreso manual de cédula
function cancelarManualCedula() {
    document.getElementById('manualCedulaSection').style.display = 'none';
    document.getElementById('manualCedulaFoto').value = '';
    showNotification('Ingreso manual cancelado', 'info');
}

// ============================================================
// LOGIN
// ============================================================
document.getElementById('loginForm').addEventListener('submit', function(e) {
    e.preventDefault();
    const user = document.getElementById('loginUser').value.trim();
    const pass = document.getElementById('loginPass').value.trim();
    
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
        currentUser = { username: user, name: 'Administrador', role: 'admin' };
        document.getElementById('userNameDisplay').textContent = 'Administrador';
        document.getElementById('sectorDisplay').textContent = '';
        document.getElementById('reportSectorInfo').textContent = '';
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';
        document.getElementById('loginError').textContent = '';
        mostrarMenuAdmin(true);
        mostrarFiltrosAdmin(true);
        if (usandoFirebase) {
            iniciarEscuchaTiempoReal();
        } else {
            showNotification('⚠️ Sin conexión a Firebase', 'warning');
        }
        cargarDatosIniciales();
        showNotification('✅ Bienvenido Administrador', 'success');
    } else {
        verificarEncuestador(user, pass);
    }
});

function verificarEncuestador(user, pass) {
    if (!usandoFirebase || !db) {
        document.getElementById('loginError').textContent = 'Sin conexión a Firebase. No se puede verificar.';
        showNotification('❌ Sin conexión', 'error');
        return;
    }

    showLoading('Verificando credenciales...');

    db.ref('encuestadores').once('value')
        .then(function(snapshot) {
            hideLoading();
            const data = snapshot.val();
            let encontrado = false;

            if (data) {
                Object.keys(data).forEach(function(key) {
                    const encuestador = data[key];
                    if (encuestador && encuestador.usuario === user && encuestador.contraseña === pass) {
                        encontrado = true;
                        encuestadoresCache[key] = encuestador;

                        // Verificar si está bloqueado
                        if (encuestador.bloqueado === true) {
                            mostrarModalBloqueado(encuestador.motivoBloqueo || 'Sin motivo especificado');
                        } else {
                            loginEncuestador(encuestador, key);
                        }
                    }
                });
            }

            if (!encontrado) {
                document.getElementById('loginError').textContent = 'Usuario o contraseña incorrectos';
                showNotification('❌ Usuario o contraseña incorrectos', 'error');
            }
        })
        .catch(function(error) {
            hideLoading();
            document.getElementById('loginError').textContent = 'Error al verificar: ' + error.message;
            showNotification('❌ Error al verificar credenciales', 'error');
        });
}

// ============================================================
// MODAL USUARIO BLOQUEADO
// ============================================================
function mostrarModalBloqueado(motivo) {
    document.getElementById('motivoBloqueo').textContent = motivo;
    document.getElementById('modalBloqueado').style.display = 'flex';
}

function cerrarModalBloqueado() {
    document.getElementById('modalBloqueado').style.display = 'none';
    // Limpiar campos de login
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    document.getElementById('loginError').textContent = '';
}

function loginEncuestador(encuestador, key) {
    currentUser = {
        username: encuestador.usuario,
        name: encuestador.nombre,
        role: 'encuestador',
        id: key,
        sector: encuestador.sector || null
    };
    document.getElementById('userNameDisplay').textContent = encuestador.nombre;
    if (currentUser.sector) {
        document.getElementById('sectorDisplay').textContent = '📍 Sector asignado: ' + currentUser.sector;
        document.getElementById('reportSectorInfo').textContent = '📍 Reportes filtrados por sector: ' + currentUser.sector;
    }
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    document.getElementById('loginError').textContent = '';
    mostrarMenuAdmin(false);
    mostrarFiltrosAdmin(false);
    mostrarMenuVotacion(false);
    if (usandoFirebase) {
        iniciarEscuchaTiempoReal();
    }
    cargarDatosIniciales();
    document.getElementById('censoEncuestador').value = encuestador.nombre;
    document.getElementById('censoEncuestador').disabled = true;
    showNotification('✅ Bienvenido ' + encuestador.nombre, 'success');
}

function mostrarMenuAdmin(esAdmin) {
    document.getElementById('menuAdmin').style.display = esAdmin ? 'block' : 'none';
    document.getElementById('menuReportes').style.display = esAdmin ? 'block' : 'none';
    document.getElementById('menuVotacion').style.display = esAdmin ? 'block' : 'none';
    document.getElementById('btnAdmin').style.display = esAdmin ? 'inline-flex' : 'none';
    document.getElementById('btnReportes').style.display = esAdmin ? 'inline-flex' : 'none';
    document.getElementById('btnVotacion').style.display = esAdmin ? 'inline-flex' : 'none';
}

function mostrarMenuVotacion(visible) {
    document.getElementById('menuVotacion').style.display = visible ? 'block' : 'none';
    document.getElementById('btnVotacion').style.display = visible ? 'inline-flex' : 'none';
}

function mostrarFiltrosAdmin(esAdmin) {
    const reportFiltros = document.getElementById('reportFiltrosAdmin');
    if (reportFiltros) reportFiltros.style.display = esAdmin ? 'block' : 'none';
}

function logout() {
    if (confirm('¿Está seguro que desea salir?')) {
        if (connectedListener) { connectedListener.off(); connectedListener = null; }
        if (bloquesListener) { bloquesListener.off(); bloquesListener = null; }
        if (callesListener) { callesListener.off(); callesListener = null; }
        if (encuestadoresListener) { encuestadoresListener.off(); encuestadoresListener = null; }
        if (presidentesListener) { presidentesListener.off(); presidentesListener = null; }
        if (censoListener) { censoListener.off(); censoListener = null; }
        if (votantesListener) { votantesListener.off(); votantesListener = null; }
        
        listenersActivos = false;
        selectoresInicializados = false;
        currentUser = null;
        cerrarCamara();
        
        bloquesCache = {};
        callesCache = {};
        encuestadoresCache = {};
        presidentesCache = {};
        censoCache = {};
        votantesCache = {};
        
        const indicador = document.getElementById('indicadorConexion');
        if (indicador) indicador.remove();
        
        document.getElementById('loginScreen').style.display = 'flex';
        document.getElementById('mainApp').style.display = 'none';
        document.getElementById('loginUser').value = '';
        document.getElementById('loginPass').value = '';
        document.getElementById('loginError').textContent = '';
        showNotification('👋 Sesión cerrada correctamente', 'info');
    }
}

// ============================================================
// NAVEGACIÓN
// ============================================================
function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    const seccion = document.getElementById(sectionId);
    if (seccion) seccion.classList.add('active');

    document.querySelectorAll('.nav-menu a').forEach(a => a.classList.remove('active'));
    const link = document.querySelector('.nav-menu a[onclick*="' + sectionId + '"]');
    if (link) link.classList.add('active');

    if (sectionId === 'reports') {
        cargarDatosReporte();
    }
    if (sectionId === 'adminPanel' && currentUser && currentUser.role === 'admin') {
        cargarTodasEncuestas();
        cargarPresidentesUI();
        cargarVotantesAdmin();
    }
    if (sectionId === 'misEncuestas') {
        cargarMisEncuestas();
    }
    if (sectionId === 'votacion') {
        cargarVotantesHoy();
        cargarBloquesVotacion();
    }
    if (sectionId === 'censusForm') {
        // Mostrar/ocultar sección de foto según rol al entrar al formulario
        mostrarSeccionFotoSegunRol();
        // Resetear placeholder de cédula
        document.getElementById('cedula').placeholder = 'Ej: 001-0000000-0 (Cédula) / ABC123456 (Pasaporte)';
        // Configurar OCR para pegado de imagen
        setTimeout(configurarPasteOCR, 100);
    }

    document.getElementById('navMenu').classList.remove('open');
}

document.getElementById('navToggle').addEventListener('click', function() {
    document.getElementById('navMenu').classList.toggle('open');
});

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function() {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        this.classList.add('active');
        document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
        const tab = document.getElementById(this.dataset.tab);
        if (tab) tab.classList.add('active');

        if (this.dataset.tab === 'tabCalles') cargarCallesUI();
        if (this.dataset.tab === 'tabUsuarios') {
            cargarEncuestadoresUI();
            actualizarCredSectorBloqueoDropdown(); // Poblar dropdown de bloqueo por sector
        }
        if (this.dataset.tab === 'tabCredenciales') cargarCredencialesUI();
        if (this.dataset.tab === 'tabPresidentes') cargarPresidentesUI();
        if (this.dataset.tab === 'tabEncuestas') cargarTodasEncuestas();
        if (this.dataset.tab === 'tabVotantes') cargarVotantesAdmin();
        if (this.dataset.tab === 'tabFotos') {
            cargarListaFotosAsignadas();
            setTimeout(configurarPasteOCRAdmin, 100);
            setTimeout(configurarPasteOCRBuscar, 100);
        }
    });
});

// ============================================================
// ESCUCHA EN TIEMPO REAL (FIREBASE)
// ============================================================
function iniciarEscuchaTiempoReal() {
    if (!usandoFirebase || !db) {
        console.warn('⚠️ Firebase no disponible');
        return;
    }
    
    if (censoListener && bloquesListener) {
        console.log('ℹ️ Listeners ya activos');
        return;
    }
    
    console.log('🔌 Iniciando listeners de Firebase...');
    listenersActivos = true;
    
    connectedListener = db.ref('.info/connected');
    connectedListener.on('value', function(snap) {
        const conectado = snap.val() === true;
        usandoFirebase = conectado;
        actualizarIndicadorConexion(conectado);
        
        if (!conectado) {
            console.warn('🔴 Desconectado de Firebase');
            showNotification('⚠️ Sin conexión a Firebase.', 'warning', 4000);
        } else {
            console.log('🟢 Conectado a Firebase');
            setTimeout(function() {
                sincronizarTodoDesdeFirebase();
            }, 800);
        }
    });
    
    // BLOQUES
    bloquesListener = db.ref('bloques');
    bloquesListener.on('value', function(snapshot) {
        try {
            const nuevos = {};
            snapshot.forEach(function(child) {
                const data = child.val();
                const key = child.key;
                if (!data || !data.bloque) return;
                if (!nuevos[data.bloque]) nuevos[data.bloque] = [];
                nuevos[data.bloque].push({ sector: data.sector, key: key });
            });
            
            Object.keys(nuevos).forEach(function(bloque) {
                nuevos[bloque].sort(function(a, b) {
                    return safeString(a && a.sector).localeCompare(safeString(b && b.sector));
                });
            });
            
            bloquesCache = nuevos;
            actualizarUI('bloques');
            actualizarSelectoresCenso();
            cargarBloquesParaCalle();
            cargarBloquesParaPresidente();
            cargarBloquesVotacion();
            cargarSelectoresReporte();
            cargarSectoresEnAsignacion();
        } catch (e) {
            console.error('Error procesando bloques:', e);
        }
    }, function(error) {
        console.error('❌ Error en listener de bloques:', error);
    });
    
    // CALLES
    callesListener = db.ref('calles');
    callesListener.on('value', function(snapshot) {
        try {
            const nuevos = {};
            snapshot.forEach(function(child) {
                const data = child.val();
                const key = child.key;
                if (!data || !data.bloque || !data.sector || !data.nombre) return;
                const id = data.bloque + '_' + data.sector + '_' + data.nombre;
                nuevos[id] = Object.assign({}, data, { key: key });
            });
            
            callesCache = nuevos;
            actualizarUI('calles');
            actualizarSelectoresCenso();
        } catch (e) {
            console.error('Error procesando calles:', e);
        }
    }, function(error) {
        console.error('❌ Error en listener de calles:', error);
    });
    
    // ENCUESTADORES
    encuestadoresListener = db.ref('encuestadores');
    encuestadoresListener.on('value', function(snapshot) {
        try {
            const nuevos = {};
            snapshot.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            
            encuestadoresCache = nuevos;
            actualizarUI('encuestadores');
            cargarSelectorEncuestadores();
            cargarSectoresEnAsignacion();
        } catch (e) {
            console.error('Error procesando encuestadores:', e);
        }
    }, function(error) {
        console.error('❌ Error en listener de encuestadores:', error);
    });
    
    // PRESIDENTES
    presidentesListener = db.ref('presidentes');
    presidentesListener.on('value', function(snapshot) {
        try {
            const nuevos = {};
            snapshot.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            
            presidentesCache = nuevos;
            actualizarUI('presidentes');
            cargarPresidentesUI();
        } catch (e) {
            console.error('Error procesando presidentes:', e);
        }
    }, function(error) {
        console.error('❌ Error en listener de presidentes:', error);
    });
    
    // CENSO
    censoListener = db.ref('censo');
    censoListener.on('value', function(snapshot) {
        try {
            const nuevos = {};
            snapshot.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            
            const cantidadAnterior = Object.keys(censoCache).length;
            const cantidadNueva = Object.keys(nuevos).length;
            
            censoCache = nuevos;
            actualizarUI('censo');
            
            console.log('📊 Censo actualizado: ' + cantidadNueva + ' registros (antes: ' + cantidadAnterior + ')');
            
            const seccionActiva = document.querySelector('.section.active');
            if (seccionActiva) {
                const id = seccionActiva.id;
                if (id === 'misEncuestas') cargarMisEncuestas();
                else if (id === 'reports') cargarDatosReporte();
                else if (id === 'adminPanel') {
                    const tabActivo = document.querySelector('.tab-content.active');
                    if (tabActivo && tabActivo.id === 'tabEncuestas') cargarTodasEncuestas();
                } else if (id === 'censusForm') {
                    cargarUltimasEncuestas();
                }
            }
        } catch (e) {
            console.error('Error procesando censo:', e);
        }
    }, function(error) {
        console.error('❌ Error en listener de censo:', error);
        showNotification('⚠️ Error al leer el censo: ' + error.message, 'error', 5000);
    });
    
    // VOTANTES
    votantesListener = db.ref('votantes');
    votantesListener.on('value', function(snapshot) {
        try {
            const nuevos = {};
            snapshot.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            
            votantesCache = nuevos;
            actualizarUI('votantes');
            
            const seccionActiva = document.querySelector('.section.active');
            if (seccionActiva) {
                const id = seccionActiva.id;
                if (id === 'votacion') cargarVotantesHoy();
                else if (id === 'adminPanel') {
                    const tabActivo = document.querySelector('.tab-content.active');
                    if (tabActivo && tabActivo.id === 'tabVotantes') cargarVotantesAdmin();
                }
            }
            actualizarEstadisticas();
        } catch (e) {
            console.error('Error procesando votantes:', e);
        }
    }, function(error) {
        console.error('❌ Error en listener de votantes:', error);
    });
    
    setTimeout(function() {
        sincronizarTodoDesdeFirebase();
    }, 2000);
    
    console.log('✅ Listeners de Firebase iniciados');
}

// ============================================================
// SINCRONIZACIÓN FORZADA
// ============================================================
async function sincronizarTodoDesdeFirebase() {
    if (!db) return;
    
    try {
        console.log('🔄 Sincronizando datos desde Firebase...');
        
        const resultados = await Promise.all([
            db.ref('censo').once('value'),
            db.ref('bloques').once('value'),
            db.ref('calles').once('value'),
            db.ref('encuestadores').once('value'),
            db.ref('presidentes').once('value'),
            db.ref('votantes').once('value')
        ]);
        
        const snapCenso = resultados[0];
        const snapBloques = resultados[1];
        const snapCalles = resultados[2];
        const snapEnc = resultados[3];
        const snapPres = resultados[4];
        const snapVot = resultados[5];
        
        if (snapshotTieneDatos(snapCenso)) {
            const nuevos = {};
            snapCenso.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            censoCache = nuevos;
            console.log('✅ Censo sincronizado: ' + Object.keys(censoCache).length + ' registros');
        } else {
            console.warn('⚠️ Censo vacío en Firebase');
            censoCache = {};
        }
        
        if (snapshotTieneDatos(snapBloques)) {
            const nuevos = {};
            snapBloques.forEach(function(child) {
                const data = child.val();
                if (!data || !data.bloque) return;
                if (!nuevos[data.bloque]) nuevos[data.bloque] = [];
                nuevos[data.bloque].push({ sector: data.sector, key: child.key });
            });
            Object.keys(nuevos).forEach(function(b) {
                nuevos[b].sort(function(a, c) {
                    return safeString(a && a.sector).localeCompare(safeString(c && c.sector));
                });
            });
            bloquesCache = nuevos;
        } else {
            bloquesCache = {};
        }
        
        if (snapshotTieneDatos(snapCalles)) {
            const nuevos = {};
            snapCalles.forEach(function(child) {
                const data = child.val();
                if (!data || !data.bloque || !data.sector || !data.nombre) return;
                const id = data.bloque + '_' + data.sector + '_' + data.nombre;
                nuevos[id] = Object.assign({}, data, { key: child.key });
            });
            callesCache = nuevos;
        } else {
            callesCache = {};
        }
        
        if (snapshotTieneDatos(snapEnc)) {
            const nuevos = {};
            snapEnc.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            encuestadoresCache = nuevos;
        } else {
            encuestadoresCache = {};
        }
        
        if (snapshotTieneDatos(snapPres)) {
            const nuevos = {};
            snapPres.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            presidentesCache = nuevos;
        } else {
            presidentesCache = {};
        }
        
        if (snapshotTieneDatos(snapVot)) {
            const nuevos = {};
            snapVot.forEach(function(child) {
                const data = child.val();
                if (data) nuevos[child.key] = data;
            });
            votantesCache = nuevos;
        } else {
            votantesCache = {};
        }
        
        actualizarUI('todos');
        console.log('✅ Sincronización completa terminada');
        
    } catch (error) {
        console.error('❌ Error en sincronización:', error);
    }
}

// ============================================================
// ACTUALIZAR UI
// ============================================================
function actualizarUI(tipo) {
    try {
        if (tipo === 'bloques' || tipo === 'todos') {
            cargarBloquesUI();
            cargarSectoresUI();
        }
        if (tipo === 'calles' || tipo === 'todos') {
            cargarCallesUI();
        }
        if (tipo === 'encuestadores' || tipo === 'todos') {
            cargarEncuestadoresUI();
            cargarSelectorEncuestadores();
        }
        if (tipo === 'presidentes' || tipo === 'todos') {
            cargarPresidentesUI();
        }
        if (tipo === 'censo' || tipo === 'todos') {
            actualizarEstadisticas();
            cargarUltimasEncuestas();
        }
        if (tipo === 'votantes' || tipo === 'todos') {
            actualizarEstadisticas();
        }
    } catch (e) {
        console.error('Error en actualizarUI(' + tipo + '):', e);
    }
}

// ============================================================
// CARGAR DATOS INICIALES
// ============================================================
function cargarDatosIniciales() {
    try {
        actualizarUI('todos');
        cargarSelectoresCenso();

        // Mostrar/ocultar sección de foto según rol
        mostrarSeccionFotoSegunRol();

        if (currentUser && currentUser.name && currentUser.role === 'encuestador') {
            const el = document.getElementById('censoEncuestador');
            if (el) {
                el.value = currentUser.name;
                el.disabled = true;
            }
        } else if (currentUser && currentUser.name) {
            const el = document.getElementById('censoEncuestador');
            if (el) el.value = currentUser.name;
        }

        const fotoInput = document.getElementById('fotoCedula');
        if (fotoInput && !fotoInput.dataset.listenerAttached) {
            fotoInput.addEventListener('change', previsualizarFoto);
            fotoInput.dataset.listenerAttached = '1';
        }

        // Admin photo management inputs
        const fotoInputAdmin = document.getElementById('fotoCedulaAdmin');
        if (fotoInputAdmin && !fotoInputAdmin.dataset.listenerAttached) {
            fotoInputAdmin.addEventListener('change', previsualizarFotoAdmin);
            fotoInputAdmin.dataset.listenerAttached = '1';
        }
        
        var inputCedula = document.getElementById('cedula');
        var inputTelefono = document.getElementById('telefono');
        
        if (inputCedula && !inputCedula.dataset.listenerAttached) {
            inputCedula.addEventListener('input', function() { formatearCedula(this); });
            inputCedula.addEventListener('paste', function() { setTimeout(function() { formatearCedula(inputCedula); }, 10); });
            inputCedula.dataset.listenerAttached = '1';
        }
        
        if (inputTelefono && !inputTelefono.dataset.listenerAttached) {
            inputTelefono.addEventListener('input', function() { formatearTelefono(this); });
            inputTelefono.addEventListener('paste', function() { setTimeout(function() { formatearTelefono(inputTelefono); }, 10); });
            inputTelefono.dataset.listenerAttached = '1';
        }
        
        var tipoDocumento = document.getElementById('tipoDocumento');
        if (tipoDocumento && !tipoDocumento.dataset.listenerAttached) {
            tipoDocumento.addEventListener('change', function() {
                var nacionalidadSelect = document.getElementById('nacionalidad');
                var cedulaInput = document.getElementById('cedula');

                if (this.value === 'cedula') {
                    nacionalidadSelect.value = 'dominicana';
                    nacionalidadSelect.disabled = true;
                    cedulaInput.placeholder = 'Ej: 001-0000000-0';
                    showNotification('✅ Nacionalidad: Dominicana', 'info', 2000);
                } else if (this.value === 'pasaporte') {
                    nacionalidadSelect.disabled = false;
                    nacionalidadSelect.value = '';
                    cedulaInput.placeholder = 'Ej: ABC123456 (letras y números)';
                    showNotification('✅ Pasaporte: Permite letras y números', 'info', 2000);
                } else {
                    nacionalidadSelect.disabled = false;
                    nacionalidadSelect.value = '';
                    cedulaInput.placeholder = 'Ej: 001-0000000-0';
                }

                // Re-formatear la cédula actual según el nuevo tipo
                formatearCedula(cedulaInput);
            });
            tipoDocumento.dataset.listenerAttached = '1';
        }
        
        setTimeout(function() {
            cargarBloquesParaCalle();
            cargarBloquesParaPresidente();
            cargarBloquesVotacion();
            cargarSelectoresReporte();
            cargarSectoresEnAsignacion();
            cargarVotantesHoy();
        }, 500);
    } catch (e) {
        console.error('Error en cargarDatosIniciales:', e);
    }
}

// ============================================================
// MOSTRAR/OCULTAR SECCIÓN DE FOTO SEGÚN ROL
// ============================================================
function mostrarSeccionFotoSegunRol() {
    const fotoSection = document.getElementById('fotoSection');
    if (fotoSection) {
        if (currentUser && currentUser.role === 'admin') {
            fotoSection.style.display = 'block';
        } else {
            fotoSection.style.display = 'none';
        }
    }
}

// ============================================================
// SECTORES EN ASIGNACIÓN
// ============================================================
function cargarSectoresEnAsignacion() {
    var select = document.getElementById('encuestadorSectorAsignado');
    if (!select) return;
    select.innerHTML = '<option value="">Seleccionar Sector</option>';
    Object.keys(bloquesCache).forEach(function(bloque) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) return;
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = bloque + ' - ' + safeString(s.sector);
            select.appendChild(opt);
        });
    });
}

// ============================================================
// SELECTORES DINÁMICOS DEL CENSO
// ============================================================
function cargarSelectoresCenso() {
    var selectBloque = document.getElementById('censoBloque');
    var selectSector = document.getElementById('censoSector');
    var selectCalle = document.getElementById('censoCalle');
    
    if (!selectBloque || !selectSector || !selectCalle) return;
    
    selectBloque.innerHTML = '<option value="">Seleccionar Bloque</option>';
    selectSector.innerHTML = '<option value="">Seleccionar Sector</option>';
    selectCalle.innerHTML = '<option value="">Seleccionar Calle</option>';
    
    var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
    var bloques = Object.keys(bloquesCache).sort(function(a, b) {
        var ia = ordenRomanos.indexOf(a);
        var ib = ordenRomanos.indexOf(b);
        if (ia === -1) ia = 999;
        if (ib === -1) ib = 999;
        return ia - ib;
    });
    
    if (currentUser && currentUser.role !== 'admin' && currentUser.sector) {
        bloques = bloques.filter(function(bloque) {
            var sectores = bloquesCache[bloque] || [];
            return sectores.some(function(s) { return s && s.sector === currentUser.sector; });
        });
    }
    
    bloques.forEach(function(bloque) {
        var opt = document.createElement('option');
        opt.value = bloque;
        opt.textContent = 'Bloque ' + bloque;
        selectBloque.appendChild(opt);
    });
    
    var nuevoSelectBloque = selectBloque.cloneNode(true);
    selectBloque.parentNode.replaceChild(nuevoSelectBloque, selectBloque);
    var nuevoSelectSector = selectSector.cloneNode(true);
    selectSector.parentNode.replaceChild(nuevoSelectSector, selectSector);
    var nuevoSelectCalle = selectCalle.cloneNode(true);
    selectCalle.parentNode.replaceChild(nuevoSelectCalle, selectCalle);
    
    document.getElementById('censoBloque').addEventListener('change', function() {
        cargarSectoresPorBloque(this.value);
    });
    document.getElementById('censoSector').addEventListener('change', function() {
        var bloque = document.getElementById('censoBloque').value;
        cargarCallesPorBloqueYSector(bloque, this.value);
    });
    
    if (currentUser && currentUser.name && currentUser.role === 'encuestador') {
        const el = document.getElementById('censoEncuestador');
        if (el) {
            el.value = currentUser.name;
            el.disabled = true;
        }
    } else if (currentUser && currentUser.name) {
        const el = document.getElementById('censoEncuestador');
        if (el) el.value = currentUser.name;
    }
    
    cargarSelectorEncuestadores();
    selectoresInicializados = true;
}

function cargarSectoresPorBloque(bloque) {
    var selectSector = document.getElementById('censoSector');
    var selectCalle = document.getElementById('censoCalle');
    if (!selectSector || !selectCalle) return;
    selectSector.innerHTML = '<option value="">Seleccionar Sector</option>';
    selectCalle.innerHTML = '<option value="">Seleccionar Calle</option>';
    
    if (bloque && bloquesCache[bloque]) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) sectores = [];
        if (currentUser && currentUser.role !== 'admin' && currentUser.sector) {
            sectores = sectores.filter(function(s) { return s && s.sector === currentUser.sector; });
        }
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = safeString(s.sector);
            selectSector.appendChild(opt);
        });
    }
}

function cargarCallesPorBloqueYSector(bloque, sector) {
    var selectCalle = document.getElementById('censoCalle');
    if (!selectCalle) return;
    selectCalle.innerHTML = '<option value="">Seleccionar Calle</option>';
    
    if (bloque && sector) {
        var calles = Object.values(callesCache).filter(function(c) {
            return c && c.bloque === bloque && c.sector === sector;
        });
        calles.sort(function(a, b) {
            return safeString(a && a.nombre).localeCompare(safeString(b && b.nombre));
        });
        calles.forEach(function(c) {
            if (!c) return;
            var opt = document.createElement('option');
            opt.value = safeString(c.nombre);
            opt.textContent = safeString(c.nombre);
            selectCalle.appendChild(opt);
        });
    }
}

function actualizarSelectoresCenso() {
    if (!selectoresInicializados) {
        cargarSelectoresCenso();
        return;
    }
    
    try {
        var selectBloque = document.getElementById('censoBloque');
        if (!selectBloque) return;
        var currentBloque = selectBloque.value;
        var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
        var bloques = Object.keys(bloquesCache).sort(function(a, b) {
            var ia = ordenRomanos.indexOf(a);
            var ib = ordenRomanos.indexOf(b);
            if (ia === -1) ia = 999;
            if (ib === -1) ib = 999;
            return ia - ib;
        });
        
        if (currentUser && currentUser.role !== 'admin' && currentUser.sector) {
            bloques = bloques.filter(function(bloque) {
                var sectores = bloquesCache[bloque] || [];
                return sectores.some(function(s) { return s && s.sector === currentUser.sector; });
            });
        }
        
        selectBloque.innerHTML = '<option value="">Seleccionar Bloque</option>';
        bloques.forEach(function(bloque) {
            var opt = document.createElement('option');
            opt.value = bloque;
            opt.textContent = 'Bloque ' + bloque;
            selectBloque.appendChild(opt);
        });
        
        if (currentBloque && bloques.indexOf(currentBloque) !== -1) {
            selectBloque.value = currentBloque;
            cargarSectoresPorBloque(currentBloque);
        } else {
            document.getElementById('censoSector').innerHTML = '<option value="">Seleccionar Sector</option>';
            document.getElementById('censoCalle').innerHTML = '<option value="">Seleccionar Calle</option>';
        }
    } catch (e) {
        console.error('Error en actualizarSelectoresCenso:', e);
    }
}

// ============================================================
// BLOQUES Y SECTORES
// ============================================================
function cargarBloquesUI() {
    var container = document.getElementById('bloqueList');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
        var sortedBloques = Object.keys(bloquesCache).sort(function(a, b) {
            var ia = ordenRomanos.indexOf(a);
            var ib = ordenRomanos.indexOf(b);
            if (ia === -1) ia = 999;
            if (ib === -1) ib = 999;
            return ia - ib;
        });
        
        if (sortedBloques.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay bloques registrados</p>';
            return;
        }
        
        sortedBloques.forEach(function(bloque) {
            var sectores = bloquesCache[bloque] || [];
            if (!Array.isArray(sectores)) sectores = [];
            var sectoresNombres = sectores.map(function(s) { return s ? safeString(s.sector) : ''; }).filter(Boolean).join(', ');
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">🏛️ Bloque ${bloque}</span>
                    <span class="detail">Sectores: ${sectoresNombres || 'Ninguno'}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-delete" onclick="eliminarBloque('${bloque}')" title="Eliminar bloque completo">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarBloquesUI:', e);
    }
}

function eliminarBloque(bloque) {
    if (!confirm('⚠️ ¿Eliminar TODO el Bloque ' + bloque + ' y TODOS sus sectores?')) return;
    ejecutarConLoading(function() {
        var sectores = bloquesCache[bloque] || [];
        var updates = {};
        sectores.forEach(function(s) {
            if (s && s.key) updates[s.key] = null;
        });
        if (usandoFirebase && db) {
            db.ref('bloques').update(updates)
                .then(function() { 
                    showNotification('✅ Bloque eliminado correctamente', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        } else {
            showNotification('❌ Sin conexión', 'error');
        }
    }, 'Eliminando bloque...');
}

function cargarSectoresUI() {
    var select = document.getElementById('calleSectorSelect');
    if (!select) return;
    select.innerHTML = '<option value="">Seleccionar</option>';
    Object.keys(bloquesCache).forEach(function(bloque) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) return;
        sectores.forEach(function(s) {
            if (!s) return;
            var option = document.createElement('option');
            option.value = safeString(s.sector);
            option.textContent = safeString(s.sector) + ' (Bloque ' + bloque + ')';
            option.dataset.bloque = bloque;
            option.dataset.key = safeString(s.key);
            select.appendChild(option);
        });
    });
    cargarSectoresEnAsignacion();
}

document.getElementById('bloqueForm').addEventListener('submit', function(e) {
    e.preventDefault();
    var bloque = document.getElementById('bloqueSelect').value;
    var sector = document.getElementById('sectorNombre').value.trim();
    
    if (!bloque || !sector) {
        showNotification('⚠️ Seleccione un bloque y escriba un sector', 'warning');
        return;
    }
    
    var sectores = bloquesCache[bloque] || [];
    var existe = sectores.some(function(s) { return s && s.sector === sector; });
    if (existe) {
        showNotification('⚠️ Este sector ya existe en el bloque', 'warning');
        return;
    }
    
    ejecutarConLoading(function() {
        var key = bloque + '_' + sector.replace(/\s/g, '_');
        var data = { bloque: bloque, sector: sector };
        
        if (usandoFirebase && db) {
            db.ref('bloques/' + key).set(data)
                .then(function() {
                    document.getElementById('sectorNombre').value = '';
                    document.getElementById('bloqueSelect').value = '';
                    showNotification('✅ Bloque y sector guardados', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        } else {
            showNotification('❌ Sin conexión a Firebase', 'error');
        }
    }, 'Guardando bloque y sector...');
});

// ============================================================
// CALLES
// ============================================================
function cargarCallesUI() {
    var container = document.getElementById('calleList');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var calles = Object.values(callesCache).filter(function(c) {
            return c && typeof c === 'object';
        });
        
        if (calles.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay calles registradas</p>';
            return;
        }
        
        calles.sort(function(a, b) {
            var ba = safeString(a && a.bloque);
            var bb = safeString(b && b.bloque);
            var cmp = ba.localeCompare(bb);
            if (cmp !== 0) return cmp;
            var sa = safeString(a && a.sector);
            var sb = safeString(b && b.sector);
            cmp = sa.localeCompare(sb);
            if (cmp !== 0) return cmp;
            return safeString(a && a.nombre).localeCompare(safeString(b && b.nombre));
        });
        
        calles.forEach(function(calle) {
            if (!calle) return;
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">📍 ${safeString(calle.nombre) || 'Sin nombre'}</span>
                    <span class="detail">Bloque ${safeString(calle.bloque) || 'N/A'} - ${safeString(calle.sector) || 'N/A'}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-delete" onclick="eliminarCalle('${safeString(calle.key)}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarCallesUI:', e);
    }
}

document.getElementById('calleForm').addEventListener('submit', function(e) {
    e.preventDefault();
    var bloque = document.getElementById('calleBloqueSelect').value;
    var sector = document.getElementById('calleSectorSelect').value;
    var nombre = document.getElementById('calleNombre').value.trim();
    
    if (!bloque || !sector || !nombre) {
        showNotification('⚠️ Complete todos los campos', 'warning');
        return;
    }
    
    var existe = Object.values(callesCache).some(function(c) {
        return c && c.bloque === bloque && c.sector === sector && c.nombre === nombre;
    });
    if (existe) {
        showNotification('⚠️ Esta calle ya existe', 'warning');
        return;
    }
    
    ejecutarConLoading(function() {
        var key = bloque + '_' + sector + '_' + nombre.replace(/\s/g, '_');
        var data = { bloque: bloque, sector: sector, nombre: nombre };
        
        if (usandoFirebase && db) {
            db.ref('calles/' + key).set(data)
                .then(function() {
                    document.getElementById('calleNombre').value = '';
                    showNotification('✅ Calle guardada', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        } else {
            showNotification('❌ Sin conexión', 'error');
        }
    }, 'Guardando calle...');
});

function eliminarCalle(key) {
    if (!confirm('⚠️ ¿Eliminar esta calle?')) return;
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('calles/' + key).remove()
                .then(function() { showNotification('✅ Calle eliminada', 'success'); })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Eliminando calle...');
}

// ============================================================
// SELECTORES PARA AGREGAR CALLE
// ============================================================
function cargarBloquesParaCalle() {
    var selectBloque = document.getElementById('calleBloqueSelect');
    if (!selectBloque) return;
    
    var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
    var bloques = Object.keys(bloquesCache).sort(function(a, b) {
        var ia = ordenRomanos.indexOf(a);
        var ib = ordenRomanos.indexOf(b);
        if (ia === -1) ia = 999;
        if (ib === -1) ib = 999;
        return ia - ib;
    });
    
    selectBloque.innerHTML = '<option value="">Seleccionar Bloque</option>';
    bloques.forEach(function(bloque) {
        var opt = document.createElement('option');
        opt.value = bloque;
        opt.textContent = 'Bloque ' + bloque;
        selectBloque.appendChild(opt);
    });
    
    selectBloque.onchange = function() {
        cargarSectoresParaCalle(this.value);
    };
}

function cargarSectoresParaCalle(bloque) {
    var selectSector = document.getElementById('calleSectorSelect');
    if (!selectSector) return;
    
    selectSector.innerHTML = '<option value="">Seleccionar Sector</option>';
    if (bloque && bloquesCache[bloque]) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) sectores = [];
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = safeString(s.sector);
            selectSector.appendChild(opt);
        });
    }
}

// ============================================================
// ENCUESTADORES
// ============================================================
function cargarEncuestadoresUI() {
    var container = document.getElementById('encuestadorList');
    if (!container) return;
    container.innerHTML = '';

    try {
        var keys = Object.keys(encuestadoresCache);

        if (keys.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay encuestadores registrados</p>';
            return;
        }

        keys.forEach(function(key) {
            var data = encuestadoresCache[key];
            if (!data) return;
            var estaBloqueado = data.bloqueado === true;
            var div = document.createElement('div');
            div.className = 'list-item' + (estaBloqueado ? ' encuestador-bloqueado' : '');
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">👤 ${safeString(data.nombre)} ${estaBloqueado ? '<span style="color:#e74c3c;font-size:0.75rem;margin-left:8px;"><i class="fas fa-user-slash"></i> BLOQUEADO</span>' : ''}</span>
                    <span class="detail">Usuario: ${safeString(data.usuario)} | Sector: ${safeString(data.sector) || 'Sin asignar'}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-edit" onclick="editarEncuestador('${key}')">
                        <i class="fas fa-edit"></i> Editar
                    </button>
                    ${estaBloqueado ?
                        `<button class="btn-action" onclick="desbloquearEncuestador('${key}')" style="background:#27ae60;color:white;">
                            <i class="fas fa-user-check"></i> Desbloquear
                        </button>` :
                        `<button class="btn-warning" onclick="bloquearEncuestador('${key}')" style="background:#f39c12;color:white;">
                            <i class="fas fa-user-slash"></i> Bloquear
                        </button>`
                    }
                    <button class="btn-delete" onclick="eliminarEncuestador('${key}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
        cargarSelectorEncuestadores();
        cargarSectoresEnAsignacion();
    } catch (e) {
        console.error('Error en cargarEncuestadoresUI:', e);
    }
}

// ============================================================
// BLOQUEAR/DESBLOQUEAR ENCUESTADORES
// ============================================================
function bloquearEncuestador(key) {
    var data = encuestadoresCache[key];
    if (!data) {
        showNotification('❌ No se encontraron datos', 'error');
        return;
    }

    var motivo = prompt('Motivo del bloqueo (opcional):');
    if (motivo === null) return; // Usuario canceló

    ejecutarConLoading(function() {
        var updates = {
            bloqueado: true,
            motivoBloqueo: motivo || 'Sin motivo especificado',
            fechaBloqueo: new Date().toISOString(),
            bloqueadoPor: (currentUser && currentUser.name) || 'Admin'
        };

        if (usandoFirebase && db) {
            db.ref('encuestadores/' + key).update(updates)
                .then(function() {
                    showNotification('🔒 Encuestador bloqueado', 'warning');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Bloqueando encuestador...');
}

function desbloquearEncuestador(key) {
    var data = encuestadoresCache[key];
    if (!data) {
        showNotification('❌ No se encontraron datos', 'error');
        return;
    }

    if (!confirm('¿Desbloquear a ' + safeString(data.nombre) + '?')) return;

    ejecutarConLoading(function() {
        var updates = {
            bloqueado: false,
            motivoBloqueo: '',
            fechaBloqueo: null,
            bloqueadoPor: null
        };

        if (usandoFirebase && db) {
            db.ref('encuestadores/' + key).update(updates)
                .then(function() {
                    showNotification('✅ Encuestador desbloqueado', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Desbloqueando encuestador...');
}

// ============================================================
// CREDENCIALES - ENVÍO WHATSAPP (Panel Admin)
// ============================================================
var credTelefonosGuardados = {};
var credContadorEnviados = 0;
var credEnvioMasivoActivo = false;
var credEnvioMasivoCancelado = false;

function cargarCredencialesUI() {
    var tbody = document.getElementById('credTbodyEncuestadores');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px 20px; color: var(--gray-dark);"><i class="fas fa-spinner fa-spin"></i> Cargando encuestadores...</td></tr>';

    if (!usandoFirebase || !db) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px 20px; color: var(--gray-dark);"><i class="fas fa-exclamation-triangle"></i> Error: No hay conexión a Firebase</td></tr>';
        showNotification('❌ No se pudo conectar a Firebase', 'error');
        return;
    }

    db.ref('encuestadores').once('value')
        .then(function(snapshot) {
            var data = snapshot.val();

            if (!data) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px 20px; color: var(--gray-dark);"><i class="fas fa-users"></i> No hay encuestadores registrados en el sistema</td></tr>';
                actualizarCredStats(0, 0, 0);
                return;
            }

            encuestadoresCache = data; // Actualizar cache global

            // Cargar teléfonos de Firebase (nodo encuestadores_telefonos)
            return db.ref('encuestadores_telefonos').once('value')
                .then(function(snapshotTel) {
                    credTelefonosGuardados = snapshotTel.val() || {};
                    renderCredTablaEncuestadores(data);
                });
        })
        .catch(function(error) {
            console.error('Error cargando credenciales:', error);
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px 20px; color: var(--gray-dark);"><i class="fas fa-exclamation-triangle"></i> Error al cargar: ' + error.message + '</td></tr>';
            showNotification('❌ Error al cargar encuestadores', 'error');
        });
}

function renderCredTablaEncuestadores(data) {
    var tbody = document.getElementById('credTbodyEncuestadores');
    tbody.innerHTML = '';

    var keys = Object.keys(data);
    var totalConTel = 0;

    keys.forEach(function(key, index) {
        var enc = data[key];
        if (!enc) return;

        var telefonoGuardado = credTelefonosGuardados[key] || '';
        var telefonoFormateado = telefonoGuardado ? formatearTelefonoDisplay(telefonoGuardado) : '';
        if (telefonoGuardado) totalConTel++;

        var estaBloqueado = enc.bloqueado === true;

        var tr = document.createElement('tr');
        tr.dataset.key = key;
        tr.innerHTML = `
            <td style="padding: 12px 10px; text-align: center; border-bottom: 1px solid var(--gray-light);">${index + 1}</td>
            <td style="padding: 12px 10px; border-bottom: 1px solid var(--gray-light);">
                <div style="display: flex; flex-direction: column; gap: 2px;">
                    <span style="font-weight: 600; color: var(--text-dark);">${safeString(enc.nombre)}</span>
                    ${enc.contraseña ? '<span style="font-size: 0.7rem; color: var(--gray-dark);">Contraseña: ' + safeString(enc.contraseña) + '</span>' : ''}
                    ${estaBloqueado ? '<span style="font-size: 0.7rem; color: #e74c3c;"><i class="fas fa-user-slash"></i> BLOQUEADO</span>' : ''}
                </div>
            </td>
            <td style="padding: 12px 10px; border-bottom: 1px solid var(--gray-light);">
                <div style="display: flex; flex-direction: column; gap: 2px;">
                    <span style="font-size: 0.75rem; color: var(--gray-dark);">Usuario: ${safeString(enc.usuario)}</span>
                    <span style="font-size: 0.75rem; color: var(--primary);"><i class="fas fa-map-marker-alt"></i> ${safeString(enc.sector) || 'Sin sector'}</span>
                </div>
            </td>
            <td style="padding: 12px 10px; text-align: center; border-bottom: 1px solid var(--gray-light);">
                ${estaBloqueado ?
                    '<span style="background:#fff3f3;color:#e74c3c;padding:4px 8px;border-radius:12px;font-size:0.7rem;font-weight:600;"><i class="fas fa-user-slash"></i> Bloqueado</span>' :
                    '<span style="background:#f0fff4;color:#27ae60;padding:4px 8px;border-radius:12px;font-size:0.7rem;font-weight:600;"><i class="fas fa-user-check"></i> Activo</span>'
                }
            </td>
            <td style="padding: 12px 10px; border-bottom: 1px solid var(--gray-light);">
                <input type="tel"
                    class="input-tel ${telefonoGuardado ? 'has-value' : ''}"
                    value="${telefonoFormateado}"
                    placeholder="(809) 555-1234"
                    data-key="${key}"
                    oninput="credFormatearTelefono(this); credActualizarTelefono('${key}', this)"
                    onblur="credValidarTelefono(this)"
                    title="Teléfono para WhatsApp"
                    style="width: 100%; padding: 8px 10px; border: 2px solid var(--gray); border-radius: 6px; font-size: 0.85rem; font-family: inherit; transition: var(--transition);"
                    ${estaBloqueado ? 'disabled' : ''}>
            </td>
            <td style="padding: 12px 10px; border-bottom: 1px solid var(--gray-light);">
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                    <button class="btn ${!telefonoGuardado ? 'disabled' : ''}"
                        onclick="credEnviarWhatsApp('${key}')"
                        ${!telefonoGuardado || estaBloqueado ? 'disabled' : ''}
                        title="${estaBloqueado ? 'Encuestador bloqueado' : (!telefonoGuardado ? 'Primero ingrese un teléfono' : 'Enviar credenciales por WhatsApp')}"
                        style="background: var(--whatsapp); color: white; padding: 8px 12px; border: none; border-radius: 6px; cursor: pointer; font-family: inherit; font-size: 0.75rem; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; transition: var(--transition); white-space: nowrap;">
                        <i class="fab fa-whatsapp"></i> Enviar
                    </button>
                    <button class="btn"
                        onclick="credGuardarTelefono('${key}')"
                        title="Guardar teléfono"
                        style="background: var(--primary); color: white; padding: 8px 12px; border: none; border-radius: 6px; cursor: pointer; font-family: inherit; font-size: 0.75rem; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; transition: var(--transition); white-space: nowrap; width: 100%; justify-content: center;">
                        <i class="fas fa-save"></i> Guardar
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });

    actualizarCredStats(keys.length, totalConTel, credContadorEnviados);

    // Poblar dropdown de bloqueo por sector
    actualizarCredSectorBloqueoDropdown();
}

function actualizarCredStats(total, conTel, enviados) {
    document.getElementById('credTotalEncuestadores').textContent = total;
    document.getElementById('credConTelefono').textContent = conTel;
    document.getElementById('credEnviados').textContent = enviados;
    actualizarCredBulkInfo();
}

function actualizarCredBulkInfo() {
    var sectorSeleccionado = document.getElementById('credFiltroSector').value;

    // Poblar dropdown de sectores si está vacío
    var selectSector = document.getElementById('credFiltroSector');
    if (selectSector.options.length <= 1) {
        var sectores = new Set();
        Object.values(encuestadoresCache).forEach(function(enc) {
            if (enc.sector) sectores.add(enc.sector);
        });
        sectores.forEach(function(s) {
            var opt = document.createElement('option');
            opt.value = s;
            opt.textContent = s;
            selectSector.appendChild(opt);
        });
    }

    // Filtrar por sector seleccionado
    var encuestadoresConTel = Object.keys(encuestadoresCache).filter(function(key) {
        var tel = credTelefonosGuardados[key];
        var enc = encuestadoresCache[key];
        var tieneTel = tel && limpiarTelefono(tel).length >= 10;
        var coincideSector = !sectorSeleccionado || (enc.sector === sectorSeleccionado);
        var noBloqueado = !enc.bloqueado;
        return tieneTel && coincideSector && noBloqueado;
    });

    var conTelefonoValido = encuestadoresConTel.length;
    document.getElementById('credBulkDisponibles').textContent = conTelefonoValido;

    var btnMasivo = document.getElementById('credBtnEnviarMasivo');
    if (btnMasivo) {
        if (conTelefonoValido > 0) {
            btnMasivo.disabled = false;
            btnMasivo.style.opacity = '1';
            var sectorTxt = sectorSeleccionado ? ' (' + sectorSeleccionado + ')' : '';
            btnMasivo.title = 'Enviar a ' + conTelefonoValido + ' encuestadores' + sectorTxt;
            btnMasivo.innerHTML = '<i class="fas fa-paper-plane"></i> Enviar a ' + conTelefonoValido + sectorTxt;
        } else {
            btnMasivo.disabled = true;
            btnMasivo.style.opacity = '0.5';
            btnMasivo.title = 'No hay encuestadores con teléfono válido en este sector';
            btnMasivo.innerHTML = '<i class="fas fa-paper-plane"></i> Enviar a TODOS con Teléfono';
        }
    }
}

// Utilidades teléfono
function credFormatearTelefono(input) {
    var valor = input.value.replace(/\D/g, '');
    if (valor.length > 10) valor = valor.substring(0, 10);
    var resultado = '';
    if (valor.length > 0) {
        resultado = '(' + valor.substring(0, 3);
        if (valor.length > 3) {
            resultado += ') ' + valor.substring(3, 6);
            if (valor.length > 6) {
                resultado += '-' + valor.substring(6, 10);
            }
        }
    }
    input.value = resultado;
    return resultado;
}

function limpiarTelefono(tel) {
    return (tel || '').replace(/\D/g, '');
}

function formatearTelefonoDisplay(tel) {
    var limpio = limpiarTelefono(tel);
    if (limpio.length === 10) {
        return '(' + limpio.substring(0,3) + ') ' + limpio.substring(3,6) + '-' + limpio.substring(6,10);
    }
    return tel;
}

function credActualizarTelefono(key, input) {
    var limpio = limpiarTelefono(input.value);
    credTelefonosGuardados[key] = limpio;
    input.classList.toggle('has-value', limpio.length > 0);

    // Actualizar estado del botón WhatsApp
    var btn = input.closest('tr').querySelector('.btn');
    if (btn && btn.querySelector('.fa-whatsapp')) {
        if (limpio.length >= 10) {
            btn.classList.remove('disabled');
            btn.disabled = false;
            btn.title = 'Enviar credenciales por WhatsApp';
        } else {
            btn.classList.add('disabled');
            btn.disabled = true;
            btn.title = 'Primero ingrese un teléfono válido (10 dígitos)';
        }
    }
}

function credValidarTelefono(input) {
    var limpio = limpiarTelefono(input.value);
    if (limpio.length > 0 && limpio.length < 10) {
        input.style.borderColor = 'var(--warning)';
        input.title = 'El teléfono debe tener 10 dígitos';
    } else if (limpio.length >= 10) {
        input.style.borderColor = 'var(--success)';
        input.title = 'Teléfono válido';
    } else {
        input.style.borderColor = 'var(--gray)';
        input.title = '';
    }
}

async function credGuardarTelefono(key) {
    var input = document.querySelector('#credTbodyEncuestadores input[data-key="' + key + '"]');
    if (!input) return;

    var limpio = limpiarTelefono(input.value);
    if (limpio.length < 10) {
        showNotification('⚠️ El teléfono debe tener 10 dígitos', 'warning');
        input.focus();
        return;
    }

    credTelefonosGuardados[key] = limpio;

    // Guardar en Firebase
    var ok = false;
    if (usandoFirebase && db) {
        try {
            await db.ref('encuestadores_telefonos/' + key).set(limpio);
            ok = true;
            console.log('✅ Teléfono guardado en Firebase para ' + key);
        } catch (error) {
            console.error('❌ Error guardando en Firebase:', error);
        }
    }

    var btn = input.closest('tr').querySelector('.btn:not(.disabled):has(.fa-save), .btn:has(.fa-save)');
    // Buscar el botón guardar específicamente
    var btns = input.closest('tr').querySelectorAll('.btn');
    btns.forEach(function(b) {
        if (b.innerHTML.includes('fa-save') || b.innerHTML.includes('Guardar')) {
            btn = b;
        }
    });

    var originalHTML = btn ? btn.innerHTML : '';
    if (btn) {
        btn.innerHTML = '<i class="fas fa-check"></i> Guardado';
        btn.style.background = 'var(--success)';
        setTimeout(function() {
            btn.innerHTML = originalHTML;
            btn.style.background = '';
        }, 2000);
    }

    showNotification(ok ? '✅ Teléfono guardado en Firebase' : '✅ Teléfono guardado (local)', ok ? 'success' : 'warning');

    // Actualizar contador
    var totalConTel = Object.values(credTelefonosGuardados).filter(function(t) { return limpiarTelefono(t).length >= 10; }).length;
    document.getElementById('credConTelefono').textContent = totalConTel;
    actualizarCredBulkInfo();
}

async function credGuardarTodosTelefonos() {
    var guardados = 0;
    var inputs = document.querySelectorAll('#credTbodyEncuestadores input.input-tel');
    inputs.forEach(function(input) {
        var limpio = limpiarTelefono(input.value);
        if (limpio.length >= 10) {
            var key = input.dataset.key;
            credTelefonosGuardados[key] = limpio;
            input.classList.add('has-value');
            var btn = input.closest('tr').querySelector('.btn:has(.fa-whatsapp)');
            if (btn) {
                btn.classList.remove('disabled');
                btn.disabled = false;
                btn.title = 'Enviar credenciales por WhatsApp';
            }
            guardados++;
        }
    });

    if (guardados > 0) {
        // Guardar en Firebase (batch)
        var ok = false;
        if (usandoFirebase && db) {
            try {
                var updates = {};
                Object.keys(credTelefonosGuardados).forEach(function(key) {
                    var tel = limpiarTelefono(credTelefonosGuardados[key]);
                    if (tel.length >= 10) {
                        updates['encuestadores_telefonos/' + key] = tel;
                    }
                });
                if (Object.keys(updates).length > 0) {
                    await db.ref().update(updates);
                    ok = true;
                    console.log('✅ Teléfonos guardados en Firebase (batch)');
                }
            } catch (error) {
                console.error('❌ Error guardando batch en Firebase:', error);
            }
        }
        actualizarCredBulkInfo();
        var totalConTel = Object.values(credTelefonosGuardados).filter(function(t) { return limpiarTelefono(t).length >= 10; }).length;
        document.getElementById('credConTelefono').textContent = totalConTel;
        showNotification(ok ? guardados + ' teléfonos guardados en Firebase' : guardados + ' teléfonos guardados (local)', ok ? 'success' : 'warning');
    } else {
        showNotification('⚠️ No hay teléfonos válidos (mínimo 10 dígitos) para guardar', 'warning');
    }
}

function credResetContadorEnviados() {
    credContadorEnviados = 0;
    document.getElementById('credEnviados').textContent = '0';
    showNotification('🔄 Contador reiniciado', 'info');
}

async function credEnviarWhatsApp(key) {
    var enc = encuestadoresCache[key];
    var telefono = credTelefonosGuardados[key];

    if (!enc || !telefono || limpiarTelefono(telefono).length < 10) {
        showNotification('❌ Teléfono no válido', 'error');
        return;
    }

    var telefonoLimpio = limpiarTelefono(telefono);
    var sistemaURL = 'https://juanf200611.github.io/Sistema-de-Censo-Junta-Municipal-San-Luis-/#';

    var mensaje = '📋 *CREDENCIALES SISTEMA CENSO - JUNTA MUNICIPAL SAN LUIS*\n\n' +
        'Hola ' + enc.nombre + ':\n\n' +
        'Tus datos de acceso al Sistema de Censo Electoral:\n\n' +
        '👤 *Usuario:* ' + enc.usuario + '\n' +
        '🔑 *Contraseña:* ' + (enc.contraseña || 'No configurada') + '\n' +
        '📍 *Sector asignado:* ' + (enc.sector || 'Por asignar') + '\n\n' +
        '🌐 *Acceso al sistema:* ' + sistemaURL + '\n\n' +
        '---\n' +
        '📱 *Instrucciones:*\n' +
        '1. Abre el enlace arriba\n' +
        '2. Ingresa tu usuario y contraseña\n' +
        '3. Comienza a realizar encuestas\n\n' +
        '*Departamento de Asuntos Comunitarios*\n' +
        '*Junta Municipal San Luis*\n' +
        '*Director: Francisco Lorenzo de la Rosa*';

    var urlWhatsApp = 'https://wa.me/1' + telefonoLimpio + '?text=' + encodeURIComponent(mensaje);

    showLoading('Abriendo WhatsApp...');

    try {
        window.open(urlWhatsApp, '_blank');

        // Marcar como enviado visualmente
        var btn = document.querySelector('tr[data-key="' + key + '"] .btn:has(.fa-whatsapp)');
        if (btn) {
            var originalHTML = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-check"></i> Enviado';
            btn.style.background = 'var(--success)';
            setTimeout(function() {
                btn.innerHTML = originalHTML;
                btn.style.background = '';
            }, 3000);
        }

        credContadorEnviados++;
        document.getElementById('credEnviados').textContent = credContadorEnviados;

        hideLoading();
        showNotification('✅ WhatsApp abierto para ' + enc.nombre, 'success');

    } catch (error) {
        hideLoading();
        showNotification('❌ Error: ' + error.message, 'error');
    }
}

async function credEnviarMasivo() {
    if (credEnvioMasivoActivo) return;

    var sectorSeleccionado = document.getElementById('credFiltroSector').value;

    var encuestadoresConTel = Object.keys(encuestadoresCache).filter(function(key) {
        var tel = credTelefonosGuardados[key];
        var enc = encuestadoresCache[key];
        var tieneTel = tel && limpiarTelefono(tel).length >= 10;
        var coincideSector = !sectorSeleccionado || (enc.sector === sectorSeleccionado);
        var noBloqueado = !enc.bloqueado;
        return tieneTel && coincideSector && noBloqueado;
    });

    if (encuestadoresConTel.length === 0) {
        var sectorTxt = sectorSeleccionado ? ' en el sector "' + sectorSeleccionado + '"' : '';
        showNotification('⚠️ No hay encuestadores con teléfono válido' + sectorTxt, 'warning');
        return;
    }

    var sectorTxt = sectorSeleccionado ? ' del sector "' + sectorSeleccionado + '"' : '';
    var confirmado = confirm(
        '⚠️ ENVÍO MASIVO DE CREDENCIALES' + sectorTxt + '\n\n' +
        'Se abrirán ' + encuestadoresConTel.length + ' pestañas de WhatsApp Web/App.\n' +
        'Cada envío tendrá un delay de 2 segundos para evitar bloqueos.\n\n' +
        '¿Continuar?'
    );

    if (!confirmado) return;

    credEnvioMasivoActivo = true;
    credEnvioMasivoCancelado = false;

    var btnMasivo = document.getElementById('credBtnEnviarMasivo');
    var progressContainer = document.getElementById('credProgressContainer');
    var progressBar = document.getElementById('credProgressBar');
    var bulkStatus = document.getElementById('credBulkStatus');

    btnMasivo.disabled = true;
    btnMasivo.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enviando...';
    progressContainer.style.display = 'block';
    progressBar.style.width = '0%';
    bulkStatus.textContent = 'Iniciando envío a ' + encuestadoresConTel.length + ' encuestadores' + sectorTxt + '...';

    var sistemaURL = 'https://juanf200611.github.io/Sistema-de-Censo-Junta-Municipal-San-Luis-/#';
    var enviados = 0;
    var errores = 0;

    for (var i = 0; i < encuestadoresConTel.length; i++) {
        if (credEnvioMasivoCancelado) break;

        var key = encuestadoresConTel[i];
        var enc = encuestadoresCache[key];
        var telefono = credTelefonosGuardados[key];

        if (!enc || !telefono) {
            errores++;
            continue;
        }

        var telefonoLimpio = limpiarTelefono(telefono);

        var mensaje = '📋 *CREDENCIALES SISTEMA CENSO - JUNTA MUNICIPAL SAN LUIS*\n\n' +
            'Hola ' + enc.nombre + ':\n\n' +
            'Tus datos de acceso al Sistema de Censo Electoral:\n\n' +
            '👤 *Usuario:* ' + enc.usuario + '\n' +
            '🔑 *Contraseña:* ' + (enc.contraseña || 'No configurada') + '\n' +
            '📍 *Sector asignado:* ' + (enc.sector || 'Por asignar') + '\n\n' +
            '🌐 *Acceso al sistema:* ' + sistemaURL + '\n\n' +
            '---\n' +
            '📱 *Instrucciones:*\n' +
            '1. Abre el enlace arriba\n' +
            '2. Ingresa tu usuario y contraseña\n' +
            '3. Comienza a realizar encuestas\n\n' +
            '*Departamento de Asuntos Comunitarios*\n' +
            '*Junta Municipal San Luis*\n' +
            '*Director: Francisco Lorenzo de la Rosa*';

        var urlWhatsApp = 'https://wa.me/1' + telefonoLimpio + '?text=' + encodeURIComponent(mensaje);

        try {
            window.open(urlWhatsApp, '_blank');
            enviados++;

            // Actualizar UI de la fila
            var btnRow = document.querySelector('tr[data-key="' + key + '"] .btn:has(.fa-whatsapp)');
            if (btnRow) {
                btnRow.innerHTML = '<i class="fas fa-check"></i> Enviado';
                btnRow.style.background = 'var(--success)';
                setTimeout(function() {
                    btnRow.innerHTML = '<i class="fab fa-whatsapp"></i> Enviar';
                    btnRow.style.background = '';
                }, 3000);
            }

        } catch (error) {
            console.error('Error enviando a ' + enc.nombre + ':', error);
            errores++;
        }

        // Actualizar progreso
        var progreso = Math.round(((i + 1) / encuestadoresConTel.length) * 100);
        progressBar.style.width = progreso + '%';
        bulkStatus.textContent = 'Enviando ' + (i + 1) + ' de ' + encuestadoresConTel.length + '... (' + enviados + ' OK, ' + errores + ' errores)';

        // Delay entre envíos para evitar bloqueo de WhatsApp
        if (i < encuestadoresConTel.length - 1) {
            await new Promise(function(resolve) { setTimeout(resolve, 2000); });
        }
    }

    // Finalizar
    credEnvioMasivoActivo = false;
    credContadorEnviados += enviados;
    document.getElementById('credEnviados').textContent = credContadorEnviados;

    btnMasivo.disabled = false;
    actualizarCredBulkInfo(); // Restaura el texto del botón
    progressBar.style.width = '100%';

    if (credEnvioMasivoCancelado) {
        bulkStatus.textContent = '⚠️ Envío cancelado. Enviados: ' + enviados + ', Errores: ' + errores;
        showNotification('⚠️ Envío cancelado. ' + enviados + ' enviados, ' + errores + ' errores', 'warning');
    } else {
        bulkStatus.textContent = '✅ Completado. ' + enviados + ' enviados, ' + errores + ' errores';
        showNotification('✅ Envío masivo completado' + sectorTxt + ': ' + enviados + ' enviados, ' + errores + ' errores', errores > 0 ? 'warning' : 'success');
    }

    setTimeout(function() {
        progressContainer.style.display = 'none';
        bulkStatus.textContent = '';
    }, 5000);
}

// ============================================================
// BLOQUEO/DESBLOQUEO MASIVO POR SECTOR (Panel Credenciales / Usuarios)
// ============================================================
function actualizarCredSectorBloqueoDropdown() {
    // Poblar ambos dropdowns (Credenciales y Usuarios)
    var selectIds = ['credFiltroSectorBloqueo', 'usuariosFiltroSectorBloqueo'];

    selectIds.forEach(function(selectId) {
        var select = document.getElementById(selectId);
        if (!select) return;

        // Solo poblar si está vacío (excepto la primera opción)
        if (select.options.length <= 1) {
            var sectores = new Set();
            Object.values(encuestadoresCache).forEach(function(enc) {
                if (enc.sector) sectores.add(enc.sector);
            });
            sectores.forEach(function(s) {
                var opt = document.createElement('option');
                opt.value = s;
                opt.textContent = s;
                select.appendChild(opt);
            });
        }
    });
}

function getActiveSectorBloqueoDropdown() {
    // Retorna el valor del dropdown visible (según qué tab esté activo)
    var tabCredenciales = document.getElementById('tabCredenciales');
    var tabUsuarios = document.getElementById('tabUsuarios');

    if (tabCredenciales && tabCredenciales.classList.contains('active')) {
        return document.getElementById('credFiltroSectorBloqueo').value;
    }
    if (tabUsuarios && tabUsuarios.classList.contains('active')) {
        return document.getElementById('usuariosFiltroSectorBloqueo').value;
    }
    // Fallback: intentar ambos
    var val1 = document.getElementById('credFiltroSectorBloqueo')?.value;
    var val2 = document.getElementById('usuariosFiltroSectorBloqueo')?.value;
    return val1 || val2 || '';
}

async function credBloquearSector() {
    var sector = getActiveSectorBloqueoDropdown();
    if (!sector) {
        showNotification('⚠️ Seleccione un sector', 'warning');
        return;
    }

    var encuestadoresSector = Object.keys(encuestadoresCache).filter(function(key) {
        var enc = encuestadoresCache[key];
        return enc && enc.sector === sector && !enc.bloqueado;
    });

    if (encuestadoresSector.length === 0) {
        showNotification('⚠️ No hay encuestadores activos en el sector "' + sector + '"', 'warning');
        return;
    }

    var motivo = prompt('Motivo del bloqueo masivo para sector "' + sector + '" (' + encuestadoresSector.length + ' encuestadores):');
    if (motivo === null) return;

    if (!confirm('¿Bloquear ' + encuestadoresSector.length + ' encuestador(es) del sector "' + sector + '"?')) return;

    ejecutarConLoading(function() {
        var updates = {};
        var timestamp = new Date().toISOString();
        var adminName = (currentUser && currentUser.name) || 'Admin';

        encuestadoresSector.forEach(function(key) {
            updates['encuestadores/' + key + '/bloqueado'] = true;
            updates['encuestadores/' + key + '/motivoBloqueo'] = motivo || 'Bloqueo masivo por sector';
            updates['encuestadores/' + key + '/fechaBloqueo'] = timestamp;
            updates['encuestadores/' + key + '/bloqueadoPor'] = adminName;
        });

        if (usandoFirebase && db) {
            db.ref().update(updates)
                .then(function() {
                    showNotification('🔒 ' + encuestadoresSector.length + ' encuestador(es) bloqueados en sector "' + sector + '"', 'warning');
                    // Recargar UI
                    if (document.getElementById('tabCredenciales').classList.contains('active')) {
                        cargarCredencialesUI();
                    } else {
                        cargarEncuestadoresUI();
                    }
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Bloqueando sector...');
}

async function credDesbloquearSector() {
    var sector = getActiveSectorBloqueoDropdown();
    if (!sector) {
        showNotification('⚠️ Seleccione un sector', 'warning');
        return;
    }

    var encuestadoresSector = Object.keys(encuestadoresCache).filter(function(key) {
        var enc = encuestadoresCache[key];
        return enc && enc.sector === sector && enc.bloqueado === true;
    });

    if (encuestadoresSector.length === 0) {
        showNotification('⚠️ No hay encuestadores bloqueados en el sector "' + sector + '"', 'warning');
        return;
    }

    if (!confirm('¿Desbloquear ' + encuestadoresSector.length + ' encuestador(es) del sector "' + sector + '"?')) return;

    ejecutarConLoading(function() {
        var updates = {};

        encuestadoresSector.forEach(function(key) {
            updates['encuestadores/' + key + '/bloqueado'] = false;
            updates['encuestadores/' + key + '/motivoBloqueo'] = '';
            updates['encuestadores/' + key + '/fechaBloqueo'] = null;
            updates['encuestadores/' + key + '/bloqueadoPor'] = null;
        });

        if (usandoFirebase && db) {
            db.ref().update(updates)
                .then(function() {
                    showNotification('✅ ' + encuestadoresSector.length + ' encuestador(es) desbloqueados en sector "' + sector + '"', 'success');
                    // Recargar UI
                    if (document.getElementById('tabCredenciales').classList.contains('active')) {
                        cargarCredencialesUI();
                    } else {
                        cargarEncuestadoresUI();
                    }
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Desbloqueando sector...');
}

// Llamar al cargar la pestaña credenciales para poblar el dropdown
// (se llama dentro de cargarCredencialesUI o renderCredTablaEncuestadores)

document.getElementById('usuarioForm').addEventListener('submit', function(e) {
    e.preventDefault();
    var nombre = document.getElementById('encuestadorNombre').value.trim();
    var usuario = document.getElementById('encuestadorUser').value.trim();
    var contraseña = document.getElementById('encuestadorPass').value.trim();
    var sector = document.getElementById('encuestadorSectorAsignado').value;
    
    if (!nombre || !usuario || !contraseña || !sector) {
        showNotification('⚠️ Complete todos los campos', 'warning');
        return;
    }
    
    ejecutarConLoading(function() {
        var key = 'encuestador_' + Date.now();
        var data = {
            nombre: nombre,
            usuario: usuario,
            contraseña: contraseña,
            sector: sector,
            registradoPor: (currentUser && currentUser.name) || 'Admin',
            fechaRegistro: new Date().toISOString()
        };
        
        if (usandoFirebase && db) {
            db.ref('encuestadores/' + key).set(data)
                .then(function() {
                    document.getElementById('encuestadorNombre').value = '';
                    document.getElementById('encuestadorUser').value = '';
                    document.getElementById('encuestadorPass').value = '';
                    document.getElementById('encuestadorSectorAsignado').value = '';
                    showNotification('✅ Encuestador registrado', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        } else {
            showNotification('❌ Sin conexión', 'error');
        }
    }, 'Registrando encuestador...');
});

function eliminarEncuestador(key) {
    if (!confirm('⚠️ ¿Eliminar este encuestador?')) return;
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('encuestadores/' + key).remove()
                .then(function() { showNotification('✅ Encuestador eliminado', 'success'); })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Eliminando encuestador...');
}

function editarEncuestador(key) {
    var data = encuestadoresCache[key];
    if (!data) {
        showNotification('❌ No se encontraron datos', 'error');
        return;
    }
    
    var opciones = 'Seleccione el sector:\n';
    var sectores = [];
    Object.keys(bloquesCache).forEach(function(bloque) {
        var sectoresBloque = bloquesCache[bloque] || [];
        if (!Array.isArray(sectoresBloque)) return;
        sectoresBloque.forEach(function(s) {
            if (!s) return;
            var texto = bloque + ' - ' + safeString(s.sector);
            sectores.push(texto);
            opciones += sectores.length + '. ' + texto + '\n';
        });
    });
    
    if (sectores.length === 0) {
        showNotification('⚠️ No hay sectores disponibles', 'warning');
        return;
    }
    
    opciones += '\nIngrese el número (1-' + sectores.length + '):';
    var seleccion = prompt(opciones, '');
    if (seleccion === null) return;
    
    var idx = parseInt(seleccion) - 1;
    if (isNaN(idx) || idx < 0 || idx >= sectores.length) {
        showNotification('❌ Selección inválida', 'error');
        return;
    }
    
    var sectorSeleccionado = sectores[idx];
    var sectorNombre = sectorSeleccionado.split(' - ')[1];
    
    if (!confirm('¿Asignar "' + sectorNombre + '" a "' + data.nombre + '"?')) return;
    
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('encuestadores/' + key).update({ sector: sectorNombre })
                .then(function() {
                    showNotification('✅ Sector asignado', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Asignando sector...');
}

function cargarSelectorEncuestadores() {
    var select = document.getElementById('censoEncuestador');
    if (!select) return;
    
    if (currentUser && currentUser.role === 'encuestador') {
        select.innerHTML = `<option value="${safeString(currentUser.name)}">${safeString(currentUser.name)}</option>`;
        select.value = currentUser.name;
        select.disabled = true;
        return;
    }
    
    select.innerHTML = '<option value="">Seleccionar Encuestador</option>';
    Object.values(encuestadoresCache).forEach(function(data) {
        if (!data) return;
        var opt = document.createElement('option');
        opt.value = safeString(data.nombre);
        opt.textContent = safeString(data.nombre);
        select.appendChild(opt);
    });
    
    if (currentUser && currentUser.name) {
        select.value = currentUser.name;
    }
}

// ============================================================
// PRESIDENTES DE COMITÉ
// ============================================================
function cargarBloquesParaPresidente() {
    var selectBloque = document.getElementById('presidenteBloque');
    if (!selectBloque) return;
    
    var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
    var bloques = Object.keys(bloquesCache).sort(function(a, b) {
        var ia = ordenRomanos.indexOf(a);
        var ib = ordenRomanos.indexOf(b);
        if (ia === -1) ia = 999;
        if (ib === -1) ib = 999;
        return ia - ib;
    });
    
    selectBloque.innerHTML = '<option value="">Seleccionar Bloque</option>';
    bloques.forEach(function(bloque) {
        var opt = document.createElement('option');
        opt.value = bloque;
        opt.textContent = 'Bloque ' + bloque;
        selectBloque.appendChild(opt);
    });
    
    selectBloque.onchange = function() {
        cargarSectoresParaPresidente(this.value);
    };
}

function cargarSectoresParaPresidente(bloque) {
    var selectSector = document.getElementById('presidenteSector');
    if (!selectSector) return;
    
    selectSector.innerHTML = '<option value="">Seleccionar Sector</option>';
    if (bloque && bloquesCache[bloque]) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) sectores = [];
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = safeString(s.sector);
            selectSector.appendChild(opt);
        });
    }
}

document.getElementById('presidenteForm').addEventListener('submit', function(e) {
    e.preventDefault();
    var bloque = document.getElementById('presidenteBloque').value;
    var sector = document.getElementById('presidenteSector').value;
    var nombre = document.getElementById('presidenteNombre').value.trim().toUpperCase();
    var cedula = document.getElementById('presidenteCedula').value.trim();
    
    if (!bloque || !sector || !nombre) {
        showNotification('⚠️ Complete todos los campos', 'warning');
        return;
    }
    
    var existe = Object.values(presidentesCache).some(function(p) {
        return p && p.bloque === bloque && p.sector === sector;
    });
    if (existe) {
        showNotification('⚠️ Ya existe un presidente para este bloque y sector', 'warning');
        return;
    }
    
    ejecutarConLoading(function() {
        var key = 'presidente_' + Date.now();
        var data = {
            bloque: bloque,
            sector: sector,
            nombre: nombre,
            cedula: cedula || '',
            registradoPor: (currentUser && currentUser.name) || 'Admin',
            fechaRegistro: new Date().toISOString()
        };
        
        if (usandoFirebase && db) {
            db.ref('presidentes/' + key).set(data)
                .then(function() {
                    document.getElementById('presidenteNombre').value = '';
                    document.getElementById('presidenteCedula').value = '';
                    document.getElementById('presidenteBloque').value = '';
                    document.getElementById('presidenteSector').innerHTML = '<option value="">Seleccionar</option>';
                    showNotification('✅ Presidente registrado', 'success');
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        } else {
            showNotification('❌ Sin conexión', 'error');
        }
    }, 'Registrando presidente...');
});

function cargarPresidentesUI() {
    var container = document.getElementById('presidenteList');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var keys = Object.keys(presidentesCache);
        
        if (keys.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay presidentes registrados</p>';
            return;
        }
        
        keys.forEach(function(key) {
            var data = presidentesCache[key];
            if (!data) return;
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">👔 ${safeString(data.nombre)}</span>
                    <span class="detail">Bloque ${safeString(data.bloque)} - ${safeString(data.sector)} | Cédula: ${safeString(data.cedula) || 'N/A'}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-delete" onclick="eliminarPresidente('${key}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarPresidentesUI:', e);
    }
}

function eliminarPresidente(key) {
    if (!confirm('⚠️ ¿Eliminar este presidente?')) return;
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('presidentes/' + key).remove()
                .then(function() { showNotification('✅ Presidente eliminado', 'success'); })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Eliminando presidente...');
}

function getPresidentePorSector(bloque, sector) {
    var presidentes = Object.values(presidentesCache);
    for (var i = 0; i < presidentes.length; i++) {
        if (presidentes[i] && presidentes[i].bloque === bloque && presidentes[i].sector === sector) {
            return presidentes[i];
        }
    }
    return null;
}

// ============================================================
// CENSO (Encuestas)
// ============================================================
document.getElementById('censusFormData').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    if (!usandoFirebase || !db) {
        showNotification('❌ Sin conexión a Firebase. No se puede guardar.', 'error');
        return;
    }
    
    var tipoDocumento = document.getElementById('tipoDocumento').value;
    var cedula = document.getElementById('cedula').value.trim();
    var nombre = document.getElementById('nombreCompleto').value.trim();
    var nacionalidad = document.getElementById('nacionalidad').value;
    var sexo = document.getElementById('sexo').value;
    var direccion = document.getElementById('direccion').value.trim();
    var telefono = document.getElementById('telefono').value.trim();
    var bloque = document.getElementById('censoBloque').value;
    var sector = document.getElementById('censoSector').value;
    var calle = document.getElementById('censoCalle').value;
    var encuestador = (currentUser && currentUser.name) || document.getElementById('censoEncuestador').value || 'Desconocido';
    
    if (!tipoDocumento) { showNotification('⚠️ Seleccione el tipo de documento', 'warning'); return; }
    if (!cedula) { showNotification('⚠️ Ingrese el número de documento', 'warning'); return; }
    if (!nombre) { showNotification('⚠️ Ingrese el nombre completo', 'warning'); return; }
    if (!nacionalidad) { showNotification('⚠️ Seleccione la nacionalidad', 'warning'); return; }
    if (!sexo) { showNotification('⚠️ Seleccione el sexo', 'warning'); return; }
    if (!direccion) { showNotification('⚠️ Ingrese la dirección', 'warning'); return; }
    if (!bloque) { showNotification('⚠️ Seleccione el bloque', 'warning'); return; }
    if (!sector) { showNotification('⚠️ Seleccione el sector', 'warning'); return; }
    if (!calle) { showNotification('⚠️ Seleccione la calle', 'warning'); return; }
    
    var existe = Object.values(censoCache).some(function(d) { return d && d.cedula === cedula && !window.editKey; });
    if (existe) {
        showNotification('⚠️ Esta cédula ya está registrada.', 'warning');
        return;
    }
    
    if (currentUser && currentUser.role !== 'admin' && currentUser.sector) {
        if (sector !== currentUser.sector) {
            showNotification('⚠️ Solo puede encuestar en el sector asignado', 'warning');
            return;
        }
    }
    
    const fileInput = document.getElementById('fotoCedula');
    let fotoUrl = null;
    
    if (fileInput.files && fileInput.files.length > 0) {
        try {
            showLoading('Subiendo foto a Cloudinary...');
            fotoUrl = await subirImagenCloudinary(fileInput.files[0]);
            hideLoading();
            showNotification('✅ Foto subida', 'success', 2000);
        } catch (error) {
            hideLoading();
            showNotification('❌ Error al subir la foto: ' + error.message, 'error');
            return;
        }
    }
    
    var numeroSecuencia = asignarNumeroSecuencia(sector);
    
    var data = {
        numeroSecuencia: numeroSecuencia,
        tipoDocumento: tipoDocumento,
        cedula: cedula,
        nombre: nombre.toUpperCase(),
        nacionalidad: nacionalidad,
        sexo: sexo,
        telefono: telefono,
        direccion: direccion.toUpperCase(),
        bloque: bloque,
        sector: sector,
        calle: calle.toUpperCase(),
        encuestador: encuestador,
        fotoUrl: fotoUrl,
        fecha: new Date().toISOString(),
        fechaRegistro: new Date().toLocaleString(),
        registradoPor: (currentUser && currentUser.name) || 'Desconocido'
    };
    
    ejecutarConLoading(function() {
        var key = 'censo_' + Date.now();
        
        db.ref('censo/' + key).set(data)
            .then(function() {
                document.getElementById('censusFormData').reset();
                document.getElementById('censoBloque').value = '';
                document.getElementById('censoSector').innerHTML = '<option value="">Seleccionar Sector</option>';
                document.getElementById('censoCalle').innerHTML = '<option value="">Seleccionar Calle</option>';
                document.getElementById('censoEncuestador').value = encuestador;
                document.getElementById('previewFoto').style.display = 'none';
                document.getElementById('nacionalidad').value = '';
                document.getElementById('nacionalidad').disabled = false;
                document.getElementById('tipoDocumento').value = '';
                if (currentUser && currentUser.role === 'encuestador') {
                    document.getElementById('censoEncuestador').value = currentUser.name;
                    document.getElementById('censoEncuestador').disabled = true;
                }
                showNotification('✅ Encuesta guardada - Sector ' + sector + ' N° ' + numeroSecuencia, 'success');
                window.editKey = null;
            })
            .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
    }, 'Guardando encuesta...');
});

// ============================================================
// MOSTRAR FOTO
// ============================================================
function mostrarFotoPersona(item) {
    if (item && item.fotoUrl) {
        return `<img src="${item.fotoUrl}" style="width:40px;height:40px;border-radius:4px;object-fit:cover;margin-right:10px;">`;
    } else {
        return `<i class="fas fa-user-circle" style="font-size:28px;color:#999;margin-right:10px;"></i>`;
    }
}

function cargarUltimasEncuestas() {
    var container = document.getElementById('ultimasEncuestas');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var items = Object.values(censoCache).filter(function(d) { return d && typeof d === 'object'; });
        
        if (currentUser && currentUser.role !== 'admin' && currentUser.name) {
            items = items.filter(function(d) { return normalizar(d.encuestador) === normalizar(currentUser.name); });
        }
        
        if (items.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay encuestas registradas</p>';
            return;
        }
        
        items.sort(function(a, b) { return new Date(b.fecha || 0) - new Date(a.fecha || 0); });
        var ultimas = items.slice(0, 10);
        
        ultimas.forEach(function(item) {
            var fotoHtml = mostrarFotoPersona(item);
            var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">${fotoHtml} ${safeString(item.nombre)}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula)} | ${safeString(item.sector)}, Bloque ${safeString(item.bloque)}</span>
                    <span class="detail">🌍 ${safeString(item.nacionalidad) || 'N/A'} | 📞 ${safeString(item.telefono) || 'N/A'}</span>
                    <span class="detail">🔢 N° Cuadernillo: ${item.numeroSecuencia || 0}</span>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarUltimasEncuestas:', e);
    }
}

// ============================================================
// MIS ENCUESTAS
// ============================================================
function cargarMisEncuestas() {
    if (!currentUser || !currentUser.name) return;
    var container = document.getElementById('listaMisEncuestas');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var items = Object.values(censoCache).filter(function(d) {
            return d && normalizar(d.encuestador) === normalizar(currentUser.name);
        });
        
        if (items.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No has realizado encuestas</p>';
            return;
        }
        
        items.sort(function(a, b) { return new Date(b.fecha || 0) - new Date(a.fecha || 0); });
        
        items.forEach(function(item) {
            var key = Object.keys(censoCache).find(function(k) { return censoCache[k] === item; });
            var fotoHtml = mostrarFotoPersona(item);
            var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">${fotoHtml} ${safeString(item.nombre)}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula)} | ${safeString(item.sector)}, Bloque ${safeString(item.bloque)}</span>
                    <span class="detail">📍 ${safeString(item.direccion)} | 📞 ${safeString(item.telefono) || 'N/A'}</span>
                    <span class="detail">📅 ${safeString(item.fechaRegistro)}</span>
                    <span class="detail">🔢 N° Cuadernillo: ${item.numeroSecuencia || 0}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-delete" onclick="eliminarMiEncuesta('${key}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarMisEncuestas:', e);
    }
}

function buscarMisEncuestas() {
    var cedula = document.getElementById('misBuscarCedula').value.trim().toLowerCase();
    var nombre = document.getElementById('misBuscarNombre').value.trim().toLowerCase();
    
    if (!cedula && !nombre) {
        cargarMisEncuestas();
        return;
    }
    
    var container = document.getElementById('listaMisEncuestas');
    container.innerHTML = '';
    
    try {
        var items = Object.values(censoCache).filter(function(d) {
            if (!d) return false;
            if (normalizar(d.encuestador) !== normalizar(currentUser.name)) return false;
            var matchCedula = !cedula || safeString(d.cedula).toLowerCase().indexOf(cedula) !== -1;
            var matchNombre = !nombre || safeString(d.nombre).toLowerCase().indexOf(nombre) !== -1;
            return matchCedula && matchNombre;
        });
        
        if (items.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No se encontraron encuestas</p>';
            return;
        }
        
        items.sort(function(a, b) { return new Date(b.fecha || 0) - new Date(a.fecha || 0); });
        
        items.forEach(function(item) {
            var key = Object.keys(censoCache).find(function(k) { return censoCache[k] === item; });
            var fotoHtml = mostrarFotoPersona(item);
            var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">${fotoHtml} ${safeString(item.nombre)}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula)} | ${safeString(item.sector)}</span>
                    <span class="detail">📍 ${safeString(item.direccion)} | 📞 ${safeString(item.telefono) || 'N/A'}</span>
                    <span class="detail">📅 ${safeString(item.fechaRegistro)}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-delete" onclick="eliminarMiEncuesta('${key}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en buscarMisEncuestas:', e);
    }
}

function eliminarMiEncuesta(key) {
    if (!confirm('⚠️ ¿Eliminar esta encuesta?')) return;
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('censo/' + key).remove()
                .then(function() { showNotification('✅ Encuesta eliminada', 'success'); })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Eliminando encuesta...');
}

// ============================================================
// ADMIN: ENCUESTAS
// ============================================================
function cargarTodasEncuestas() {
    var el1 = document.getElementById('buscarCedula');
    var el2 = document.getElementById('buscarNombre');
    if (el1) el1.value = '';
    if (el2) el2.value = '';
    cargarEncuestasFiltradas();
}

function buscarEncuestas() {
    cargarEncuestasFiltradas();
}

function cargarEncuestasFiltradas() {
    var cedulaEl = document.getElementById('buscarCedula');
    var nombreEl = document.getElementById('buscarNombre');
    var cedula = cedulaEl ? cedulaEl.value.trim().toLowerCase() : '';
    var nombre = nombreEl ? nombreEl.value.trim().toLowerCase() : '';
    var container = document.getElementById('listaEncuestasAdmin');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var items = Object.values(censoCache).filter(function(d) { return d && typeof d === 'object'; });
        
        if (cedula || nombre) {
            items = items.filter(function(d) {
                var matchCedula = !cedula || safeString(d.cedula).toLowerCase().indexOf(cedula) !== -1;
                var matchNombre = !nombre || safeString(d.nombre).toLowerCase().indexOf(nombre) !== -1;
                return matchCedula && matchNombre;
            });
        }
        
        if (items.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No se encontraron encuestas</p>';
            return;
        }
        
        items.sort(function(a, b) { return new Date(b.fecha || 0) - new Date(a.fecha || 0); });
        
        items.forEach(function(item) {
            var key = Object.keys(censoCache).find(function(k) { return censoCache[k] === item; });
            var fotoHtml = mostrarFotoPersona(item);
            var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">${fotoHtml} ${safeString(item.nombre)}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula)} | ${safeString(item.sector)}, Bloque ${safeString(item.bloque)}</span>
                    <span class="detail">📍 ${safeString(item.direccion)} | 📞 ${safeString(item.telefono) || 'N/A'}</span>
                    <span class="detail">👤 Encuestador: ${safeString(item.encuestador)} | 📅 ${safeString(item.fechaRegistro)}</span>
                    <span class="detail">🔢 N° Cuadernillo: ${item.numeroSecuencia || 0}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-edit" onclick="editarEncuesta('${key}')">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-delete" onclick="eliminarEncuesta('${key}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarEncuestasFiltradas:', e);
    }
}

function eliminarEncuesta(key) {
    if (!confirm('⚠️ ¿Eliminar esta encuesta?')) return;
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('censo/' + key).remove()
                .then(function() { showNotification('✅ Encuesta eliminada', 'success'); })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Eliminando encuesta...');
}

function editarEncuesta(key) {
    var data = censoCache[key];
    if (!data) {
        showNotification('❌ No se encontraron datos', 'error');
        return;
    }

    document.getElementById('tipoDocumento').value = data.tipoDocumento || '';
    document.getElementById('cedula').value = data.cedula || '';
    document.getElementById('nombreCompleto').value = data.nombre || '';
    document.getElementById('nacionalidad').value = data.nacionalidad || '';
    document.getElementById('sexo').value = data.sexo || '';
    document.getElementById('telefono').value = data.telefono || '';
    document.getElementById('direccion').value = data.direccion || '';
    document.getElementById('censoBloque').value = data.bloque || '';
    document.getElementById('censoEncuestador').value = data.encuestador || (currentUser && currentUser.name) || '';

    // Mostrar/ocultar sección de foto según rol
    mostrarSeccionFotoSegunRol();

    if (data.fotoUrl) {
        document.getElementById('previewImg').src = data.fotoUrl;
        document.getElementById('previewFoto').style.display = 'block';
    } else {
        document.getElementById('previewFoto').style.display = 'none';
    }

    // Actualizar placeholder de cédula según tipo de documento
    var cedulaInput = document.getElementById('cedula');
    if (data.tipoDocumento === 'pasaporte') {
        cedulaInput.placeholder = 'Ej: ABC123456 (letras y números)';
    } else {
        cedulaInput.placeholder = 'Ej: 001-0000000-0';
    }

    if (data.tipoDocumento === 'cedula') {
        document.getElementById('nacionalidad').value = 'dominicana';
        document.getElementById('nacionalidad').disabled = true;
    } else {
        document.getElementById('nacionalidad').disabled = false;
    }

    setTimeout(function() {
        if (data.bloque) {
            cargarSectoresPorBloque(data.bloque);
            setTimeout(function() {
                document.getElementById('censoSector').value = data.sector || '';
                if (data.sector && data.bloque) {
                    cargarCallesPorBloqueYSector(data.bloque, data.sector);
                    setTimeout(function() {
                        document.getElementById('censoCalle').value = data.calle || '';
                    }, 200);
                }
            }, 200);
        }
    }, 300);

    window.editKey = key;
    var submitBtn = document.querySelector('#censusFormData button[type="submit"]');
    submitBtn.innerHTML = '<i class="fas fa-save"></i> Actualizar Encuesta';
    submitBtn.onclick = function(e) {
        e.preventDefault();
        actualizarEncuesta(key);
    };

    showSection('censusForm');
    showNotification('📝 Editando encuesta', 'info', 4000);
}

function actualizarEncuesta(key) {
    if (!usandoFirebase || !db) {
        showNotification('❌ Sin conexión', 'error');
        return;
    }

    var dataOriginal = censoCache[key];
    var cedula = document.getElementById('cedula').value.trim();

    var duplicado = Object.values(censoCache).some(function(d) {
        return d && d.cedula === cedula && Object.keys(censoCache).find(function(k) { return censoCache[k] === d; }) !== key;
    });
    if (duplicado) {
        showNotification('⚠️ Esta cédula ya está registrada.', 'warning');
        return;
    }

    // Manejar subida de foto si el admin selecciona una nueva
    const fileInput = document.getElementById('fotoCedula');
    let fotoUrl = (dataOriginal && dataOriginal.fotoUrl) || null;

    if (fileInput.files && fileInput.files.length > 0) {
        showLoading('Subiendo foto a Cloudinary...');
        subirImagenCloudinary(fileInput.files[0])
            .then(function(url) {
                hideLoading();
                fotoUrl = url;
                showNotification('✅ Foto subida', 'success', 2000);
                guardarActualizacionConFoto();
            })
            .catch(function(error) {
                hideLoading();
                showNotification('❌ Error al subir la foto: ' + error.message, 'error');
            });
        return; // La función continuará en guardarActualizacionConFoto
    }

    function guardarActualizacionConFoto() {
        var data = {
            numeroSecuencia: (dataOriginal && dataOriginal.numeroSecuencia) || 0,
            tipoDocumento: document.getElementById('tipoDocumento').value,
            cedula: cedula,
            nombre: document.getElementById('nombreCompleto').value.trim().toUpperCase(),
            nacionalidad: document.getElementById('nacionalidad').value,
            sexo: document.getElementById('sexo').value,
            telefono: document.getElementById('telefono').value.trim(),
            direccion: document.getElementById('direccion').value.trim().toUpperCase(),
            bloque: document.getElementById('censoBloque').value,
            sector: document.getElementById('censoSector').value,
            calle: document.getElementById('censoCalle').value.toUpperCase(),
            encuestador: document.getElementById('censoEncuestador').value || (currentUser && currentUser.name) || 'Desconocido',
            fotoUrl: fotoUrl,
            fecha: new Date().toISOString(),
            fechaRegistro: new Date().toLocaleString(),
            registradoPor: (currentUser && currentUser.name) || 'Desconocido',
            editado: true,
            editadoPor: (currentUser && currentUser.name) || 'Admin',
            fechaEdicion: new Date().toLocaleString()
        };

        if (!data.tipoDocumento || !data.cedula || !data.nombre || !data.nacionalidad || !data.sexo ||
            !data.direccion || !data.bloque || !data.sector || !data.calle) {
            showNotification('⚠️ Complete todos los campos obligatorios', 'warning');
            return;
        }

        ejecutarConLoading(function() {
            db.ref('censo/' + key).update(data)
                .then(function() {
                    resetFormularioEncuesta();
                    showNotification('✅ Encuesta actualizada', 'success');
                    window.editKey = null;
                })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }, 'Actualizando encuesta...');
    }

    // Si no hay foto nueva, guardar directamente
    guardarActualizacionConFoto();
}

function resetFormularioEncuesta() {
    var submitBtn = document.querySelector('#censusFormData button[type="submit"]');
    submitBtn.innerHTML = '<i class="fas fa-check-circle"></i> Guardar Encuesta';
    submitBtn.onclick = function(e) {
        e.preventDefault();
        document.getElementById('censusFormData').dispatchEvent(new Event('submit'));
    };
    document.getElementById('censusFormData').reset();
    document.getElementById('censoBloque').value = '';
    document.getElementById('censoSector').innerHTML = '<option value="">Seleccionar Sector</option>';
    document.getElementById('censoCalle').innerHTML = '<option value="">Seleccionar Calle</option>';
    document.getElementById('censoEncuestador').value = (currentUser && currentUser.name) || '';
    document.getElementById('previewFoto').style.display = 'none';
    document.getElementById('cropContainer').style.display = 'none';
    document.getElementById('fotoCedula').value = '';
    if (cropper) {
        cropper.destroy();
        cropper = null;
    }
    document.getElementById('nacionalidad').value = '';
    document.getElementById('nacionalidad').disabled = false;
    document.getElementById('tipoDocumento').value = '';
    document.getElementById('cedula').placeholder = 'Ej: 001-0000000-0 (Cédula) / ABC123456 (Pasaporte)';

    // Mostrar/ocultar sección de foto según rol
    mostrarSeccionFotoSegunRol();

    if (currentUser && currentUser.role === 'encuestador') {
        document.getElementById('censoEncuestador').value = currentUser.name;
        document.getElementById('censoEncuestador').disabled = true;
    }
}

// ============================================================
// VOTACIÓN
// ============================================================
function cargarBloquesVotacion() {
    var selectBloque = document.getElementById('votacionBloque');
    if (!selectBloque) return;
    
    var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
    var bloques = Object.keys(bloquesCache).sort(function(a, b) {
        var ia = ordenRomanos.indexOf(a);
        var ib = ordenRomanos.indexOf(b);
        if (ia === -1) ia = 999;
        if (ib === -1) ib = 999;
        return ia - ib;
    });
    
    selectBloque.innerHTML = '<option value="">Seleccionar</option>';
    bloques.forEach(function(bloque) {
        var opt = document.createElement('option');
        opt.value = bloque;
        opt.textContent = 'Bloque ' + bloque;
        selectBloque.appendChild(opt);
    });
    
    selectBloque.onchange = function() {
        cargarSectoresVotacion(this.value);
    };
}

function cargarSectoresVotacion(bloque) {
    var selectSector = document.getElementById('votacionSector');
    if (!selectSector) return;
    
    selectSector.innerHTML = '<option value="">Seleccionar</option>';
    if (bloque && bloquesCache[bloque]) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) sectores = [];
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = safeString(s.sector);
            selectSector.appendChild(opt);
        });
    }
}

function iniciarEleccion() {
    var fecha = document.getElementById('fechaEleccion').value;
    var bloque = document.getElementById('votacionBloque').value;
    var sector = document.getElementById('votacionSector').value;
    
    if (!fecha || !bloque || !sector) {
        showNotification('⚠️ Complete todos los campos', 'warning');
        return;
    }
    
    eleccionActiva = true;
    window.eleccionData = {
        fecha: fecha,
        bloque: bloque,
        sector: sector
    };
    showNotification('✅ Jornada iniciada: ' + sector, 'success');
}

function buscarParaVotar() {
    if (!eleccionActiva) {
        showNotification('⚠️ Inicie la jornada electoral', 'warning');
        return;
    }
    
    var busqueda = document.getElementById('votacionBusqueda').value.trim();
    
    if (!busqueda) {
        showNotification('⚠️ Ingrese un término de búsqueda', 'warning');
        return;
    }
    
    var busquedaLower = busqueda.toLowerCase();
    var persona = null;
    var personaKey = null;
    var tipoBusqueda = '';
    
    var esNumero = /^\d+$/.test(busqueda);
    
    Object.keys(censoCache).forEach(function(key) {
        var d = censoCache[key];
        if (!d) return;
        var match = false;
        
        if (esNumero && d.numeroSecuencia && parseInt(d.numeroSecuencia) === parseInt(busqueda)) {
            match = true;
            tipoBusqueda = 'N° Cuadernillo';
        }
        
        if (!match && d.cedula) {
            var cedulaLimpia = limpiarCedula(d.cedula);
            var busquedaLimpia = limpiarCedula(busqueda);
            if (cedulaLimpia === busquedaLimpia) {
                match = true;
                tipoBusqueda = 'Cédula';
            }
        }
        
        if (!match && d.nombre && safeString(d.nombre).toLowerCase().indexOf(busquedaLower) !== -1) {
            match = true;
            tipoBusqueda = 'Nombre';
        }
        
        if (match) {
            persona = d;
            personaKey = key;
        }
    });
    
    if (!persona) {
        showNotification('❌ No se encontró a esta persona', 'error');
        document.getElementById('votacionResultado').style.display = 'none';
        return;
    }
    
    if (persona.sector !== window.eleccionData.sector) {
        showNotification('⚠️ Pertenece al sector ' + persona.sector, 'warning');
        document.getElementById('votacionResultado').style.display = 'none';
        return;
    }
    
    var yaVoto = Object.values(votantesCache).some(function(v) {
        return v && v.cedula === persona.cedula && v.fecha === window.eleccionData.fecha;
    });
    
    if (yaVoto) {
        showNotification('⚠️ Esta persona YA VOTÓ', 'warning');
        document.getElementById('votacionResultado').style.display = 'none';
        return;
    }
    
    var tipoDoc = persona.tipoDocumento ? safeString(persona.tipoDocumento).toUpperCase() : 'CÉDULA';
    
    document.getElementById('votanteFoto').src = persona.fotoUrl || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22%3E%3Crect width=%22100%22 height=%22100%22 fill=%22%23eee%22/%3E%3Ctext x=%2250%22 y=%2250%22 font-size=%2210%22 text-anchor=%22middle%22 dy=%22.3em%22%3ESin Foto%3C/text%3E%3C/svg%3E';
    document.getElementById('votanteNombre').textContent = safeString(persona.nombre) || 'Sin nombre';
    document.getElementById('votanteTipoDoc').textContent = tipoDoc;
    document.getElementById('votanteCedula').textContent = safeString(persona.cedula) || 'N/A';
    document.getElementById('votanteNacionalidad').textContent = safeString(persona.nacionalidad) || 'N/A';
    document.getElementById('votanteDireccion').textContent = safeString(persona.direccion) || 'N/A';
    document.getElementById('votanteTelefono').textContent = safeString(persona.telefono) || 'N/A';
    document.getElementById('votanteSector').textContent = safeString(persona.sector) || 'N/A';
    document.getElementById('votanteBloque').textContent = safeString(persona.bloque) || 'N/A';
    document.getElementById('votanteCalle').textContent = safeString(persona.calle) || 'N/A';
    document.getElementById('votanteNumeroSecuencia').textContent = persona.numeroSecuencia || 'N/A';
    document.getElementById('votanteEstado').textContent = '✅ Habilitado para votar';
    document.getElementById('votanteEstado').style.color = 'var(--success)';
    
    window.personaParaVotar = {
        key: personaKey,
        data: persona
    };
    
    document.getElementById('votacionResultado').style.display = 'block';
    showNotification('✅ Encontrado por ' + tipoBusqueda, 'success', 2000);
}

function registrarVoto() {
    if (!window.personaParaVotar) {
        showNotification('⚠️ No hay persona seleccionada', 'warning');
        return;
    }
    
    if (!eleccionActiva) {
        showNotification('⚠️ La jornada no está activa', 'warning');
        return;
    }
    
    if (!usandoFirebase || !db) {
        showNotification('❌ Sin conexión', 'error');
        return;
    }
    
    var persona = window.personaParaVotar.data;
    var key = 'votante_' + Date.now();
    var data = {
        cedula: persona.cedula,
        nombre: persona.nombre,
        tipoDocumento: persona.tipoDocumento || '',
        nacionalidad: persona.nacionalidad || '',
        direccion: persona.direccion || '',
        telefono: persona.telefono || '',
        sector: persona.sector,
        bloque: persona.bloque,
        calle: persona.calle,
        numeroSecuencia: persona.numeroSecuencia || 0,
        fotoUrl: persona.fotoUrl || null,
        fecha: window.eleccionData.fecha,
        fechaRegistro: new Date().toLocaleString(),
        registradoPor: (currentUser && currentUser.name) || 'Desconocido',
        eleccion: window.eleccionData
    };
    
    ejecutarConLoading(function() {
        db.ref('votantes/' + key).set(data)
            .then(function() {
                showNotification('✅ Voto registrado: ' + persona.nombre, 'success');
                document.getElementById('votacionResultado').style.display = 'none';
                document.getElementById('votacionBusqueda').value = '';
                window.personaParaVotar = null;
                cargarVotantesHoy();
            })
            .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
    }, 'Registrando voto...');
}

function cargarVotantesHoy() {
    var container = document.getElementById('listaVotantesHoy');
    if (!container) return;
    container.innerHTML = '';
    
    try {
        var items = Object.values(votantesCache).filter(function(v) { return v && typeof v === 'object'; });
        
        if (eleccionActiva && window.eleccionData) {
            items = items.filter(function(v) { return v.fecha === window.eleccionData.fecha; });
        }
        
        if (items.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay votantes en esta jornada</p>';
            return;
        }
        
        items.sort(function(a, b) {
            return safeString(a && a.nombre).localeCompare(safeString(b && b.nombre));
        });
        
        items.forEach(function(item) {
            var fotoHtml = item.fotoUrl ? 
                `<img src="${item.fotoUrl}" style="width:30px;height:30px;border-radius:4px;object-fit:cover;margin-right:8px;">` :
                `<i class="fas fa-user-circle" style="font-size:20px;color:#999;margin-right:8px;"></i>`;
            var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">${fotoHtml} ${safeString(item.nombre) || 'Sin nombre'}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula) || 'N/A'} | ${safeString(item.sector) || 'N/A'}</span>
                    <span class="detail">🔢 N° ${item.numeroSecuencia || 'N/A'} | ⏰ ${safeString(item.fechaRegistro) || 'N/A'}</span>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarVotantesHoy:', e);
    }
}

function cargarVotantesAdmin() {
    var container = document.getElementById('listaVotantesAdmin');
    if (!container) return;
    container.innerHTML = '';

    try {
        var items = Object.values(votantesCache).filter(function(v) { return v && typeof v === 'object'; });

        if (items.length === 0) {
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay votantes registrados</p>';
            return;
        }

        items.sort(function(a, b) {
            var fechaA = a && a.fechaRegistro ? new Date(a.fechaRegistro).getTime() : 0;
            var fechaB = b && b.fechaRegistro ? new Date(b.fechaRegistro).getTime() : 0;
            return fechaB - fechaA;
        });

        items.forEach(function(item) {
            var key = Object.keys(votantesCache).find(function(k) { return votantesCache[k] === item; });
            var fotoHtml = item.fotoUrl ?
                `<img src="${item.fotoUrl}" style="width:30px;height:30px;border-radius:4px;object-fit:cover;margin-right:8px;">` :
                `<i class="fas fa-user-circle" style="font-size:20px;color:#999;margin-right:8px;"></i>`;
            var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
            var div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                <div class="item-info">
                    <span class="name">${fotoHtml} ${safeString(item.nombre) || 'Sin nombre'}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula) || 'N/A'} | ${safeString(item.sector) || 'N/A'} | Bloque ${safeString(item.bloque) || 'N/A'}</span>
                    <span class="detail">📅 Elección: ${safeString(item.fecha) || 'N/A'} | Registrado: ${safeString(item.fechaRegistro) || 'N/A'}</span>
                </div>
                <div class="item-actions">
                    <button class="btn-delete" onclick="eliminarVotante('${key}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        console.error('Error en cargarVotantesAdmin:', e);
    }
}

// ============================================================
// ADMIN: GESTIÓN DE FOTOS
// ============================================================
let cropperAdmin = null;
let mediaStreamAdmin = null;
let ciudadanoParaFoto = null;

// Buscar ciudadano para gestión de foto
function buscarParaFoto() {
    var cedula = document.getElementById('buscarCedulaFoto')?.value?.trim() || '';
    var nombre = document.getElementById('buscarNombreFoto')?.value?.trim() || '';

    if (!cedula && !nombre) {
        showNotification('⚠️ Ingrese cédula o nombre para buscar', 'warning');
        return;
    }

    var cedulaLower = cedula.toLowerCase();
    var nombreLower = nombre.toLowerCase();

    var encontrado = null;
    var encontradoKey = null;

    Object.keys(censoCache).forEach(function(key) {
        var d = censoCache[key];
        if (!d) return;

        var matchCedula = false;
        var matchNombre = false;

        if (cedula) {
            var cedulaLimpia = limpiarCedula(d.cedula);
            var busquedaLimpia = limpiarCedula(cedula);
            matchCedula = cedulaLimpia === busquedaLimpia;
        }

        if (nombre && d.nombre) {
            matchNombre = safeString(d.nombre).toLowerCase().indexOf(nombreLower) !== -1;
        }

        if ((cedula && matchCedula) || (nombre && matchNombre) || (cedula && nombre && (matchCedula || matchNombre))) {
            if (!encontrado) {
                encontrado = d;
                encontradoKey = key;
            }
        }
    });

    if (!encontrado) {
        showNotification('❌ No se encontró ningún ciudadano', 'error');
        document.getElementById('resultadoBusquedaFoto').style.display = 'none';
        return;
    }

    ciudadanoParaFoto = { key: encontradoKey, data: encontrado };
    mostrarInfoCiudadanoFoto(encontrado);
    document.getElementById('resultadoBusquedaFoto').style.display = 'block';
    showNotification('✅ Ciudadano encontrado', 'success');

    // Si ya tiene foto, mostrarla en preview
    if (encontrado.fotoUrl) {
        document.getElementById('previewImgAdmin').src = encontrado.fotoUrl;
        document.getElementById('previewFotoAdmin').style.display = 'block';
        document.getElementById('fotoInfoAdmin').textContent = '📷 Foto actual del registro';
    } else {
        document.getElementById('previewFotoAdmin').style.display = 'none';
        document.getElementById('fotoInfoAdmin').textContent = '';
    }

    cargarListaFotosAsignadas();
}

function mostrarInfoCiudadanoFoto(persona) {
    var container = document.getElementById('infoCiudadanoFoto');
    var tipoDoc = persona.tipoDocumento ? safeString(persona.tipoDocumento).toUpperCase() : 'CÉDULA';
    var fotoHtml = persona.fotoUrl ?
        `<img src="${persona.fotoUrl}" style="width:100%;height:100%;object-fit:cover;">` :
        `<i class="fas fa-user-circle" style="font-size:48px;color:#999;">`;

    container.innerHTML = `
        <div class="votacion-foto" style="width:100px;height:100px;">
            ${fotoHtml}
        </div>
        <div class="votacion-datos">
            <h3>${safeString(persona.nombre) || 'Sin nombre'}</h3>
            <p><strong>Tipo Doc.:</strong> ${tipoDoc}</p>
            <p><strong>Documento:</strong> ${safeString(persona.cedula) || 'N/A'}</p>
            <p><strong>Nacionalidad:</strong> ${safeString(persona.nacionalidad) || 'N/A'}</p>
            <p><strong>Sexo:</strong> ${safeString(persona.sexo) || 'N/A'}</p>
            <p><strong>Dirección:</strong> ${safeString(persona.direccion) || 'N/A'}</p>
            <p><strong>Teléfono:</strong> ${safeString(persona.telefono) || 'N/A'}</p>
            <p><strong>Sector:</strong> ${safeString(persona.sector) || 'N/A'}</p>
            <p><strong>Bloque:</strong> ${safeString(persona.bloque) || 'N/A'}</p>
            <p><strong>Calle:</strong> ${safeString(persona.calle) || 'N/A'}</p>
            <p><strong>🔢 N° Cuadernillo:</strong> ${persona.numeroSecuencia || 'N/A'}</p>
            <p><strong>Encuestador:</strong> ${safeString(persona.encuestador) || 'N/A'}</p>
            <p><strong>Fecha:</strong> ${safeString(persona.fechaRegistro) || 'N/A'}</p>
        </div>
    `;
}

// Cámara para admin
async function abrirCamaraFoto() {
    const videoContainer = document.getElementById('videoContainerAdmin');
    const video = document.getElementById('videoCamaraAdmin');

    try {
        mediaStreamAdmin = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
        });
        video.srcObject = mediaStreamAdmin;
        videoContainer.style.display = 'block';
        await video.play();
    } catch (error) {
        showNotification('❌ No se pudo acceder a la cámara: ' + error.message, 'error');
    }
}

function capturarFotoAdmin() {
    const video = document.getElementById('videoCamaraAdmin');
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(function(blob) {
        const file = new File([blob], 'foto_camara_admin.jpg', { type: 'image/jpeg' });
        const input = document.getElementById('fotoCedulaAdmin');
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        cerrarCamaraAdmin();
        previsualizarFotoAdmin();
        showNotification('✅ Foto capturada correctamente', 'success');
    }, 'image/jpeg', 0.92);
}

function cerrarCamaraAdmin() {
    const videoContainer = document.getElementById('videoContainerAdmin');
    const video = document.getElementById('videoCamaraAdmin');
    if (mediaStreamAdmin) {
        mediaStreamAdmin.getTracks().forEach(track => track.stop());
        mediaStreamAdmin = null;
    }
    if (video) video.srcObject = null;
    if (videoContainer) videoContainer.style.display = 'none';
}

// Cropper para admin
function previsualizarFotoAdmin() {
    const fileInput = document.getElementById('fotoCedulaAdmin');
    const previewDiv = document.getElementById('previewFotoAdmin');
    const cropContainer = document.getElementById('cropContainerAdmin');

    if (fileInput.files && fileInput.files.length > 0) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const imageToCrop = document.getElementById('imageToCropAdmin');
            imageToCrop.src = e.target.result;
            cropContainer.style.display = 'block';
            previewDiv.style.display = 'none';

            if (cropperAdmin) {
                cropperAdmin.destroy();
                cropperAdmin = null;
            }

            cropperAdmin = new Cropper(imageToCrop, {
                aspectRatio: 1,
                viewMode: 1,
                autoCropArea: 0.85,
                minCropBoxWidth: 80,
                minCropBoxHeight: 80,
                movable: true,
                zoomable: true,
                rotatable: true,
                scalable: true,
                dragMode: 'move', // Arrastrar mueve la imagen
                cropBoxMovable: true,
                cropBoxResizable: true,
                toggleDragModeOnDblclick: true, // Doble click cambia entre mover imagen y mover crop box
                guides: true,
                center: true,
                highlight: true,
                background: true,
                responsive: true,
                restore: true,
                checkCrossOrigin: true,
                checkOrientation: true,
                ready: function() {
                    // Resetear controles UI al inicializar
                    document.getElementById('cropZoomSlider').value = 1;
                    document.getElementById('cropZoomValue').textContent = '1.0x';
                    document.getElementById('cropAspectRatio').value = '1';
                }
            });
        };
        reader.readAsDataURL(fileInput.files[0]);
    } else {
        previewDiv.style.display = 'none';
        cropContainer.style.display = 'none';
    }
}

function rotarImagenAdmin(degrees) {
    if (cropperAdmin) {
        cropperAdmin.rotate(degrees);
    }
}

function aplicarCropAdmin() {
    if (!cropperAdmin) return;

    // Obtener el aspect ratio actual para mantener proporciones
    const cropBoxData = cropperAdmin.getCropBoxData();
    const imageData = cropperAdmin.getImageData();

    // Calcular resolución de salida basada en aspect ratio (mínimo 400px en el lado corto)
    let outputWidth = 400;
    let outputHeight = 400;

    if (cropBoxData && cropBoxData.width && cropBoxData.height) {
        const ratio = cropBoxData.width / cropBoxData.height;
        if (ratio >= 1) {
            outputWidth = 500;
            outputHeight = Math.round(500 / ratio);
        } else {
            outputHeight = 500;
            outputWidth = Math.round(500 * ratio);
        }
    }

    const croppedCanvas = cropperAdmin.getCroppedCanvas({
        width: outputWidth,
        height: outputHeight,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
        fillColor: '#fff'
    });

    if (!croppedCanvas) {
        showNotification('❌ Error al recortar la imagen', 'error');
        return;
    }

    croppedCanvas.toBlob(function(blob) {
        const file = new File([blob], 'foto_recortada_admin.jpg', { type: 'image/jpeg' });
        const input = document.getElementById('fotoCedulaAdmin');
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;

        const previewImg = document.getElementById('previewImgAdmin');
        previewImg.src = croppedCanvas.toDataURL('image/jpeg', 0.85);
        document.getElementById('previewFotoAdmin').style.display = 'block';
        document.getElementById('cropContainerAdmin').style.display = 'none';
        document.getElementById('fotoInfoAdmin').textContent = `📷 Foto: ${Math.round(file.size / 1024)} KB (optimizada)`;

        if (cropperAdmin) {
            cropperAdmin.destroy();
            cropperAdmin = null;
        }
        showNotification('✅ Foto recortada y optimizada correctamente', 'success');
    }, 'image/jpeg', 0.85);
}

function cancelarCropAdmin() {
    if (cropperAdmin) {
        cropperAdmin.destroy();
        cropperAdmin = null;
    }
    document.getElementById('cropContainerAdmin').style.display = 'none';
    document.getElementById('fotoCedulaAdmin').value = '';
}

// Cambiar aspect ratio del cropper
function cambiarAspectRatioCrop() {
    if (!cropperAdmin) return;
    const select = document.getElementById('cropAspectRatio');
    const ratio = parseFloat(select.value);
    if (ratio === 0) {
        cropperAdmin.setAspectRatio(NaN); // Free aspect ratio
    } else {
        cropperAdmin.setAspectRatio(ratio);
    }
    showNotification('✅ Relación de aspecto cambiada a ' + select.options[select.selectedIndex].text, 'success');
}

// Cambiar zoom del cropper
function cambiarZoomCrop(valor) {
    if (!cropperAdmin) return;
    const zoom = parseFloat(valor);
    document.getElementById('cropZoomValue').textContent = zoom.toFixed(1) + 'x';

    // Obtener zoom actual y calcular diferencia
    const imageData = cropperAdmin.getImageData();
    if (imageData) {
        // Zoom relativo: escalar la imagen
        cropperAdmin.zoomTo(zoom * imageData.scaleX);
    }
}

// Resetear cropper a estado inicial
function resetearCrop() {
    if (!cropperAdmin) return;
    cropperAdmin.reset();
    document.getElementById('cropZoomSlider').value = 1;
    document.getElementById('cropZoomValue').textContent = '1.0x';
    document.getElementById('cropAspectRatio').value = '1';
    cropperAdmin.setAspectRatio(1);
    showNotification('✅ Recorte reseteado', 'success');
}

// Ajustar automáticamente para centrar en el rostro (centro de la imagen)
function ajustarCaraAutomatico() {
    if (!cropperAdmin) return;

    const containerData = cropperAdmin.getContainerData();
    const imageData = cropperAdmin.getImageData();
    const cropBoxData = cropperAdmin.getCropBoxData();

    if (!containerData || !imageData || !cropBoxData) return;

    // Centrar el crop box en el centro de la imagen
    const centerX = imageData.left + imageData.width / 2;
    const centerY = imageData.top + imageData.height / 2;

    // Usar 70% del ancho/alto de la imagen como tamaño del crop box
    const newWidth = Math.min(imageData.width, imageData.height) * 0.7;
    const newHeight = newWidth; // Mantener cuadrado por defecto

    cropperAdmin.setCropBoxData({
        left: centerX - newWidth / 2,
        top: centerY - newHeight / 2,
        width: newWidth,
        height: newHeight
    });

    showNotification('✅ Recorte centrado en el rostro', 'success');
}

function eliminarFotoAdmin() {
    const fileInput = document.getElementById('fotoCedulaAdmin');
    const previewDiv = document.getElementById('previewFotoAdmin');
    fileInput.value = '';
    previewDiv.style.display = 'none';
    document.getElementById('cropContainerAdmin').style.display = 'none';
    if (cropperAdmin) {
        cropperAdmin.destroy();
        cropperAdmin = null;
    }
}

// Guardar foto en el registro del ciudadano
async function guardarFotoCiudadano() {
    if (!ciudadanoParaFoto) {
        showNotification('⚠️ No hay ciudadano seleccionado', 'warning');
        return;
    }

    const fileInput = document.getElementById('fotoCedulaAdmin');
    let fotoUrl = ciudadanoParaFoto.data.fotoUrl || null;

    if (fileInput.files && fileInput.files.length > 0) {
        try {
            showLoading('Subiendo foto a Cloudinary...');
            fotoUrl = await subirImagenCloudinary(fileInput.files[0]);
            hideLoading();
            showNotification('✅ Foto subida', 'success', 2000);
        } catch (error) {
            hideLoading();
            showNotification('❌ Error al subir la foto: ' + error.message, 'error');
            return;
        }
    } else if (!fotoUrl) {
        showNotification('⚠️ Seleccione una foto para subir', 'warning');
        return;
    }

    if (!usandoFirebase || !db) {
        showNotification('❌ Sin conexión a Firebase', 'error');
        return;
    }

    try {
        await db.ref('censo/' + ciudadanoParaFoto.key).update({ fotoUrl: fotoUrl });
        showNotification('✅ Foto guardada en el registro', 'success');

        // Actualizar preview con la foto guardada
        document.getElementById('previewImgAdmin').src = fotoUrl;
        document.getElementById('fotoInfoAdmin').textContent = '📷 Foto guardada correctamente';
        ciudadanoParaFoto.data.fotoUrl = fotoUrl;
        mostrarInfoCiudadanoFoto(ciudadanoParaFoto.data);

        // Limpiar input
        fileInput.value = '';
        cargarListaFotosAsignadas();

    } catch (error) {
        showNotification('❌ Error al guardar: ' + error.message, 'error');
    }
}

// Cargar lista de TODOS los encuestados (con y sin foto)
function cargarListaFotosAsignadas() {
    var container = document.getElementById('listaFotosAsignadas');
    var listaContainer = document.getElementById('listaConFotoAdmin');
    if (!container || !listaContainer) return;

    try {
        var items = Object.values(censoCache).filter(function(d) {
            return d && typeof d === 'object';
        });

        if (items.length === 0) {
            listaContainer.style.display = 'none';
            container.innerHTML = '<p style="color:var(--gray-dark);padding:10px;">No hay encuestados registrados</p>';
            return;
        }

        listaContainer.style.display = 'block';
        container.innerHTML = '';

        items.sort(function(a, b) {
            return safeString(a.nombre).localeCompare(safeString(b.nombre));
        });

        var conFoto = items.filter(function(d) { return d.fotoUrl && d.fotoUrl.trim() !== ''; }).length;
        var sinFoto = items.length - conFoto;

        // Header con resumen
        var headerDiv = document.createElement('div');
        headerDiv.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:10px;background:#f8f9fa;border-radius:6px;margin-bottom:10px;font-size:0.85rem;';
        headerDiv.innerHTML = `
            <span><strong>Total encuestados:</strong> ${items.length} | <span style="color:green;">✅ Con foto: ${conFoto}</span> | <span style="color:#dc3545;">❌ Sin foto: ${sinFoto}</span></span>
            <button onclick="filtrarListaFotos('todos')" class="btn-action active" style="font-size:0.75rem;padding:4px 10px;margin:0 2px;">Todos</button>
            <button onclick="filtrarListaFotos('confoto')" class="btn-action" style="font-size:0.75rem;padding:4px 10px;margin:0 2px;">Con Foto</button>
            <button onclick="filtrarListaFotos('sinfoto')" class="btn-action" style="font-size:0.75rem;padding:4px 10px;margin:0 2px;">Sin Foto</button>
        `;
        container.appendChild(headerDiv);

        // Lista
        var listDiv = document.createElement('div');
        listDiv.id = 'listaFotosItems';
        container.appendChild(listDiv);

        // Guardar items globalmente para filtrado
        window._todosLosEncuestados = items;

        renderizarListaEncuestados(items);

    } catch (e) {
        console.error('Error en cargarListaFotosAsignadas:', e);
    }
}

// Renderizar lista de encuestados
function renderizarListaEncuestados(items) {
    var listDiv = document.getElementById('listaFotosItems');
    if (!listDiv) return;

    listDiv.innerHTML = '';

    items.forEach(function(item) {
        var key = Object.keys(censoCache).find(function(k) { return censoCache[k] === item; });
        var tipoDoc = item.tipoDocumento ? safeString(item.tipoDocumento).toUpperCase() : 'CÉDULA';
        var tieneFoto = item.fotoUrl && item.fotoUrl.trim() !== '';

        var div = document.createElement('div');
        div.className = 'list-item' + (tieneFoto ? '' : ' sin-foto');
        div.style.cssText = 'border-left: 4px solid ' + (tieneFoto ? '#28a745' : '#dc3545');
        div.innerHTML = `
            <div class="item-info" style="display:flex;align-items:center;gap:10px;">
                ${tieneFoto ?
                    '<img src="' + item.fotoUrl + '" style="width:40px;height:40px;border-radius:4px;object-fit:cover;">' :
                    '<div style="width:40px;height:40px;border-radius:4px;background:#e9ecef;display:flex;align-items:center;justify-content:center;color:#999;font-size:0.7rem;"><i class="fas fa-camera"></i></div>'
                }
                <div>
                    <span class="name">${safeString(item.nombre)}</span>
                    <span class="detail">📋 ${tipoDoc}: ${safeString(item.cedula)} | ${safeString(item.sector)}, Bloque ${safeString(item.bloque)}</span>
                    <span class="detail">🔢 N° Cuadernillo: ${item.numeroSecuencia || 0}</span>
                    <span class="detail" style="color: ${tieneFoto ? 'green' : '#dc3545'};font-weight:600;">
                        ${tieneFoto ? '<i class="fas fa-check-circle"></i> Con foto' : '<i class="fas fa-times-circle"></i> Sin foto'}
                    </span>
                </div>
            </div>
            <div class="item-actions">
                <button class="${tieneFoto ? 'btn-edit' : 'btn-primary'}" onclick="cargarParaEditarFoto('${key}')" style="width:auto;padding:6px 12px;font-size:0.8rem;">
                    <i class="fas fa-${tieneFoto ? 'edit' : 'camera'}"></i> ${tieneFoto ? 'Editar Foto' : 'Agregar Foto'}
                </button>
            </div>
        `;
        listDiv.appendChild(div);
    });
}

// Filtrar lista de fotos
function filtrarListaFotos(filtro) {
    var items = window._todosLosEncuestados || [];
    var filtrados = items;

    if (filtro === 'confoto') {
        filtrados = items.filter(function(d) { return d.fotoUrl && d.fotoUrl.trim() !== ''; });
    } else if (filtro === 'sinfoto') {
        filtrados = items.filter(function(d) { return !d.fotoUrl || d.fotoUrl.trim() === ''; });
    }

    // Actualizar botones activos
    document.querySelectorAll('#listaFotosAsignadas .btn-action').forEach(function(btn) {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');

    renderizarListaEncuestados(filtrados);
}

// Cargar ciudadano para editar su foto
function cargarParaEditarFoto(key) {
    var data = censoCache[key];
    if (!data) {
        showNotification('❌ No se encontraron datos', 'error');
        return;
    }

    ciudadanoParaFoto = { key: key, data: data };
    mostrarInfoCiudadanoFoto(data);
    document.getElementById('resultadoBusquedaFoto').style.display = 'block';

    if (data.fotoUrl) {
        document.getElementById('previewImgAdmin').src = data.fotoUrl;
        document.getElementById('previewFotoAdmin').style.display = 'block';
        document.getElementById('fotoInfoAdmin').textContent = '📷 Foto actual - Seleccione nueva para reemplazar';
    } else {
        document.getElementById('previewFotoAdmin').style.display = 'none';
        document.getElementById('fotoInfoAdmin').textContent = '';
    }

    // Limpiar inputs de búsqueda
    document.getElementById('buscarCedulaFoto').value = '';
    document.getElementById('buscarNombreFoto').value = '';

    showNotification('📝 Editando foto de ' + data.nombre, 'info', 3000);
}

function eliminarVotante(key) {
    if (!confirm('⚠️ ¿Eliminar este votante?')) return;
    ejecutarConLoading(function() {
        if (usandoFirebase && db) {
            db.ref('votantes/' + key).remove()
                .then(function() { showNotification('✅ Votante eliminado', 'success'); })
                .catch(function(error) { showNotification('❌ Error: ' + error.message, 'error'); });
        }
    }, 'Eliminando votante...');
}

// ============================================================
// ESTADÍSTICAS
// ============================================================
function actualizarEstadisticas() {
    try {
        var totalCensados = Object.keys(censoCache).length;
        var totalMisCensados = 0;
        var totalVotantes = Object.keys(votantesCache).length;
        var totalBloques = Object.keys(bloquesCache).length;

        var esEncuestador = currentUser && currentUser.role !== 'admin' && currentUser.name;

        if (esEncuestador) {
            var misItems = Object.values(censoCache).filter(function(d) {
                return d && normalizar(d.encuestador) === normalizar(currentUser.name);
            });
            totalMisCensados = misItems.length;
            if (currentUser.sector) {
                var itemsSector = Object.values(censoCache).filter(function(d) { return d && d.sector === currentUser.sector; });
                totalCensados = itemsSector.length;
            } else {
                totalCensados = misItems.length;
            }
            totalVotantes = 0;
            totalBloques = 0;
        }

        var elTotalCensados = document.getElementById('totalCensados');
        var elTotalMis = document.getElementById('totalMisCensados');
        var elTotalVotantes = document.getElementById('totalVotantes');
        var elTotalBloques = document.getElementById('totalBloques');

        // Ocultar/mostrar tarjetas según rol
        var cardVotantes = elTotalVotantes ? elTotalVotantes.closest('.stat-card') : null;
        var cardBloques = elTotalBloques ? elTotalBloques.closest('.stat-card') : null;

        if (cardVotantes) cardVotantes.style.display = esEncuestador ? 'none' : 'flex';
        if (cardBloques) cardBloques.style.display = esEncuestador ? 'none' : 'flex';

        if (elTotalCensados) elTotalCensados.textContent = totalCensados;
        if (elTotalMis) elTotalMis.textContent = totalMisCensados;
        if (elTotalVotantes) elTotalVotantes.textContent = totalVotantes;
        if (elTotalBloques) elTotalBloques.textContent = totalBloques;
    } catch (e) {
        console.error('Error en actualizarEstadisticas:', e);
    }
}

// ============================================================
// REPORTES
// ============================================================
document.getElementById('reportType').addEventListener('change', function() {
    var tipo = this.value;
    document.getElementById('reportBloqueGroup').style.display = tipo === 'bloque' ? 'block' : 'none';
    document.getElementById('reportSectorGroup').style.display = tipo === 'sector' ? 'block' : 'none';
    if (tipo === 'bloque' || tipo === 'sector') {
        cargarSelectoresReporte();
    }
});

function cargarSelectoresReporte() {
    var selectBloque = document.getElementById('reportBloque');
    var selectSector = document.getElementById('reportSector');
    if (!selectBloque) return;
    
    var ordenRomanos = ['I','II','III','IV','V','VI','VII','VIII','IX','X'];
    var bloques = Object.keys(bloquesCache).sort(function(a, b) {
        var ia = ordenRomanos.indexOf(a);
        var ib = ordenRomanos.indexOf(b);
        if (ia === -1) ia = 999;
        if (ib === -1) ib = 999;
        return ia - ib;
    });
    
    selectBloque.innerHTML = '<option value="">Seleccionar</option>';
    bloques.forEach(function(b) {
        var opt = document.createElement('option');
        opt.value = b;
        opt.textContent = '🏛️ Bloque ' + b;
        selectBloque.appendChild(opt);
    });
    
    selectSector.innerHTML = '<option value="">Seleccionar</option>';
    Object.keys(bloquesCache).forEach(function(bloque) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) return;
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = safeString(s.sector);
            selectSector.appendChild(opt);
        });
    });
}

document.getElementById('reportBloque').addEventListener('change', function() {
    var bloque = this.value;
    var sectorSelect = document.getElementById('reportSector');
    sectorSelect.innerHTML = '<option value="">Seleccionar</option>';
    if (bloque && bloquesCache[bloque]) {
        var sectores = bloquesCache[bloque] || [];
        if (!Array.isArray(sectores)) sectores = [];
        sectores.forEach(function(s) {
            if (!s) return;
            var opt = document.createElement('option');
            opt.value = safeString(s.sector);
            opt.textContent = safeString(s.sector);
            sectorSelect.appendChild(opt);
        });
    }
});

function cargarDatosReporte() {
    cargarSelectoresReporte();
}

function getColumnasSeleccionadas() {
    var checkboxes = document.querySelectorAll('.col-check:checked');
    var columnas = [];
    checkboxes.forEach(function(cb) { columnas.push(cb.value); });
    return columnas;
}

// ============================================================
// GENERAR CUADERNILLO PDF
// ============================================================
function generarCuadernillo(conMarcaDeAgua) {
    var columnas = getColumnasSeleccionadas();
    if (columnas.length === 0) {
        showNotification('⚠️ Seleccione al menos una columna', 'warning');
        return;
    }
    
    var datos = Object.values(censoCache).filter(function(d) { return d && typeof d === 'object'; });
    var titulo = 'Todos los Sectores';
    
    if (currentUser && currentUser.role !== 'admin' && currentUser.sector) {
        datos = datos.filter(function(d) { return d.sector === currentUser.sector; });
        titulo = 'Sector: ' + currentUser.sector;
    } else {
        var reportType = document.getElementById('reportType').value;
        if (reportType === 'bloque') {
            var bloque = document.getElementById('reportBloque').value;
            if (!bloque) { showNotification('⚠️ Seleccione un bloque', 'warning'); return; }
            datos = datos.filter(function(d) { return d.bloque === bloque; });
            titulo = 'Bloque ' + bloque;
        } else if (reportType === 'sector') {
            var sector = document.getElementById('reportSector').value;
            if (!sector) { showNotification('⚠️ Seleccione un sector', 'warning'); return; }
            datos = datos.filter(function(d) { return d.sector === sector; });
            titulo = 'Sector: ' + sector;
        }
        
        var fechaDesde = document.getElementById('reportFechaDesde').value;
        var fechaHasta = document.getElementById('reportFechaHasta').value;
        if (fechaDesde) {
            var desde = new Date(fechaDesde).getTime();
            datos = datos.filter(function(d) { return new Date(d.fecha || 0).getTime() >= desde; });
        }
        if (fechaHasta) {
            var hasta = new Date(fechaHasta).getTime() + 86400000;
            datos = datos.filter(function(d) { return new Date(d.fecha || 0).getTime() <= hasta; });
        }
        
        var orderBy = document.getElementById('reportOrderBy').value;
        var orderDir = document.getElementById('reportOrderDir').value;
        datos.sort(function(a, b) {
            var valA = safeString(a && a[orderBy]);
            var valB = safeString(b && b[orderBy]);
            if (orderBy === 'fecha') {
                valA = new Date(a.fecha || 0).getTime();
                valB = new Date(b.fecha || 0).getTime();
                return orderDir === 'asc' ? valA - valB : valB - valA;
            }
            var cmp = valA.localeCompare(valB);
            return orderDir === 'asc' ? cmp : -cmp;
        });
    }
    
    if (datos.length === 0) {
        showNotification('⚠️ No hay datos para el reporte', 'warning');
        return;
    }
    
    marcaDeAguaActiva = conMarcaDeAgua;
    mostrarVistaPreviaCuadernillo(datos, titulo, columnas);
    exportarCuadernilloPDF(datos, titulo, columnas, conMarcaDeAgua);
}

function refrescarVistaPrevia() {
    var columnas = getColumnasSeleccionadas();
    if (columnas.length === 0) {
        showNotification('⚠️ Seleccione al menos una columna', 'warning');
        return;
    }

    var datos = Object.values(censoCache).filter(function(d) { return d && typeof d === 'object'; });
    var titulo = 'Todos los Sectores';

    if (currentUser && currentUser.role !== 'admin' && currentUser.sector) {
        datos = datos.filter(function(d) { return d.sector === currentUser.sector; });
        titulo = 'Sector: ' + currentUser.sector;
    } else {
        var reportType = document.getElementById('reportType').value;
        if (reportType === 'bloque') {
            var bloque = document.getElementById('reportBloque').value;
            if (!bloque) { showNotification('⚠️ Seleccione un bloque', 'warning'); return; }
            datos = datos.filter(function(d) { return d.bloque === bloque; });
            titulo = 'Bloque ' + bloque;
        } else if (reportType === 'sector') {
            var sector = document.getElementById('reportSector').value;
            if (!sector) { showNotification('⚠️ Seleccione un sector', 'warning'); return; }
            datos = datos.filter(function(d) { return d.sector === sector; });
            titulo = 'Sector: ' + sector;
        }

        var fechaDesde = document.getElementById('reportFechaDesde').value;
        var fechaHasta = document.getElementById('reportFechaHasta').value;
        if (fechaDesde) {
            var desde = new Date(fechaDesde).getTime();
            datos = datos.filter(function(d) { return new Date(d.fecha || 0).getTime() >= desde; });
        }
        if (fechaHasta) {
            var hasta = new Date(fechaHasta).getTime() + 86400000;
            datos = datos.filter(function(d) { return new Date(d.fecha || 0).getTime() <= hasta; });
        }

        var orderBy = document.getElementById('reportOrderBy').value;
        var orderDir = document.getElementById('reportOrderDir').value;
        datos.sort(function(a, b) {
            var valA = safeString(a && a[orderBy]);
            var valB = safeString(b && b[orderBy]);
            if (orderBy === 'fecha') {
                valA = new Date(a.fecha || 0).getTime();
                valB = new Date(b.fecha || 0).getTime();
                return orderDir === 'asc' ? valA - valB : valB - valA;
            }
            var cmp = valA.localeCompare(valB);
            return orderDir === 'asc' ? cmp : -cmp;
        });
    }

    if (datos.length === 0) {
        showNotification('⚠️ No hay datos para la vista previa', 'warning');
        return;
    }

    // Resetear marca de agua para vista previa (sin marca por defecto)
    marcaDeAguaActiva = false;
    mostrarVistaPreviaCuadernillo(datos, titulo, columnas);
    showNotification('✅ Vista previa actualizada', 'success');
}

function mostrarVistaPreviaCuadernillo(datos, titulo, columnas) {
    var container = document.getElementById('reportPreview');
    if (!container) return;
    
    var headersMap = {
        no: 'No.', tipoDocumento: 'Tipo Doc.', cedula: 'Cédula', nombre: 'Nombre',
        nacionalidad: 'Nacionalidad', sexo: 'Sexo', telefono: 'Teléfono',
        direccion: 'Dirección', sector: 'Sector', bloque: 'Bloque', calle: 'Calle',
        foto: '📸 Foto', firma: 'FIRMA'
    };
    
    var html = `
        <div class="preview-container">
            <div class="preview-header">
                <h3 style="font-size:1.1rem;">JUNTA MUNICIPAL SAN LUIS</h3>
                <div style="font-size:0.75rem;">RNC: 4-30-017809</div>
                <div style="font-size:0.75rem;">MUNICIPIO: SANTO DOMINGO ESTE - PROVINCIA: SANTO DOMINGO</div>
                <div style="font-size:0.75rem;">DEPARTAMENTO DE ASUNTOS COMUNITARIOS</div>
                <div class="preview-title" style="font-size:0.95rem;font-weight:bold;color:#B8860B;">REPORTE DE CENSO ELECTORAL - CUADERNILLO</div>
                ${marcaDeAguaActiva ? '<div style="color:#B8860B;font-weight:bold;font-size:0.85rem;">🔷 CON MARCA DE AGUA</div>' : ''}
            </div>
            <div class="preview-info" style="font-size:0.8rem;">
                <span><strong>Reporte:</strong> ${titulo}</span>
                <span><strong>Total:</strong> ${datos.length} registros</span>
                <span><strong>Fecha:</strong> ${new Date().toLocaleDateString()}</span>
            </div>
            <div class="preview-table-wrapper">
                <table class="preview-table" style="width:100%;border-collapse:collapse;font-size:0.7rem;">
                    <thead><tr>
                        <th style="width:3%;font-size:0.6rem;">No.</th>
                        <th style="width:12%;font-size:0.6rem;">📸 Foto</th>
    `;
    
    columnas.forEach(function(col) {
        if (col !== 'foto') {
            var ancho = col === 'nombre' ? '14%' : (col === 'direccion' ? '14%' : '9%');
            html += '<th style="width:' + ancho + ';font-size:0.6rem;">' + (headersMap[col] || col) + '</th>';
        }
    });
    
    html += '<th style="width:10%;text-align:center;font-size:0.6rem;">FIRMA</th>';
    html += '</tr></thead><tbody>';
    
    var limit = Math.min(datos.length, 10);
    for (var i = 0; i < limit; i++) {
        var d = datos[i];
        var tipoDoc = d.tipoDocumento ? safeString(d.tipoDocumento).toUpperCase() : 'CÉDULA';
        html += '<tr style="border-bottom:1px solid #eee;">';
        html += '<td style="text-align:center;padding:6px;font-size:0.65rem;">' + (i + 1) + '</td>';
        html += '<td style="text-align:center;padding:6px;">' + (d.fotoUrl ? `<img src="${d.fotoUrl}" style="width:50px;height:50px;border-radius:4px;object-fit:cover;border:1px solid #ccc;">` : '📷') + '</td>';
        columnas.forEach(function(col) {
            if (col !== 'foto') {
                var valor = safeString(d[col]);
                if (col === 'tipoDocumento') {
                    valor = tipoDoc;
                } else if (col !== 'cedula' && col !== 'telefono') {
                    valor = valor.toUpperCase();
                }
                html += '<td style="padding:6px;font-size:0.65rem;">' + valor + '</td>';
            }
        });
        html += '<td style="text-align:center;padding:6px;"><div style="border-bottom:2px solid #333;height:20px;margin:0 auto;width:80%;"></div></td>';
        html += '</tr>';
    }
    
    if (datos.length > 10) {
        html += '<tr><td colspan="' + (columnas.length + 2) + '" style="text-align:center;color:var(--gray-dark);padding:10px;font-size:0.7rem;">';
        html += '... y ' + (datos.length - 10) + ' registros más';
        html += '</td></tr>';
    }
    
    html += `
                </tbody></table>
            </div>
            <div style="display:flex;justify-content:space-around;margin-top:20px;padding-top:15px;border-top:2px solid #B8860B;">
                <div style="text-align:center;">
                    <div style="border-bottom:1px solid #000;height:30px;width:150px;margin:0 auto;"></div>
                    <strong style="font-size:0.85rem;">Francisco Lorenzo</strong>
                    <div style="font-size:0.7rem;color:#6b7a8f;">DIRECTOR</div>
                </div>
                <div style="text-align:center;">
                    <div style="border-bottom:1px solid #000;height:30px;width:150px;margin:0 auto;"></div>
                    <strong style="font-size:0.85rem;">Domingo Carsado</strong>
                    <div style="font-size:0.7rem;color:#6b7a8f;">ENCARGADO</div>
                </div>
            </div>
        </div>
    `;
    container.innerHTML = html;
}

function exportarCuadernilloPDF(datos, titulo, columnas, conMarcaDeAgua) {
    try {
        if (typeof window.jspdf === 'undefined') {
            showNotification('❌ jspdf no está cargada', 'error');
            return;
        }
        var jsPDF = window.jspdf.jsPDF;
        if (!jsPDF) {
            showNotification('❌ Error al cargar jspdf', 'error');
            return;
        }

        var doc = new jsPDF('p', 'mm', 'letter');
        var pageWidth = doc.internal.pageSize.getWidth();
        var pageHeight = doc.internal.pageSize.getHeight();
        var margin = 6;
        var pageNumber = 1;

        var columnGap = 2;
        var columnWidth = ((pageWidth - (margin * 2) - columnGap) / 2);
        var leftColumnX = margin;
        var rightColumnX = margin + columnWidth + columnGap;
        var recordHeight = 42; // AUMENTADO de 32 a 42 para más espacio en dirección
        var photoWidth = 18;
        var photoHeight = 24;
        var mostrarFoto = columnas.indexOf('foto') !== -1;
        
        function dibujarEncabezado() {
            var logoImg = '';
            try {
                var logoElement = document.querySelector('.nav-logo');
                if (logoElement && logoElement.src) logoImg = logoElement.src;
            } catch (e) {}
            
            if (logoImg) {
                try { doc.addImage(logoImg, 'PNG', margin, 4, 14, 14); } catch (e) {}
            }
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.text('JUNTA MUNICIPAL SAN LUIS', margin + 17, 7);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.5);
            doc.text('MUNICIPIO SANTO DOMINGO ESTE', margin + 17, 10.5);
            doc.text('RNC: 4-30-017809', margin + 17, 14);
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.text('REPORTE DE CENSO ELECTORAL', pageWidth / 2, 10, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.5);
            doc.text('CUADERNILLO - ' + safeString(titulo).toUpperCase(), pageWidth / 2, 15, { align: 'center' });
            
            if (conMarcaDeAgua) {
                doc.setTextColor(184, 134, 11);
                doc.setFontSize(5);
                doc.text('🔷 DOCUMENTO CON MARCA DE AGUA', pageWidth / 2, 19, { align: 'center' });
                doc.setTextColor(0, 0, 0);
            }
            
            doc.setFontSize(5.5);
            doc.text('TOTAL: ' + datos.length + ' REGISTROS', pageWidth / 2, 23, { align: 'center' });
            
            var pageBoxWidth = 24;
            var pageBoxHeight = 13;
            var pageBoxX = pageWidth - margin - pageBoxWidth;
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.3);
            doc.rect(pageBoxX, 4, pageBoxWidth, pageBoxHeight);
            doc.setFontSize(4.5);
            doc.text('PÁGINA', pageBoxX + pageBoxWidth / 2, 8.5, { align: 'center' });
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            var numeroPagina = String(pageNumber).padStart(4, '0');
            doc.text(numeroPagina, pageBoxX + pageBoxWidth / 2, 15, { align: 'center' });
            
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.4);
            doc.line(margin, 26, pageWidth - margin, 26);
            
            return 28;
        }
        
        function esImagenValida(url) {
            if (!url) return false;
            if (typeof url !== 'string') return false;
            var urlLower = url.toLowerCase();
            if (urlLower.includes('logo') || urlLower.includes('anguilla') || urlLower.includes('lottery')) return false;
            return true;
        }
        
        function dibujarFoto(persona, x, y) {
            doc.setDrawColor(120, 120, 120);
            doc.setLineWidth(0.3);
            doc.rect(x, y, photoWidth, photoHeight);
            
            if (!esImagenValida(persona.fotoUrl)) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(5);
                doc.text('SIN FOTO', x + photoWidth / 2, y + photoHeight / 2, { align: 'center' });
                return;
            }
            
            try {
                var formato = 'JPEG';
                var fotoLower = persona.fotoUrl.toLowerCase();
                if (fotoLower.includes('png') || persona.fotoUrl.startsWith('data:image/png')) formato = 'PNG';
                doc.addImage(persona.fotoUrl, formato, x + 0.5, y + 0.5, photoWidth - 1, photoHeight - 1);
            } catch (error) {
                doc.setFontSize(5);
                doc.text('SIN FOTO', x + photoWidth / 2, y + photoHeight / 2, { align: 'center' });
            }
        }
        
        function dibujarElector(persona, x, y, numero) {
            doc.setDrawColor(150, 150, 150);
            doc.setLineWidth(0.25);
            doc.rect(x, y, columnWidth, recordHeight);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5);
            doc.text(String(numero), x + columnWidth - 2, y + 4, { align: 'right' });

            var photoX = x + 2;
            var photoY = y + 3;

            if (mostrarFoto) {
                dibujarFoto(persona, photoX, photoY);
            } else {
                doc.setDrawColor(120, 120, 120);
                doc.setLineWidth(0.3);
                doc.rect(photoX, photoY, photoWidth, photoHeight);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(5);
                doc.text('SIN FOTO', photoX + photoWidth / 2, photoY + photoHeight / 2, { align: 'center' });
            }

            var dataX = photoX + photoWidth + 3;
            var dataWidth = columnWidth - photoWidth - 8;

            var tipoDoc = persona.tipoDocumento ? safeString(persona.tipoDocumento).toUpperCase() : 'CÉDULA';
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6);
            doc.text(tipoDoc + ': ' + (safeString(persona.cedula) || 'N/A'), dataX, y + 7);

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            var nombre = (safeString(persona.nombre) || 'SIN NOMBRE').toUpperCase();
            var nombreLines = doc.splitTextToSize(nombre, dataWidth);
            var nombreY = y + 12;
            for (var i = 0; i < Math.min(nombreLines.length, 2); i++) {
                doc.text(nombreLines[i], dataX, nombreY);
                nombreY += 4.5;
            }

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5);
            doc.text('Nacionalidad: ' + (safeString(persona.nacionalidad) || 'N/A').toUpperCase(), dataX, y + 18);

            if (persona.direccion) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(5);
                var direccion = safeString(persona.direccion).toUpperCase();
                var dirLines = doc.splitTextToSize(direccion, dataWidth);
                var dirY = y + 22;
                // Permitir hasta 4 líneas de dirección (antes 2)
                var maxDirLines = Math.min(dirLines.length, 4);
                for (var d = 0; d < maxDirLines; d++) {
                    doc.text(dirLines[d], dataX, dirY);
                    dirY += 4;
                }
            }

            if (persona.telefono) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(5);
                doc.text('Tel: ' + safeString(persona.telefono), dataX, y + recordHeight - 6);
            }

            var firmaX = x + columnWidth - 20;
            var firmaY = y + recordHeight - 6;
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.4);
            doc.line(firmaX, firmaY, firmaX + 16, firmaY);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(4.5);
            doc.text('FIRMA', firmaX + 8, firmaY + 4, { align: 'center' });
        }
        
        function dibujarPiePagina() {
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.2);
            doc.line(margin, pageHeight - 8, pageWidth - margin, pageHeight - 8);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5);
            var totalPaginas = Math.ceil(datos.length / (Math.floor((pageHeight - 28 - 10) / recordHeight) * 2));
            doc.text('Página ' + pageNumber + ' de ' + totalPaginas, pageWidth / 2, pageHeight - 4, { align: 'center' });
            
            if (conMarcaDeAgua) {
                doc.setTextColor(184, 134, 11);
                doc.setFontSize(4.5);
                doc.text('DOCUMENTO OFICIAL - JUNTA MUNICIPAL SAN LUIS', pageWidth / 2, pageHeight - 1, { align: 'center' });
                doc.setTextColor(0, 0, 0);
            }
        }
        
        var headerStartY = 28;
        var footerSpace = 10;
        var usableHeight = pageHeight - headerStartY - footerSpace;
        var recordsPerColumn = Math.floor(usableHeight / recordHeight);
        if (recordsPerColumn < 1) recordsPerColumn = 1;
        
        var currentIndex = 0;
        
        while (currentIndex < datos.length) {
            if (pageNumber > 1) {
                doc.addPage();
                if (conMarcaDeAgua) {
                    doc.setTextColor(200, 200, 200);
                    doc.setFontSize(60);
                    doc.setFont('helvetica', 'bold');
                    doc.text('CONFIDENCIAL', pageWidth / 2, pageHeight / 2, { align: 'center', angle: 45 });
                    doc.setTextColor(0, 0, 0);
                }
            }
            
            var startY = dibujarEncabezado();
            
            for (var izquierda = 0; izquierda < recordsPerColumn; izquierda++) {
                if (currentIndex >= datos.length) break;
                var y = startY + (izquierda * recordHeight);
                dibujarElector(datos[currentIndex], leftColumnX, y, currentIndex + 1);
                currentIndex++;
            }
            
            for (var derecha = 0; derecha < recordsPerColumn; derecha++) {
                if (currentIndex >= datos.length) break;
                var y = startY + (derecha * recordHeight);
                dibujarElector(datos[currentIndex], rightColumnX, y, currentIndex + 1);
                currentIndex++;
            }
            
            dibujarPiePagina();
            pageNumber++;
        }
        
        var fechaActual = new Date().toISOString().slice(0, 10);
        var nombreArchivo = 'Cuadernillo_Censo_JMSL_' + safeString(titulo).replace(/\s/g, '_') + '_' + fechaActual;
        if (conMarcaDeAgua) nombreArchivo += '_CON_MARCA_AGUA';
        nombreArchivo += '.pdf';
        
        doc.save(nombreArchivo);
        showNotification('✅ Cuadernillo PDF generado' + (conMarcaDeAgua ? ' (CON MARCA DE AGUA)' : ''), 'success');
        
    } catch (error) {
        console.error('Error al generar PDF:', error);
        showNotification('❌ Error al generar PDF: ' + error.message, 'error');
    }
}

// ============================================================
// REPORTE DE VOTANTES
// ============================================================
function generarReporteVotantes() {
    var items = Object.values(votantesCache).filter(function(v) { return v && typeof v === 'object'; });
    
    if (items.length === 0) {
        showNotification('⚠️ No hay votantes registrados', 'warning');
        return;
    }
    
    items.sort(function(a, b) {
        var sectorA = safeString(a && a.sector).toUpperCase();
        var sectorB = safeString(b && b.sector).toUpperCase();
        if (sectorA < sectorB) return -1;
        if (sectorA > sectorB) return 1;
        var bloqueA = safeString(a && a.bloque);
        var bloqueB = safeString(b && b.bloque);
        if (bloqueA < bloqueB) return -1;
        if (bloqueA > bloqueB) return 1;
        return safeString(a && a.nombre).localeCompare(safeString(b && b.nombre));
    });
    
    try {
        if (typeof window.jspdf === 'undefined') {
            showNotification('❌ jspdf no está cargada', 'error');
            return;
        }
        var jsPDF = window.jspdf.jsPDF;
        if (!jsPDF) {
            showNotification('❌ Error al cargar jspdf', 'error');
            return;
        }
        
        var doc = new jsPDF('p', 'mm', 'letter');
        var pageWidth = doc.internal.pageSize.getWidth();
        var pageHeight = doc.internal.pageSize.getHeight();
        var margin = 6;
        var pageNumber = 1;
        
        var columnGap = 2;
        var columnWidth = ((pageWidth - (margin * 2) - columnGap) / 2);
        var leftColumnX = margin;
        var rightColumnX = margin + columnWidth + columnGap;
        var recordHeight = 30;
        var photoWidth = 18;
        var photoHeight = 22;
        
        function dibujarEncabezado() {
            var logoImg = '';
            try {
                var logoElement = document.querySelector('.nav-logo');
                if (logoElement && logoElement.src) logoImg = logoElement.src;
            } catch (e) {}
            
            if (logoImg) {
                try { doc.addImage(logoImg, 'PNG', margin, 4, 14, 14); } catch (e) {}
            }
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.text('JUNTA MUNICIPAL SAN LUIS', margin + 17, 7);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.5);
            doc.text('MUNICIPIO SANTO DOMINGO ESTE', margin + 17, 10.5);
            doc.text('RNC: 4-30-017809', margin + 17, 14);
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.text('LISTA DE VOTANTES', pageWidth / 2, 10, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.5);
            doc.text('REGISTRO DE ELECTORES QUE VOTARON', pageWidth / 2, 15, { align: 'center' });
            
            doc.setFontSize(5.5);
            doc.text('TOTAL: ' + items.length + ' VOTANTES', pageWidth / 2, 20, { align: 'center' });
            
            var pageBoxWidth = 24;
            var pageBoxHeight = 13;
            var pageBoxX = pageWidth - margin - pageBoxWidth;
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.3);
            doc.rect(pageBoxX, 4, pageBoxWidth, pageBoxHeight);
            doc.setFontSize(4.5);
            doc.text('PÁGINA', pageBoxX + pageBoxWidth / 2, 8.5, { align: 'center' });
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            var numeroPagina = String(pageNumber).padStart(4, '0');
            doc.text(numeroPagina, pageBoxX + pageBoxWidth / 2, 15, { align: 'center' });
            
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.4);
            doc.line(margin, 23, pageWidth - margin, 23);
            
            return 25;
        }
        
        function esImagenValida(url) {
            if (!url) return false;
            if (typeof url !== 'string') return false;
            var urlLower = url.toLowerCase();
            if (urlLower.includes('logo') || urlLower.includes('anguilla') || urlLower.includes('lottery')) return false;
            return true;
        }
        
        function dibujarFoto(persona, x, y) {
            doc.setDrawColor(120, 120, 120);
            doc.setLineWidth(0.3);
            doc.rect(x, y, photoWidth, photoHeight);
            
            if (!esImagenValida(persona.fotoUrl)) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(5);
                doc.text('SIN FOTO', x + photoWidth / 2, y + photoHeight / 2, { align: 'center' });
                return;
            }
            
            try {
                var formato = 'JPEG';
                var fotoLower = persona.fotoUrl.toLowerCase();
                if (fotoLower.includes('png') || persona.fotoUrl.startsWith('data:image/png')) formato = 'PNG';
                doc.addImage(persona.fotoUrl, formato, x + 0.5, y + 0.5, photoWidth - 1, photoHeight - 1);
            } catch (error) {
                doc.setFontSize(5);
                doc.text('SIN FOTO', x + photoWidth / 2, y + photoHeight / 2, { align: 'center' });
            }
        }
        
        function dibujarVotante(persona, x, y, numero) {
            doc.setDrawColor(150, 150, 150);
            doc.setLineWidth(0.25);
            doc.rect(x, y, columnWidth, recordHeight);
            
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5);
            doc.text(String(numero), x + columnWidth - 2, y + 4, { align: 'right' });
            
            var photoX = x + 2;
            var photoY = y + 3;
            dibujarFoto(persona, photoX, photoY);
            
            var dataX = photoX + photoWidth + 3;
            var dataWidth = columnWidth - photoWidth - 8;
            
            var tipoDoc = persona.tipoDocumento ? safeString(persona.tipoDocumento).toUpperCase() : 'CÉDULA';
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6);
            doc.text(tipoDoc + ': ' + (safeString(persona.cedula) || 'N/A'), dataX, y + 7);
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            var nombre = (safeString(persona.nombre) || 'SIN NOMBRE').toUpperCase();
            var nombreLines = doc.splitTextToSize(nombre, dataWidth);
            var nombreY = y + 12;
            for (var i = 0; i < Math.min(nombreLines.length, 2); i++) {
                doc.text(nombreLines[i], dataX, nombreY);
                nombreY += 4.5;
            }
            
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5);
            doc.text('Nacionalidad: ' + (safeString(persona.nacionalidad) || 'N/A').toUpperCase(), dataX, y + 19);
            
            var sector = safeString(persona.sector).toUpperCase();
            if (sector) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(5);
                doc.text('SECTOR: ' + sector, dataX, y + 23);
            }
            
            var selloX = x + columnWidth - 22;
            var selloY = y + recordHeight - 14;
            var selloRadio = 8;
            
            doc.setDrawColor(0, 120, 0);
            doc.setFillColor(0, 180, 0);
            doc.circle(selloX, selloY, selloRadio, 'F');
            doc.setDrawColor(0, 80, 0);
            doc.setLineWidth(0.5);
            doc.circle(selloX, selloY, selloRadio, 'S');
            
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5);
            doc.setTextColor(255, 255, 255);
            doc.text('VOTÓ', selloX, selloY + 2, { align: 'center' });
            doc.setTextColor(0, 0, 0);
        }
        
        function dibujarPiePagina() {
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.2);
            doc.line(margin, pageHeight - 8, pageWidth - margin, pageHeight - 8);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5);
            var totalPaginas = Math.ceil(items.length / (Math.floor((pageHeight - 25 - 10) / recordHeight) * 2));
            doc.text('Página ' + pageNumber + ' de ' + totalPaginas, pageWidth / 2, pageHeight - 4, { align: 'center' });
        }
        
        var headerStartY = 25;
        var footerSpace = 10;
        var usableHeight = pageHeight - headerStartY - footerSpace;
        var recordsPerColumn = Math.floor(usableHeight / recordHeight);
        if (recordsPerColumn < 1) recordsPerColumn = 1;
        
        var currentIndex = 0;
        
        while (currentIndex < items.length) {
            if (pageNumber > 1) {
                doc.addPage();
            }
            
            var startY = dibujarEncabezado();
            
            for (var izquierda = 0; izquierda < recordsPerColumn; izquierda++) {
                if (currentIndex >= items.length) break;
                var y = startY + (izquierda * recordHeight);
                dibujarVotante(items[currentIndex], leftColumnX, y, currentIndex + 1);
                currentIndex++;
            }
            
            for (var derecha = 0; derecha < recordsPerColumn; derecha++) {
                if (currentIndex >= items.length) break;
                var y = startY + (derecha * recordHeight);
                dibujarVotante(items[currentIndex], rightColumnX, y, currentIndex + 1);
                currentIndex++;
            }
            
            dibujarPiePagina();
            pageNumber++;
        }
        
        var fechaActual = new Date().toISOString().slice(0, 10);
        doc.save('Lista_Votantes_JMSL_' + fechaActual + '.pdf');
        showNotification('✅ Lista de votantes generada', 'success');
        
    } catch (error) {
        console.error('Error al generar reporte de votantes:', error);
        showNotification('❌ Error al generar PDF: ' + error.message, 'error');
    }
}

// ============================================================
// INICIALIZACIÓN AL CARGAR LA PÁGINA
// ============================================================
window.addEventListener('load', function() {
    if (usandoFirebase && db) {
        db.ref('.info/connected').on('value', function(snap) {
            const conectado = snap.val() === true;
            actualizarIndicadorConexion(conectado);
        });
    }
});
