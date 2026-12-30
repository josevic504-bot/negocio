/*****************************************************************
 * GESTIÓN DE NEGOCIO VM · Servidor (Google Apps Script + Google Sheets)
 * Versión 1.9.18 · Software creado por José Vicdonio Molina · WhatsApp +504 3313-0265
 *
 * 1) Crea una Hoja de cálculo nueva → Extensiones → Apps Script
 * 2) Pega este archivo como Code.gs, guarda y ejecuta instalar()
 * 3) Implementar → Nueva implementación → App web
 *    Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
 * 4) Copia la URL /exec y pégala en index.html (API_URL_DEFAULT)
 *
 * PARA ACTUALIZAR: pega este archivo completo, guarda y ve a Implementar → Gestionar
 * implementaciones → lápiz → Versión: Nueva versión → Implementar (misma URL, no crear otra).
 *****************************************************************/

/* ---------------- MODO MULTI-NEGOCIO ----------------
 * MULTI_NEGOCIO = true → un solo enlace para muchos negocios. Cada negocio se registra
 * con su nombre, su WhatsApp y un PIN; se le crea su propia hoja de datos en tu Drive
 * y aparece en la hoja «Licencias». Ahí lo activas (Estado = Activa), extiendes la
 * prueba (cambia «vencePrueba») o lo bloqueas (Estado = Bloqueada).
 * MULTI_NEGOCIO = false → un solo negocio en esta hoja (usuario admin / admin123).
 */
const MULTI_NEGOCIO = true;
const DIAS_PRUEBA = 7;              // días de prueba gratis (0 = sin límite en modo un solo negocio)
// Promoción del sorteo (20 de diciembre): los negocios que se inscriben antes tienen prueba hasta ese día completo (vencePrueba = día siguiente, vence a las 00:00).
// Si 7 días normales llegan más lejos, se usan los 7 días. Pasada la fecha no hace nada.
const PROMO_PRUEBA = { hasta: '2026-12-21', nota: 'Sorteo 20 de diciembre' };
const CONTACTO_WA = '50433130265';  // WhatsApp para activar el sistema (con código de país)
const URL_APP = 'https://app.molinasoluciones.com/'; // dirección pública de la app (para enlaces en correos)
const CARPETA_DATOS = 'Gestión de Negocio VM – Datos';
const VERSION = '1.9.116';
// Revisión de las hojas: cuando cambia, cada negocio agrega solo las columnas nuevas (giro, anticipo…) la próxima vez que abre el programa
const ESQUEMA = '1.9.127-r1'; // fijo: solo se cambia cuando cambian las columnas (al cambiarlo, cada negocio revisa sus encabezados una vez)
const DIAS_FOTO = 90;               // las fotos de productos agotados y sin movimiento por más de estos días se borran solas
/* PLAN PLUS (tienda en línea + fotos de productos)
 * Se activa aparte de la licencia: en la hoja «Licencias» pon «Sí» en la columna «plus»,
 * o en Configuración del proyecto → Propiedades del script crea PLUS_PASSWORD con tu contraseña
 * y escríbela en Ajustes › Plan Plus del equipo del cliente.
 */

const SCHEMA_M = {
  Licencias:   ['id','negocio','giro','dueno','whatsapp','registro','vencePrueba','estado','usuarios','ultimaConexion','hojaId','plus','notas','ultimaVenta','ventas7','version','etiqueta','contab','llegoPor','giros','persona','cobro','origen','vid','nProductos','nClientes','respaldo','eliminadoEl','purgado','pasos','enlace','precio','equipos','encuesta','catrachas','beta','sesiones','respCorreo','respUltimo','maxSuc','maxEquipos','maxFotos','mensual'],
  Accesos:     ['whatsapp','negocioId','usuarioId','activo'],
  // Panel Molina (súper admin): soporte, seguimiento y pagos de licencias
  Soporte:     ['id','negocioId','negocio','dueno','whatsapp','motivo','modulo','estado','version','diaPrueba','ultimo','ultimoTexto','deCliente','sinLeerAdm','sinLeerCli','creado'],
  SoporteMsg:  ['id','chatId','de','texto','foto','quien','fecha'],
  Seguimiento: ['id','negocioId','tipo','fecha','nota'],
  PagosLic:    ['id','negocioId','fecha','monto','concepto','metodo','nota'],
  // Pagos programados por Vic para cada cliente (cuotas del programa, Plus, giros extra…)
  CuotasLic:   ['id','negocioId','fecha','monto','concepto','gracia','estado','pagoId','pagadaEl','nota','creado','comprobante','compFecha','compEstado'],
  // Mensajes de Vic a los negocios (aviso al teléfono y/o banner en la app). destinos y vistos: ids de negocio separados por coma
  Anuncios:    ['id','fecha','titulo','texto','filtro','destinos','canales','vence','vistos','creado','mostrados'],
  // Gastos del negocio de Vic (publicidad y otros). Solo los ve el Panel.
  GastosPanel: ['id','fecha','tipo','plataforma','nombre','desde','hasta','moneda','montoOrig','tasa','monto','nota','anulado','creado','vendedor','cat','origen'],
  // Contratos de licencia: Vic los crea desde el Panel y el dueño los firma desde su celular (la firma es una imagen pequeña)
  Contratos:   ['id','negocioId','fecha','titulo','texto','monto','desde','hasta','estado','firma','firmadoEl','firmadoPor','huella','pdfId','creado'],
  // Contador de visitas a las páginas (catálogo, Negocio VM, Salón VM, Eventos VM). Sin datos personales: vid es un número al azar del navegador.
  Visitas:     ['id','fecha','pagina','origen','disp','vid','ref'],
  // Tiendas Catrachas: negocios con tienda propia (no usan el programa) que piden aparecer en el directorio. estado: nueva, contactada, aprobada, descartada
  Solicitudes: ['id','fecha','negocio','nombre','whatsapp','tipo','ciudad','enlace','nota','estado','creado'],
  // Tiendas Catrachas: lo que escribieron en Google y Bing para llegar al sitio. La llena una vez al día la función «buscadores» de Supabase.
  // Una fila por día, buscador (google, bing) y búsqueda; consulta vacía = total del día. posicion: lugar promedio en la lista de resultados
  Buscadores:  ['id','fecha','motor','consulta','impresiones','clics','posicion'],
  // Errores de la app: la app de cada negocio manda aquí lo que se le traba (Panel › Errores de la app). id = grupo|negocio.
  // grupo = huella del mensaje y la pantalla (el mismo error en varios negocios se junta). estado: nuevo, visto, resuelto
  ErroresApp:  ['id','grupo','negocioId','negocio','contexto','donde','mensaje','detalle','pasos','version','equipo','veces','primero','ultimo','estado','verResuelto'],
  // Contratos por enlace (Panel › Contratos): proyectos a medida de personas que no usan el programa. Se abren y firman en /contrato/#token, sin cuenta.
  // opciones: JSON [{t,d}] (formas de pago a escoger al firmar); opcion: número de la escogida. estado: borrador, pendiente, firmado, anulado
  ContratosEnlace: ['id','token','estado','fecha','cliente','whatsapp','titulo','subtitulo','miIdentidad','texto','opciones','opcion','firma','firmadoPor','identidad','domicilio','firmadoEl','huella','visto','creado']
};
const PANEL_SEG = 7776000; // 90 días sin usarlo (se renueva al entrar); en Supabase ya no aplica el límite de 6 horas de Google
const GRACIA_DEF = 5; // días después de la fecha de pago antes de pausar el programa
// Motivos de contacto con el administrador (el cliente elige antes de abrir el chat)
const MOTIVOS = { error: 'Error del programa', duda: 'No sé cómo hacer algo', prueba: 'Prueba y activación', idea: 'Sugerencia', app: 'App Android / instalación', otro: 'Otro' };
let NEG = null; // negocio de la solicitud actual (modo multi)
let SOLO_VER = false; // modo soporte desde el Panel: se puede ver todo, pero nada se guarda
// Sucursales: local de la solicitud ('' = todos los locales, solo el dueño; 'P' = principal; 'S1'… = sucursal)
// y local cuya existencia se lee y se mueve ('' = la principal, en Productos.stock; 'S1'… = en ExistSuc)
let LOC = '', LOC_STOCK = '';
// Sucursales: la solicitud es de un negocio con sucursales (SUC_REQ) y local cuyos clientes se ven ('' = todos)
let SUC_REQ = false, LOC_CLI = '', LOC_VER = ''; // LOC_VER: sucursal fija del usuario (solo ve los productos que tiene su local)

const TZ = 'America/Tegucigalpa';
const SESION_SEG = 21600; // 6 horas (máximo permitido por CacheService)

const SCHEMA = {
  Usuarios:       ['id','usuario','nombre','rol','color','hash','salt','activo','creado','sucursal'],
  Productos:      ['id','codigo','nombre','categoria','tipo','unidad','precio','costo','margen','stock','stockMin','tasaIsv','icono','foto','foto2','fotosMas','fotoFecha','descripcion','tienda','activo','creado','opciones','plataforma','entrega','incluye','caduca','garantia','giro','sub','lema','puntos','precioEsp','minEsp','variantes','rinde','lotes','parte','alterno','marcaRep','compat','despiece','receta','recetaExtra','paquete','sucursal','dura'],
  PlanCuentas:    ['id','codigo','nombre','tipo','naturaleza','padre','activo','creado'],
  Asientos:       ['id','numero','fecha','tipo','concepto','lineas','ref','usuarioId','anulado','anulacion','creado'],
  Conciliacion:   ['id','mes','saldoBanco','marcados','nota','actualizado','listo'],
  Cuentas:        ['id','plataforma','nombre','correo','clave','perfiles','costo','vence','nota','activo','creado'],
  Suscripciones:  ['id','ventaId','clienteId','cliente','telefono','productoId','producto','plataforma','cuentaId','perfil','pin','inicio','vence','meses','precio','estado','nota','creado','renueva'],
  Clientes:       ['id','nombre','telefono','rtn','direccion','correo','limite','notas','activo','creado','equipo','dni','trabajo','referencias','aval','sucursal'],
  Proveedores:    ['id','nombre','telefono','contacto','rtn','direccion','notas','activo','creado'],
  Ventas:         ['id','numero','fecha','clienteId','usuarioId','subtotal','descuento','isv','total','costo','metodo','recibido','cambio','saldo','pedidoId','anulada','nota','factura','fiscal','anulacion','servicio','mesa','cocina','anticipo','corrige','corregida','edicion','sucursal','cotizacionId','mesero','clienteNombre','clave','interes','plazo','recibo','usado','pagoRec'],
  VentaDetalle:   ['id','ventaId','productoId','descripcion','cantidad','precio','costo','total','serie','garantia','giro'],
  Ordenes:        ['id','numero','clienteId','cliente','telefono','equipo','placa','falla','diagnostico','estado','promesa','anticipo','presupuesto','ventaId','nota','lavador','usuarioId','creado','actualizado','citaId','items','tipoVeh'],
  Agenda:         ['id','tipo','clienteId','cliente','telefono','dia','hora','detalle','productoId','monto','anticipo','atiende','estado','ventaId','nota','usuarioId','creado','actualizado','mascotaId','mascota','dura','tipoVeh','placa','horaOrig','horaNueva','adelanto'],
  // Veterinaria: cada mascota con su dueño (un cliente), su historial clínico (consultas con receta) y sus vacunas y desparasitaciones
  Mascotas:       ['id','clienteId','nombre','especie','raza','sexo','nacimiento','color','esterilizado','chip','alergias','notas','peso','activo','creado','actualizado'],
  Consultas:      ['id','mascotaId','clienteId','fecha','tipo','motivo','peso','temperatura','diagnostico','tratamiento','receta','indicaciones','control','numero','atiende','usuarioId','ventaId','total','agendaId','anulada','creado','actualizado'],
  // Cotizaciones de servicios (giro Servicios o función «cotizaciones»): items y plan de pagos en JSON; al aceptarse crean un proyecto y sus pagos quedan agendados
  Cotizaciones:   ['id','numero','fecha','clienteId','cliente','telefono','proyecto','entrega','items','descuento','conIsv','subtotal','total','anticipo','validez','condiciones','gracias','notas','planPagos','estado','proyectoId','aceptadaEl','contrato','contratoFirma','contratoPor','contratoEl','acta','actaFirma','actaPor','actaEl','usuarioId','creado','actualizado'],
  Vacunas:        ['id','mascotaId','consultaId','tipo','nombre','productoId','fecha','proxima','lote','estado','avisado','usuarioId','creado'],
  Abonos:         ['id','fecha','clienteId','monto','metodo','aplicado','usuarioId','nota','anulado','anulacion','ref','sucursal'],
  Compras:        ['id','numero','fecha','proveedorId','factura','total','saldo','metodo','usuarioId','anulada','nota','anulacion','sucursal','proyectoId'],
  CompraDetalle:  ['id','compraId','productoId','descripcion','cantidad','costo','total','precioAnt','precio'],
  Pagos:          ['id','fecha','proveedorId','monto','metodo','aplicado','usuarioId','nota','anulado','anulacion','sucursal'],
  Gastos:         ['id','fechaGasto','categoria','detalle','proveedor','monto','metodo','usuarioId','nota','anulado','creado','anulacion','giro','sucursal'],
  Inventario:     ['id','fecha','productoId','tipo','cantidad','stock','refId','usuarioId','nota','costo','variante','sucursal'],
  Pedidos:        ['id','numero','fecha','nombre','telefono','clienteId','entrega','direccion','pago','items','subtotal','envio','total','estado','ventaId','nota','actualizado','anticipo','comprobante','pagoEstado','cita','hora','vehiculo','placa','citaId','presupuesto','cotiza','chatId','recibo','origen','atiende','dura'],
  Cierres:        ['id','desde','hasta','usuarioId','fondo','ventas','cobros','gastos','pagos','esperado','contado','diferencia','nota','marca','sucursal','medios'],
  Distribuciones: ['id','mes','tipo','destino','detalle','monto','usuarioId','nota','anulado','creado'],
  Proyectos:      ['id','nombre','cliente','descripcion','estado','inicio','fin','margen','presupuesto','usuarioId','nota','creado','actualizado','cotizacionId','clienteId','entrega'],
  ProyectoGastos: ['id','proyectoId','dia','categoria','descripcion','cantidad','costoUnit','monto','productoId','caja','usuarioId','anulado','creado','anulacion','sucursal','compraId'],
  ProyectoProductos: ['id','proyectoId','nombre','cantidad','unidad','peso','precio','productoId','inventario','creado','estado','entregado'],
  Chats:          ['id','telefono','nombre','clienteId','clave','productoId','producto','ultimo','ultimoTexto','deCliente','sinLeer','creado'],
  Mensajes:       ['id','chatId','de','texto','usuarioId','fecha'],
  // Mesas (restaurante): la cuenta abierta de cada mesa. items en JSON: lo que pidió la mesa, cuánto ya salió a cocina y quién lo pidió
  Lavadores:      ['id','nombre','telefono','dias','entra','activo','nota','creado','actualizado'],
  LavMovs:        ['id','lavadorId','tipo','monto','detalle','semana','gastoId','usuarioId','anulado','creado','origen'],
  Asistencia:     ['id','lavadorId','dia','hora','usuarioId','creado'],
  MesaCuentas:    ['id','mesa','zona','estado','personas','meseroId','items','total','nota','abierta','actualizado','cerrada','ventaIds','usuarioId','tipo','cliente','telefono','pedidoId'],
  // Cocina: cada envío a cocina es una comanda (nueva → preparando → lista → entregada). items en JSON: { descripcion, cantidad, nota, quien }
  Comandas:       ['id','cuentaId','tipo','mesa','zona','cliente','items','estado','meseroId','creada','actualizado','lista','usuarioId','pedidoId'],
  // Sucursales (función en prueba «sucursales»): existencia de cada sucursal (la principal sigue en Productos.stock),
  // envíos de la principal a una sucursal y abonos de la sucursal a la principal (la principal los confirma)
  ExistSuc:       ['id','productoId','sucursal','stock','variantes','actualizado','precio'],
  Traslados:      ['id','numero','fecha','destino','items','total','estado','nota','notaRecibe','usuarioId','recibidoPor','recibidoEl','anulacion','creado'],
  AbonosSuc:      ['id','fecha','sucursal','monto','metodo','foto','nota','estado','motivo','usuarioId','confirmadoPor','confirmadoEl','creado','anulacion','confMs'],
  // Reseñas de compradores (función en prueba «resenas»): una por venta o pedido. clave: la del enlace que manda el negocio (sirve una vez).
  // estado: pedida (falta que el cliente opine) | visible | oculta (la quitó Vic desde el Panel). reporte: por qué la reportó el negocio
  Resenas:        ['id','clave','ventaId','pedidoId','pedida','fecha','estrellas','texto','nombre','respuesta','respondida','estado','reporte','usuarioId'],
  Config:         ['clave','valor']
};
const PREFIJO = { Usuarios:'U', Productos:'R', Clientes:'C', Proveedores:'B', Ventas:'V', VentaDetalle:'D', Abonos:'A', Compras:'K', CompraDetalle:'E',
  Pagos:'G', Gastos:'X', Inventario:'I', Pedidos:'P', Cierres:'Z', Distribuciones:'Q', Proyectos:'J', ProyectoGastos:'Y', ProyectoProductos:'W', Chats:'H', Mensajes:'M', Ordenes:'O', Agenda:'T', Cuentas:'N', Suscripciones:'S', PlanCuentas:'F', Asientos:'L', Mascotas:'A', Consultas:'Q', Vacunas:'Y', Cotizaciones:'Z', MesaCuentas:'MC', Comandas:'CM', Lavadores:'LV', LavMovs:'LM', Asistencia:'AS', ExistSuc:'ES', Traslados:'T', AbonosSuc:'A', Resenas:'RS' }; // idMs_ lee la fecha desde el 2.º carácter: las tablas que se leen por ventana de tiempo llevan prefijo de 1 letra
const NUMS = new Set(['estrellas','interes','usado','paquete','recetaExtra','sinLeer','margen','precio','costo','stock','stockMin','limite','subtotal','descuento','isv','total','recibido','cambio','saldo','cantidad','monto',
  'envio','fondo','ventas','cobros','gastos','pagos','esperado','contado','diferencia','costoUnit','peso','presupuesto','precioAnt','anticipo','garantia','temperatura','validez','precioEsp','minEsp','rinde','personas']);
const BOOLS = new Set(['activo','anulada','anulado','tienda','caja','deCliente']);
const SOLO_FECHA = new Set(['fechaGasto','dia','inicio','fin','inventario','vence','caduca','promesa','nacimiento','control','proxima','avisado','entrega']);
const TEXTO = new Set(['pedida','respondida','dni','plazo','recibo','pagoRec','referencias','aval','variantes','variante','marcados','lineas','padre','naturaleza','fotoFecha','tasaIsv','codigo','telefono','rtn','fecha','fechaGasto','creado','valor','mes','desde','hasta','actualizado','isv','numero','factura','usuario','clave','dia','inicio','fin','inventario','factura','fiscal','anulacion','marca','opciones','clave','ultimo','vence','pin','perfil','correo','incluye','caduca','promesa','cita','hora','serie','placa','equipo','mesa','cocina','servicio','nacimiento','control','proxima','avisado','chip','lote','entrega','aceptadaEl','contratoEl','actaEl','items','planPagos','condiciones','contrato','acta','lotes','mesero','zona','abierta','cerrada','ventaIds','creada','lista','pedidoId']);
const ROLES = ['admin','cajero','bodega','mesero','cocina'];
const METODOS = ['Efectivo','Tarjeta','Transferencia','Crédito'];
const EST_PEDIDO = ['nuevo','confirmado','listo','entregado','cancelado'];
// Floristería «Arma tu ramo»: cotizar (el cliente pidió precio) → cotizado (el negocio mandó el precio) → nuevo (el cliente aceptó)
const EST_RAMO = ['cotizar','cotizado'];

const CONFIG_DEF = {
  nombre: 'Mi Negocio', giro: 'otro', eslogan: '', rtn: '', telefono: '', direccion: '', correo: '',
  moneda: 'L', isv: '0', preciosConISV: 'si', venderSinStock: 'no', papel: '80', // papel para imprimir: '80' | '58' | 'carta' (1.9.118)
  mensajeRecibo: '¡Gracias por su compra!', tema: 'fucsia', logo: '', fondoCaja: '0', cajaTienda: 'si',
  tienda: 'no', tiendaMensaje: '', tiendaEntrega: 'ambos', tiendaEnvio: '0', tiendaMinimo: '0', tiendaHorario: '',
  tiendaPagos: 'Efectivo,Transferencia', tiendaDatosPago: '', tiendaEnlacePago: '', tiendaTigo: '', tiendaMostrarStock: 'no', tiendaSinStock: 'no',
  // Información del negocio en la tienda y sección del propietario
  tiendaSobre: '', tiendaInstagram: '', tiendaFacebook: '', tiendaMapa: '', tiendaAbre: '', tiendaCierra: '', tiendaDias: '1,2,3,4,5,6', citaCupo: '3', salonCupo: '1', salonPersonal: '', lavPago: 'Sedán=40;Camioneta=50;Microbús=60', lavPagoBase: '40', lavExtra: '', lavBonos: 'carros=40:200;asistencia=150;puntual=100', lavCierre: '0', lavTarde: '10', citaMin: 'Sedán=30;Camioneta=40;Microbús=60;Moto=20', citaAdelanta: 'si', citaLlegar: '10', sinOrdenes: '', ramoPrecios: 'si', tiendaChat: 'si', tiendaFuente: 'elegante', tiendaModo: 'auto', tiendaPortada: '', tiendaDiseno: '', dirOn: 'no', dirCiudad: '', dirFrase: '', tiendaSecciones: '', catalogo: '', secciones: '', venderInicio: 'catalogo', suscripciones: '', plataformas: '', susAviso: '7', msjSusPorVencer: 'Hola {cliente} 👋 Tu suscripción de *{plataforma}*{perfil} vence el *{vence}*. ¿La renovamos? Son {precio} por mes. — {negocio}', msjSusVencida: 'Hola {cliente} 👋 Tu suscripción de *{plataforma}*{perfil} venció el {vence}. Si quieres seguir disfrutándola, renuévala por {precio} al mes. — {negocio}', caducidad: '', lotes: '', recompra: '', recAviso: '7', recompraAv: '', msjRecompra: 'Hola {cliente} 👋 Tu *{producto}* ya casi se termina. ¿Te apartamos otro? — {negocio}', comanda: '', mesas: '', mesasZonas: '', tiempoPrep: '', ordenes: '', series: '', variantes: '', encargos: '', agenda: '', mascotas: '', proyectos: '',
  // Veterinaria: quién firma las recetas, si llevan diagnóstico y los recordatorios de vacunas
  vetNombre: '', vetRegistro: '', vetFirma: '', recetaDx: 'si', vacAviso: '7',
  // Cotizaciones y contratos (servicios)
  // Ventas a plazos (1.9.115): interés fijo mensual sobre el precio completo, mora opcional y datos del contrato
  plazos: '', plzTasa: '3', plzMeses: '12', plzMora: 'no', plzMoraTipo: 'fijo', plzMoraMonto: '100', plzMoraGracia: '5', plzCapital: 'no',
  plzCampos: 'dni,direccion,marca,anio,color,serie,motor', plzClausulas: '',
  cotizaciones: '', cotCond: '• Para iniciar el trabajo se requiere un anticipo del {anticipo}% del total.\n• Los pagos se realizan en las fechas del plan de pagos.\n• Esta cotización es válida por {validez} días.', cotGracias: 'Gracias por la confianza en nuestro trabajo.', cotValidez: '15', cotAnticipo: '50',
  cotContrato: 'Entre {negocio} («el prestador») y {cliente} («el cliente») se acuerda la prestación de los servicios del proyecto «{proyecto}», detallados en la cotización {numero}.\n\nMonto total: {total}. Forma de pago: {pagos}.\n\nEntrega estimada: {entrega}. El prestador inicia al recibir el anticipo. Si el cliente cancela, el anticipo cubre el trabajo realizado. El saldo pendiente se paga en las fechas acordadas. Cualquier trabajo adicional se cotiza por separado.',
  cotActa: 'El cliente {cliente} recibe a conformidad los entregables del proyecto «{proyecto}», según la cotización {numero}{contrato}.\n\nPagos: total {total} · cobrado {cobrado} · saldo {saldo}.\n\nCon la firma de esta acta el proyecto queda cerrado. Cualquier trabajo adicional se cotiza por separado.', seqQ: '0', seqR: '0',
  msjVacuna: 'Hola {cliente} 👋 Te escribimos de *{negocio}*. A *{mascota}* le toca su *{vacuna}* el *{fecha}* 💉 ¿Te reservamos un espacio? Responde con la hora que te queda mejor.',
  msjVacunaVencida: 'Hola {cliente} 👋 Te escribimos de *{negocio}*. A *{mascota}* ya le tocaba su *{vacuna}* desde el {fecha}. Para tenerla protegida, ¿te reservamos un espacio esta semana?',
  // Compras en línea (giro «compras»): cómo se calcula lo que el cliente pide desde un enlace
  comprasPlazo: '8', comprasCambio: '25', comprasRecargo: '15', comprasEnvio: '0', comprasAnticipo: '50', comprasDias: '15 a 20 días', comprasTiendas: 'Shein, Temu, Amazon',
  duenoNombre: '', duenoCargo: '', duenoMensaje: '', duenoFoto: '', duenoDatos: '', duenoWhatsapp: '',
  msjPedido: 'Hola {cliente} 👋, ¡gracias por tu pedido {numero} en {negocio}! El total es {total}. Te avisamos cuando esté listo.',
  msjListo: 'Hola {cliente} 😊, tu pedido {numero} ya está listo. Total: {total}.',
  // Mensajes automáticos: la tienda le escribe sola al comprador en el chat cuando cambia su pedido (cada uno se apaga aparte)
  autoRecibido: 'si', autoCotizado: 'si', autoConfirmado: 'si', autoListo: 'si', autoPago: 'si', autoCancelado: 'si', autoCerrado: 'si', autoBienvenida: 'no', autoCamino: 'si', autoLlego: 'si', autoApartado: 'si',
  msjAutoRecibido: '¡Gracias {cliente}! Recibimos tu pedido {numero} por {total}. Te avisamos por aquí en cuanto lo confirmemos.',
  msjAutoCotizado: 'Hola {cliente} 👋 Ya tenemos el precio de tu pedido {numero}: {total}. Puedes aceptarlo en «Tus pedidos».',
  msjAutoConfirmado: 'Confirmamos tu pedido {numero} 👍 Ya lo estamos preparando.',
  msjAutoListo: 'Tu pedido {numero} ya está listo ✅ {entrega} Total: {total}.',
  msjAutoPagoOk: 'Recibimos tu pago del pedido {numero}. ¡Muchas gracias! 🙌',
  msjAutoPagoNo: 'Revisamos el comprobante de tu pedido {numero} y no coincide con el pago. ¿Nos ayudas enviando otro desde «Tus pedidos»?',
  msjAutoCancelado: 'Tu pedido {numero} fue cancelado.{motivo} Si tienes dudas, escríbenos por aquí.',
  // Compras en línea (Shein, Temu…): ya se compró, llegó y quedó apartado, y recordatorio un día antes de que venza el apartado
  msjAutoCamino: 'Ya compramos tu pedido {numero} 🛍️ Va en camino y te avisamos por aquí en cuanto llegue.',
  msjAutoLlego: '¡Llegó tu pedido {numero}! 📦 Ya está apartado a tu nombre. Puedes retirarlo hasta el {vence}. Te falta pagar {saldo}.',
  msjAutoApartado: 'Hola {cliente} 👋 Te recordamos que tu pedido {numero} sigue apartado y puedes retirarlo hasta mañana, {vence}. Te falta pagar {saldo}.',
  msjAutoCerrado: 'Hola 👋 Ahora estamos cerrados. {abre} y te respondemos en cuanto podamos.',
  msjAutoBienvenida: 'Hola {cliente} 👋 Gracias por escribirnos. En un momento te atendemos.',
  msjCobro: 'Hola {cliente} 👋, te saluda {negocio}. Te recordamos tu saldo pendiente de {saldo}. ¡Gracias por tu preferencia!',
  // Varias tiendas (1.9.78): tiendas que NO salen en la tienda en línea (ids separados por coma) y funciones por tienda { módulo: [tiendas] }
  tiendaOff: '', modTiendas: '',
  // Facturación SAR (autoimpresor): apagada por defecto
  feRtnOk: '', feSolvente: '', feInternet: '', feFirma: '', feFirmaVence: '', feFecha: '', // preparación para la factura electrónica (Acuerdo 739-2026); nunca la firma ni su contraseña
  sarActivo: 'no', sarRazon: '', sarRtn: '', sarDireccion: '', sarCai: '', sarEst: '000', sarPunto: '001', sarDesde: '', sarHasta: '', sarLimite: '',
  seqL: '0', contabInventario: 'perpetuo', contabIsvCompras: 'si', contabCerrado: '', contabMapeo: '', contabConcil: '', seqV: '0', seqC: '0', seqP: '0', seqO: '0', seqF: '', sysLimpieza: '', sysChats: '', sysApartados: '', sysVer: ''
};
// Ajustes que el administrador puede cambiar desde la app
const CONFIG_EDITABLE = Object.keys(CONFIG_DEF).filter(k => k.indexOf('seq') !== 0 && k.indexOf('sys') !== 0 && k.indexOf('sar') !== 0);
function sinInternos_(c) { Object.keys(c).forEach(k => { if (k.indexOf('seq') === 0 || k.indexOf('sys') === 0) delete c[k]; }); return c; }

const ESCRITURA = {
  Productos: ['admin','bodega'],
  Cuentas: ['admin'],
  Clientes: ['admin','cajero'],
  Proveedores: ['admin','bodega']
};

/* Categorías sugeridas y productos de ejemplo por tipo de negocio */
const GIROS = {
  tienda:     { n: 'Tienda / pulpería', cats: ['Abarrotes','Bebidas','Lácteos','Snacks','Limpieza','Higiene','Panadería'],
    ej: [['Arroz 1 lb','Abarrotes','🍚',18,13,40],['Frijoles rojos 1 lb','Abarrotes','🫘',25,19,35],['Aceite 750 ml','Abarrotes','🫗',68,55,15],['Refresco 2 L','Bebidas','🥤',55,42,24,'Sabor: Cola, Naranja, Uva'],['Agua purificada 1 L','Bebidas','💧',15,9,30],['Leche entera 1 L','Lácteos','🥛',34,27,18],['Churros de maíz','Snacks','🌽',12,8,40],['Jabón de lavar','Limpieza','🧼',22,16,20]] },
  variedades: { n: 'Tienda de variedades', cats: ['Ropa','Belleza','Hogar','Tecnología','Escolar','Regalos'],
    ej: [['Camiseta básica','Ropa','👕',250,140,24,'Talla: S, M, L, XL | Color: Blanco, Negro, Gris'],['Perfume Brisa 100 ml','Belleza','🧴',480,290,8],['Termo de acero 750 ml','Hogar','🥤',320,190,15],['Audífonos inalámbricos','Tecnología','🎧',650,410,6,'Color: Negro, Blanco'],['Mochila escolar','Escolar','🎒',590,350,11],['Set de maquillaje','Belleza','💄',420,240,9],['Lámpara LED recargable','Hogar','💡',280,160,20],['Cargador rápido USB-C','Tecnología','🔌',230,120,14]] },
  ferreteria: { n: 'Ferretería', cats: ['Herramientas','Electricidad','Plomería','Pintura','Construcción','Tornillería'],
    ej: [['Martillo de uña 16 oz','Herramientas','🔨',220,140,10],['Desarmador de estrías','Herramientas','🪛',85,50,20],['Cinta métrica 5 m','Herramientas','📏',120,70,12],['Foco LED 9 W','Electricidad','💡',45,28,50],['Cable eléctrico #12 (m)','Electricidad','🔌',18,11,200,'Color: Negro, Rojo, Blanco'],['Tubo PVC 1/2"','Plomería','🚰',95,62,30],['Pintura galón blanco','Pintura','🎨',620,430,8],['Cemento bolsa 42.5 kg','Construcción','🧱',245,215,40]] },
  comida:     { n: 'Restaurante / comida', cats: ['Platos','Desayunos','Bebidas','Postres','Combos','Extras'],
    ej: [['Baleada sencilla','Desayunos','🌮',25,10,0],['Baleada con todo','Desayunos','🌯',45,20,0],['Plato típico','Platos','🍛',150,70,0,'Carne: Res, Pollo, Cerdo'],['Pollo frito (2 piezas)','Platos','🍗',120,55,0],['Licuado de frutas','Bebidas','🥤',50,20,0],['Café','Bebidas','☕',20,6,0],['Pastel de chocolate','Postres','🍰',60,25,0],['Combo familiar','Combos','🍽️',420,200,0]] },
  boutique:   { n: 'Boutique / ropa y calzado', cats: ['Damas','Caballeros','Niños','Calzado','Accesorios'],
    ej: [['Blusa casual','Damas','👚',380,210,12,'Talla: S, M, L | Color: Blanco, Rosa'],['Vestido de verano','Damas','👗',650,360,8],['Camisa formal','Caballeros','👔',520,290,10],['Jeans','Caballeros','👖',690,400,14,'Talla: 28, 30, 32, 34, 36'],['Tenis deportivos','Calzado','👟',1150,700,6,'Talla: 38, 39, 40, 41, 42'],['Sandalias','Calzado','👡',450,250,10],['Bolso de mano','Accesorios','👜',780,420,5],['Gorra','Accesorios','🧢',220,110,15]] },
  farmacia:   { n: 'Farmacia', cats: ['Medicamentos','Vitaminas','Cuidado personal','Bebé','Primeros auxilios'],
    ej: [['Acetaminofén 500 mg (10)','Medicamentos','💊',35,20,40],['Antigripal (sobre)','Medicamentos','🤧',18,10,60],['Vitamina C 1 g (10)','Vitaminas','🍊',95,55,25,'Presentación: Tabletas, Efervescente'],['Suero oral','Medicamentos','🧃',42,26,30],['Alcohol 250 ml','Primeros auxilios','🧴',48,30,20],['Curitas (caja)','Primeros auxilios','🩹',55,32,15],['Pañales talla M (20)','Bebé','👶',260,190,10],['Protector solar','Cuidado personal','🧴',320,200,8]] },
  vitaminas:  { n: 'Vitaminas y suplementos', cats: ['Energía','Defensas','Articulaciones','Cabello, piel y uñas','Deporte','Niños'],
    ej: [['Multivitamínico adulto','Defensas','💊',350,210,12,'Presentación: 60 cápsulas, 120 cápsulas',{ vars: { 'Presentación: 60 cápsulas': { p: 350, s: 8 }, 'Presentación: 120 cápsulas': { p: 620, s: 4 } }, rinde: 60, lema: '1 cápsula al día con alimentos', vm: 10 }],
      ['Vitamina C 1000 mg','Defensas','🍊',220,120,15,'',{ rinde: 30, precioEsp: 200, minEsp: 3, vm: 8 }],
      ['Complejo B','Energía','⚡',260,150,10,'',{ rinde: 30, vm: 12 }],
      ['Magnesio citrato','Energía','🔋',280,165,10,'',{ rinde: 30, vm: 2 }],
      ['Colágeno + biotina','Cabello, piel y uñas','💧',480,290,8,'',{ rinde: 30, precioEsp: 440, minEsp: 3, vm: 1 }],
      ['Omega 3 · 90 cápsulas','Articulaciones','🐟',390,230,8,'',{ rinde: 90, vm: 1 }],
      ['Glucosamina + condroitina','Articulaciones','🦴',520,320,6,'',{ rinde: 30, vm: 14 }],
      ['Proteína whey 2 lb','Deporte','💪',890,600,6,'Sabor: Vainilla, Chocolate',{ rinde: 30, vm: 3 }],
      ['Creatina 300 g','Deporte','🏋️',650,420,5,'',{ rinde: 60, vm: 16 }],
      ['Vitaminas masticables niños','Niños','🧸',240,140,10,'',{ rinde: 30, vm: 9 }]] },
  repuestos:  { n: 'Repuestos y taller (carro y moto)', ant: ['Repuestos / taller', 'Taller mecánico y repuestos'], cats: ['Motor','Frenos','Suspensión','Eléctrico','Filtros','Aceites','Llantas','Motos','Servicios'],
    ej: [['Pastillas de freno delanteras','Frenos','🛑',850,520,12,'',{ marcaRep: 'Bosch', parte: '04465-02220', descripcion: 'Juego de 4 pastillas para el freno delantero. Cerámicas, bajo polvo.', compat: { t: 'carro', v: [['Toyota','Corolla',2009,2013],['Toyota','Yaris',2010,2014],['Toyota','Matrix',2009,2013]] } }],
      ['Filtro de aceite','Filtros','🛢️',150,90,20,'',{ marcaRep: 'Denso', parte: '90915-YZZE1', descripcion: 'Filtro de aceite de motor. Cámbialo con cada cambio de aceite.', compat: { t: 'carro', v: [['Toyota','Corolla',2003,2019],['Toyota','Hilux',2005,2015],['Toyota','Yaris',2006,2018]] } }],
      ['Bujía iridium (c/u)','Motor','⚡',210,130,24,'',{ marcaRep: 'NGK', parte: 'IFR5T11', descripcion: 'Bujía de iridio de larga duración.', compat: { t: 'carro', v: [['Toyota','Corolla',2009,2018],['Nissan','Sentra',2007,2012]] } }],
      ['Amortiguador delantero','Suspensión','🔩',1350,880,6,'Lado: Izquierdo, Derecho',{ marcaRep: 'KYB', parte: '339025', descripcion: 'Amortiguador de gas para la suspensión delantera.', compat: { t: 'carro', v: [['Nissan','Sentra',2007,2012]] } }],
      ['Kit de arrastre (cadena y piñones)','Motos','⛓️',1150,760,8,'',{ marcaRep: 'DID', parte: '428H-118L', descripcion: 'Cadena 428 con piñón y corona.', compat: { t: 'moto', v: [['Honda','XR150L',2015,2024],['Honda','CGL125',2010,2022]] } }],
      ['Zapatas de freno trasero','Motos','🛞',280,160,15,'',{ parte: '06430-KRE', descripcion: 'Par de zapatas para freno de tambor trasero.', compat: { t: 'moto', v: [['Honda','XR150L',2015,2024],['Yamaha','YBR125',2012,2022]] } }],
      ['Aceite 20W-50 (litro)','Aceites','🛢️',190,130,30,'',{ marcaRep: 'Castrol', descripcion: 'Aceite mineral para motor a gasolina.', compat: { t: 'ambos', v: [] } }],
      ['Batería 12 V','Eléctrico','🔋',2300,1700,4,'',{ marcaRep: 'LTH', descripcion: 'Batería libre de mantenimiento.', compat: { t: 'carro', v: [] } }],
      ['Cambio de aceite (mano de obra)','Servicios','🔧',250,0,0],['Alineado y balanceo','Servicios','🛠️',450,0,0]] },
  carwash:    { n: 'Carwash / lavado de autos', cats: ['Lavado','Detallado','Motos','Extras','Productos'],
    ej: [['Lavado y aspirado','Lavado','🚿',250,0,0,'Tamaño: Sedán, Camioneta, Microbús',{ vars: { 'Tamaño: Sedán': { p: 250, s: 0 }, 'Tamaño: Camioneta': { p: 320, s: 0 }, 'Tamaño: Microbús': { p: 400, s: 0 } } }],
      ['Lavado express (solo exterior)','Lavado','💦',150,0,0,'Tamaño: Sedán, Camioneta',{ vars: { 'Tamaño: Sedán': { p: 150, s: 0 }, 'Tamaño: Camioneta': { p: 190, s: 0 } } }],
      ['Lavado completo (motor incluido)','Lavado','🧼',400,0,0,'Tamaño: Sedán, Camioneta, Microbús',{ vars: { 'Tamaño: Sedán': { p: 400, s: 0 }, 'Tamaño: Camioneta': { p: 520, s: 0 }, 'Tamaño: Microbús': { p: 650, s: 0 } } }],
      ['Lavado de chasis','Lavado','🧯',200,0,0,'Tamaño: Sedán, Camioneta',{ vars: { 'Tamaño: Sedán': { p: 200, s: 0 }, 'Tamaño: Camioneta': { p: 260, s: 0 } } }],
      ['Pulido y encerado','Detallado','✨',900,0,0,'Tamaño: Sedán, Camioneta',{ vars: { 'Tamaño: Sedán': { p: 900, s: 0 }, 'Tamaño: Camioneta': { p: 1200, s: 0 } } }],
      ['Limpieza de tapicería','Detallado','🧽',750,0,0,'Tamaño: Sedán, Camioneta',{ vars: { 'Tamaño: Sedán': { p: 750, s: 0 }, 'Tamaño: Camioneta': { p: 950, s: 0 } } }],
      ['Lavado de moto','Motos','🏍️',80,0,0],['Lavado de moto con pulido','Motos','🛵',160,0,0],
      ['Aromatizante','Extras','🌿',60,35,24],['Silicón para llantas','Extras','🛞',90,55,12],['Abrillantador de tablero','Productos','🧴',120,75,10],['Shampoo para auto 1 L','Productos','🫧',180,120,8]] },
  tecnologia: { n: 'Tecnología / celulares', cats: ['Celulares','Accesorios','Audio','Cargadores','Reparaciones'],
    ej: [['Celular gama media','Celulares','📱',4800,3600,5,'Capacidad: 128 GB, 256 GB | Color: Negro, Azul'],['Protector de pantalla','Accesorios','📲',150,40,40],['Funda de silicona','Accesorios','🛡️',180,60,30],['Cargador 20 W','Cargadores','🔌',350,180,15],['Audífonos Bluetooth','Audio','🎧',690,400,10],['Bocina portátil','Audio','🔊',950,580,6],['Memoria USB 64 GB','Accesorios','💾',260,150,20],['Cambio de pantalla','Reparaciones','🧑‍🔧',1200,600,0]] },
  belleza:    { n: 'Salón de belleza / estética', ant: ['Belleza / cosméticos'], cats: ['Maquillaje','Cuidado de piel','Cabello','Uñas','Perfumes'],
    ej: [['Corte de cabello','Cabello','✂️',150,0,0,'',{ dura: 30 }],['Manicure','Uñas','💅',200,0,0,'',{ dura: 45 }],['Pedicure','Uñas','🦶',250,0,0,'',{ dura: 60 }],['Tinte de cabello','Cabello','🎨',600,0,0,'',{ dura: 90 }],['Maquillaje para evento','Maquillaje','💄',500,0,0,'',{ dura: 60 }],
      ['Base líquida','Maquillaje','💄',420,250,10,'Tono: Claro, Medio, Oscuro'],['Labial mate','Maquillaje','💋',180,90,20],['Crema hidratante','Cuidado de piel','🧴',350,200,12],['Shampoo 500 ml','Cabello','🧴',260,150,15],['Esmalte de uñas','Uñas','💅',95,45,30],['Perfume 100 ml','Perfumes','🌸',890,520,6],['Mascarilla facial','Cuidado de piel','🧖',120,60,25],['Delineador','Maquillaje','✏️',150,75,18]] },
  catalogo:   { n: 'Maquillaje y moda por catálogo', ant: ['Beauty & Moda'], cats: ['Rostro','Ojos','Labios','Cejas','Lociones','Ropa','Cuidado de piel','Accesorios'],
    ej: [['Primer hidratante','Rostro','🧴',220,150,24,'',{ sub: 'Preparación de la piel', lema: 'Hidratación que revela tu mejor brillo.', puntos: 'Textura ligera y nutritiva|Suaviza la textura de la piel|Ideal para piel normal a seca', precioEsp: 200, minEsp: 3 }],
      ['Corrector líquido','Rostro','💧',140,90,36,'Tono: Nude 1#fbe0cf, Nude 3#f3cfa8, Beige 2#f1c39e, Beige 3#efbd85, Chocolate 1#a86c45, Chocolate 6#8a5434',{ sub: 'Corrección', lema: 'Cobertura que se siente ligera.', puntos: 'Cobertura uniforme y natural|Textura líquida ligera|Acabado natural de larga duración', precioEsp: 130, minEsp: 3 }],
      ['Base líquida acabado mate','Rostro','🧴',260,170,20,'Tono: Marfil#f6dcc4, Natural#e9c39d, Canela#c99366, Café#8f5d3b',{ sub: 'Base', lema: 'Piel mate todo el día.', puntos: 'Control de brillo|Cobertura media a alta|No reseca', precioEsp: 240, minEsp: 3 }],
      ['Polvo compacto','Rostro','🪞',180,115,24,'Tono: Claro#f2d6bd, Medio#ddb48c, Oscuro#a8754d',{ sub: 'Finalización', puntos: 'Sella el maquillaje|Acabado suave|Con espejo', precioEsp: 165, minEsp: 3 }],
      ['Blush en polvo','Rostro','🌸',150,95,24,'Tono: Rosa#f19aa8, Durazno#f4a882, Coral#ee7f6e',{ sub: 'Blush', lema: 'Un rubor que ilumina.', puntos: 'Color modulable|Larga duración', precioEsp: 135, minEsp: 3 }],
      ['Iluminador shimmer','Rostro','✨',240,160,24,'',{ sub: 'Iluminador', lema: 'Un realce sofisticado que resalta tu luz natural.', puntos: 'Brillo intenso y elegante|Textura suave al tacto|Para rostro y escote', precioEsp: 220, minEsp: 3 }],
      ['Paleta de sombras 12 tonos','Ojos','🎨',320,210,15,'Paleta: Cálida#c98b5e, Fría#8c8fb8, Nude#d8b49a',{ sub: 'Paletas de sombra', puntos: '12 tonos mate y metálicos|Alta pigmentación|Fácil de difuminar', precioEsp: 295, minEsp: 3 }],
      ['Delineador líquido','Ojos','🖊️',130,80,30,'',{ sub: 'Delineadores', puntos: 'Punta fina de precisión|Secado rápido|A prueba de agua', precioEsp: 115, minEsp: 3 }],
      ['Máscara de pestañas','Ojos','👁️',190,120,24,'Efecto: Volumen, Alargamiento, Rizado',{ sub: 'Máscara para pestañas', puntos: 'No se corre|Fácil de retirar', precioEsp: 170, minEsp: 3 }],
      ['Labial líquido mate','Labios','💄',160,100,30,'Tono: Rojo#b02a4c, Rosa#c4566b, Vino#8e2b3b, Nude#d97a83',{ sub: 'Labial líquido', lema: 'Color intenso que no se transfiere.', puntos: 'Acabado mate|Larga duración|No reseca', precioEsp: 145, minEsp: 3 }],
      ['Lip gloss','Labios','💋',120,75,30,'Tono: Transparente#f5e1e6, Rosa#f2a7bd, Durazno#f6b496',{ sub: 'Gloss', puntos: 'Brillo espejo|Sin sensación pegajosa', precioEsp: 105, minEsp: 3 }],
      ['Gel para cejas','Cejas','🪮',140,85,24,'Tono: Transparente#eeeeee, Café#7a5236',{ sub: 'Cejas', puntos: 'Fija todo el día|Peina y define', precioEsp: 125, minEsp: 3 }],
      ['Loción para dama 100 ml','Lociones','🌷',650,420,12,'Aroma: Floral, Frutal, Dulce',{ sub: 'Dama', lema: 'Una fragancia que te acompaña todo el día.', puntos: 'Larga duración|Frasco de 100 ml|Ideal para regalo', precioEsp: 600, minEsp: 3 }],
      ['Loción para caballero 100 ml','Lociones','🧴',690,450,12,'Aroma: Amaderado, Fresco, Intenso',{ sub: 'Caballero', lema: 'Elegancia que se nota.', puntos: 'Larga duración|Frasco de 100 ml|Ideal para regalo', precioEsp: 640, minEsp: 3 }],
      ['Body splash 250 ml','Lociones','🫧',220,130,24,'Aroma: Vainilla, Coco, Frutos rojos',{ sub: 'Body splash', puntos: 'Aroma fresco y ligero|Para todos los días', precioEsp: 195, minEsp: 3 }],
      ['Blusa casual','Ropa','👚',380,220,15,'Talla: S, M, L, XL | Color: Negro#222222, Blanco#f5f5f5, Rosa#f2a7bd',{ sub: 'Dama', lema: 'Cómoda y con estilo.', puntos: 'Tela suave y fresca|Fácil de combinar', precioEsp: 340, minEsp: 3 }],
      ['Vestido de verano','Ropa','👗',650,380,8,'Talla: S, M, L | Color: Azul#5b8def, Coral#f0806a, Verde#13a58b',{ sub: 'Dama', puntos: 'Tela ligera|Corte favorecedor', precioEsp: 590, minEsp: 3 }],
      ['Camisa casual','Ropa','👔',450,260,10,'Talla: S, M, L, XL | Color: Celeste#a6c8ea, Blanco#f5f5f5, Negro#222222',{ sub: 'Caballero', puntos: 'Algodón|Manga larga', precioEsp: 410, minEsp: 3 }]] },
  panaderia:  { n: 'Panadería / repostería', cats: ['Pan dulce','Pan salado','Pasteles','Galletas','Bebidas'],
    ej: [['Pan blanco (bolsa)','Pan salado','🍞',35,18,30],['Semita','Pan dulce','🥯',15,6,40],['Cachitos','Pan dulce','🥐',12,5,50],['Rosquillas (bolsa)','Galletas','🍩',45,22,25],['Pastel de cumpleaños','Pasteles','🎂',650,300,3,'Sabor: Chocolate, Vainilla, Tres leches'],['Galletas de mantequilla','Galletas','🍪',60,28,20],['Café con leche','Bebidas','☕',25,8,0],['Pan de coco','Pan dulce','🥥',20,9,30]] },
  servicios:  { n: 'Servicios', cats: ['Servicios','Paquetes','Materiales'],
    ej: [['Servicio básico','Servicios','🛎️',300,0,0],['Servicio premium','Servicios','⭐',650,0,0],['Visita a domicilio','Servicios','🏠',200,0,0,'Modalidad: A domicilio, En el local'],['Paquete mensual','Paquetes','📦',1500,0,0],['Materiales','Materiales','🧰',120,70,20]] },
  streaming:  { n: 'Streaming y suscripciones', cats: ['Netflix','Disney+','HBO Max','Prime Video','Spotify','YouTube Premium','IPTV','Combos'],
    ej: [['Netflix · 1 perfil','Netflix','📺',120,58,0,'Plan: 1 mes, 3 meses, 6 meses',{ plataforma: 'Netflix', entrega: 'perfil' }],['Netflix · cuenta completa','Netflix','📺',450,290,0,'Plan: 1 mes, 3 meses',{ plataforma: 'Netflix', entrega: 'cuenta' }],
      ['Disney+ · 1 perfil','Disney+','🏰',100,45,0,'Plan: 1 mes, 3 meses, 6 meses',{ plataforma: 'Disney+', entrega: 'perfil' }],['HBO Max · 1 perfil','HBO Max','🎬',90,40,0,'Plan: 1 mes, 3 meses',{ plataforma: 'HBO Max', entrega: 'perfil' }],
      ['Prime Video · 1 perfil','Prime Video','🎥',80,35,0,'Plan: 1 mes, 3 meses',{ plataforma: 'Prime Video', entrega: 'perfil' }],['Spotify Premium','Spotify','🎵',90,40,0,'Plan: 1 mes, 3 meses, 6 meses',{ plataforma: 'Spotify', entrega: 'perfil' }],
      ['YouTube Premium','YouTube Premium','▶️',80,35,0,'Plan: 1 mes, 3 meses',{ plataforma: 'YouTube Premium', entrega: 'perfil' }],['IPTV · 1 dispositivo','IPTV','📡',150,60,0,'Plan: 1 mes, 3 meses, 6 meses, 12 meses',{ plataforma: 'IPTV', entrega: 'perfil' }],
      ['Combo Netflix + Disney+','Combos','🍿',200,100,0,'Plan: 1 mes, 3 meses',{ incluye: 'Netflix:1|Disney+:1' }],['Combo total (Netflix, Disney+, HBO Max)','Combos','🎁',280,135,0,'Plan: 1 mes, 3 meses',{ incluye: 'Netflix:1|Disney+:1|HBO Max:1' }]] },
  compras:    { n: 'Compras en línea (Shein, Temu, Amazon…)', cats: ['Ropa','Calzado','Hogar','Belleza','Tecnología','Accesorios'],
    ej: [['Blusa casual','Ropa','👚',380,250,4,'Talla: S, M, L | Color: Negro, Blanco'],['Vestido de verano','Ropa','👗',520,330,3,'Talla: S, M, L'],['Tenis blancos','Calzado','👟',890,600,2,'Talla: 37, 38, 39, 40'],
      ['Organizador de cocina','Hogar','🧺',260,150,5],['Set de brochas de maquillaje','Belleza','💄',310,180,6],['Audífonos inalámbricos','Tecnología','🎧',450,290,4],['Bolso de mano','Accesorios','👜',420,260,3,'Color: Negro, Café']] },
  recargas:   { n: 'Recargas de juegos', cats: ['Free Fire','PUBG Mobile','Roblox','Call of Duty Mobile','Fortnite','Tarjetas de regalo'],
    ej: [['Free Fire · 100 diamantes','Free Fire','💎',30,22,0],['Free Fire · 310 diamantes','Free Fire','💎',90,66,0],['Free Fire · 520 diamantes','Free Fire','💎',145,108,0],['PUBG Mobile · 60 UC','PUBG Mobile','🎯',25,18,0],
      ['PUBG Mobile · 325 UC','PUBG Mobile','🎯',120,90,0],['Roblox · 400 Robux','Roblox','🧱',125,95,0],['Roblox · 800 Robux','Roblox','🧱',240,185,0],['Call of Duty Mobile · 80 CP','Call of Duty Mobile','🪖',30,22,0],
      ['Fortnite · 1,000 V-Bucks','Fortnite','🎮',230,175,0],['Tarjeta de regalo Google Play L 250','Tarjetas de regalo','🎁',265,250,0]] },
  floristeria: { n: 'Floristería', cats: ['Arreglos','Ramos','Flores sueltas','Globos y detalles','Plantas'],
    ej: [['Arreglo de rosas rojas','Arreglos','🌹',950,520,0,'Tamaño: 12 rosas, 24 rosas',{ vars: { 'Tamaño: 12 rosas': { p: 950 }, 'Tamaño: 24 rosas': { p: 1650 } } }],
      ['Arreglo primaveral','Arreglos','💐',780,420,0,'Tamaño: Mediano, Grande',{ vars: { 'Tamaño: Mediano': { p: 780 }, 'Tamaño: Grande': { p: 1100 } } }],
      ['Ramo de girasoles','Ramos','🌻',650,330,0],['Ramo de tulipanes','Ramos','🌷',890,500,0,'Color: Rosado, Amarillo, Blanco'],['Caja de rosas y chocolates','Arreglos','🎁',1250,700,0],
      ['Rosa (unidad)','Flores sueltas','🌹',45,22,200,'Color: Roja, Blanca, Rosada, Amarilla'],['Girasol (unidad)','Flores sueltas','🌻',60,30,80],['Lirio (vara)','Flores sueltas','🤍',75,38,60,'Color: Blanco, Rosado'],
      ['Tulipán (unidad)','Flores sueltas','🌷',70,40,60,'Color: Rosado, Amarillo, Blanco'],['Margarita (manojo)','Flores sueltas','🌼',90,45,40],['Follaje y relleno','Flores sueltas','🌿',60,25,50],
      ['Globo metálico','Globos y detalles','🎈',120,60,30,'Diseño: Te amo, Feliz cumpleaños, Felicidades'],['Peluche mediano','Globos y detalles','🧸',350,190,12],['Orquídea en maceta','Plantas','🪴',850,480,8]] },
  manualidades: { n: 'Manualidades y detalles personalizados', cats: ['Tazas','Cajas y regalos','Piñatas','Llaveros','Cuadros','Recuerdos'],
    ej: [['Taza personalizada','Tazas','☕',180,85,0,'Tipo: Blanca, Mágica',{ vars: { 'Tipo: Blanca': { p: 180 }, 'Tipo: Mágica': { p: 260 } } }],
      ['Caja sorpresa decorada','Cajas y regalos','🎁',450,210,0,'Tamaño: Mediana, Grande',{ vars: { 'Tamaño: Mediana': { p: 450 }, 'Tamaño: Grande': { p: 650 } } }],
      ['Piñata temática','Piñatas','🪅',650,300,0,'Tamaño: Mediana, Grande',{ vars: { 'Tamaño: Mediana': { p: 650 }, 'Tamaño: Grande': { p: 950 } } }],
      ['Llavero con nombre','Llaveros','🔑',90,35,0],['Cuadro con foto','Cuadros','🖼️',380,170,0,'Tamaño: 20x25 cm, 30x40 cm',{ vars: { 'Tamaño: 20x25 cm': { p: 380 }, 'Tamaño: 30x40 cm': { p: 560 } } }],
      ['Recuerdos para fiesta (unidad)','Recuerdos','🎀',45,18,0,'',{ precioEsp: 38, minEsp: 24 }],['Tarjeta hecha a mano','Cajas y regalos','💌',60,20,25],['Lazo de regalo','Cajas y regalos','🎀',25,8,60]] },
  joyeria:    { n: 'Joyería', cats: ['Anillos','Cadenas','Pulseras','Aretes','Dijes','Relojes'],
    ej: [['Anillo solitario plata 925','Anillos','💍',1450,780,8,'Talla: 6, 7, 8, 9',{ vars: { 'Talla: 6': { s: 2 }, 'Talla: 7': { s: 2 }, 'Talla: 8': { s: 2 }, 'Talla: 9': { s: 2 } } }],
      ['Argolla de matrimonio oro 10k','Anillos','💍',4800,3300,6,'Talla: 7, 8, 9',{ vars: { 'Talla: 7': { s: 2 }, 'Talla: 8': { s: 2 }, 'Talla: 9': { s: 2 } } }],
      ['Cadena de oro 14k','Cadenas','📿',6900,4900,3,'Largo: 45 cm, 50 cm, 60 cm',{ vars: { 'Largo: 45 cm': { p: 6900, s: 1 }, 'Largo: 50 cm': { p: 7600, s: 1 }, 'Largo: 60 cm': { p: 8900, s: 1 } } }],
      ['Cadena de plata 925','Cadenas','⛓️',650,320,10,'Largo: 45 cm, 50 cm',{ vars: { 'Largo: 45 cm': { p: 650, s: 5 }, 'Largo: 50 cm': { p: 720, s: 5 } } }],
      ['Esclava de oro 10k','Pulseras','✨',3900,2700,3],['Pulsera de plata con dijes','Pulseras','🤍',890,450,6],
      ['Aretes de perla','Aretes','🦪',520,260,8],['Aretes argolla oro 10k','Aretes','⭕',2100,1400,5],
      ['Dije de corazón plata 925','Dijes','💗',380,170,12],['Dije con inicial','Dijes','🔤',450,210,10],
      ['Reloj clásico de acero','Relojes','⌚',1850,1150,4],['Reloj de dama dorado','Relojes','⌚',2400,1500,3]] },
  veterinaria: { n: 'Veterinaria y mascotas', cats: ['Consultas','Vacunas','Desparasitación','Medicamentos','Estética','Hospedaje','Alimentos','Accesorios'],
    ej: [['Consulta general','Consultas','🩺',350,0,0],['Control o revisión','Consultas','🩺',200,0,0],['Vacuna antirrábica','Vacunas','💉',250,110,20],['Vacuna múltiple (perro)','Vacunas','💉',450,220,15],
      ['Triple felina (gato)','Vacunas','💉',450,230,10],['Desparasitación interna','Desparasitación','💊',150,55,30],['Pipeta antipulgas','Desparasitación','🐾',280,160,12],['Gotas óticas 15 ml','Medicamentos','💧',170,90,10],
      ['Baño y corte','Estética','🛁',300,0,0,'Tamaño: Pequeño, Mediano, Grande'],['Baño medicado','Estética','🧴',350,0,0,'Tamaño: Pequeño, Mediano, Grande'],['Hospedaje por noche','Hospedaje','🏠',250,0,0,'Tamaño: Pequeño, Mediano, Grande'],
      ['Alimento perro adulto 4 kg','Alimentos','🦴',520,380,10],['Alimento gato 1.5 kg','Alimentos','🐟',260,180,10],['Arena para gato 5 kg','Accesorios','🐱',180,120,12],['Collar antipulgas','Accesorios','🐕',220,130,10]] },
  otro:       { n: 'Otro tipo de negocio', cats: ['General'],
    ej: [['Producto de ejemplo 1','General','📦',100,60,10],['Producto de ejemplo 2','General','🛍️',250,150,10],['Servicio de ejemplo','General','🛎️',300,0,0]] }
};

/* ===================== ENTRADA HTTP ===================== */

function doGet() {
  return json_({ ok: true, app: 'Gestión de Negocio VM', version: VERSION, multi: MULTI_NEGOCIO });
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    out = { ok: true, data: route_(req) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return json_(out);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function route_(req) {
  Object.keys(MEMO).forEach(k => { delete MEMO[k]; });
  NEG = null; SOLO_VER = false; LOC = ''; LOC_STOCK = ''; SUC_REQ = false; LOC_CLI = ''; LOC_VER = '';
  const a = req.action, d = req.data || {};
  // Servidor de Google cerrado: los datos ya viven en Supabase (propiedad MIGRADO = si, la pone cambioFinal() de Exportar.gs)
  if (a !== 'info' && String(PropertiesService.getScriptProperties().getProperty('MIGRADO') || '') === 'si') throw new Error('El programa se actualizó. Cierra la app y vuelve a abrirla.');
  if (!MULTI_NEGOCIO && ['tiendaInfo', 'pedir', 'misPedidos', 'chatEnviar', 'chatVer'].indexOf(a) < 0) {
    const lic = licencia_();
    if (lic.estado === 'vencida') throw new Error('PRUEBA_VENCIDA|' + JSON.stringify({ contacto: CONTACTO_WA, nombre: config_().nombre }));
  }
  if (a === 'login') return lock_(() => MULTI_NEGOCIO ? loginMulti_(d, ipDe_(req)) : login_(d));
  if (a === 'registrar') return registrar_(d);
  if (a === 'info') return { multi: MULTI_NEGOCIO, version: VERSION };
  // Contador de visitas (público, sin usuario)
  if (a === 'visita') return visita_(d, ipDe_(req));
  // Errores de la app (público: también la tienda en línea y el modo prueba; con frenos por conexión)
  if (a === 'errorApp') return errorApp_(d, req, ipDe_(req));
  // Cuenta de muestra de Vic (0000-0000): solo se revisa la clave; el negocio de muestra vive en su teléfono
  if (a === 'muestraEntrar') return muestraEntrar_(d, ipDe_(req));
  // Tiendas Catrachas: formulario público «Aparece aquí» (molinasoluciones.com/aparecer/)
  if (a === 'solicitudDir') return solicitudDir_(d, ipDe_(req));
  // Contratos por enlace: el cliente lo lee y lo firma con el enlace que le manda Vic (público, con frenos por conexión)
  if (a === 'contratoEnlaceVer') return contratoEnlaceVer_(d, ipDe_(req));
  if (a === 'contratoEnlaceFirmar') return lock_(() => contratoEnlaceFirmar_(d, ipDe_(req)));
  // Tienda en línea (página pública, sin usuario)
  if (a === 'tiendaInfo') return tiendaInfo_(d);
  if (a === 'pedir') { pedirLimites_(d); return lock_(() => pedir_(d)); }
  if (a === 'misPedidos') return misPedidos_(d);
  if (a === 'resenaVer') { tiendaNeg_(d); return resenaVer_(d); }
  if (a === 'resenaEnviar') { tiendaNeg_(d); return lock_(() => resenaEnviar_(d)); }
  if (a === 'pedidoComprobante') { tiendaNeg_(d); return lock_(() => pedidoComprobante_(d)); }
  if (a === 'citaResponder') { tiendaNeg_(d); return lock_(() => citaResponder_(d)); }
  if (a === 'pedidoClienteEditar') { tiendaNeg_(d); return lock_(() => pedidoClienteEditar_(d)); }
  if (a === 'respuestaRamo') { tiendaNeg_(d); return lock_(() => respuestaRamo_(d)); }
  if (a === 'chatEnviar') { chatLimites_(d); return lock_(() => chatEnviar_(d)); }
  if (a === 'chatVer') return chatVer_(d);
  // Panel Molina (súper admin)
  if (a === 'panelLogin') return panelLogin_(d, ipDe_(req));
  // Panel del vendedor (…/?vendedor): entra con su WhatsApp y su PIN; solo ve y hace lo que Vic le permitió
  if (a === 'vendLogin') return vendLogin_(d, ipDe_(req));
  if (a.indexOf('vend') === 0) { const v = vendAuth_(d.vt); return ['vendResumen', 'vendFicha', 'vendSalir', 'vendContrato', 'vendProdCats'].indexOf(a) >= 0 ? rutaVend_(a, v, d) : lock_(() => rutaVend_(a, v, d)); }
  if (a.indexOf('panel') === 0) { panelAuth_(req); if (a === 'panelSalir') d._tok = String(req.panel || ''); return PANEL_LECTURA.indexOf(a) >= 0 ? rutaPanel_(a, d) : lock_(() => rutaPanel_(a, d)); }
  const u = auth_(req.token, req.dev);
  const enc = encargado_(u), suc = esSuc_();
  if (suc) { SUC_REQ = true; if (SOLO_DUENO.indexOf(a) < 0) { LOC = tiendaReq_(u, d); LOC_STOCK = /^S/.test(LOC) ? LOC : ''; LOC_CLI = LOC; LOC_VER = LOC_STOCK && tiendaAsignada_(u, tiendasAct_()) === LOC_STOCK ? LOC_STOCK : ''; } } // lo de todo el negocio (respaldo, limpieza…) no depende del local elegido
  if (LOC_VER && SUC_NO.indexOf(a) >= 0) throw new Error('Esto lo maneja la principal'); // la sucursal no hace lo de la principal (proyectos, pedidos en línea, crear productos)
  // Encargado de una sucursal que se desactivó o con la función apagada: nunca pasa a ser dueño
  if (u.rol === 'admin' && /^S\d+$/.test(String(u.sucursal || '')) && tiendasAct_().indexOf(u.sucursal) < 0 && SOLO_DUENO.indexOf(a) >= 0) throw new Error('Esto solo lo puede hacer el dueño del negocio');
  if (enc) {
    if (SOLO_DUENO.indexOf(a) >= 0) throw new Error('Esto solo lo puede hacer el dueño del negocio');
    if (!suc && ['reporte', 'inventario', 'cuentas'].indexOf(a) >= 0) d.giro = enc; // sus reportes siempre son de su tienda
  }
  // Menos datos: si el teléfono ya tiene los productos (pp), después de vender, editar, anular o comprar solo se devuelven los que cambiaron
  const pp = req.pp && PROD_SOLO_CAMBIOS.indexOf(a) >= 0 ? prodHuellas_() : null;
  let res = rutaUsuario_(a, u, d, req);
  // Productos por giro: los guardados de otros giros no bajan a la app
  if (res && Array.isArray(res.productos) && gAparte_()) res = Object.assign({}, res, { productos: res.productos.filter(p => !gaDe_(p)) });
  if (pp && res && Array.isArray(res.productos)) res = prodSoloCambios_(res, pp);
  if (['cajero', 'mesero', 'cocina'].indexOf(u.rol) >= 0) res = sinCostos_(res);
  // Reserva de inventario: cada respuesta que la puede cambiar lleva la lista al día (sin pedirla aparte)
  if (RSV_ACC.indexOf(a) >= 0 && res && typeof res === 'object' && !Array.isArray(res)) res._rsv = reservas_(u);
  // Al abrir: el teléfono manda la huella de sus productos en 64 grupos (pb) y solo bajan los grupos que cambiaron
  if (a === 'bootstrap' && Array.isArray(req.pb) && req.pb.length === PROD_CUBOS && res && Array.isArray(res.productos)) res = prodPorCubos_(res, req.pb);
  return res;
}
// Huella de texto (cyrb53): la app calcula exactamente la misma
function huella53_(t) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
const PROD_CUBOS = 64;
function prodCubos_(lista) {
  const g = Array.from({ length: PROD_CUBOS }, () => []);
  lista.forEach(p => { g[huella53_(String(p.id)) % PROD_CUBOS].push(p); });
  return g.map(l => huella53_(l.map(p => [String(p.id), JSON.stringify(p)]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1]).join('\n')).toString(36));
}
function prodPorCubos_(res, pb) {
  const hs = prodCubos_(res.productos), cambian = [];
  hs.forEach((h, i) => { if (h !== String(pb[i])) cambian.push(i); });
  const q = {}; cambian.forEach(i => { q[i] = 1; });
  return Object.assign({}, res, { productos: res.productos.filter(p => q[huella53_(String(p.id)) % PROD_CUBOS]), prodCubos: cambian });
}
// Acciones que devolvían todos los productos (con 1,300 productos eran ~600 KB por venta); con pp devuelven solo lo que cambió
const PROD_SOLO_CAMBIOS = ['venta', 'editarVenta', 'anularVenta', 'compra', 'anularCompra', 'conteoAplicar', 'precios'];
function prodHuellas_() { const m = {}; rows_('Productos').forEach(p => { m[String(p.id)] = JSON.stringify(p); }); return m; }
// Compara contra cómo estaban antes de la acción: van los nuevos y los cambiados (prodParcial) y los ids que ya no están (prodBorr)
function prodSoloCambios_(res, antes) {
  const ya = {}, cambiados = res.productos.filter(p => { const id = String(p.id); ya[id] = 1; return antes[id] !== JSON.stringify(p); });
  return Object.assign({}, res, { productos: cambiados, prodParcial: 1, prodBorr: Object.keys(antes).filter(id => !ya[id]) });
}

// Acciones del Panel que solo leen: no esperan ni frenan el candado que usan las ventas de todos los negocios
const PANEL_LECTURA = ['panelErrores', 'panelSolicitudes', 'panelCatrachas', 'panelResumen', 'panelNegocio', 'panelGastos', 'panelTasa', 'panelSoporte', 'panelPlantillas', 'panelVisitas', 'panelVendedores', 'panelVendedorRegistro', 'panelVendedorContrato', 'panelProdCats', 'panelSalir'];
function sinCostos_(x) {
  if (Array.isArray(x)) return x.map(sinCostos_);
  if (!x || typeof x !== 'object') return x;
  const o = {};
  Object.keys(x).forEach(k => { if (k !== 'costo' && k !== 'margen' && k !== 'ganancia' && k !== 'costoUnit' && k !== 'precioAnt') o[k] = sinCostos_(x[k]); });
  return o;
}

function rutaUsuario_(a, u, d, req) {
  switch (a) {
    case 'logout':          CacheService.getScriptCache().remove('S_' + req.token); try { equipoSale_(req.dev); } catch (e) {} return true;
    case 'encuesta':        return lock_(() => encuestaGuardar_(u, d));
    case 'bootstrap':       if (d) d._dev = String(req.dev || '').replace(/[^a-z0-9]/gi, '').slice(0, 16); return bootstrap_(u, d);
    case 'parcial':         return parcial_(u, d);
    case 'inicio':          return inicio_(u, d);
    case 'tiendas':         return tiendas_(u);
    case 'guardarSucursales': return lock_(() => guardarSucursales_(u, d));
    case 'clienteLocal':    return lock_(() => clienteLocal_(u, d));
    case 'traslados':       return traslados_(u, d);
    case 'trasladoCrear':   return lock_(() => unaVez_('tr', d, () => trasladoCrear_(u, d)));
    case 'trasladoRecibir': return lock_(() => trasladoRecibir_(u, d));
    case 'trasladoAnular':  return lock_(() => trasladoAnular_(u, d));
    case 'cuentasSuc':      return cuentasSuc_(u, d);
    case 'abonoSucCrear':   return lock_(() => unaVez_('as', d, () => abonoSucCrear_(u, d)));
    case 'abonoSucResolver': return lock_(() => abonoSucResolver_(u, d));
    case 'sucCarga':        return lock_(() => sucCarga_(u, d));
    case 'sucCargaCerrar':  return lock_(() => sucCargaCerrar_(u, d));
    case 'sucCatalogo':     return sucCatalogo_(u, d);
    case 'sucDesactivar':   return lock_(() => sucDesactivar_(u, d));
    case 'sucSaldoInicial': return lock_(() => sucSaldoInicial_(u, d));
    case 'tiendaVisitas':   return tiendaVisitas_(u, d);
    case 'tiendaEnlace':    return lock_(() => tiendaEnlace_(u, d));
    case 'pendientes':      return pendientes_(u, d);
    case 'guardar':         return lock_(() => guardar_(u, d));
    case 'oferta':          return lock_(() => oferta_(u, d));
    case 'resenasLista':    return resenasLista_(u);
    case 'resenaPedir':     return lock_(() => resenaPedir_(u, d));
    case 'resenaAccion':    return lock_(() => resenaAccion_(u, d));
    case 'eliminar':        return lock_(() => eliminar_(u, d));
    case 'guardarUsuario':  d._token = req.token; return lock_(() => guardarUsuario_(u, d));
    case 'cambiarClave':    d._token = req.token; return lock_(() => cambiarClave_(u, d));
    case 'misDatos':        return misDatos_(u);
    case 'respaldo':        return lock_(() => respaldo_(u, d));
    case 'respCorreoEstado': return respCorreoEstado_(u);
    case 'respCorreoPedir': return lock_(() => respCorreoPedir_(u, d));
    case 'respCorreoConfirmar': return lock_(() => respCorreoConfirmar_(u, d));
    case 'respCorreoApagar': return lock_(() => respCorreoApagar_(u));
    case 'borrarDatos':     return lock_(() => borrarDatos_(u, d));
    case 'limpiezaVer':     return limpiezaVer_(u);
    case 'limpiezaOmitir':  return lock_(() => limpiezaOmitir_(u));
    case 'pasoMarca':       return lock_(() => pasoMarca_(u, d));
    case 'limpiarPrueba':   return lock_(() => limpiarPrueba_(u, d));
    case 'eliminarCuenta':  return lock_(() => eliminarCuenta_(u, d));
    case 'subirFoto':       return subirFoto_(u, d);
    case 'cargarEjemplos':  return lock_(() => cargarEjemplos_(u, d));
    case 'precios':         return lock_(() => precios_(u, d));
    case 'activarPlus':     return lock_(() => activarPlus_(u, d));
    case 'venta':           return lock_(() => venta_(u, d));
    case 'importarProductos': return lock_(() => importarProductos_(u, d));
    case 'importarDeshacer': return lock_(() => importarDeshacer_(u, d));
    case 'mesas':           return mesas_(u, d);
    case 'mesaAccion':      return lock_(() => mesaAccion_(u, d));
    case 'cocina':          return cocina_(u, d);
    case 'comandaAccion':   return lock_(() => comandaAccion_(u, d));
    case 'ventas':          return ventas_(u, d);
    case 'anularVenta':     return lock_(() => anularVenta_(u, d));
    case 'recibosCliente':  return recibosCliente_(u, d);
    case 'reciboDisp':      return lock_(() => reciboDisp_(u, d));
    case 'editarVenta':     return lock_(() => editarVenta_(u, d));
    case 'abono':           return lock_(() => unaVez_('ab', d, () => abono_(u, d)));
    case 'reciboFacturas':  return lock_(() => unaVez_('rcf', d, () => reciboFacturas_(u, d)));
    case 'abonoCapital':    return lock_(() => unaVez_('abc', d, () => abonoCapital_(u, d)));
    case 'anularAbono':     return lock_(() => anularAbono_(u, d));
    case 'cuentaCliente':   return cuentaCliente_(u, d);
    case 'carteraPlazos':   return carteraPlazos_(u, d);
    case 'compra':          return lock_(() => unaVez_('co', d, () => compra_(u, d)));
    case 'compras':         return compras_(u, d);
    case 'anularCompra':    return lock_(() => anularCompra_(u, d));
    case 'pago':            return lock_(() => unaVez_('pg', d, () => pago_(u, d)));
    case 'anularPago':      return lock_(() => anularPago_(u, d));
    case 'cuentaProveedor': return cuentaProveedor_(u, d);
    case 'ajusteStock':     return lock_(() => unaVez_('aj', d, () => ajusteStock_(u, d)));
    case 'kardex':          return kardex_(u, d);
    case 'conteoAplicar':   return lock_(() => unaVez_('ct', d, () => conteoAplicar_(u, d)));
    case 'conteoDetalle':   return conteoDetalle_(u, d);
    case 'conteos':         return conteos_(u);
    case 'gastos':          return gastos_(u, d);
    case 'guardarGasto':    return lock_(() => d && d.registro && !d.registro.id ? unaVez_('ga', d, () => guardarGasto_(u, d)) : guardarGasto_(u, d));
    case 'anularGasto':     return lock_(() => anularGasto_(u, d));
    case 'pedidos':         return pedidos_(u, d);
    case 'estadoPedido':    return lock_(() => estadoPedido_(u, d));
    case 'cotizarRamo':     return lock_(() => cotizarRamo_(u, d));
    case 'editarPedido':    return lock_(() => editarPedido_(u, d));
    case 'editarRamo':      return lock_(() => editarRamo_(u, d));
    case 'eliminarPedido':  return lock_(() => eliminarPedido_(u, d));
    case 'anticipoPedido':  return lock_(() => anticipoPedido_(u, d));
    case 'compraFactura':   return lock_(() => compraFactura_(u, d));
    case 'compraLlego':     return lock_(() => compraLlego_(u, d));
    case 'liberarApartado': return lock_(() => liberarApartado_(u, d));
    case 'pedidoManual':    return lock_(() => pedidoManual_(u, d));
    case 'pedidoNegocio':   return lock_(() => pedidoNegocio_(u, d));
    case 'fotosArticulo':   return lock_(() => fotosArticulo_(u, d));
    case 'vistaEnlace':     return lock_(() => vistaEnlace_(u, d));
    case 'anuncioVisto':    return lock_(() => anuncioVisto_(u, d));
    case 'anuncioMostrado': return lock_(() => anuncioMostrado_(u, d));
    case 'cobroComprobante': return lock_(() => cobroComprobante_(u, d));
    case 'pedidoPago':      return lock_(() => pedidoPago_(u, d));
    case 'chats':           return chats_(u);
    case 'chat':            return lock_(() => chat_(u, d));
    case 'chatResponder':   return lock_(() => chatResponder_(u, d));
    case 'chatBorrar':      return lock_(() => chatBorrar_(u, d));
    case 'contratoVer':     return contratoVer_(u, d);
    case 'contratoFirmar':  return contratoFirmar_(u, d);
    case 'soporteCrear':    return lock_(() => soporteCrear_(u, d));
    case 'soporteLista':    return soporteLista_(u);
    case 'soporteVer':      return lock_(() => soporteVer_(u, d));
    case 'soporteEnviar':   return lock_(() => soporteEnviar_(u, d));
    case 'lotes':           return lotes_(u, d);
    case 'loteAgregar':     return lock_(() => loteAgregar_(u, d));
    case 'loteBaja':        return lock_(() => loteBaja_(u, d));
    case 'loteEditar':      return lock_(() => loteEditar_(u, d));
    case 'recompra':        return recompra_(u, d);
    case 'recompraAvisado': return lock_(() => recompraAvisado_(u, d));
    case 'susCuentas':      return susCuentas_(u);
    case 'suscripciones':   return suscripciones_(u);
    case 'susEstado':       return lock_(() => susEstado_(u, d));
    case 'susAsignar':      return lock_(() => susAsignar_(u, d));
    case 'cambiarGiro':     return lock_(() => cambiarGiro_(u, d));
    case 'giroPreparar':    return lock_(() => giroPreparar_(u));
    case 'cambiarNegocio':  return lock_(() => cambiarNegocio_(u, d));
    case 'ordenes':         return ordenes_(u, d);
    case 'ordenGuardar':    return lock_(() => ordenGuardar_(u, d));
    case 'ordenAgregar':    return lock_(() => ordenAgregar_(u, d));
    case 'lavadores':       return lavadores_(u, d);
    case 'lavadorGuardar':  return lock_(() => lavadorGuardar_(u, d));
    case 'lavAsistencia':   return lock_(() => lavAsistencia_(u, d));
    case 'lavMov':          return lock_(() => lavMov_(u, d));
    case 'lavMovAnular':    return lock_(() => lavMovAnular_(u, d));
    case 'lavSemana':       return lavSemanaAcc_(u, d);
    case 'lavPagar':        return lock_(() => lavPagar_(u, d));
    case 'agenda':          return agenda_(u, d);
    case 'agendaGuardar':   return lock_(() => agendaGuardar_(u, d));
    case 'citaAdelantar':   return lock_(() => citaAdelantar_(u, d));
    case 'citaOferta':      return citaOferta_(u, d);
    case 'citaRespuesta':   return lock_(() => citaRespuesta_(u, d));
    case 'mascotas':        return mascotas_(u, d);
    case 'mascotaGuardar':  return lock_(() => mascotaGuardar_(u, d));
    case 'expediente':      return expediente_(u, d);
    case 'consultaGuardar': return lock_(() => consultaGuardar_(u, d));
    case 'vacunas':         return vacunas_(u, d);
    case 'vacunaGuardar':   return lock_(() => vacunaGuardar_(u, d));
    case 'cotizaciones':    return cotizaciones_(u, d);
    case 'cotizacion':      return cotizacion_(u, d);
    case 'cotizacionGuardar': return lock_(() => cotizacionGuardar_(u, d));
    case 'cotizacionEstado': return lock_(() => cotizacionEstado_(u, d));
    case 'cotizacionAceptar': return lock_(() => cotizacionAceptar_(u, d));
    case 'cotizacionPago':  return lock_(() => cotizacionPago_(u, d));
    case 'cotizacionPagos': return lock_(() => cotizacionPagos_(u, d));
    case 'cotizacionFirmar': return lock_(() => cotizacionFirmar_(u, d));
    case 'entregable':      return lock_(() => entregable_(u, d));
    case 'caja':            return caja_(u, d);
    case 'cerrarCaja':      return lock_(() => unaVez_('cc', d, () => cerrarCaja_(u, d)));
    case 'abrirCaja':       return lock_(() => unaVez_('ac', d, () => abrirCaja_(u, d)));
    case 'reporte':         return reporte_(u, d);
    case 'diario':          return diario_(u, d);
    case 'historial':       return historial_(u);
    case 'guardarDistribucion': return lock_(() => guardarDistribucion_(u, d));
    case 'anularDistribucion':  return lock_(() => anularDistribucion_(u, d));
    case 'inventario':      return inventario_(u, d);
    case 'cuentas':         return cuentas_(u, d);
    case 'proyectos':       return proyectos_(u, d);
    case 'proyecto':        return proyecto_(u, d);
    case 'guardarProyecto': return lock_(() => guardarProyecto_(u, d));
    case 'estadoProyecto':  return lock_(() => estadoProyecto_(u, d));
    case 'duplicarProyecto': return lock_(() => duplicarProyecto_(u, d));
    case 'gastoProyecto':   return lock_(() => gastoProyecto_(u, d));
    case 'anularGastoProyecto': return lock_(() => anularGastoProyecto_(u, d));
    case 'productoProyecto': return lock_(() => productoProyecto_(u, d));
    case 'quitarProductoProyecto': return lock_(() => quitarProductoProyecto_(u, d));
    case 'proyectoAInventario': return lock_(() => proyectoAInventario_(u, d));
    case 'guardarSAR':      return lock_(() => guardarSAR_(u, d));
    case 'libroSAR':        return libroSAR_(u, d);
    case 'contabilidad':     return contabilidad_(u, d);
    case 'contabPlan':       return contabPlan_(u, d);
    case 'guardarCuenta':    return lock_(() => guardarCuenta_(u, d));
    case 'guardarMapeo':     return lock_(() => guardarMapeo_(u, d));
    case 'guardarAsiento':   return lock_(() => guardarAsiento_(u, d));
    case 'anularAsiento':    return lock_(() => anularAsiento_(u, d));
    case 'cerrarPeriodo':    return lock_(() => cerrarPeriodo_(u, d));
    case 'guardarConcil':    return lock_(() => guardarConcil_(u, d));
    default: throw new Error('Acción no válida: ' + a);
  }
}

let EN_LOCK = 0; // profundidad del candado: dentro de él siempre se lee la hoja (nunca la caché)
const MSJ_SOLO_VER = 'Modo soporte: aquí solo puedes ver. Los cambios los hace el cliente (o tú desde el Panel).';
const noVer_ = () => { if (SOLO_VER) throw new Error(MSJ_SOLO_VER); };
function lock_(fn) {
  noVer_();
  const l = LockService.getScriptLock();
  l.waitLock(25000);
  if (!EN_LOCK) Object.keys(MEMO).forEach(k => { if (k !== '_ss' && k.indexOf('_m_') !== 0) delete MEMO[k]; }); // lo leído antes del candado puede estar viejo
  EN_LOCK++;
  try { return fn(); } finally {
    EN_LOCK--; try { SpreadsheetApp.flush(); } catch (e) {} // flush: lo escrito queda confirmado antes de soltar el candado (evita registros duplicados)
    if (!EN_LOCK && INV_LOCK.length) { try { const cs = CacheService.getScriptCache(), ks = INV_LOCK.splice(0), v = {}; ks.forEach(k => { v['V' + k] = String(Date.now()) + Math.random(); }); cs.removeAll(ks); cs.putAll(v, 21600); } catch (e) {} }
    l.releaseLock();
  }
}
function own_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

/* ===================== HOJAS (BASE DE DATOS) ===================== */

const MEMO = {};

function ss_() {
  if (MULTI_NEGOCIO && NEG) {
    if (!MEMO._ss) MEMO._ss = SpreadsheetApp.openById(NEG.hojaId);
    return MEMO._ss;
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}
function ck_(name) { return 'H_' + (NEG ? NEG.id + '_' : '') + name; }

// Google Sheets crea cada hoja con 26 columnas (A–Z). Si el esquema tiene más (Ventas tiene 28), se agregan las que falten:
// leer o escribir fuera de la hoja da «The coordinates of the range are outside the dimensions of the sheet».
function anchoHoja_(s, n) {
  try { const m = s.getMaxColumns(); if (m < n) s.insertColumnsAfter(m, n - m); } catch (e) {}
}
function sh_(name) {
  const ss = ss_();
  let s = ss.getSheetByName(name);
  if (s && !MEMO['_anc_' + ck_(name)]) { MEMO['_anc_' + ck_(name)] = 1; anchoHoja_(s, SCHEMA[name].length); }
  if (!s) {
    s = ss.insertSheet(name);
    const h = SCHEMA[name];
    anchoHoja_(s, h.length);
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#d10f6f').setFontColor('#ffffff');
    s.setFrozenRows(1);
    h.forEach((k, i) => { if (TEXTO.has(k)) s.getRange(2, i + 1, s.getMaxRows() - 1, 1).setNumberFormat('@'); });
  }
  return s;
}

function obj_(h, r) {
  const o = {};
  h.forEach((k, i) => {
    let x = r[i];
    if (x instanceof Date) x = Utilities.formatDate(x, TZ, k === 'mes' ? 'yyyy-MM' : SOLO_FECHA.has(k) ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm");
    if (NUMS.has(k)) x = Number(x) || 0;
    else if (BOOLS.has(k)) x = (x === true || x === 'true' || x === 'TRUE' || x === 1 || x === 'SI');
    else x = (x === null || x === undefined) ? '' : String(x);
    o[k] = x;
  });
  return o;
}

// Hojas pequeñas que se guardan en caché unos minutos para responder más rápido
const CACHE_HOJAS = ['Usuarios','Productos','Clientes','Proveedores','Config'];
const CACHE_SEG = 600;

function rows_(name) {
  if (!MEMO[name]) {
    const cacheable = CACHE_HOJAS.indexOf(name) >= 0;
    let data = null, ver0 = null, cs = null;
    if (cacheable) {
      try {
        cs = CacheService.getScriptCache();
        // Dentro del candado (escrituras) siempre se lee la hoja: así las existencias y los consecutivos nunca salen de una copia vieja
        if (!EN_LOCK) { const c = cs.get(ck_(name)); if (c) data = JSON.parse(c); else ver0 = cs.get('V' + ck_(name)) || '0'; }
      } catch (e) { data = null; }
    }
    if (!data) {
      const s = sh_(name), n = s.getLastRow(), h = SCHEMA[name];
      data = n < 2 ? [] : s.getRange(2, 1, n - 1, h.length).getValues()
        .filter(r => r[0] !== '' && r[0] !== null)
        .map(r => obj_(h, r));
      if (cacheable && cs) {
        try {
          // Fuera del candado solo se guarda si nadie escribió mientras se leía la hoja
          const j = JSON.stringify(data);
          if (j.length < 95000 && (EN_LOCK || (cs.get('V' + ck_(name)) || '0') === ver0)) cs.put(ck_(name), j, CACHE_SEG);
        } catch (e) {}
      }
    }
    MEMO[name] = data;
  }
  if (LOC_STOCK && name === 'Productos') { const l = conExistSuc_(MEMO[name], LOC_STOCK).filter(p => !p.sucursal || p.sucursal === LOC_STOCK); if (!LOC_VER) return l; const ex = existSuc_(LOC_VER); return l.filter(p => p.tipo !== 'producto' || p.sucursal === LOC_VER || ex[p.id]); } // la sucursal ve lo que tiene (recibido o cargado) y lo que ella creó
  if (SUC_REQ && LOC === 'P' && name === 'Productos') return MEMO[name].filter(p => !p.sucursal); // los productos que creó una sucursal son solo de ella
  if (LOC_CLI && name === 'Clientes') return MEMO[name].filter(c => (c.sucursal || 'P') === LOC_CLI).map(o => Object.assign({}, o)); // cada local ve solo sus clientes
  return MEMO[name].map(o => Object.assign({}, o));
}
// Sucursales: la existencia de una sucursal vive en ExistSuc (id «S1|producto»); la de la principal, en Productos.stock
function existSuc_(suc) {
  const k = '_es_' + suc;
  if (!MEMO[k]) { const o = {}; rows_('ExistSuc').forEach(x => { if (x.sucursal === suc) o[x.productoId] = x; }); MEMO[k] = o; }
  return MEMO[k];
}
// Guarda el precio de un producto en una sucursal ('' o 0 = vuelve al precio de la principal)
function precioSuc_(suc, id, v) {
  const n = v === '' || v === null || v === undefined ? 0 : r2_(v);
  if (!isFinite(n) || n < 0 || n > 1e9) throw new Error('El precio de la sucursal no es válido');
  const e = existSuc_(suc)[id];
  upsert_('ExistSuc', e ? { id: e.id, precio: n } : { id: suc + '|' + id, productoId: id, sucursal: suc, stock: 0, variantes: '', actualizado: ahora_(), precio: n });
}
// Productos con la existencia (y la existencia por opción) del local: sin fila en ExistSuc, todo en 0
function conExistSuc_(lista, suc) {
  const ex = existSuc_(suc);
  return lista.map(o => {
    const p = Object.assign({}, o); if (p.tipo !== 'producto') return p;
    const e = ex[p.id]; p.stock = e ? Number(e.stock) || 0 : 0;
    p.precioP = p.precio; p.precioSuc = e && Number(e.precio) > 0 ? Number(e.precio) : ''; if (p.precioSuc) p.precio = p.precioSuc; // precio de la sucursal (vacío = el de la principal)
    const V = varsDe_(o);
    if (V) { const E = e ? parseJ_(e.variantes, {}) || {} : {}; Object.keys(V).forEach(k => { V[k].s = Number(E[k] && E[k].s) || 0; }); p.variantes = JSON.stringify(V); }
    p.lotes = ''; return p;
  });
}

/* ===== Lectura por ventana de tiempo =====
 * Las hojas de movimientos (Ventas, VentaDetalle, Abonos, Gastos, Pagos, Compras, ProyectoGastos, Inventario)
 * crecen al final y cada id lleva su fecha de creación. Las pantallas que solo necesitan lo reciente
 * (Inicio y Caja) leen únicamente la cola de la hoja: con un año de datos es varias veces más rápido. */
const DIAS_VENTANA = 90;
function ventanaMs_() { return msDeLocal_(diasAtras_(DIAS_VENTANA) + 'T00:00'); }
// Primera fila de la hoja (contando desde 1) cuyo id es de desdeMs en adelante. Se recuerda unas horas.
function filaDesde_(name, n, desdeMs) {
  const s = sh_(name), cs = CacheService.getScriptCache(), key = 'W_' + ck_(name) + '_' + Math.floor(desdeMs / 3600000);
  // Se recuerda «fila|desde»: la fila sirve solo si se calculó para una fecha igual o anterior a la pedida (si no, se saltarían filas)
  try { const c = String(cs.get(key) || '').split('|'); if (c[0] && Number(c[0]) >= 2 && Number(c[0]) <= n + 1 && (!c[1] || Number(c[1]) <= desdeMs)) return Number(c[0]); } catch (e) {}
  const ids = s.getRange(2, 1, n - 1, 1).getValues();
  // De atrás hacia adelante hasta ver 50 filas seguidas más viejas que la ventana (tolera ids fuera de orden)
  let inicio = ids.length, viejos = 0;
  for (let i = ids.length - 1; i >= 0; i--) { const t = idMs_(ids[i][0]); if (t && t < desdeMs) { if (++viejos >= 50) break; } else { viejos = 0; inicio = i; } }
  const fila = inicio + 2;
  try { cs.put(key, fila + '|' + desdeMs, 21600); } catch (e) {}
  return fila;
}
function rowsDesde_(name, desdeMs) {
  const k = '_w_' + name + '_' + desdeMs;
  if (!MEMO[k]) {
    if (MEMO[name]) MEMO[k] = MEMO[name].filter(o => { const t = idMs_(o.id); return !t || t >= desdeMs; });
    else {
      const s = sh_(name), n = s.getLastRow(), h = SCHEMA[name];
      const r0 = n < 2 ? 2 : filaDesde_(name, n, desdeMs);
      MEMO[k] = n < r0 ? [] : s.getRange(r0, 1, n - r0 + 1, h.length).getValues().filter(r => r[0] !== '' && r[0] !== null).map(r => obj_(h, r)).filter(o => { const t = idMs_(o.id); return !t || t >= desdeMs; });
    }
  }
  return MEMO[k].map(o => Object.assign({}, o));
}
// Una sola columna de la hoja (mucho más liviano que leerla completa)
function columna_(name, col) {
  const k = '_c_' + name + '_' + col;
  if (!MEMO[k]) {
    if (MEMO[name]) MEMO[k] = MEMO[name].map(o => o[col]);
    else {
      const s = sh_(name), n = s.getLastRow(), h = SCHEMA[name], ci = h.indexOf(col) + 1;
      MEMO[k] = n < 2 || !ci ? [] : s.getRange(2, ci, n - 1, 1).getValues().map(r => { const o = obj_([col], r); return o[col]; });
    }
  }
  return MEMO[k];
}
const INV_LOCK = [];
function invalidar_(name) {
  if (EN_LOCK && CACHE_HOJAS.indexOf(name) >= 0 && INV_LOCK.indexOf(ck_(name)) < 0) INV_LOCK.push(ck_(name));
  delete MEMO[name];
  Object.keys(MEMO).forEach(k => { if (k.indexOf('_w_' + name + '_') === 0 || k.indexOf('_c_' + name + '_') === 0) delete MEMO[k]; });
  if (name === 'ExistSuc') Object.keys(MEMO).forEach(k => { if (k.indexOf('_es_') === 0) delete MEMO[k]; });
  if (name === 'Ventas' || name === 'Gastos' || name === 'Distribuciones') { try { CacheService.getScriptCache().remove('RM_' + (NEG ? NEG.id : '')); } catch (e) {} }
  try { const cs = CacheService.getScriptCache(); cs.remove(ck_(name)); cs.put('V' + ck_(name), String(Date.now()) + Math.random(), 21600); } catch (e) {}
}

// Texto que empieza con = + - @ se guarda como texto (si no, la hoja lo toma como fórmula)
function cell_(v, k) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v) && !(k && TEXTO.has(k))) return "'" + v;
  return v;
}

function findRow_(s, id) {
  const n = s.getLastRow();
  if (n < 2 || !id) return 0;
  const f = s.getRange(2, 1, n - 1, 1).createTextFinder(String(id)).matchEntireCell(true).matchCase(true).findNext();
  return f ? f.getRow() : 0;
}

// Asegura que la hoja tenga filas para escribir n filas más y que las columnas de texto queden como texto
function filasLibres_(s, name, n) {
  const desde = s.getLastRow() + 1, max = s.getMaxRows(), falta = desde + n - 1 - max;
  if (falta > 0) {
    s.insertRowsAfter(max, falta + 200);
    SCHEMA[name].forEach((k, i) => { if (TEXTO.has(k)) s.getRange(max + 1, i + 1, falta + 200, 1).setNumberFormat('@'); });
  }
  return desde;
}

let SEQ_ = 0, RELOJ_ = null; // RELOJ_: solo para crear el negocio de ejemplo con fechas pasadas
function newId_(name) {
  SEQ_ = (SEQ_ + 1) % 1296;
  const ms = RELOJ_ && RELOJ_.f ? msDeLocal_(RELOJ_.f) : Date.now();
  return (PREFIJO[name] || 'X') + ms.toString(36).toUpperCase() + SEQ_.toString(36).toUpperCase().padStart(2, '0') +
    Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
}

function upsert_(name, rec) {
  noVer_();
  if (SUC_REQ && name === 'Clientes' && !rec.id && rec.sucursal === undefined) rec = Object.assign({}, rec, { sucursal: LOC || 'P' }); // cliente nuevo: del local donde se crea
  if (LOC_STOCK && name === 'Productos') { rec = Object.assign({}, rec); ['stock', 'variantes', 'lotes', 'caduca', 'precioP', 'precioSuc'].forEach(k => { delete rec[k]; }); } // en una sucursal nunca se pisa la existencia de la principal
  const s = sh_(name), h = SCHEMA[name];
  const r = rec.id ? findRow_(s, rec.id) : 0;
  let full = rec;
  if (r) {
    const prev = obj_(h, s.getRange(r, 1, 1, h.length).getValues()[0]);
    full = Object.assign(prev, rec);
  } else if (!full.id) {
    full.id = newId_(name);
  }
  const row = h.map(k => cell_(full[k], k));
  if (r) s.getRange(r, 1, 1, h.length).setValues([row]);
  else s.getRange(filasLibres_(s, name, 1), 1, 1, h.length).setValues([row]);
  invalidar_(name);
  return obj_(h, h.map(k => full[k] === undefined || full[k] === null ? '' : full[k]));
}

function appendRows_(name, objs) {
  if (!objs.length) return;
  noVer_();
  const s = sh_(name), h = SCHEMA[name];
  const vals = objs.map(o => h.map(k => cell_(o[k], k)));
  s.getRange(filasLibres_(s, name, vals.length), 1, vals.length, h.length).setValues(vals);
  invalidar_(name);
}

function deleteRow_(name, id) {
  const s = sh_(name), r = findRow_(s, id);
  if (!r) throw new Error('Registro no encontrado');
  s.deleteRow(r);
  invalidar_(name);
}

function ahora_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm"); }
function hoy_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function fechaMas_(f, n) { const d = new Date(String(f).slice(0, 10) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function diasAtras_(n) { return Utilities.formatDate(new Date(Date.now() - n * 86400000), TZ, 'yyyy-MM-dd'); }
function r2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function r3_(n) { return Math.round((Number(n) || 0) * 1000) / 1000; }
function r4_(n) { return Math.round((Number(n) || 0) * 10000) / 10000; } // costos unitarios (0.125 por tornillo)
function esNum_(x) { return x !== '' && x !== null && x !== undefined && typeof x !== 'boolean' && isFinite(Number(x)); }
// Momento exacto (ms) en que se creó un registro: va dentro de su id
function idMs_(id) { const n = parseInt(String(id || '').slice(1, 9), 36); return n > 0 ? n : 0; }
// 'YYYY-MM-DDTHH:MM[:SS]' (hora de Honduras, sin horario de verano) → ms
function msDeLocal_(f) { const x = String(f || ''); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x)) return 0; return Date.parse(x.slice(0, 16) + ':' + (x.slice(17, 19) || '00') + '-06:00') || 0; }
function marca_() { return String(RELOJ_ && RELOJ_.f ? msDeLocal_(RELOJ_.f) : Date.now()); }
// Opciones del producto para la tienda: «Talla: S, M, L | Color: Negro, Blanco»
function opciones_(t) {
  return String(t || '').split('|').map(g => {
    const i = g.indexOf(':'); if (i < 0) return '';
    const n = txt_(g.slice(0, i), 30), v = g.slice(i + 1).split(',').map(x => txt_(x, 30)).filter(Boolean).slice(0, 20);
    return n && v.length ? n + ': ' + v.join(', ') : '';
  }).filter(Boolean).slice(0, 3).join(' | ').slice(0, 400);
}
// Precio por cantidad (catálogo): desde minEsp piezas del mismo producto vale el precio especial
function precioCant_(p, n) { return p && Number(p.precioEsp) > 0 && Number(p.minEsp) > 1 && Number(n) >= Number(p.minEsp) ? r2_(p.precioEsp) : 0; }
function txt_(s, max) { return String(s === undefined || s === null ? '' : s).trim().replace(/\s+/g, ' ').slice(0, max || 200); }
function tel8_(t) { return String(t || '').replace(/\D/g, '').slice(-8); }
function porId_(lista) { const m = Object.create(null); lista.forEach(x => { m[x.id] = x; }); return m; }
// Ordena de más reciente a más antiguo (los del mismo minuto: el último registrado primero)
function desc_(lista, campo) { return lista.slice().reverse().sort((a, b) => a[campo] < b[campo] ? 1 : a[campo] > b[campo] ? -1 : 0); }
function parseJ_(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }
function money_(n, cfg) { return (cfg.moneda || 'L') + ' ' + r2_(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

/* ===================== SEGURIDAD ===================== */

function hash_(clave, salt) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + clave, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}

function publico_(u) { const o = Object.assign({}, u); delete o.hash; delete o.salt; return o; }

/* ---- Intentos fallidos con bloqueo progresivo ----
 * k identifica a quién se cuenta (WhatsApp, usuario, conexión «i…», Panel «p…»). Al llegar al máximo de fallos seguidos se bloquea
 * 10 minutos; si vuelve a pasar el mismo día, 1 hora; la tercera vez, 6 horas (24 era demasiado). El bloqueo es solo para ese k: a nadie más le afecta. */
const BLOQ_ESC = [600, 3600, 21600];
const bloqTexto_ = seg => seg >= 21600 ? '6 horas' : seg >= 3600 ? '1 hora' : '10 minutos';
function bloqueado_(k, msg) { const b = CacheService.getScriptCache().get('BL_' + k); if (b) throw new Error((msg || 'Demasiados intentos fallidos.') + ' Espera ' + b + '.'); }
// Anota un fallo; devuelve los segundos de bloqueo si con este fallo quedó bloqueado (0 si todavía no)
function fallo_(k, max) {
  const c = CacheService.getScriptCache(), n = Number(c.get('F_' + k) || 0) + 1;
  if (n < (max || 5)) { c.put('F_' + k, String(n), 600); return 0; }
  const s = Number(c.get('BS_' + k) || 0), seg = BLOQ_ESC[Math.min(s, 2)];
  c.put('BS_' + k, String(s + 1), 86400); c.put('BL_' + k, bloqTexto_(seg), seg); c.remove('F_' + k);
  return seg;
}
const acierto_ = k => CacheService.getScriptCache().remove('F_' + k);
// Huella de la conexión (la calcula el servidor en la nube; en Apps Script no existe)
const ipDe_ = req => String(req && req.ip || '').replace(/[^a-f0-9]/g, '').slice(0, 16);
// Aviso al dueño: alguien falló el PIN con su WhatsApp hasta quedar bloqueado (llega al teléfono y queda en el historial del Panel)
function avisarBloqueo_(negocios, seg) {
  const vistos = {};
  (negocios || []).forEach(id => { if (!id || vistos[id]) return; vistos[id] = 1;
    mAppend_('Seguimiento', { id: mId_('SG'), negocioId: id, tipo: 'seguridad', fecha: ahora_().replace('T', ' '), nota: 'Alguien falló el PIN 5 veces con el WhatsApp del negocio; la entrada quedó bloqueada ' + bloqTexto_(seg) + '. Si no fuiste tú, cambia tu PIN en Ajustes.' }); });
}

function req_(u, roles) {
  if (roles.indexOf(u.rol) < 0) throw new Error('No tienes permiso para esta acción');
}

function login_(d) {
  const c = CacheService.getScriptCache();
  const usuario = String(d.usuario || '').trim().toLowerCase();
  bloqueado_(usuario);
  const u = rows_('Usuarios').find(x => String(x.usuario).toLowerCase() === usuario);
  if (!u || !u.activo || hash_(String(d.clave || ''), u.salt) !== u.hash) {
    fallo_(usuario, 5);
    throw new Error('Usuario o contraseña incorrectos');
  }
  acierto_(usuario);
  return { token: nuevoToken_(u.id + '|' + String(u.salt).slice(0, 8)), usuario: publico_(u) };
}

function auth_(token, dev) {
  if (!token) throw new Error('SESION');
  const c = CacheService.getScriptCache();
  const val = c.get('S_' + token);
  if (!val) throw new Error('SESION');
  const p = val.split('|');
  let uid = p[0], firma = p[1];
  if (MULTI_NEGOCIO) {
    const lic = negocioPorId_(p[0]);
    if (!lic) { // el administrador eliminó la cuenta desde la app: sus usuarios ven el aviso (30 días), no «sesión vencida»
      const le = mRows_('Licencias').find(x => x.id === p[0]);
      if (le && esEliminada_(le) && le.eliminadoEl && le.purgado !== 'si') throw new Error('PRUEBA_VENCIDA|' + JSON.stringify({ contacto: CONTACTO_WA, nombre: le.negocio, tipo: 'eliminada' }));
      throw new Error('SESION');
    }
    setNegocio_(lic); uid = p[1]; firma = p[2]; SOLO_VER = p[3] === 'ver';
    if (!SOLO_VER && (p[4] || '0.0') !== genSes_(lic, uid)) throw new Error('SESION'); // Vic cerró sus sesiones desde el Panel
    if (!SOLO_VER) equipoVigente_(lic, dev, p[5]); // este equipo se cerró solo porque el negocio entró desde más equipos de los permitidos
    bloquearSiVence_();
  }
  const u = rows_('Usuarios').find(x => x.id === uid);
  if (!u || !u.activo) throw new Error('SESION');
  if (firma && String(u.salt).slice(0, 8) !== firma) throw new Error('SESION'); // le cambiaron el PIN: se cierran las sesiones abiertas
  if (!SOLO_VER) c.put('S_' + token, val, SESION_SEG); // sesión deslizante (la de soporte vence sola en 2 horas)
  return u;
}

function nuevoToken_(valor) {
  // Sesión de un negocio (código|usuario|firma): lleva la generación de sesiones (para que el Panel pueda cerrarlas)
  if (MULTI_NEGOCIO && String(valor).split('|').length === 3) { try { const q = String(valor).split('|'), l = negocioPorId_(q[0]); if (l) valor = valor + '||' + genSes_(l, q[1]) + '|' + Date.now().toString(36); } catch (e) {} }
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('S_' + token, valor, SESION_SEG);
  return token;
}

// Verifica el PIN del usuario (máximo 5 intentos fallidos cada 10 minutos)
function pinOk_(u, pin) {
  const k = 'c' + (NEG ? NEG.id : '') + u.id;
  bloqueado_(k);
  if (hash_(String(pin || ''), u.salt) !== u.hash) { const seg = fallo_(k, 5); throw new Error((MULTI_NEGOCIO ? 'El PIN no es correcto' : 'La contraseña no es correcta') + (seg ? '. Espera ' + bloqTexto_(seg) + '.' : '')); }
  acierto_(k);
}
/* ---- El cliente borra sus datos o elimina su cuenta (Ajustes › Mi cuenta, solo el administrador) ----
 * Antes de las dos cosas, el servidor en la nube guarda una copia «antes de restaurar»: Vic puede recuperarla durante 30 días. */
const TABLAS_BASE = ['Usuarios', 'Config', 'PlanCuentas', 'Cuentas'];          // nunca se borran desde la app
const TABLAS_CATALOGO = ['Productos', 'Clientes', 'Proveedores', 'Mascotas'];   // se conservan al borrar «solo movimientos»
function vaciarHoja_(t) { const sh = sh_(t), n = sh.getLastRow(); if (n > 1) sh.deleteRows(2, n - 1); invalidar_(t); }
function misDatos_(u) {
  req_(u, ['admin']);
  const o = {};
  Object.keys(SCHEMA).forEach(t => { if (t === 'Usuarios') return; const r = rows_(t); if (r.length) o[t] = r; });
  return o;
}
/* ---- Respaldo descargable (Ajustes › Mi cuenta): la app arma el zip con estas hojas. Sin fotos, sin PIN ni claves, y solo los últimos 12 meses de movimientos ---- */
const RESP_FECHA = { Ventas: 'fecha', Abonos: 'fecha', Compras: 'fecha', Pagos: 'fecha', Gastos: 'fechaGasto', Inventario: 'fecha', Pedidos: 'fecha', Cierres: 'hasta', Distribuciones: 'creado',
  Asientos: 'fecha', Cotizaciones: 'fecha', Consultas: 'fecha', Vacunas: 'fecha', Ordenes: 'creado', Agenda: 'dia', LavMovs: 'creado', Asistencia: 'dia' };
const RESP_HIJAS = { VentaDetalle: ['Ventas', 'ventaId'], CompraDetalle: ['Compras', 'compraId'] };
const RESP_COMPLETAS = ['Productos', 'Clientes', 'Proveedores', 'Mascotas', 'Lavadores', 'PlanCuentas', 'Conciliacion', 'Cuentas', 'Suscripciones', 'Proyectos', 'ProyectoGastos', 'ProyectoProductos'];
const RESP_QUITAR = { Productos: ['foto', 'foto2', 'fotosMas', 'fotoFecha'], Cuentas: ['clave'], Suscripciones: ['pin'], Pedidos: ['comprobante'] };
const RESP_POR_DIA = 3;
function respaldo_(u, d) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  pinOk_(u, d.pin);
  const cfg = config_(), hoy = hoy_(), partes = String(cfg.sysRespaldo || '').split(':');
  const n = partes[0] === hoy ? Number(partes[1]) || 0 : 0;
  if (n >= RESP_POR_DIA) throw new Error('Ya descargaste ' + RESP_POR_DIA + ' respaldos hoy. Intenta de nuevo mañana.');
  guardarConfig_({ sysRespaldo: hoy + ':' + (n + 1) });
  const r = respaldoHojas_(u);
  r.quedan = RESP_POR_DIA - n - 1;
  delete r.cobrar; delete r.pagar;
  return r;
}
/* Arma las hojas del respaldo (sin PIN ni límite diario): lo usan la descarga y el correo quincenal */
function respaldoHojas_(u) {
  const hoy = hoy_();
  const desde = addMes_(hoy.slice(0, 7), -12) + '-01';
  const cortar = o => { const y = {}; Object.keys(o).forEach(k => { const v = o[k]; y[k] = typeof v === 'string' && v.length > 30000 ? v.slice(0, 30000) : v; }); return y; };
  const quitar = (t, r) => { const q = RESP_QUITAR[t]; if (!q) return cortar(r); const y = Object.assign({}, r); q.forEach(k => { delete y[k]; }); return cortar(y); };
  const hojas = [], ids = {}, cm = porId_(rows_('Clientes')), pv = porId_(rows_('Proveedores')), um = porId_(rows_('Usuarios')), pm = porId_(rows_('Productos'));
  const cp = cuentas_(u, {}), sc = {}, sp = {};
  cp.cobrar.forEach(x => { sc[x.id] = x.total; }); cp.pagar.forEach(x => { sp[x.id] = x.total; });
  const nom = (m, id) => (m[id] || {}).nombre || '';
  // Nombres legibles al lado de los códigos internos (al principio de la fila) y saldos de cada cliente y proveedor (al final)
  const ANTES = {
    Ventas: r => ({ 'Cliente': nom(cm, r.clienteId), 'Vendedor': nom(um, r.usuarioId) }), Abonos: r => ({ 'Cliente': nom(cm, r.clienteId), 'Cobró': nom(um, r.usuarioId) }),
    Compras: r => ({ 'Proveedor': nom(pv, r.proveedorId), 'Registró': nom(um, r.usuarioId) }), Pagos: r => ({ 'Proveedor': nom(pv, r.proveedorId), 'Pagó': nom(um, r.usuarioId) }),
    Gastos: r => ({ 'Registró': nom(um, r.usuarioId) }), Inventario: r => ({ 'Producto': nom(pm, r.productoId), 'Código': (pm[r.productoId] || {}).codigo || '', 'Registró': nom(um, r.usuarioId) }),
    Mascotas: r => ({ 'Dueño': nom(cm, r.clienteId) }) };
  const DESPUES = { Clientes: r => ({ 'Saldo por cobrar': sc[r.id] || 0 }), Proveedores: r => ({ 'Saldo por pagar': sp[r.id] || 0 }) };
  const fila = (t, r) => Object.assign({}, ANTES[t] ? ANTES[t](r) : {}, quitar(t, r), DESPUES[t] ? DESPUES[t](r) : {});
  // Lo que se eliminó pero quedó guardado por su historial (activo = no) no sale; un cliente o proveedor inactivo solo entra si todavía tiene saldo
  const VIVO = { Productos: x => x.activo !== false, Clientes: x => x.activo !== false || sc[x.id] > 0.004, Proveedores: x => x.activo !== false || sp[x.id] > 0.004 };
  RESP_COMPLETAS.forEach(t => { const r = rows_(t).filter(VIVO[t] || (() => true)); if (r.length) hojas.push({ n: t, filas: r.map(x => fila(t, x)) }); });
  Object.keys(RESP_FECHA).forEach(t => {
    const c = RESP_FECHA[t];
    const r = rows_(t).filter(x => String(x[c] || '') >= desde || ((t === 'Ventas' || t === 'Compras') && !x.anulada && Number(x.saldo) > 0.004));
    ids[t] = new Set(r.map(x => x.id));
    if (r.length) hojas.push({ n: t, filas: r.map(x => fila(t, x)) });
  });
  Object.keys(RESP_HIJAS).forEach(t => { const h = RESP_HIJAS[t], r = rows_(t).filter(x => ids[h[0]] && ids[h[0]].has(x[h[1]])); if (r.length) hojas.push({ n: t, filas: r.map(cortar) }); });
  // Quién usa el sistema (sin PIN ni claves)
  const us = rows_('Usuarios').map(x => ({ 'Nombre': x.nombre, 'Usuario': x.usuario, 'Rol': x.rol, 'Activo': x.activo, 'Sucursal': x.sucursal || '', 'Creado': x.creado || '' }));
  if (us.length) hojas.push({ n: 'Usuarios', filas: us });
  // Existencias de hoy con su valor al costo
  const inv = rows_('Productos').filter(x => x.activo !== false && x.tipo !== 'servicio').map(x => ({ 'Código': x.codigo, 'Producto': x.nombre, 'Categoría': x.categoria, 'Existencia': Number(x.stock) || 0, 'Existencia mínima': Number(x.stockMin) || 0, 'Costo': Number(x.costo) || 0, 'Valor al costo': r2_((Number(x.stock) || 0) * (Number(x.costo) || 0)), 'Precio': Number(x.precio) || 0 }));
  if (inv.length) { inv.push({ 'Producto': 'TOTAL', 'Existencia': r2_(inv.reduce((a, x) => a + x['Existencia'], 0)), 'Valor al costo': r2_(inv.reduce((a, x) => a + x['Valor al costo'], 0)) }); hojas.push({ n: 'Inventario actual', filas: inv }); }
  const conf = rows_('Config').filter(x => !/^sys|clave|pin|token|hash|salt|secret/i.test(String(x.clave || '')) && String(x.valor || '').length <= 2000);
  if (conf.length) hojas.push({ n: 'Config', filas: conf.map(x => ({ clave: x.clave, valor: x.valor })) });
  const sal = l => l.map(x => ({ 'Nombre': x.nombre, 'Teléfono': x.telefono, 'Documentos': x.docs, 'Más antigua': x.antigua, '0-30 días': x.a30, '31-60 días': x.a60, '61-90 días': x.a90, 'Más de 90': x.mas, 'Total': x.total }));
  if (cp.cobrar.length) hojas.push({ n: 'Por cobrar', filas: sal(cp.cobrar) });
  if (cp.pagar.length) hojas.push({ n: 'Por pagar', filas: sal(cp.pagar) });
  // Movimientos por cliente y por proveedor (estado de cuenta). El saldo final de cada uno es siempre el de «Por cobrar» / «Por pagar»:
  // cada venta o compra entra por su total; lo pagado al momento y lo que ya se abonó entran como abonos; lo demás (mora, ajustes) como cargo.
  const kardex = (cobrar, docs, pagos, campoId, mapa) => {
    const tercero = cobrar ? 'Cliente' : 'Proveedor', por = {}, incl = new Set(), apl = {};
    let seq = 0;
    const poner = (id, m) => { m.q = ++seq; (por[id] = por[id] || []).push(m); };
    pagos.forEach(a => { if (!a.anulado) parseJ_(a.aplicado, []).forEach(x => { if (x && x.id) apl[x.id] = r2_((apl[x.id] || 0) + (Number(x.monto) || 0)); }); });
    docs.forEach(x => {
      if (x.anulada || !x[campoId]) return;
      if (!(String(x.fecha || '') >= desde || Number(x.saldo) > 0.004)) return;
      incl.add(x.id);
      const f = String(x.fecha || ''), det = x.nota || (x.factura ? 'Factura ' + x.factura : ''), tot = r2_(x.total), docN = (cobrar ? 'Venta ' : 'Compra ') + (x.numero || '');
      poner(x[campoId], { f: f, doc: docN, det: det, metodo: x.metodo || '', cargo: tot, abono: 0 });
      const alVender = r2_(tot - (Number(x.saldo) || 0) - (apl[x.id] || 0));
      if (alVender > 0.004) poner(x[campoId], { f: f, doc: 'Pagado al vender', det: docN, metodo: x.metodo || '', cargo: 0, abono: alVender });
      else if (alVender < -0.004) poner(x[campoId], { f: f, doc: 'Mora y ajustes', det: docN, metodo: '', cargo: -alVender, abono: 0 });
    });
    pagos.forEach(a => {
      if (a.anulado || !a[campoId]) return;
      parseJ_(a.aplicado, []).forEach(x => { if (x && incl.has(x.id)) poner(a[campoId], { f: String(a.fecha || ''), doc: x.capital ? 'Abono a capital' : x.rec ? 'Recibo' : cobrar ? 'Abono' : 'Pago', det: (x.numero ? 'Aplicado a ' + x.numero : '') + (a.nota ? ' · ' + a.nota : ''), metodo: a.metodo || '', cargo: 0, abono: r2_(x.monto) }); });
    });
    const filas = [];
    Object.keys(por).sort((a, b) => String(nom(mapa, a)).localeCompare(String(nom(mapa, b)))).forEach(id => {
      let saldo = 0;
      por[id].sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.q - b.q)).forEach(m => {
        saldo = r2_(saldo + m.cargo - m.abono);
        filas.push({ [tercero]: nom(mapa, id) || tercero, 'Fecha': m.f.slice(0, 10), 'Documento': m.doc, 'Detalle': m.det, 'Método': m.metodo, 'Cargo': m.cargo || '', 'Abono': m.abono || '', 'Saldo': saldo });
      });
    });
    return filas;
  };
  const mc = kardex(true, rows_('Ventas'), rows_('Abonos'), 'clienteId', cm), mp = kardex(false, rows_('Compras'), rows_('Pagos'), 'proveedorId', pv);
  if (mc.length) hojas.push({ n: 'Movimientos clientes', filas: mc });
  if (mp.length) hojas.push({ n: 'Movimientos proveedores', filas: mp });
  return { negocio: NEG.lic.negocio, hoy: hoy, desde: desde, hojas: hojas, cobrar: cp.cobrar, pagar: cp.pagar };
}
/* ---- Respaldo por correo cada quincena (días 1 y 15): lo enciende el administrador en Ajustes › Respaldo de mi negocio ----
 * Va solo al correo que el administrador confirmó con un código. El servidor (tarea RESPALDO_CORREO_) arma el Excel y lo envía. */
function respCorreoEstado_(u) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  const l = NEG.lic;
  return { correo: String(l.respCorreo || ''), ultimo: String(l.respUltimo || '') };
}
function respCorreoPedir_(u, d) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  if (betaDe_(NEG.lic).indexOf('respcorreo') < 0) throw new Error('Esta función todavía no está disponible para tu negocio');
  pinOk_(u, d.pin);
  const correo = String(d.correo || '').trim().toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(correo) || correo.length > 120) throw new Error('Escribe un correo válido');
  const cfg = config_(), hoy = hoy_(), p = String(cfg.sysRespPed || '').split(':'), n = p[0] === hoy ? Number(p[1]) || 0 : 0;
  if (n >= 5) throw new Error('Pediste muchos códigos hoy. Intenta de nuevo mañana.');
  const cod = String(100000 + Math.floor(Math.random() * 900000));
  guardarConfig_({ sysRespPed: hoy + ':' + (n + 1), sysRespCod: correo + '|' + cod + '|' + (Date.now() + 15 * 60000) });
  MailApp.sendEmail({ to: correo, subject: 'Tu código para recibir el respaldo de ' + NEG.lic.negocio,
    body: 'Tu código es ' + cod + '. Escríbelo en la app para confirmar este correo. Vale 15 minutos.',
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;color:#222">Tu código para recibir el respaldo de <b>' + escH_(NEG.lic.negocio) + '</b> es:<div style="font-size:30px;font-weight:bold;letter-spacing:6px;margin:14px 0">' + cod + '</div>Escríbelo en la app para confirmar este correo. Vale 15 minutos.<br><span style="color:#777;font-size:12px">Si no lo pediste, ignora este mensaje.</span></div>' });
  return { enviado: true };
}
function respCorreoConfirmar_(u, d) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  bloqueado_('RC_' + NEG.id);
  const partes = String(config_().sysRespCod || '').split('|');
  if (partes.length !== 3 || Date.now() > Number(partes[2])) throw new Error('El código venció. Pide uno nuevo.');
  if (String(d.codigo || '').trim() !== partes[1]) { fallo_('RC_' + NEG.id, 5); throw new Error('El código no es correcto'); }
  // Recibe el primer respaldo en la próxima quincena (hoy no se envía otro)
  mSet_('Licencias', NEG.lic, { respCorreo: partes[0], respUltimo: respPeriodoDesde_(hoy_()) });
  guardarConfig_({ sysRespCod: '' }); CacheService.getScriptCache().remove('L_' + NEG.id);
  return { correo: partes[0] };
}
function respCorreoApagar_(u) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  mSet_('Licencias', NEG.lic, { respCorreo: '', respUltimo: '' }); CacheService.getScriptCache().remove('L_' + NEG.id);
  return { correo: '' };
}
// Inicio de la quincena en curso: el día 15 si ya pasó, si no el día 1
function respPeriodoDesde_(hoy) { return hoy.slice(0, 8) + (Number(hoy.slice(8, 10)) >= 15 ? '15' : '01'); }
// Negocios que toca atender: tienen correo confirmado y todavía no se les envió esta quincena
function respCorreoPendientes_(lics, hoy) {
  const d = respPeriodoDesde_(hoy);
  return lics.filter(l => l.respCorreo && String(l.respUltimo || '') < d && ['eliminada', 'duplicada', 'suspendida'].indexOf(String(l.estado || '').toLowerCase()) < 0).map(l => l.id);
}
const MESES_CORTO_ = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function respFechaCorta_(iso) { return Number(iso.slice(8, 10)) + ' ' + MESES_CORTO_[Number(iso.slice(5, 7)) - 1]; }
// Cifras de la quincena que pasó (los 15 días antes de hoy) y cuerpo del correo
function respCorreoResumen_(res) {
  const hoy = res.hoy, desde = addDiasIso_(hoy, -15), cfg = config_();
  const en = f => String(f || '').slice(0, 10) >= desde && String(f || '').slice(0, 10) < hoy;
  const vs = rows_('Ventas').filter(v => !v.anulada && en(v.fecha)), gs = rows_('Gastos').filter(g => !g.anulado && en(g.fechaGasto));
  const ventas = r2_(vs.reduce((a, v) => a + (Number(v.total) || 0), 0));
  const ganancia = r2_(vs.reduce((a, v) => a + (Number(v.total) || 0) - (Number(v.isv) || 0) - (Number(v.costo) || 0), 0));
  const gastos = r2_(gs.reduce((a, g) => a + (Number(g.monto) || 0), 0));
  const actividad = vs.length + gs.length + rows_('Compras').filter(c => !c.anulada && en(c.fecha)).length + rows_('Abonos').filter(a => !a.anulado && en(a.fecha)).length;
  const sum = l => r2_(l.reduce((a, x) => a + (Number(x.total) || 0), 0));
  const top = res.cobrar.slice().sort((a, b) => b.total - a.total).slice(0, 5);
  return { desde: desde, hasta: addDiasIso_(hoy, -1), nVentas: vs.length, ventas: ventas, ganancia: ganancia, gastos: gastos, actividad: actividad,
    cobrar: sum(res.cobrar), nCobrar: res.cobrar.length, pagar: sum(res.pagar), top: top, moneda: cfg.moneda || 'L' };
}
function respCorreoHtml_(negocio, r) {
  const m = n => r.moneda + '&nbsp;' + r2_(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const nw = 'white-space:nowrap;';
  const kpi = (t, v) => '<td width="50%" bgcolor="#F7F1F3" style="padding:12px;border:4px solid #ffffff;background:#F7F1F3"><div style="font-size:12px;color:#6b5560">' + t + '</div><div style="' + nw + 'font-size:17px;font-weight:bold;color:#7B1E3A">' + v + '</div></td>';
  const filas = r.top.map(x => '<tr><td style="padding:6px 8px;border-bottom:1px solid #eee;font-size:14px;color:#222">' + escH_(x.nombre) + '</td><td align="right" style="' + nw + 'padding:6px 8px;border-bottom:1px solid #eee;font-size:14px;color:#222">' + m(x.total) + '</td></tr>').join('');
  return '<table width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="background:#ffffff;font-family:Arial,sans-serif"><tr><td align="center"><table width="100%" style="max-width:560px" cellpadding="0" cellspacing="0">' +
    '<tr><td bgcolor="#7B1E3A" style="background:#7B1E3A;padding:18px 20px"><div style="font-size:12px;color:#ffffff">Respaldo quincenal</div><div style="font-size:20px;font-weight:bold;color:#ffffff">' + escH_(negocio) + '</div><div style="font-size:12px;color:#ffffff">Del ' + respFechaCorta_(r.desde) + ' al ' + respFechaCorta_(r.hasta) + '</div></td></tr>' +
    '<tr><td style="padding:14px 12px 4px"><table width="100%" cellpadding="0" cellspacing="0"><tr>' + kpi('Ventas', m(r.ventas)) + kpi('Ganancia bruta', m(r.ganancia)) + '</tr><tr>' + kpi('Gastos', m(r.gastos)) + kpi('Número de ventas', String(r.nVentas)) + '</tr></table></td></tr>' +
    '<tr><td style="padding:10px 20px"><div style="font-size:14px;font-weight:bold;color:#222">Por cobrar: <span style="' + nw + 'color:#7B1E3A">' + m(r.cobrar) + '</span> <span style="font-weight:normal;color:#777;font-size:12px">(' + r.nCobrar + ' clientes)</span></div>' +
    (filas ? '<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px"><tr><td colspan="2" style="padding:4px 8px;font-size:12px;color:#777">Los que más te deben</td></tr>' + filas + '</table>' : '') +
    '<div style="font-size:14px;font-weight:bold;color:#222;margin-top:12px">Por pagar: <span style="' + nw + 'color:#7B1E3A">' + m(r.pagar) + '</span></div></td></tr>' +
    '<tr><td style="padding:10px 20px;font-size:13px;color:#444">📎 Adjunto va el Excel completo de tu negocio: productos, clientes, proveedores, saldos, movimientos por cliente, ventas, compras, gastos e inventario. Guárdalo en un lugar seguro.</td></tr>' +
    '<tr><td style="padding:12px 20px;font-size:11px;color:#888">Lo recibes porque lo activaste en la app (Ajustes › Respaldo de mi negocio). Para dejar de recibirlo, apágalo ahí. Respaldo de Gestión de Negocio VM.</td></tr>' +
    '</table></td></tr></table>';
}
// Tarea programada: arma el correo de cada negocio que toca. Devuelve los correos; el servidor adjunta el Excel y los envía
function RESPALDO_CORREO_(ids) {
  const out = [], hoy = hoy_();
  ids.forEach(id => {
    try {
      Object.keys(MEMO).forEach(k => { if (k.indexOf('_m_') !== 0) delete MEMO[k]; });
      const l = negocioPorId_(id); if (!l || !l.respCorreo) return;
      setNegocio_(l);
      try { bloquearSiVence_(); } catch (e) { if (e && e.message === '__FALTA__') throw e; return; }
      mSet_('Licencias', l, { respUltimo: respPeriodoDesde_(hoy) });
      const res = respaldoHojas_({ rol: 'admin', id: '' }), r = respCorreoResumen_(res);
      if (!r.actividad) return; // sin movimiento en la quincena: no se molesta
      out.push({ neg: id, to: l.respCorreo, subject: 'Respaldo de ' + l.negocio + ' · ' + respFechaCorta_(r.desde) + ' al ' + respFechaCorta_(r.hasta),
        htmlBody: respCorreoHtml_(l.negocio, r), body: 'Respaldo quincenal de ' + l.negocio + '. Ventas ' + r.ventas + ', gastos ' + r.gastos + '. El Excel va adjunto.', hojas: res.hojas, archivo: 'Respaldo ' + String(l.negocio).replace(/[^A-Za-z0-9 ._-]/g, '').trim() + ' ' + hoy + '.xlsx' });
    } catch (e) { if (e && e.message === '__FALTA__') throw e; Logger.log('respaldo correo ' + id + ': ' + e); }
  });
  return out;
}
function borrarDatos_(u, d) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  if (norm_(d.confirmar) !== norm_(NEG.lic.negocio)) throw new Error('El nombre no coincide. Escríbelo tal como aparece en Ajustes.');
  pinOk_(u, d.pin);
  const todo = d.alcance === 'todo';
  if (todo) rows_('Productos').forEach(p => fotosProd_(p).forEach(f => borrarFoto_(f)));
  const tablas = Object.keys(SCHEMA).filter(t => TABLAS_BASE.indexOf(t) < 0 && (todo || TABLAS_CATALOGO.indexOf(t) < 0));
  tablas.forEach(vaciarHoja_);
  mSet_('Licencias', NEG.lic, { ultimaVenta: '', ventas7: '0' }); CacheService.getScriptCache().remove('L_' + NEG.id);
  mAppend_('Seguimiento', { id: mId_('SG'), negocioId: NEG.id, tipo: 'cliente', fecha: ahora_().replace('T', ' '), nota: 'El cliente borró ' + (todo ? 'todos sus datos y empezó de cero' : 'sus movimientos (ventas, compras, gastos, caja y pedidos)') + ' · ' + txt_(u.nombre, 40) });
  return { tablas: tablas.length, todo: todo };
}
/* ---- Limpiar los datos de la prueba (Ajustes › Mi cuenta y aviso al activar la licencia; solo el administrador) ----
 * «De la prueba» = lo creado antes de que se activara la licencia (la fecha va dentro del id de cada registro).
 * Productos: solo los de ejemplo (código EJ…); lo que el cliente creó no se ofrece. Clientes, proveedores y productos
 * solo se borran si todo lo que los usa también se borra. El servidor guarda una copia antes (30 días). */
function cortePrueba_(cfg) {
  if (cfg.sysActivaDesde) return msDeLocal_(cfg.sysActivaDesde);
  const v = NEG && NEG.lic ? String(NEG.lic.vencePrueba || '').slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? Math.min(msDeLocal_(v + 'T00:00'), Date.now()) : 0;
}
// En el bootstrap (sin leer tablas grandes): anota cuándo pasó de prueba a licencia y si toca el aviso
function limpiezaEstado_(lic) {
  if (!MULTI_NEGOCIO || !NEG || SOLO_VER) return null;
  let cfg = config_();
  if (lic.estado === 'prueba' || lic.estado === 'vencida') { if (cfg.sysPrueba !== 'si') try { lock_(() => guardarConfig_({ sysPrueba: 'si' })); } catch (e) {} return null; }
  if (lic.estado !== 'completa') return null;
  if (cfg.sysPrueba === 'si' && !cfg.sysActivaDesde) { try { lock_(() => guardarConfig_({ sysActivaDesde: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss") })); cfg = config_(); } catch (e) {} }
  const corte = cortePrueba_(cfg); if (!corte) return null;
  const dias = (Date.now() - corte) / 86400000;
  const aviso = !cfg.sysLimpiezaPrueba && (cfg.sysPrueba === 'si' || dias <= 15);
  return aviso || dias <= 90 ? { aviso: aviso, ver: true, desde: Utilities.formatDate(new Date(corte), TZ, 'yyyy-MM-dd') } : null;
}
function limpiezaOmitir_(u) { req_(u, ['admin']); guardarConfig_({ sysLimpiezaPrueba: 'vista' }); return true; }
// Lo que hay de la prueba, con lo que usa cada cliente, proveedor y producto (dep: 'v:id' venta, 'k:id' compra, 'p:id' pedido, 'o:Tabla', 'x' = algo que no se borra)
function limpiezaDatos_() {
  const corte = cortePrueba_(config_());
  const en = r => { const ms = idMs_(r.id); return ms > 0 && ms < corte; };
  const T = {}; ['Ventas', 'Compras', 'Gastos', 'Pedidos', 'Cierres', 'Clientes', 'Proveedores'].forEach(t => { T[t] = corte ? rows_(t).filter(en) : []; });
  const OTROS = { 'Agenda': 'Citas y agenda', 'Ordenes': 'Órdenes de trabajo', 'Cotizaciones': 'Cotizaciones', 'Proyectos': 'Proyectos', 'Consultas': 'Consultas', 'Vacunas': 'Vacunas',
    'MesaCuentas': 'Cuentas de mesas', 'Comandas': 'Comandas de cocina', 'Chats': 'Chats con clientes', 'Distribuciones': 'Reparto de ganancias', 'Suscripciones': 'Suscripciones sin venta' };
  const otros = {}; Object.keys(OTROS).forEach(t => { otros[t] = corte ? rows_(t).filter(r => en(r) && !(t === 'Suscripciones' && r.ventaId)) : []; });
  const sV = new Set(T.Ventas.map(x => x.id)), sK = new Set(T.Compras.map(x => x.id)), sP = new Set(T.Pedidos.map(x => x.id));
  const sO = {}; Object.keys(otros).forEach(t => { sO[t] = new Set(otros[t].map(x => x.id)); });
  const kV = id => sV.has(id) ? 'v:' + id : 'x', kK = id => sK.has(id) ? 'k:' + id : 'x', kP = id => sP.has(id) ? 'p:' + id : 'x', kO = (t, id) => sO[t] && sO[t].has(id) ? 'o:' + t : 'x';
  const dep = {}, pon = (id, k) => { if (!id) return; (dep[id] = dep[id] || new Set()).add(k); };
  const apl = (lista, kf) => { const a = parseJ_(lista, []); return Array.isArray(a) && a.length ? a.map(x => kf(x && x.id)) : ['x']; };
  // Clientes
  rows_('Ventas').forEach(v => pon(v.clienteId, kV(v.id)));
  rows_('Pedidos').forEach(p => pon(p.clienteId, kP(p.id)));
  rows_('Abonos').forEach(a => apl(a.aplicado, kV).forEach(k => pon(a.clienteId, k)));
  rows_('Mascotas').forEach(m => pon(m.clienteId, 'x'));
  ['Agenda', 'Ordenes', 'Cotizaciones', 'Consultas', 'Proyectos', 'Chats'].forEach(t => rows_(t).forEach(r => pon(r.clienteId, kO(t, r.id))));
  rows_('Suscripciones').forEach(s => pon(s.clienteId, s.ventaId ? kV(s.ventaId) : kO('Suscripciones', s.id)));
  // Proveedores
  rows_('Compras').forEach(c => pon(c.proveedorId, kK(c.id)));
  rows_('Pagos').forEach(p => apl(p.aplicado, kK).forEach(k => pon(p.proveedorId, k)));
  // Productos de ejemplo
  const ej = rows_('Productos').filter(p => /^EJ\d/.test(String(p.codigo || '')));
  const sEj = new Set(ej.map(p => p.id)), ponP = (id, k) => { if (sEj.has(id)) pon(id, k); };
  rows_('VentaDetalle').forEach(x => ponP(x.productoId, kV(x.ventaId)));
  rows_('CompraDetalle').forEach(x => ponP(x.productoId, kK(x.compraId)));
  rows_('Pedidos').forEach(p => parseJ_(p.items, []).forEach(x => { if (x) ponP(x.productoId, kP(p.id)); }));
  rows_('Suscripciones').forEach(s => ponP(s.productoId, s.ventaId ? kV(s.ventaId) : kO('Suscripciones', s.id)));
  rows_('Agenda').forEach(a => ponP(a.productoId, kO('Agenda', a.id)));
  rows_('Vacunas').forEach(a => ponP(a.productoId, kO('Vacunas', a.id)));
  rows_('ProyectoGastos').forEach(g => ponP(g.productoId, kO('Proyectos', g.proyectoId)));
  rows_('ProyectoProductos').forEach(g => ponP(g.productoId, kO('Proyectos', g.proyectoId)));
  rows_('MesaCuentas').forEach(m => parseJ_(m.items, []).forEach(x => { if (x) ponP(x.productoId, kO('MesaCuentas', m.id)); }));
  const deps = id => dep[id] ? [...dep[id]].slice(0, 300) : [];
  const cli = porId_(rows_('Clientes')), prov = porId_(rows_('Proveedores'));
  return { corte: corte, T: T, otros: otros, OTROS: OTROS, ej: ej, deps: deps, cli: cli, prov: prov };
}
function limpiezaVer_(u) {
  req_(u, ['admin']);
  const D = limpiezaDatos_(), T = D.T;
  return {
    desde: D.corte ? Utilities.formatDate(new Date(D.corte), TZ, 'yyyy-MM-dd') : '',
    productos: D.ej.map(p => ({ id: p.id, n: p.nombre, i: p.icono || '', dep: D.deps(p.id) })),
    ventas: T.Ventas.map(v => ({ id: v.id, n: v.numero, f: v.fecha, c: D.cli[v.clienteId] ? D.cli[v.clienteId].nombre : v.clienteNombre || '', t: r2_(v.total), a: !!v.anulada })),
    compras: T.Compras.map(c => ({ id: c.id, n: c.numero, f: c.fecha, c: D.prov[c.proveedorId] ? D.prov[c.proveedorId].nombre : '', t: r2_(c.total), a: !!c.anulada })),
    gastos: T.Gastos.map(g => ({ id: g.id, n: [g.categoria, g.detalle].filter(Boolean).join(' · '), f: g.fechaGasto || g.creado, t: r2_(g.monto), a: !!g.anulado })),
    pedidos: T.Pedidos.map(p => ({ id: p.id, n: p.numero, f: p.fecha, c: p.nombre, t: r2_(p.total), e: p.estado })),
    cierres: T.Cierres.map(c => ({ id: c.id, f: c.hasta || c.desde, t: r2_(c.contado) })),
    clientes: T.Clientes.map(c => ({ id: c.id, n: c.nombre, tel: c.telefono || '', dep: D.deps(c.id) })),
    proveedores: T.Proveedores.map(p => ({ id: p.id, n: p.nombre, dep: D.deps(p.id) })),
    otros: Object.keys(D.otros).filter(t => D.otros[t].length).map(t => ({ t: t, n: D.OTROS[t], c: D.otros[t].length }))
  };
}
function limpiarPrueba_(u, d) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  pinOk_(u, d.pin);
  const D = limpiezaDatos_(), T = D.T, b = d.borrar || {};
  const elige = (lista, ids) => { const s = new Set(Array.isArray(ids) ? ids.map(String) : []); return new Set(lista.filter(x => s.has(x.id)).map(x => x.id)); };
  const V = elige(T.Ventas, b.ventas), K = elige(T.Compras, b.compras), G = elige(T.Gastos, b.gastos), P = elige(T.Pedidos, b.pedidos), Z = elige(T.Cierres, b.cierres);
  const O = new Set((Array.isArray(b.otros) ? b.otros : []).filter(t => D.otros[t] && D.otros[t].length));
  const ok = k => k === 'x' ? false : k.indexOf('v:') === 0 ? V.has(k.slice(2)) : k.indexOf('k:') === 0 ? K.has(k.slice(2)) : k.indexOf('p:') === 0 ? P.has(k.slice(2)) : k.indexOf('o:') === 0 ? O.has(k.slice(2)) : false;
  const conservados = [];
  const libres = (lista, ids) => { const s = elige(lista, ids), out = new Set(); lista.forEach(x => { if (!s.has(x.id)) return; if (D.deps(x.id).every(ok)) out.add(x.id); else conservados.push(x.nombre); }); return out; };
  const R = libres(D.ej, b.productos), C = libres(T.Clientes, b.clientes), B = libres(T.Proveedores, b.proveedores);
  // Lo que se va con cada venta, compra y proyecto
  const del = { Ventas: V, Compras: K, Gastos: G, Pedidos: P, Cierres: Z, Clientes: C, Proveedores: B, Productos: R };
  const sub = (t, campo, set) => new Set(rows_(t).filter(x => set.has(x[campo])).map(x => x.id));
  del.VentaDetalle = sub('VentaDetalle', 'ventaId', V); del.CompraDetalle = sub('CompraDetalle', 'compraId', K);
  const susV = sub('Suscripciones', 'ventaId', V);
  const todosEn = (a, set) => { const x = parseJ_(a, []); return Array.isArray(x) && x.length > 0 && x.every(y => y && set.has(y.id)); };
  del.Abonos = new Set(rows_('Abonos').filter(a => todosEn(a.aplicado, V)).map(a => a.id));
  del.Pagos = new Set(rows_('Pagos').filter(p => todosEn(p.aplicado, K)).map(p => p.id));
  ['Agenda', 'Ordenes', 'Cotizaciones', 'Proyectos', 'Consultas', 'Vacunas', 'MesaCuentas', 'Comandas', 'Chats', 'Distribuciones', 'Suscripciones'].forEach(t => { del[t] = new Set(O.has(t) ? D.otros[t].map(x => x.id) : []); });
  susV.forEach(id => del.Suscripciones.add(id));
  del.ProyectoGastos = sub('ProyectoGastos', 'proyectoId', del.Proyectos); del.ProyectoProductos = sub('ProyectoProductos', 'proyectoId', del.Proyectos);
  del.Mensajes = sub('Mensajes', 'chatId', del.Chats);
  // Existencias: lo que movieron las ventas, compras y proyectos que se borran (se deshace si así lo eligió)
  const devV = d.devolver !== false, devK = d.quitarCompras !== false;
  const refs = {}; V.forEach(id => { refs[id] = devV; }); K.forEach(id => { refs[id] = devK; });
  del.Proyectos.forEach(id => { refs[id] = devV; }); del.ProyectoGastos.forEach(id => { refs[id] = devV; });
  const invDel = new Set(), neto = {};
  rows_('Inventario').forEach(m => {
    if (R.has(m.productoId)) { invDel.add(m.id); return; }
    if (!m.refId || refs[m.refId] === undefined) return;
    if (refs[m.refId]) { const k = m.productoId + (m.variante ? SEPV + m.variante : ''); neto[k] = r3_((neto[k] || 0) - (Number(m.cantidad) || 0)); invDel.add(m.id); }
  });
  Object.keys(neto).forEach(k => { if (!neto[k]) delete neto[k]; });
  del.Inventario = invDel;
  // Fotos de los productos y comprobantes que se van
  rows_('Productos').forEach(p => { if (R.has(p.id)) fotosProd_(p).forEach(f => { try { borrarFoto_(f); } catch (e) {} }); });
  rows_('Pedidos').forEach(p => { if (P.has(p.id) && p.comprobante) try { borrarFoto_(p.comprobante); } catch (e) {} });
  // Lo que se conserva y apuntaba a una venta borrada queda sin venta
  ['Pedidos', 'Ordenes', 'Agenda', 'Consultas'].forEach(t => rows_(t).forEach(r => { if (r.ventaId && V.has(r.ventaId) && !del[t].has(r.id)) upsert_(t, { id: r.id, ventaId: '' }); }));
  let n = 0;
  Object.keys(del).forEach(t => { if (!del[t].size) return; rows_(t).filter(x => del[t].has(x.id)).forEach(x => { deleteRow_(t, x.id); n++; }); });
  if (Object.keys(neto).length) moverStock_(neto, 'ajuste', '', u, 'Limpieza de la prueba: se deshizo lo que movieron las ventas y compras borradas');
  guardarConfig_({ sysLimpiezaPrueba: 'hecha' });
  try { mSet_('Licencias', NEG.lic, Object.assign({ ultimaVenta: '', ventas7: '0' }, usoLic_(false))); CacheService.getScriptCache().remove('L_' + NEG.id); } catch (e) {}
  const res = { productos: R.size, ventas: V.size, compras: K.size, gastos: G.size, pedidos: P.size, cierres: Z.size, clientes: C.size, proveedores: B.size, otros: [...O].length, registros: n, conservados: conservados.slice(0, 20), existencias: Object.keys(neto).length };
  mAppend_('Seguimiento', { id: mId_('SG'), negocioId: NEG.id, tipo: 'cliente', fecha: ahora_().replace('T', ' '), nota: ('Limpió los datos de la prueba: ' + [[R.size, 'productos de ejemplo'], [V.size, 'ventas'], [K.size, 'compras'], [G.size, 'gastos'], [P.size, 'pedidos'], [C.size, 'clientes'], [B.size, 'proveedores'], [Z.size, 'cierres']].filter(x => x[0]).map(x => x[0] + ' ' + x[1]).join(', ') + ' · ' + txt_(u.nombre, 40)).slice(0, 300) });
  return res;
}
function eliminarCuenta_(u, d) {
  req_(u, ['admin']); noVer_();
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Esta opción no está disponible aquí');
  if (String(d.confirmar || '').trim().toUpperCase() !== 'ELIMINAR') throw new Error('Escribe ELIMINAR para confirmar');
  pinOk_(u, d.pin);
  const l = NEG.lic, hoy = hoy_(), motivo = txt_(d.motivo, 120);
  // Su WhatsApp queda libre para registrarse de nuevo: los accesos se marcan (si Vic recupera la cuenta, se destapan)
  const sa = masterSheet_('Accesos'), h = SCHEMA_M.Accesos;
  mRows_('Accesos').filter(a => a.negocioId === l.id && a._fila && String(a.whatsapp).indexOf('x') !== 0).forEach(a => sa.getRange(a._fila, h.indexOf('whatsapp') + 1).setValue('x' + a.whatsapp));
  delete MEMO._m_Accesos;
  mSet_('Licencias', l, { estado: 'Eliminada', eliminadoEl: hoy + '|' + String(l.estado || '') + '|' + motivo, notas: ('Eliminada por el cliente ' + hoy + (motivo ? ' · ' + motivo : '') + (l.notas ? ' · ' + l.notas : '')).slice(0, 500) });
  CacheService.getScriptCache().remove('L_' + l.id);
  mAppend_('Seguimiento', { id: mId_('SG'), negocioId: l.id, tipo: 'cliente', fecha: ahora_().replace('T', ' '), nota: 'El cliente eliminó su cuenta' + (motivo ? ' · «' + motivo + '»' : '') + ' · ' + txt_(u.nombre, 40) });
  return { hasta: addDiasIso_(hoy, 30) };
}
function cambiarClave_(u, d) {
  const c = CacheService.getScriptCache(), k = 'c' + (NEG ? NEG.id : '') + u.id;
  bloqueado_(k);
  if (hash_(String(d.actual || ''), u.salt) !== u.hash) { const seg = fallo_(k, 5); throw new Error((MULTI_NEGOCIO ? 'El PIN actual no es correcto' : 'La contraseña actual no es correcta') + (seg ? '. Espera ' + bloqTexto_(seg) + '.' : '')); }
  acierto_(k);
  if (MULTI_NEGOCIO ? !/^\d{4,6}$/.test(String(d.nueva || '')) : String(d.nueva || '').length < 6) throw new Error(MULTI_NEGOCIO ? 'El PIN debe tener de 4 a 6 números' : 'La nueva contraseña debe tener al menos 6 caracteres');
  const salt = Utilities.getUuid();
  const hashN = hash_(d.nueva, salt);
  upsert_('Usuarios', { id: u.id, salt: salt, hash: hashN });
  try { sincronizarPin_(waDe_(u), hashN, salt); } catch (e) {}
  // Esta sesión sigue abierta con la firma nueva; las demás se cierran
  const val = MULTI_NEGOCIO && NEG ? NEG.id + '|' + u.id + '|' + salt.slice(0, 8) : u.id + '|' + salt.slice(0, 8);
  if (d._token) c.put('S_' + d._token, MULTI_NEGOCIO && NEG ? val + '||' + genSes_(NEG.lic, u.id) : val, SESION_SEG);
  return true;
}

function guardarUsuario_(u, d) {
  req_(u, ['admin']);
  const r = Object.assign({}, d.registro || {});
  const todos = rows_('Usuarios');
  r.usuario = MULTI_NEGOCIO ? waNorm_(r.usuario) : String(r.usuario || '').trim().toLowerCase();
  r.nombre = txt_(r.nombre, 60);
  if (!r.usuario || !r.nombre) throw new Error(MULTI_NEGOCIO ? 'Nombre y WhatsApp son obligatorios' : 'Usuario y nombre son obligatorios');
  if (MULTI_NEGOCIO) {
    if (r.usuario.length < 10) throw new Error('Escribe un número de WhatsApp válido');
    const grupo = new Set(grupoDe_(NEG.lic).map(x => x.id));
    if (mRows_('Accesos').some(x => String(x.whatsapp) === r.usuario && !(x.negocioId === NEG.id && x.usuarioId === r.id) && !grupo.has(x.negocioId))) throw new Error('Ese WhatsApp ya está registrado en otra cuenta');
    // Un WhatsApp que ya entra a OTRO negocio del mismo dueño da acceso a ese negocio: solo el dueño (administrador sin tienda asignada) puede repetirlo
    if (tiendaAsignada_(u, tiendasAct_()) && mRows_('Accesos').some(x => String(x.whatsapp) === r.usuario && x.negocioId !== NEG.id && grupo.has(x.negocioId))) throw new Error('Ese WhatsApp ya entra a otro negocio del dueño. Solo el dueño puede agregarlo aquí.');
  }
  if (/\s/.test(r.usuario)) throw new Error('El usuario no debe tener espacios');
  if (todos.some(x => x.usuario === r.usuario && x.id !== r.id)) throw new Error('Ese usuario ya existe');
  if (ROLES.indexOf(r.rol) < 0) throw new Error('Rol no válido');
  if (r.id === u.id && (r.rol !== 'admin' || r.activo === false)) throw new Error('No puedes quitarte el rol de administrador ni desactivarte');
  // Tienda asignada (con varios giros): quien tiene tienda solo ve la suya. Un administrador con tienda es el encargado
  // de esa tienda; el administrador sin tienda es el dueño y ve todas
  const actU = tiendasAct_(), encU = tiendaAsignada_(u, actU), prevU = r.id ? todos.find(x => x.id === r.id) : null;
  if (r.id && !prevU) throw new Error('El usuario ya no existe');
  if (encU && prevU && prevU.id !== u.id && tiendaAsignada_(prevU, actU) !== encU) throw new Error('Ese usuario es de otra tienda');
  const suc = r.tienda !== undefined ? r.tienda : r.sucursal; delete r.tienda; delete r.sucursal;
  if (suc !== undefined) r.sucursal = actU.length > 1 && actU.indexOf(String(suc)) >= 0 ? String(suc) : '';
  if (encU) r.sucursal = encU; // el encargado solo crea y edita usuarios de su tienda
  else if (r.id === u.id) r.sucursal = ''; // el dueño no se asigna una tienda a sí mismo
  // Siempre debe quedar al menos un administrador de todo el negocio (el dueño)
  if (prevU && prevU.rol === 'admin' && !prevU.sucursal) {
    const sigue = (r.rol || prevU.rol) === 'admin' && !(r.sucursal !== undefined ? r.sucursal : prevU.sucursal) && r.activo !== false;
    if (!sigue && !todos.some(x => x.id !== prevU.id && x.rol === 'admin' && !x.sucursal && x.activo)) throw new Error('Debe quedar al menos un administrador de todo el negocio (sin tienda asignada)');
  }
  delete r.hash; delete r.salt;
  if (d.clave) {
    if (MULTI_NEGOCIO && !/^\d{4,6}$/.test(String(d.clave))) throw new Error('El PIN debe tener de 4 a 6 números');
    if (!MULTI_NEGOCIO && String(d.clave).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');
    r.salt = Utilities.getUuid();
    r.hash = hash_(d.clave, r.salt);
  } else if (!r.id) {
    throw new Error(MULTI_NEGOCIO ? 'Asigna un PIN al nuevo usuario' : 'Asigna una contraseña al nuevo usuario');
  }
  if (!r.id) { r.creado = ahora_(); if (r.activo === undefined) r.activo = true; }
  const g = upsert_('Usuarios', r);
  // Si el administrador cambió su propio PIN, esta sesión sigue abierta (las demás se cierran)
  if (g.id === u.id && r.salt) { try { sincronizarPin_(waDe_(u), r.hash, r.salt); } catch (e) {} }
  if (g.id === u.id && r.salt && d._token) { try { CacheService.getScriptCache().put('S_' + d._token, (MULTI_NEGOCIO && NEG ? NEG.id + '|' : '') + u.id + '|' + r.salt.slice(0, 8), SESION_SEG); } catch (e) {} }
  if (MULTI_NEGOCIO) {
    const acc = mRows_('Accesos').find(x => x.negocioId === NEG.id && x.usuarioId === g.id);
    if (acc) mSet_('Accesos', acc, { whatsapp: g.usuario, activo: g.activo });
    else mAppend_('Accesos', { whatsapp: g.usuario, negocioId: NEG.id, usuarioId: g.id, activo: g.activo });
    mSet_('Licencias', NEG.lic, { usuarios: rows_('Usuarios').filter(x => x.activo).length });
  }
  return publico_(g);
}

/* ===================== CONFIGURACIÓN ===================== */

function config_() {
  const o = Object.assign({}, CONFIG_DEF);
  rows_('Config').forEach(r => { o[r.clave] = String(r.valor); });
  return o;
}

function guardarConfig_(reg) {
  noVer_();
  if (reg && reg.logo && String(reg.logo).length > 48000) throw new Error('El logo es muy pesado. Usa una imagen más sencilla o más pequeña.');
  const s = sh_('Config');
  invalidar_('Config');
  const actual = Object.assign(config_(), reg || {});
  const vals = Object.keys(actual).map(k => [k, String(actual[k])]);
  const antes = Math.max(0, s.getLastRow() - 1);
  filasLibres_(s, 'Config', Math.max(0, vals.length - antes));
  s.getRange(2, 1, vals.length, 2).setValues(vals);
  if (antes > vals.length) s.getRange(2 + vals.length, 1, antes - vals.length, 2).clearContent();
  invalidar_('Config');
  return actual;
}

// Número consecutivo para ventas (V), compras (C) y pedidos (P)
function siguiente_(letra) {
  const k = 'seq' + letra, cfg = config_();
  const n = (Number(cfg[k]) || 0) + 1;
  const o = {}; o[k] = String(n);
  guardarConfig_(o);
  return letra + '-' + String(n).padStart(5, '0');
}

/* ===================== DATOS GENERALES ===================== */

function saldosClientes_() {
  const m = {};
  // Solo tres columnas de Ventas: con miles de ventas es mucho más rápido que leer la hoja entera
  const cli = columna_('Ventas', 'clienteId'), saldo = columna_('Ventas', 'saldo'), anul = columna_('Ventas', 'anulada');
  for (let i = 0; i < cli.length; i++) { if (!anul[i] && saldo[i] > 0.004 && cli[i]) m[cli[i]] = r2_((m[cli[i]] || 0) + saldo[i]); }
  return m;
}
// Con sucursales: lo que debe el local elegido (en «Todos», todo el negocio)
const enLocal_ = x => !SUC_REQ || !LOC || (x.sucursal || 'P') === LOC;
function saldosProveedores_() {
  const m = {};
  rows_('Compras').forEach(c => { if (!c.anulada && c.saldo > 0.004 && c.proveedorId && enLocal_(c)) m[c.proveedorId] = r2_((m[c.proveedorId] || 0) + c.saldo); });
  return m;
}

// Solo lo que cambió en otro equipo del negocio (aviso al instante): los productos indicados (p), los clientes con su saldo (c),
// los proveedores con su saldo (v) y las categorías de gastos (g). Mismas reglas por rol y por local que bootstrap_, pero
// sin bajar todo el negocio: con 1,300 productos son unos KB en vez de ~600 KB.
function parcial_(u, d) {
  d = d || {};
  const r = {};
  if (Array.isArray(d.p)) {
    const ids = d.p.slice(0, 200).map(String), q = new Set(ids);
    r.ids = ids; r.productos = rows_('Productos').filter(p => q.has(String(p.id)));
  }
  if (d.c && ['bodega', 'mesero', 'cocina'].indexOf(u.rol) < 0) { const sc = saldosClientes_(); r.clientes = rows_('Clientes').map(c => { c.saldo = sc[c.id] || 0; return c; }); }
  if (d.v && ['cajero', 'mesero', 'cocina'].indexOf(u.rol) < 0) { const sp = saldosProveedores_(); r.proveedores = rows_('Proveedores').map(p => { p.saldo = sp[p.id] || 0; return p; }); }
  if (d.g && ['admin', 'cajero'].indexOf(u.rol) >= 0) r.gastoCats = catalogoGastos_();
  return r;
}

function bootstrap_(u, d) {
  // Una vez al día: borra las fotos de productos sin movimiento por más de 3 meses
  if (u.rol === 'admin' && config_().sysLimpieza !== hoy_()) { try { lock_(() => limpiarFotos_()); } catch (e) {} }
  // Después de actualizar el sistema: agrega las columnas nuevas a las hojas de este negocio
  if (config_().sysVer !== ESQUEMA) { try { lock_(() => asegurarEncabezados_()); } catch (e) {} }
  const sc = ['bodega', 'mesero', 'cocina'].indexOf(u.rol) >= 0 ? {} : saldosClientes_();
  const sp = ['cajero', 'mesero', 'cocina'].indexOf(u.rol) >= 0 ? {} : saldosProveedores_();
  const r = {
    usuario: publico_(u),
    config: config_(),
    usuarios: rows_('Usuarios').map(publico_).map(x => { const e = encargado_(u); if (e && tiendaAsignada_(x, tiendasAct_()) !== e) { delete x.usuario; x.ajeno = true; } return x; }),
    productos: rows_('Productos'),
    clientes: ['bodega', 'mesero', 'cocina'].indexOf(u.rol) >= 0 ? [] : rows_('Clientes').map(c => { c.saldo = sc[c.id] || 0; return c; }),
    proveedores: ['cajero', 'mesero', 'cocina'].indexOf(u.rol) >= 0 ? [] : rows_('Proveedores').map(p => { p.saldo = sp[p.id] || 0; return p; }),
    gastoCats: ['admin','cajero'].indexOf(u.rol) >= 0 ? catalogoGastos_() : [],
    giros: Object.keys(GIROS).map(k => ({ id: k, n: GIROS[k].n, cats: GIROS[k].cats })),
    licencia: licencia_(),
    plus: plus_(),
    plusIncluido: plusIncluido_(),
    contab: contabOn_(),
    girosActivos: girosActivos_(),
    negocios: misNegocios_(u),
    negocioId: MULTI_NEGOCIO && NEG ? NEG.id : '',
    multi: MULTI_NEGOCIO,
    version: VERSION,
    sar: estadoSAR_()
  };
  if (u.rol === 'admin' || u.rol === 'bodega') { const hc = parseJ_(r.config.sysConteos, []); r.ultimoConteo = Array.isArray(hc) && hc[0] ? hc[0] : null; } // para el botón «Contar inventario»
  sinInternos_(r.config);
  if (MULTI_NEGOCIO && NEG) { try { const dsf = licDesfase_(r.config), upd = Object.assign({ ultimaConexion: ahora_().replace('T', ' ') }, dsf); if (d && d.app) upd.version = String(d.app).slice(0, 12); if (d && d.ins) { const eq = equiposAct_(NEG.lic, u, d); if (eq !== null) upd.equipos = eq; } if (!SOLO_VER && d && d._dev) { const ses = equiposSes_(NEG.lic, u, d._dev); if (ses !== null && ses !== String(NEG.lic.sesiones || '')) upd.sesiones = ses; } if (d && d.vid && !NEG.lic.vid && u.rol === 'admin') upd.vid = String(d.vid).replace(/[^A-Za-z0-9]/g, '').slice(0, 24); mSet_('Licencias', NEG.lic, Object.assign(upd, usoLic_())); if (Object.keys(dsf).length || upd.sesiones) CacheService.getScriptCache().remove('L_' + NEG.id); } catch (e) {} } // con equipos nuevos o cerrados, la licencia en caché ya no sirve
  if (MULTI_NEGOCIO && NEG) { try { r.enlace = enlaceAsegurar_(NEG.lic); } catch (e) { r.enlace = ''; } }
  if (MULTI_NEGOCIO && NEG) { try { r.beta = betaDe_(NEG.lic); } catch (e) { r.beta = []; } } // funciones en prueba encendidas para este negocio
  if (gAparte_()) r.gAparte = gaEstado_(); // productos guardados por giro
  r.sucursales = esSuc_() ? sucursalesCfg_() : []; // locales (principal y sucursales) con la función «sucursales»
  r.maxFotos = maxFotosDe_(NEG && NEG.lic); // cuántas fotos puede llevar cada producto (lo decide el Panel)
  if (sucOn_()) r.maxSuc = maxSucDe_(NEG && NEG.lic); // cuántas sucursales puede tener (lo decide el Panel)
  if (MULTI_NEGOCIO && NEG && !SOLO_VER && u.rol === 'admin' && !encargado_(u)) { try { const en = encuestaToca_(NEG.lic); if (en) r.encuesta = en; } catch (e) {} }
  if (MULTI_NEGOCIO && NEG && !SOLO_VER && d && d.inicio) { try { ingresoCliente_(u, d); } catch (e) {} }
  if (u.rol === 'admin' && !encargado_(u)) { try { const lz = limpiezaEstado_(r.licencia); if (lz) r.limpieza = lz; } catch (e) {} }
  if (d && d.inicio) r.inicio = inicio_(u, d);
  if (MULTI_NEGOCIO && NEG && u.rol === 'admin' && !encargado_(u)) { const cb = cobroDe_(NEG.lic); if (cb && (cb.vencidas.length || (cb.proxima && cb.proxima.f <= addDiasIso_(hoy_(), 5)))) r.cobroVM = cb; try { r.contratoVM = contratosResumen_(NEG.id); } catch (e) {} }
  if (MULTI_NEGOCIO && NEG && u.rol === 'admin' && !encargado_(u)) { const me = mensualDe_(NEG.lic); if (me) r.licMes = { m: me.m, hasta: me.n ? me.hasta : '' }; } // licencia mensual: hasta cuándo tiene pagado
  if (r.cobroVM) r.cobroVM.datosPago = PropertiesService.getScriptProperties().getProperty('DATOS_PAGO_LIC') || '';
  if (MULTI_NEGOCIO && NEG && ['admin', 'cajero'].indexOf(u.rol) >= 0) { const an = anuncioPara_(); if (an) r.anuncio = an; }
  if (SOLO_VER) r.soporte = { negocio: NEG ? NEG.lic.negocio : '' };
  return r;
}

/* ===================== LICENCIA ===================== */

function licencia_() {
  if (MULTI_NEGOCIO) return NEG ? licNegocio_(NEG.lic) : { estado: 'completa' };
  if (!DIAS_PRUEBA) return { estado: 'completa' };
  const pr = PropertiesService.getScriptProperties();
  if (pr.getProperty('LICENCIA') === 'activa') return { estado: 'completa' };
  let ini = pr.getProperty('PRUEBA_INICIO');
  if (!ini) { ini = String(Date.now()); pr.setProperty('PRUEBA_INICIO', ini); }
  const extra = Number(pr.getProperty('PRUEBA_EXTRA') || 0);
  const vence = Number(ini) + (DIAS_PRUEBA + extra) * 86400000;
  const resta = Math.ceil((vence - Date.now()) / 86400000);
  return { estado: resta > 0 ? 'prueba' : 'vencida', diasRestantes: Math.max(0, resta),
    vence: Utilities.formatDate(new Date(vence), TZ, 'yyyy-MM-dd'), contacto: CONTACTO_WA };
}

// Ejecútala desde el editor (modo un solo negocio) cuando el cliente pague
function activarLicencia() {
  PropertiesService.getScriptProperties().setProperty('LICENCIA', 'activa');
  Logger.log('Sistema activado: licencia completa');
}

// Agrega días a la prueba (modo un solo negocio)
function extenderPrueba(dias) {
  const pr = PropertiesService.getScriptProperties();
  const n = Number(dias) || 7;
  pr.setProperty('PRUEBA_EXTRA', String(Number(pr.getProperty('PRUEBA_EXTRA') || 0) + n));
  Logger.log('Prueba extendida ' + n + ' días');
}

/* ===================== MULTI-NEGOCIO: LICENCIAS Y ACCESOS ===================== */

function master_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function masterSheet_(name) {
  const m = master_();
  let s = m.getSheetByName(name);
  if (s && !MEMO['_hm_' + name]) {
    // Después de actualizar el sistema: agrega al final las columnas nuevas del esquema
    MEMO['_hm_' + name] = 1;
    anchoHoja_(s, SCHEMA_M[name].length);
    try {
      const h = SCHEMA_M[name], nc = s.getLastColumn(), cur = nc ? s.getRange(1, 1, 1, nc).getValues()[0].filter(x => x !== '') : [];
      if (cur.length && cur.length < h.length && cur.every((k, i) => k === h[i])) s.getRange(1, cur.length + 1, 1, h.length - cur.length).setValues([h.slice(cur.length)]).setFontWeight('bold').setBackground('#d10f6f').setFontColor('#ffffff');
    } catch (e) {}
  }
  if (!s) {
    s = m.insertSheet(name);
    const h = SCHEMA_M[name];
    anchoHoja_(s, h.length);
    s.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#d10f6f').setFontColor('#ffffff');
    s.setFrozenRows(1);
    h.forEach((k, i) => { if (M_TEXTO.indexOf(k) >= 0) s.getRange(2, i + 1, s.getMaxRows() - 1, 1).setNumberFormat('@'); });
    if (['Accesos', 'SoporteMsg', 'Seguimiento', 'Visitas'].indexOf(name) >= 0) { try { s.hideSheet(); } catch (e) {} }
    if (name === 'Licencias') {
      try {
        const regla = SpreadsheetApp.newDataValidation().requireValueInList(['Prueba', 'Activa', 'Vencida', 'Bloqueada'], true).build();
        s.getRange(2, h.indexOf('estado') + 1, s.getMaxRows() - 1, 1).setDataValidation(regla);
        s.getRange(2, h.indexOf('vencePrueba') + 1, s.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');
      } catch (e) {}
    }
  }
  return s;
}

function mRows_(name) {
  const key = '_m_' + name;
  if (!MEMO[key]) {
    const s = masterSheet_(name), n = s.getLastRow(), h = SCHEMA_M[name];
    MEMO[key] = n < 2 ? [] : s.getRange(2, 1, n - 1, h.length).getValues().map((r, i) => {
      const o = { _fila: i + 2 };
      h.forEach((k, j) => {
        let v = r[j];
        if (v instanceof Date) v = k === 'version' ? '' : Utilities.formatDate(v, TZ, k === 'vencePrueba' || k === 'desde' || k === 'hasta' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm'); // versión que Sheets convirtió en fecha: se ignora y se reescribe en la próxima conexión
        o[k] = (v === null || v === undefined) ? '' : (k === 'activo' ? !(v === false || v === 'false' || v === 'FALSE') : String(v));
      });
      return o;
    }).filter(o => o[h[0]] !== '');
  }
  return MEMO[key];
}

const M_TEXTO = ['enlace','persona','giros','pagina','origen','vid','ref','desde','hasta','llegoPor','whatsapp','id','negocioId','usuarioId','hojaId','registro','ultimaConexion','ultimaVenta','version','chatId','fecha','ultimo','creado','version','firmadoEl','huella'];
function mId_(p) { return p + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0'); }
// Día de prueba en que va el negocio (1 = el día que se registró)
function diaPrueba_(l) { const ms = msDeLocal_(String(l.registro || '').replace(' ', 'T')); return ms ? Math.floor((Date.now() - ms) / 86400000) + 1 : 0; }
function mCell_(v, k) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v) && M_TEXTO.indexOf(k) < 0) return "'" + v;
  // Versiones como 1.9.4: Google Sheets las convierte en fecha si no van como texto
  if (k === 'version' && typeof v === 'string' && /^\d+(\.\d+)+$/.test(v)) return "'" + v;
  return v;
}
// Busca la fila del registro en la hoja maestra (la fila guardada puede haber cambiado si alguien borró filas)
function mFila_(name, rec) {
  if (!rec) return 0;
  const s = masterSheet_(name), h = SCHEMA_M[name], claves = name === 'Accesos' ? ['negocioId', 'usuarioId'] : ['id'];
  const coincide = r => claves.every(k => String(r[h.indexOf(k)]) === String(rec[k]));
  const f = Number(rec._fila);
  if (f >= 2 && f <= s.getLastRow() && coincide(s.getRange(f, 1, 1, h.length).getValues()[0])) return f;
  delete MEMO['_m_' + name];
  const x = mRows_(name).find(o => claves.every(k => String(o[k]) === String(rec[k])));
  if (x && rec) rec._fila = x._fila;
  return x ? x._fila : 0;
}
function mSet_(name, rec, campos) {
  noVer_();
  const fila = mFila_(name, rec);
  if (!fila) return;
  const s = masterSheet_(name), h = SCHEMA_M[name];
  Object.keys(campos).forEach(k => { const c = h.indexOf(k); if (c >= 0) s.getRange(fila, c + 1).setValue(mCell_(campos[k], k)); });
  delete MEMO['_m_' + name];
}

function mAppend_(name, o) {
  noVer_();
  masterSheet_(name).appendRow(SCHEMA_M[name].map(k => mCell_(o[k], k)));
  delete MEMO['_m_' + name];
}

// Normaliza el WhatsApp: solo números y con código de Honduras si vienen 8 dígitos
function waNorm_(w) {
  let d = String(w || '').replace(/\D/g, '');
  if (d.length === 8) d = '504' + d;
  return d;
}

function negocioPorId_(id) {
  // Enlace con nombre (…/variedades-sofia): se busca el negocio que lo tiene y se sigue con su código de siempre
  if (/^[a-z0-9-]{3,30}$/.test(String(id)) && !mRows_('Licencias').some(x => x.id === id)) { const e = mRows_('Licencias').find(x => String(x.enlace || '') === id && !esEliminada_(x)); if (e) id = e.id; }
  const c = CacheService.getScriptCache();
  try { const x = c.get('L_' + id); if (x) return JSON.parse(x); } catch (e) {}
  let l = mRows_('Licencias').find(x => x.id === id) || null;
  if (l && esEliminada_(l)) l = null; // cliente eliminado desde el Panel: ni sesión ni tienda
  if (l) { try { c.put('L_' + id, JSON.stringify(l), 120); } catch (e) {} }
  return l;
}
/* Enlace con nombre de la tienda (1.9.88): app.molinasoluciones.com/nombre-del-negocio. Sale del nombre del negocio la primera vez
 * que alguien del negocio abre la app y el dueño puede cambiarlo. El enlace con código (?tienda=CÓDIGO) sigue funcionando siempre. */
const ENLACE_RES = ['panel', 'tiendas', 'tienda', 'app', 'guia', 'iconos', 'catrachas', 'demo', 'index', 'admin', 'api', 'soporte', 'molina', 'negocio', 'ayuda', 'login', 'registro', 'www', 'visitas', 'codigo', 'contrato', 'contratos'];
function enlaceLimpio_(t) { return norm_(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, ''); }
function enlaceLibre_(e, propioId) { return e.length >= 3 && ENLACE_RES.indexOf(e) < 0 && !mRows_('Licencias').some(l => l.id !== propioId && !esEliminada_(l) && (String(l.enlace || '') === e || String(l.id).toLowerCase() === e)); }
function enlaceAsegurar_(lic) {
  const f = mRows_('Licencias').find(x => x.id === lic.id); if (!f) return '';
  if (f.enlace) return (lic.enlace = String(f.enlace));
  let base = enlaceLimpio_(f.negocio); if (base.length < 3) base = 'tienda-' + String(f.id).toLowerCase().slice(-5);
  let e = base, n = 2; while (!enlaceLibre_(e, f.id) && n < 300) e = base.slice(0, 26).replace(/-+$/, '') + '-' + (n++);
  mSet_('Licencias', f, { enlace: e }); lic.enlace = e;
  try { CacheService.getScriptCache().remove('L_' + f.id); } catch (z) {}
  return e;
}
function tiendaEnlace_(u, d) {
  req_(u, ['admin']);
  if (encargado_(u)) throw new Error('Solo el dueño del negocio puede cambiar el enlace de la tienda');
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Este sistema no usa enlaces con nombre');
  const e = enlaceLimpio_(d && d.enlace), actual = enlaceAsegurar_(NEG.lic);
  if (e.length < 3) throw new Error('El nombre del enlace debe tener al menos 3 letras o números');
  const libre = e === actual || enlaceLibre_(e, NEG.id);
  if (d && d.probar) return { enlace: e, libre: libre };
  if (!libre) throw new Error(ENLACE_RES.indexOf(e) >= 0 ? 'Ese nombre está reservado. Prueba con otro.' : 'Ese nombre ya lo usa otra tienda. Prueba con otro.');
  if (e !== actual) { const f = mRows_('Licencias').find(x => x.id === NEG.id); mSet_('Licencias', f, { enlace: e }); NEG.lic.enlace = e; try { CacheService.getScriptCache().remove('L_' + NEG.id); } catch (z) {} }
  return { enlace: e };
}
/* Entradas de los clientes a su programa (1.9.88): cada vez que alguien de un negocio abre la app queda una fila en Visitas con
 * página «c-código», quién entró y desde qué equipo (una por usuario cada 30 minutos). Van aparte: no se suman a las visitas
 * de las páginas de Molina ni a las de las tiendas. Solo las ve Vic en el Panel (Visitas › «Clientes que entraron»). */
function esCli_(p) { return String(p).indexOf('c-') === 0; }
function ingresoCliente_(u, d) {
  const c = CacheService.getScriptCache(), k = 'IN_' + NEG.id + '_' + u.id;
  if (c.get(k)) return;
  c.put(k, '1', 1800);
  mAppend_('Visitas', { id: mId_('VI'), fecha: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), pagina: 'c-' + String(NEG.id).toLowerCase(), origen: 'cliente',
    disp: d && d.disp === 'pc' ? 'pc' : 'cel', vid: String(u.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24), ref: txt_(String(u.nombre || '').split(' ')[0], 20).replace(/\|/g, '') + '|' + String(u.rol || '') + '|' + String(d && d.vid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24) }); // el navegador: así su propio enlace de bienvenida no cuenta como compartido
}
// Panel: entradas de clientes entre dos días (la más antigua primero)
function ingresosClientes_(desde, hasta) {
  const lic = {}; mRows_('Licencias').forEach(l => { lic['c-' + String(l.id).toLowerCase()] = l; });
  return visitasFilas_(60000, 'cli').filter(x => { const k = x.fecha.slice(0, 10); return k >= desde && k <= hasta; }).map(x => { const l = lic[x.pagina], r = String(x.ref || '').split('|');
    return { f: x.fecha, id: l && !esEliminada_(l) ? l.id : '', n: l ? l.negocio : 'Negocio eliminado', q: r[0] || '', rol: r[1] || '', d: x.disp === 'pc' ? 'pc' : 'cel' }; });
}
function esEliminada_(l) { return String(l && l.estado || '').trim().toLowerCase() === 'eliminada';
}

function setNegocio_(lic) {
  if (!NEG || NEG.id !== lic.id) { delete MEMO._ss; LOC = ''; LOC_STOCK = ''; LOC_CLI = ''; SUC_REQ = false; LOC_VER = ''; } // lo de una sucursal nunca pasa a otro negocio ni a las tareas programadas
  NEG = { id: lic.id, hojaId: lic.hojaId, lic: lic };
}

// Campos de la ficha en Licencias que ya no coinciden con la configuración real del negocio (tipo y nombre)
function licDesfase_(cfg) {
  const o = {};
  if (!NEG || !NEG.lic) return o;
  const g = own_(GIROS, cfg.giro) ? GIROS[cfg.giro].n : '';
  if (g && String(NEG.lic.giro || '') !== g) o.giro = g;
  const n = txt_(cfg.nombre, 60);
  if (n && String(NEG.lic.negocio || '') !== n) o.negocio = n;
  return o;
}

// Uso real del negocio para el Panel: última venta y ventas de los últimos 7 días (recien = se llama justo después de cobrar)
function usoLic_(recien) {
  const lim = Date.now() - 7 * 86400000, v = rowsDesde_('Ventas', lim).filter(x => !x.anulada && msDeLocal_(x.fecha) >= lim);
  const o = { ventas7: Math.max(v.length, recien ? 1 : 0) };
  if (recien) o.ultimaVenta = ahora_().replace('T', ' ');
  else if (v.length) o.ultimaVenta = String(v.map(x => x.fecha).sort().pop()).replace('T', ' ').slice(0, 16);
  return o;
}

// Colaborador: alguien que ayuda a mostrar el programa. Entra con todo activo (licencia, Plus, Contabilidad, todos los giros), sin cobro ni vencimiento, y no cuenta en los números del Panel
function esColab_(l) { return String(l && l.estado || '').trim().toLowerCase() === 'colaborador'; }
function licNegocio_(l) {
  const est = String(l.estado || '').trim().toLowerCase();
  if (est === 'activa' || est === 'colaborador') return { estado: 'completa' };
  if (est === 'bloqueada' || est === 'eliminada') return { estado: 'bloqueada', contacto: CONTACTO_WA, eliminada: est === 'eliminada' && !!l.eliminadoEl };
  const vence = String(l.vencePrueba || '').slice(0, 10);
  const fin = /^\d{4}-\d{2}-\d{2}$/.test(vence) ? msDeLocal_(vence + 'T00:00') : 0; // medianoche de Honduras (antes dependía de la hora del servidor y vencía a las 6 p. m. del día anterior)
  const resta = Math.ceil((fin - Date.now()) / 86400000);
  const r = { estado: resta > 0 ? 'prueba' : 'vencida', diasRestantes: Math.max(0, resta), vence: vence, dia: diaPrueba_(l), contacto: CONTACTO_WA };
  const debe = r.estado === 'prueba' ? 'Prueba' : 'Vencida';
  if (l.estado !== debe && l.id) {
    try { mSet_('Licencias', l, { estado: debe }); CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
    l.estado = debe;
  }
  return r;
}

function bloquearSiVence_() {
  const lic = licencia_();
  if (lic.estado === 'vencida' || lic.estado === 'bloqueada') {
    throw new Error('PRUEBA_VENCIDA|' + JSON.stringify({ contacto: CONTACTO_WA, nombre: NEG ? NEG.lic.negocio : '', tipo: lic.eliminada ? 'eliminada' : lic.estado }));
  }
  // Pago programado vencido y sin registrar después de los días de gracia: el programa se pausa hasta que Vic lo marque
  const cb = MULTI_NEGOCIO && NEG && NEG.lic ? cobroDe_(NEG.lic) : null;
  if (cb && cb.pausado) throw new Error('PRUEBA_VENCIDA|' + JSON.stringify({ contacto: CONTACTO_WA, nombre: NEG.lic.negocio, tipo: 'pago', total: cb.total, conceptos: cb.vencidas.map(c => c.c), desde: cb.desde }));
}

function loginMulti_(d, ip) {
  const wa = waNorm_(d.whatsapp);
  // Bloqueo progresivo por WhatsApp (5 fallos) y por conexión (20 fallos con cualquier número): 10 min → 1 h → 6 h
  bloqueado_(wa, 'Demasiados intentos fallidos.');
  if (ip) bloqueado_('i' + ip, 'Demasiados intentos fallidos desde esta conexión.');
  // Una persona puede tener varios negocios con el mismo WhatsApp y PIN (los vincula Vic desde el Panel)
  const accs = mRows_('Accesos').filter(x => String(x.whatsapp) === wa && x.activo);
  const falla = () => {
    const seg = fallo_(wa, 5); if (ip) fallo_('i' + ip, 20);
    if (seg) avisarBloqueo_(accs.map(a => a.negocioId), seg);
    return new Error('WhatsApp o PIN incorrectos' + (seg ? '. Espera ' + bloqTexto_(seg) + '.' : ''));
  };
  if (!accs.length) throw falla();
  const validos = []; let errHoja = null;
  accs.forEach(acc => {
    const lic = negocioPorId_(acc.negocioId);
    if (!lic) return;
    try { // si la hoja de uno de sus negocios no abre, puede entrar a los demás
      cambiarA_(lic);
      const u = rows_('Usuarios').find(x => x.id === acc.usuarioId);
      if (u && u.activo && hash_(String(d.pin || ''), u.salt) === u.hash) validos.push({ lic: lic, u: u });
    } catch (e) { errHoja = e; }
  });
  if (!validos.length && errHoja) throw errHoja; // la hoja no abrió: no es un PIN malo
  if (!validos.length) throw falla();
  acierto_(wa); if (ip) acierto_('i' + ip); // un ingreso correcto también limpia el contador de la conexión (si no, una conexión compartida se bloqueaba con fallos sueltos acumulados)
  let v = validos[0];
  const lista = () => validos.map(x => ({ id: x.lic.id, negocio: x.lic.negocio, giro: x.lic.giro, estado: licNegocio_(x.lic).estado }));
  if (validos.length > 1) {
    v = d.negocioId ? validos.find(x => x.lic.id === String(d.negocioId)) : null;
    if (!v) return { elegir: lista() };
  }
  cambiarA_(v.lic);
  // El negocio recordado en este equipo está en pausa: se le muestra la lista para que entre a otro (no queda fuera)
  if (d.pref && validos.length > 1) { try { bloquearSiVence_(); } catch (e) { if (String(e.message).indexOf('PRUEBA_VENCIDA|') === 0) return { elegir: lista(), prefNo: true }; throw e; } }
  bloquearSiVence_();
  return { token: nuevoToken_(v.lic.id + '|' + v.u.id + '|' + String(v.u.salt).slice(0, 8)), usuario: publico_(v.u) };
}
// Pasar a leer/escribir otro negocio dentro de la misma solicitud (lo leído del anterior se olvida)
function cambiarA_(lic) {
  Object.keys(MEMO).forEach(k => { if (k.indexOf('_m_') !== 0 && k.indexOf('_hm_') !== 0) delete MEMO[k]; });
  NEG = { id: lic.id, hojaId: lic.hojaId, lic: lic };
}
// WhatsApp con el que entra el usuario de esta sesión
function waDe_(u) {
  if (!MULTI_NEGOCIO || !NEG) return '';
  const a = mRows_('Accesos').find(x => x.negocioId === NEG.id && x.usuarioId === u.id);
  return a ? String(a.whatsapp) : '';
}
// Los otros negocios a los que entra la misma persona (para «Cambiar de negocio»)
function misNegocios_(u) {
  const wa = waDe_(u);
  if (!wa) return [];
  const l = mRows_('Accesos').filter(x => String(x.whatsapp) === wa && x.activo).map(a => negocioPorId_(a.negocioId)).filter(Boolean)
    .map(x => { const e = licNegocio_(x).estado; return { id: x.id, negocio: x.negocio, giro: x.giro, actual: x.id === NEG.id, estado: e === 'completa' ? 'activa' : e }; });
  return l.length > 1 ? l : [];
}
function cambiarNegocio_(u, d) {
  const wa = waDe_(u);
  const acc = wa ? mRows_('Accesos').find(x => String(x.whatsapp) === wa && x.activo && x.negocioId === String(d.negocioId || '')) : null;
  if (!acc) throw new Error('No tienes acceso a ese negocio');
  const lic = negocioPorId_(acc.negocioId);
  if (!lic) throw new Error('Ese negocio ya no existe');
  cambiarA_(lic);
  const u2 = rows_('Usuarios').find(x => x.id === acc.usuarioId);
  if (!u2 || !u2.activo) throw new Error('Tu usuario en ese negocio está desactivado');
  bloquearSiVence_();
  return { token: nuevoToken_(lic.id + '|' + u2.id + '|' + String(u2.salt).slice(0, 8)), usuario: publico_(u2) };
}
// Si la persona cambia su PIN en un negocio, cambia también en sus otros negocios
function sincronizarPin_(wa, hash, salt) {
  if (!MULTI_NEGOCIO || !NEG || !wa) return;
  const yo = NEG.lic;
  mRows_('Accesos').filter(x => String(x.whatsapp) === wa && x.activo && x.negocioId !== yo.id).forEach(a => {
    const lic = negocioPorId_(a.negocioId);
    if (!lic) return;
    try { cambiarA_(lic); upsert_('Usuarios', { id: a.usuarioId, hash: hash, salt: salt }); } catch (e) {}
  });
  cambiarA_(yo);
}

function carpeta_() {
  const it = DriveApp.getFoldersByName(CARPETA_DATOS);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_DATOS);
}

function registrar_(d) {
  if (!MULTI_NEGOCIO) throw new Error('Acción no válida');
  const negocio = txt_(d.negocio, 60), nombre = txt_(d.nombre, 60);
  const giro = own_(GIROS, d.giro) ? d.giro : 'otro';
  const wa = waNorm_(d.whatsapp), pin = String(d.pin || '');
  if (!negocio) throw new Error('Escribe el nombre de tu negocio');
  if (!nombre) throw new Error('Escribe tu nombre');
  if (wa.length < 10) throw new Error('Escribe tu número de WhatsApp');
  if (!/^\d{4,6}$/.test(pin)) throw new Error('El PIN debe tener de 4 a 6 números');
  // La ciudad es obligatoria: es la ciudad con la que el negocio sale en Tiendas Catrachas (dirCiudad)
  if ((txt_(d.ciudad, 40).match(/[a-záéíóúüñ]/gi) || []).length < 3) throw new Error('Escribe la ciudad donde está tu negocio. Si no ves ese campo, cierra la app y vuelve a abrirla.');
  const yaExiste = () => { delete MEMO._m_Accesos; return mRows_('Accesos').some(x => String(x.whatsapp) === wa); };
  if (yaExiste()) throw new Error('Ese WhatsApp ya tiene una cuenta. Toca «Ya tengo cuenta» para ingresar.');
  const cs = CacheService.getScriptCache(), nReg = Number(cs.get('REG_H') || 0);
  if (nReg >= 30) throw new Error('Hay muchos registros en este momento. Intenta de nuevo en una hora o escríbenos por WhatsApp.');
  // Un registro a la vez por WhatsApp: si el cliente toca dos veces o reintenta, el segundo intento se rechaza mientras el primero termina
  const kReg = 'REG_' + wa;
  if (cs.get(kReg)) throw new Error('Tu negocio se está creando, espera un momento. Si ya tienes cuenta, toca «Ya tengo cuenta».');
  cs.put(kReg, '1', 180);
  try { return registrarCrear_(d, negocio, nombre, giro, wa, pin, yaExiste, cs, nReg); } finally { try { cs.remove(kReg); } catch (e) {} }
}
// Fecha en que vence la prueba de un negocio nuevo: 7 días, o la fecha de la promoción si llega más lejos
function vencePruebaNueva_() {
  const normal = Utilities.formatDate(new Date(Date.now() + DIAS_PRUEBA * 86400000), TZ, 'yyyy-MM-dd');
  const p = PROMO_PRUEBA && PROMO_PRUEBA.hasta;
  return p && /^\d{4}-\d{2}-\d{2}$/.test(p) && p > normal ? p : normal;
}
function registrarCrear_(d, negocio, nombre, giro, wa, pin, yaExiste, cs, nReg) {
  // La hoja del negocio se crea y se prepara fuera del candado (tarda): así no detiene las ventas de los demás negocios
  const libro = SpreadsheetApp.create('Negocio – ' + negocio);
  try { DriveApp.getFileById(libro.getId()).moveTo(carpeta_()); } catch (e) {}
  const id = 'N' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase();
  const ahora = ahora_().replace('T', ' ');
  const lic = { id: id, negocio: negocio, giro: GIROS[giro].n, dueno: nombre, whatsapp: wa, registro: ahora,
    vencePrueba: vencePruebaNueva_(),
    estado: 'Prueba', usuarios: 1, ultimaConexion: ahora, hojaId: libro.getId(),
    origen: slug_(d.origen && d.origen.o, 20), vid: String(d.origen && d.origen.v || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24) };
  NEG = { id: id, hojaId: libro.getId(), lic: lic };
  MEMO._ss = libro;
  instalarNegocio_({ nombre: negocio, giro: giro, telefono: wa.length === 11 && wa.indexOf('504') === 0 ? wa.slice(3, 7) + '-' + wa.slice(7) : wa,
    sinOrdenes: giro === 'repuestos' && d.taller === 'no', // «Repuestos y taller»: si solo vende repuestos, las órdenes de trabajo empiezan apagadas
    ciudad: txt_(d.ciudad, 40), // la ciudad se pide al registrarse: con ella el negocio sale bien ubicado en Tiendas Catrachas desde el inicio
    admin: { usuario: wa, nombre: nombre, pin: pin } });
  const adm = rows_('Usuarios').find(x => x.usuario === wa);
  return lock_(() => {
    if (yaExiste()) { try { DriveApp.getFileById(libro.getId()).setTrashed(true); } catch (e) {} throw new Error('Ese WhatsApp ya tiene una cuenta. Toca «Ya tengo cuenta» para ingresar.'); }
    mAppend_('Licencias', lic);
    mAppend_('Accesos', { whatsapp: wa, negocioId: id, usuarioId: adm.id, activo: true });
    cs.put('REG_H', String(nReg + 1), 3600);
    return { token: nuevoToken_(id + '|' + adm.id + '|' + String(adm.salt).slice(0, 8)), usuario: publico_(adm) };
  });
}

/* ===================== FUNCIONES POR TIPO DE NEGOCIO ===================== */
/* Cada giro trae encendidas las funciones que le sirven; cualquier negocio puede encender las demás desde Ajustes. */
const MODULOS_GIRO = { farmacia: ['caducidad'], tienda: ['caducidad'], comida: ['comanda', 'mesas', 'cotizaciones', 'proyectos'], repuestos: ['ordenes'], carwash: ['ordenes', 'agenda', 'variantes'], floristeria: ['variantes'], manualidades: ['variantes', 'proyectos'], joyeria: ['variantes', 'series'], servicios: ['ordenes'], tecnologia: ['series', 'ordenes'], boutique: ['variantes'], variedades: ['variantes'], compras: ['variantes'], panaderia: ['encargos', 'proyectos'], belleza: ['agenda'], catalogo: ['variantes', 'catalogo'], streaming: ['suscripciones', 'secciones'], recargas: ['secciones'], veterinaria: ['mascotas', 'agenda', 'caducidad', 'ordenes'], servicios: ['ordenes', 'cotizaciones', 'proyectos'], otro: ['proyectos'], vitaminas: ['caducidad', 'lotes', 'recompra', 'variantes', 'catalogo', 'secciones'] };
// ¿La función k viene incluida en el giro g? En «Repuestos y taller» las órdenes se pueden apagar (sinOrdenes = solo vende repuestos)
function modFijo_(k, g, cfg) { return (MODULOS_GIRO[g] || []).indexOf(k) >= 0 && !(g === 'repuestos' && k === 'ordenes' && cfg && cfg.sinOrdenes === 'si'); }
function modOn_(k) { const cfg = config_(); return cfg[k] === 'si' || girosActivos_(cfg).some(g => modFijo_(k, g, cfg)); }
// Funciones que se encienden por negocio o por tienda (las mismas de «Funciones» en la app)
const MODULOS_SRV = ['caducidad', 'lotes', 'recompra', 'mesas', 'comanda', 'ordenes', 'series', 'variantes', 'encargos', 'agenda', 'suscripciones', 'mascotas', 'secciones', 'catalogo', 'cotizaciones', 'proyectos', 'plazos'];
const EST_ORDEN = ['recibido', 'proceso', 'listo', 'entregado', 'cancelado'];
const EST_AGENDA = ['pendiente', 'atendido', 'cancelado'];

/* ---- Caducidad: productos por vencer (farmacia, pulpería) ---- */
function caducan_() {
  const h = hoy_(), lim = diasAtras_(-30);
  const l = rows_('Productos').filter(p => p.activo && p.caduca && p.caduca <= lim && (Number(p.stock) > 0 || p.tipo !== 'producto'))
    .map(p => ({ id: p.id, nombre: p.nombre, caduca: p.caduca, stock: p.stock, vencido: p.caduca < h }))
    .sort((a, b) => a.caduca < b.caduca ? -1 : 1);
  return { n: l.length, vencidos: l.filter(x => x.vencido).length, lista: l.slice(0, 8) };
}

/* ---- Repuestos: a qué vehículos le queda cada repuesto (1.9.94) ----
   compat = JSON { t: 'carro' | 'moto' | 'ambos', v: [[marca, modelo, desde, hasta], …] } · sin vehículos = universal */
const COMPAT_MAX = 40;
const MARCAS_2P = ['Mercedes Benz', 'Land Rover', 'Alfa Romeo', 'Great Wall', 'Aston Martin', 'Harley Davidson', 'Royal Enfield', 'Rolls Royce'];
const titulo_ = t => t === t.toLowerCase() ? t.replace(/(^|\s)\S/g, m => m.toUpperCase()) : t;
function anioCompat_(x) { const n = parseInt(x, 10), tope = new Date().getFullYear() + 1; return isNaN(n) ? NaN : Math.max(1950, Math.min(tope, n)); }
/* ---- Restaurante: despiece y receta ----
 * despiece (en lo que se compra entero): { m: 'peso' | 'igual', v: [{ id: pieza, n: piezas por cada unidad comprada, p: peso relativo }] }
 * receta (en el plato): [{ id: pieza o insumo, n: cantidad por plato }] + recetaExtra (lo demás del plato, en lempiras)
 * Las piezas deben ser productos que controlan existencias; el producto no puede ser pieza de sí mismo. */
function piezasValidas_(lista, propio, que) {
  const pm = porId_(rows_('Productos')), vistos = {};
  return lista.filter(x => x && typeof x === 'object').map(x => {
    const id = String(x.id || ''), n = r3_(Number(x.n) || 0);
    const p = pm[id];
    if (!p) throw new Error('Una pieza ' + que + ' ya no existe');
    if (propio && id === propio) throw new Error('«' + p.nombre + '» no puede ser pieza de sí mismo');
    if (p.tipo !== 'producto') throw new Error('«' + p.nombre + '» no controla existencias: no puede ser pieza ' + que);
    if (!(n > 0) || n > 9999) throw new Error('Escribe cuántas «' + p.nombre + '» van ' + que);
    if (vistos[id]) throw new Error('«' + p.nombre + '» está dos veces ' + que);
    vistos[id] = 1;
    return { id: id, n: n, p: x.p };
  });
}
function despieceLimpio_(x, propio) {
  if (!x) return '';
  const o = typeof x === 'object' ? x : parseJ_(x, null);
  if (!o || !Array.isArray(o.v)) throw new Error('El despiece no es válido');
  if (o.v.length > 12) throw new Error('El despiece admite hasta 12 piezas');
  const m = o.m === 'igual' ? 'igual' : 'peso';
  const v = piezasValidas_(o.v, propio, 'del despiece').map(y => ({ id: y.id, n: y.n, p: m === 'igual' ? 1 : Math.max(0.01, Math.min(1000, r2_(Number(y.p) || 1))) }));
  return v.length ? JSON.stringify({ m: m, v: v }) : '';
}
function recetaLimpia_(x, propio) {
  if (!x) return '';
  const o = typeof x === 'object' ? x : parseJ_(x, null);
  if (!Array.isArray(o)) throw new Error('Lo que lleva el plato no es válido');
  if (o.length > 12) throw new Error('Un plato admite hasta 12 piezas o insumos');
  const v = piezasValidas_(o, propio, 'en el plato').map(y => ({ id: y.id, n: y.n }));
  return v.length ? JSON.stringify(v) : '';
}
function despieceDe_(p) { const o = p && p.despiece ? parseJ_(p.despiece, null) : null; return o && Array.isArray(o.v) && o.v.length ? o : null; }
function recetaDe_(p) { const o = p && p.receta ? parseJ_(p.receta, null) : null; return Array.isArray(o) && o.length ? o : null; }
function tieneReceta_(p) { return !!recetaDe_(p) || Number(p && p.recetaExtra) > 0; }
// Costo de un plato: piezas al costo actual de cada una + lo demás del plato (una pieza borrada no suma)
function costoReceta_(p, pm) {
  pm = pm || porId_(rows_('Productos'));
  const rc = recetaDe_(p) || [];
  return r4_(rc.reduce((a, x) => a + (pm[x.id] ? (Number(pm[x.id].costo) || 0) * x.n : 0), 0) + (Number(p.recetaExtra) || 0));
}
// Reparto del costo de una línea de compra entre las piezas: { id: { cant, costo unitario } }
// Los platos que llevan estas piezas actualizan su costo (para que la lista y los reportes muestren el costo de hoy)
function refrescarRecetas_(ids) {
  const set = {}; (ids || []).forEach(id => { set[id] = 1; });
  const prods = rows_('Productos'), pm = porId_(prods);
  prods.forEach(p => { const rc = recetaDe_(p); if (!rc || !rc.some(x => set[x.id])) return;
    const c = costoReceta_(p, pm); if (Math.abs(c - (Number(p.costo) || 0)) > 0.00005) upsert_('Productos', { id: p.id, costo: c }); });
}
function insumos_(ventas, pm) {
  const set = {};
  Object.keys(pm).forEach(id => { const p = pm[id], dp = despieceDe_(p), rc = recetaDe_(p);
    if (dp) dp.v.forEach(x => { set[x.id] = 1; }); if (rc) rc.forEach(x => { set[x.id] = 1; }); });
  const ids = Object.keys(set).filter(id => pm[id] && pm[id].tipo === 'producto');
  if (!ids.length) return null;
  const vids = {}; ventas.forEach(v => { vids[v.id] = 1; });
  const desde = ventas.reduce((a, v) => Math.min(a, idMs_(v.id) || a), Date.now()) - 60000;
  let usado = 0;
  if (ventas.length) rowsDesde_('Inventario', desde).forEach(m => { if (m.tipo === 'venta' && vids[m.refId] && set[m.productoId]) usado += -(Number(m.cantidad) || 0) * (Number(m.costo) || 0); });
  const quedan = ids.map(id => pm[id]).filter(p => Number(p.stock) > 0).map(p => ({ nombre: p.nombre, stock: r3_(p.stock), valor: r2_(p.stock * (Number(p.costo) || 0)) })).sort((a, b) => b.valor - a.valor);
  return { usado: r2_(usado), queda: r2_(quedan.reduce((a, x) => a + x.valor, 0)), detalle: quedan.slice(0, 4), faltan: ids.filter(id => Number(pm[id].stock) < 0).map(id => pm[id].nombre).slice(0, 4) };
}
function fmtPaq_(cant, paq) { const n = cant / paq; return (Math.abs(n - Math.round(n)) < 0.0005 ? Math.round(n) : r2_(n)) + (n === 1 ? ' paquete' : ' paquetes') + ' de ' + paq; }
function repartoDespiece_(dp, cantidad, totalLinea) {
  const base = dp.v.reduce((a, x) => a + x.n * (dp.m === 'igual' ? 1 : x.p), 0), out = {};
  dp.v.forEach(x => { const piezas = r3_(cantidad * x.n), parte = base > 0 ? totalLinea * x.n * (dp.m === 'igual' ? 1 : x.p) / base : 0;
    out[x.id] = { cant: piezas, costo: piezas > 0 ? r4_(parte / piezas) : 0 }; });
  return out;
}

function compat_(x) {
  const o = typeof x === 'object' && x ? x : parseJ_(String(x || ''), null);
  if (!o || typeof o !== 'object') return '';
  const t = ['carro', 'moto', 'ambos'].indexOf(o.t) >= 0 ? o.t : 'ambos', vistos = {}, v = [];
  (Array.isArray(o.v) ? o.v : []).forEach(f => {
    if (!Array.isArray(f) || v.length >= COMPAT_MAX) return;
    const marca = titulo_(txt_(f[0], 30)), modelo = txt_(f[1], 40);
    if (!marca || !modelo) return;
    let d = anioCompat_(f[2]), h = anioCompat_(f[3]);
    if (isNaN(d) && isNaN(h)) { d = 0; h = 0; } else if (isNaN(d)) d = h; else if (isNaN(h)) h = d; // 0–0 = todos los años
    if (d > h) { const z = d; d = h; h = z; }
    const k = (marca + '|' + modelo + '|' + d + '|' + h).toLowerCase(); if (vistos[k]) return; vistos[k] = 1;
    v.push([marca, modelo, d, h]);
  });
  return JSON.stringify({ t: t, v: v });
}
// Excel: «Toyota Corolla 2009-2013; Honda XR150L 2015» → [[Toyota, Corolla, 2009, 2013], [Honda, XR150L, 2015, 2015]]
function compatTexto_(s) {
  return String(s || '').split(/;|\n/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = /^(.+?)\s+(\d{4})(?:\s*[-–]\s*(\d{4}))?$/.exec(x);
    if (!m) throw new Error('«' + x.slice(0, 40) + '» debe llevar marca, modelo y año (ej. Toyota Corolla 2009-2013)');
    const mm = m[1].trim(), m2 = MARCAS_2P.find(b => mm.toLowerCase().indexOf(b.toLowerCase() + ' ') === 0);
    const marca = m2 || mm.split(' ')[0], modelo = mm.slice(marca.length).trim();
    if (!modelo) throw new Error('a «' + x.slice(0, 40) + '» le falta el modelo (ej. Toyota Corolla 2009-2013)');
    return [m2 || marca, modelo, Number(m[2]), Number(m[3] || m[2])];
  });
}

/* ---- Órdenes de trabajo (taller, repuestos, servicios técnicos) ---- */
function ordenes_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const lim = diasAtras_(90) + 'T00:00';
  const l = rows_('Ordenes').filter(o => ['recibido', 'proceso', 'listo'].indexOf(o.estado) >= 0 || o.creado >= lim);
  // Carwash: el vehículo que vino con cita lleva su hora y su tipo para mostrarlos en el Patio
  const ag = l.some(o => o.citaId) ? porId_(rows_('Agenda')) : {};
  return desc_(l, 'creado').map(o => { const a = o.citaId && ag[o.citaId]; return a ? Object.assign({}, o, { cita: { hora: a.hora, horaOrig: a.horaOrig || '', tipoVeh: a.tipoVeh || '', dura: a.dura || '', adelanto: a.adelanto || '', dia: a.dia, anticipo: o.ventaId ? 0 : antCitaOrden_(o) } }) : o; });
}
function ordenGuardar_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const r = Object.assign({}, d.registro || {});
  delete r.ventaId; delete r.usuarioId; delete r.creado; // los pone el servidor: desde fuera no se puede «soltar» la venta para reutilizar un anticipo
  const prev = r.id ? rows_('Ordenes').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('La orden ya no existe');
  if (prev && ['entregado', 'cancelado'].indexOf(prev.estado) >= 0 && r.estado !== undefined && r.estado !== prev.estado && u.rol !== 'admin') throw new Error('Una orden ' + (prev.estado === 'entregado' ? 'entregada' : 'cancelada') + ' ya no se cambia');
  if (prev && r.presupuesto !== undefined && u.rol === 'bodega') delete r.presupuesto;
  ['cliente', 'telefono', 'equipo', 'placa', 'lavador'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 80); });
  if (r.tipoVeh !== undefined) r.tipoVeh = txt_(r.tipoVeh, 40);
  if (prev && ['entregado', 'cancelado'].indexOf(prev.estado) >= 0 && r.items !== undefined) delete r.items; // lo cobrado ya no se cambia
  ['falla', 'diagnostico', 'nota'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 400); });
  // Carwash: «Recibir en Patio» desde un pedido de la tienda (1.9.102). El vehículo se liga a la cita del pedido; si el pedido no tenía cita
  // (lo hizo el negocio), se le crea una para hoy, ahora. Así el anticipo, el cobro y el cierre del pedido van por el mismo camino de siempre.
  if (prev || !r.pedidoId) delete r.pedidoId;
  else {
    const pe = rows_('Pedidos').find(x => x.id === r.pedidoId); delete r.pedidoId;
    if (!pe) throw new Error('El pedido ya no existe');
    if (pe.ventaId || ['entregado', 'cancelado'].indexOf(pe.estado) >= 0) throw new Error('Este pedido ya se cobró o se canceló');
    const ya = pe.citaId ? rows_('Ordenes').find(x => x.citaId === pe.citaId && ['recibido', 'proceso', 'listo'].indexOf(x.estado) >= 0) : null;
    if (ya) throw new Error('Este pedido ya está en el Patio (' + ya.numero + ')');
    if (!r.cliente && !r.clienteId) { r.cliente = txt_(pe.nombre, 80); r.telefono = txt_(pe.telefono, 80); if (pe.clienteId && rows_('Clientes').some(x => x.id === pe.clienteId)) r.clienteId = pe.clienteId; }
    if (!r.placa && pe.placa) r.placa = txt_(pe.placa, 80);
    if (!r.equipo) r.equipo = txt_(pe.vehiculo || r.tipoVeh || 'Vehículo', 80);
    let cid = pe.citaId && rows_('Agenda').some(x => x.id === pe.citaId) ? pe.citaId : '';
    if (!cid) {
      const its = parseJ_(pe.items, []).filter(i => i && i.cantidad > 0), tv = txt_(r.tipoVeh || '', 40), ah = ahora_();
      const ag = upsert_('Agenda', { tipo: 'cita', clienteId: pe.clienteId || '', cliente: txt_(pe.nombre, 80), telefono: txt_(pe.telefono, 80), dia: hoy_(), hora: ah.slice(11, 16), detalle: txt_(its.map(i => i.nombre).join(', ') || 'Lavado', 400),
        productoId: '', monto: r2_(pe.total), anticipo: 0, atiende: txt_(r.lavador || '', 80), estado: 'pendiente', nota: 'Pedido ' + pe.numero, usuarioId: u.id, creado: ah, actualizado: ah, tipoVeh: tv, placa: txt_(r.placa || pe.placa || '', 20), dura: String(citaDura_(config_(), tv || '').min) });
      cid = ag.id; upsert_('Pedidos', { id: pe.id, citaId: cid, actualizado: ah });
    }
    r.citaId = cid;
  }
  if (prev && r.clienteId === '' && r.cliente === prev.cliente) { delete r.clienteId; delete r.cliente; delete r.telefono; }
  if (r.clienteId !== undefined) {
    const c = r.clienteId ? rows_('Clientes').find(x => x.id === r.clienteId) : null;
    if (r.clienteId && !c) throw new Error('El cliente ya no existe');
    if (c) { r.cliente = c.nombre; r.telefono = c.telefono; if (r.equipo && !c.equipo) upsert_('Clientes', { id: c.id, equipo: r.equipo + (r.placa ? ' · ' + r.placa : '') }); }
  }
  if (!prev && !r.cliente && !r.clienteId) throw new Error('Escribe el nombre del cliente');
  if (!prev && !r.equipo) throw new Error('Escribe qué equipo o vehículo recibes');
  if (r.estado !== undefined && EST_ORDEN.indexOf(r.estado) < 0) throw new Error('Estado no válido');
  if (r.anticipo !== undefined) r.anticipo = Math.max(0, r2_(r.anticipo));
  if (r.presupuesto !== undefined) r.presupuesto = Math.max(0, r2_(r.presupuesto));
  if (r.promesa !== undefined && r.promesa && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.promesa))) r.promesa = '';
  if (!prev) { r.numero = siguiente_('O'); r.estado = r.estado || 'recibido'; r.usuarioId = u.id; r.creado = ahora_(); }
  // Carwash: el vehículo que llega con cita queda ligado a ella (la elige el negocio o se reconoce por placa o teléfono)
  if (r.citaId !== undefined) { r.citaId = String(r.citaId || ''); if (r.citaId && !rows_('Agenda').some(x => x.id === r.citaId && x.tipo === 'cita')) r.citaId = ''; }
  else if (!prev && cwCitas_()) { const c = citaDeVehiculo_(r.placa, r.telefono); if (c) r.citaId = c.id; }
  // Carwash: servicios del vehículo (cada uno con el precio de su tamaño); si viene de una cita de la tienda, trae los del pedido
  if (Array.isArray(r.items)) r.items = r.items.map(x => { const y = Object.assign({}, x); delete y._pedido; return y; }); // el precio del pedido solo lo pone el servidor
  if (!prev && r.citaId && r.items === undefined) {
    const ca = rows_('Agenda').find(x => x.id === r.citaId), pe = rows_('Pedidos').find(x => x.citaId === r.citaId), pm = porId_(rows_('Productos'));
    if (ca && ca.tipoVeh && !r.tipoVeh) r.tipoVeh = ca.tipoVeh;
    if (pe) r.items = parseJ_(pe.items, []).filter(i => i && i.cantidad > 0).map(i => ({ productoId: i.productoId && pm[i.productoId] ? i.productoId : '', nombre: String(i.nombre || '').replace(/ \([^()]*\)$/, ''), variante: opcionLinea_(i, pm), cantidad: i.cantidad, precio: i.precio, lavador: r.lavador || '', _pedido: 1 }));
  }
  if (r.items !== undefined) {
    r.items = ordItems_(u, r.items, prev ? parseJ_(prev.items, []) : [], r.tipoVeh !== undefined ? r.tipoVeh : prev ? prev.tipoVeh : '', r.lavador !== undefined ? r.lavador : prev ? prev.lavador : '');
    if (r.items.length) { r.presupuesto = r2_(r.items.reduce((t, i) => t + i.cantidad * i.precio, 0)); if (!prev && !r.falla) r.falla = txt_(r.items.map(i => i.nombre).join(', '), 400); }
    r.items = JSON.stringify(r.items);
  }
  r.actualizado = ahora_();
  if (prev && r.anticipo !== undefined && Number(prev.anticipo) > 0) delete r.anticipo; // el anticipo ya cobrado no se edita
  const antNuevo = r.anticipo > 0 && !(prev && Number(prev.anticipo) > 0); // también si se agrega al editar una orden que no tenía
  if (antNuevo && prev && prev.ventaId) throw new Error('Esta orden ya se cobró');
  const o = upsert_('Ordenes', r);
  if (antNuevo) anticipoRegistrar_(u, o.anticipo, o.clienteId, 'Anticipo orden ' + o.numero, o.id, d.metodo, d);
  // Carwash: se liberó un espacio → la siguiente cita de hoy se puede adelantar
  if (prev && prev.estado !== 'listo' && o.estado === 'listo') { const sig = citaSiguiente_(); if (sig) return Object.assign({}, o, { siguiente: sig }); }
  return o;
}
/* ---- Carwash: varios servicios por vehículo (1.9.98) ----
 * La orden guarda su lista de servicios en «items» (JSON): { k, productoId, nombre, variante, cantidad, precio, lavador, hora }.
 * El precio de cada servicio es el de la variante de su tamaño (Tamaño: Camioneta); solo el administrador lo cambia.
 * El total de la orden (presupuesto) es la suma de las líneas. */
function varTipo_(p, tipo) {
  const V = varsDe_(p); if (!V || !tipo) return '';
  const t = norm_(tipo); return Object.keys(V).find(k => norm_(k.split(':').slice(1).join(':')) === t) || '';
}
function ordItems_(u, lista, prev, tipoVeh, lavador) {
  if (!Array.isArray(lista)) return [];
  const pm = porId_(rows_('Productos')), antes = {}; (prev || []).forEach(x => { if (x && x.k) antes[x.k] = x; });
  const ahora = ahora_(), O = ofertas_();
  return lista.slice(0, 40).filter(x => x && typeof x === 'object').map((x, n) => {
    const p = x.productoId ? pm[x.productoId] : null, ya = x.k && antes[x.k];
    if (x.productoId && !p) throw new Error('Un servicio ya no existe en tu lista');
    const cant = Math.max(1, Math.min(99, r3_(Number(x.cantidad) || 1)));
    let variante = txt_(x.variante, 80);
    if (p && varsDe_(p)) { variante = varKey_(p, variante) || varTipo_(p, tipoVeh); }
    else variante = p ? '' : variante;
    let precio = esNum_(x.precio) ? Math.max(0, r2_(x.precio)) : p ? precioHoy_(p, variante, O) : 0;
    if (p && u.rol !== 'admin' && !x._pedido) { const pv = precioHoy_(p, variante, O); if (ya && ya.productoId === p.id && Math.abs(precio - ya.precio) < 0.005) precio = ya.precio; else precio = pv; } // solo el administrador cambia precios
    if (!p && u.rol === 'bodega' && !ya) precio = 0;
    const nombre = txt_(p ? p.nombre : x.nombre, 120); if (!nombre) throw new Error('Escribe el servicio');
    return { k: ya ? ya.k : String(x.k || ('L' + Date.now().toString(36) + n)).slice(0, 24), productoId: p ? p.id : '', nombre: nombre, variante: variante, cantidad: cant, precio: precio,
      lavador: txt_(x.lavador !== undefined ? x.lavador : ya ? ya.lavador : '', 80), hora: ya ? ya.hora : ahora };
  });
}
function ordenAgregar_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const o = rows_('Ordenes').find(x => x.id === d.id);
  if (!o) throw new Error('La orden ya no existe');
  if (['recibido', 'proceso', 'listo'].indexOf(o.estado) < 0 || o.ventaId) throw new Error('Este vehículo ya se cobró o se entregó');
  if (!Array.isArray(d.items) || !d.items.length) throw new Error('Elige al menos un servicio');
  const prev = parseJ_(o.items, []), nuevos = d.items.map(x => { const y = Object.assign({}, x, { k: '' }); delete y._pedido; return y; });
  const l = prev.concat(ordItems_(u, nuevos, [], o.tipoVeh, o.lavador));
  // Si la orden no tenía lista pero sí precio escrito a mano, ese precio queda como primera línea
  if (!prev.length && Number(o.presupuesto) > 0) l.unshift({ k: 'L0', productoId: '', nombre: txt_(o.falla || 'Servicio', 120), variante: '', cantidad: 1, precio: r2_(o.presupuesto), lavador: o.lavador || '', hora: o.creado });
  return upsert_('Ordenes', { id: o.id, items: JSON.stringify(l), presupuesto: r2_(l.reduce((t, i) => t + i.cantidad * i.precio, 0)), actualizado: ahora_() });
}
// Anticipo pagado en la cita o en el pedido de la tienda de un vehículo del Patio (se descuenta al cobrar la orden)
function antCitaOrden_(o) {
  if (!o || !o.citaId) return 0;
  const pe = rows_('Pedidos').find(x => x.citaId === o.citaId);
  return r2_(anticipoDe_(o.citaId) + (pe ? anticipoDe_(pe.id) : 0));
}
function ordenResumen_() {
  const l = rows_('Ordenes'), h = hoy_();
  return { recibido: l.filter(o => o.estado === 'recibido').length, proceso: l.filter(o => o.estado === 'proceso').length, listo: l.filter(o => o.estado === 'listo').length,
    atrasadas: l.filter(o => ['recibido', 'proceso'].indexOf(o.estado) >= 0 && o.promesa && o.promesa < h).length };
}

/* ---- Agenda: citas (belleza, servicios) y encargos (panadería, comida) ---- */
function agenda_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const desde = d.desde && /^\d{4}-\d{2}-\d{2}$/.test(d.desde) ? d.desde : diasAtras_(7), hasta = d.hasta && /^\d{4}-\d{2}-\d{2}$/.test(d.hasta) ? d.hasta : diasAtras_(-60);
  const tipo = d.tipo === 'encargo' ? 'encargo' : d.tipo === 'cita' ? 'cita' : '';
  return rows_('Agenda').filter(a => (!tipo || a.tipo === tipo) && ((a.dia >= desde && a.dia <= hasta) || a.estado === 'pendiente'))
    .sort((a, b) => (a.dia + ' ' + a.hora) < (b.dia + ' ' + b.hora) ? -1 : 1);
}
function agendaGuardar_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const r = Object.assign({}, d.registro || {});
  delete r.ventaId; delete r.usuarioId; delete r.creado; // los pone el servidor: desde fuera no se puede «soltar» la venta para reutilizar un anticipo
  const prev = r.id ? rows_('Agenda').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('El registro ya no existe');
  if (r.tipo !== undefined) r.tipo = r.tipo === 'encargo' ? 'encargo' : 'cita';
  if (!prev && !r.tipo) r.tipo = 'cita';
  ['cliente', 'telefono', 'atiende'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 80); });
  ['detalle', 'nota'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 400); });
  if (r.mascotaId !== undefined) { // veterinaria: la cita es de una mascota y su dueño queda como cliente
    const mm = r.mascotaId ? rows_('Mascotas').find(x => x.id === r.mascotaId) : null;
    if (r.mascotaId && !mm) throw new Error('La mascota ya no existe');
    r.mascota = mm ? mm.nombre : '';
    if (mm && mm.clienteId && !r.clienteId) { r.clienteId = mm.clienteId; delete r.cliente; }
  }
  if (prev && r.clienteId === '' && r.cliente === prev.cliente) { delete r.clienteId; delete r.cliente; delete r.telefono; }
  if (r.clienteId !== undefined) {
    const c = r.clienteId ? rows_('Clientes').find(x => x.id === r.clienteId) : null;
    if (r.clienteId && !c) throw new Error('El cliente ya no existe');
    if (c) { r.cliente = c.nombre; r.telefono = c.telefono; }
  }
  if (!prev && !r.cliente && !r.clienteId) throw new Error('Escribe el nombre del cliente');
  if (r.dia !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.dia))) throw new Error('Elige el día');
  if (!prev && !r.dia) throw new Error('Elige el día');
  if (r.hora !== undefined) { r.hora = String(r.hora || '').slice(0, 5); if (r.hora && !/^\d{2}:\d{2}$/.test(r.hora)) throw new Error('Hora no válida'); }
  if (r.productoId !== undefined) { const p = r.productoId ? rows_('Productos').find(x => x.id === r.productoId) : null; if (r.productoId && !p) throw new Error('El producto ya no existe'); if (p && !r.detalle) r.detalle = p.nombre; if (p && r.monto === undefined) r.monto = p.precio; }
  if (!prev && !r.detalle) throw new Error((r.tipo === 'encargo' ? 'Escribe qué encargó' : 'Escribe el servicio'));
  // Carwash: cuánto dura según el tipo de vehículo (lo define el negocio en «Mi tienda en línea»)
  if (r.placa !== undefined) r.placa = txt_(r.placa, 20);
  const duraSalon = r.dura !== undefined && !cwCitas_() ? String(r.dura) : null; // 1.9.140: el salón sí manda la duración de la cita
  delete r.dura; delete r.horaOrig; delete r.horaNueva; delete r.adelanto; // los pone el servidor
  if (duraSalon !== null) { const m = Math.floor(Number(duraSalon) || 0); r.dura = m >= 5 && m <= 480 ? String(m) : ''; }
  if (r.tipoVeh !== undefined || (!prev && r.tipo === 'cita' && cwCitas_())) {
    const du = citaDura_(config_(), r.tipoVeh !== undefined ? r.tipoVeh : r.detalle);
    if (r.tipoVeh !== undefined) r.tipoVeh = du.tipo || txt_(r.tipoVeh, 40);
    r.dura = String(du.min);
  }
  if (r.monto !== undefined) r.monto = Math.max(0, r2_(r.monto));
  if (r.anticipo !== undefined) r.anticipo = Math.max(0, r2_(r.anticipo));
  if (r.estado !== undefined && EST_AGENDA.indexOf(r.estado) < 0) throw new Error('Estado no válido');
  if (!prev) { r.estado = r.estado || 'pendiente'; r.usuarioId = u.id; r.creado = ahora_(); }
  if (prev && r.anticipo !== undefined && Number(prev.anticipo) > 0) delete r.anticipo;
  r.actualizado = ahora_();
  const antNuevo = r.anticipo > 0 && !(prev && Number(prev.anticipo) > 0);
  if (antNuevo && prev && prev.ventaId) throw new Error('Ya se cobró');
  const a = upsert_('Agenda', r);
  if (antNuevo) anticipoRegistrar_(u, a.anticipo, a.clienteId, 'Anticipo ' + (a.tipo === 'encargo' ? 'encargo' : 'cita') + ' · ' + a.detalle, a.id, d.metodo, d);
  return a;
}
function agendaResumen_(tipo) {
  const h = hoy_(), l = rows_('Agenda').filter(a => a.tipo === tipo && a.estado === 'pendiente');
  const hoyL = l.filter(a => a.dia === h).sort((a, b) => a.hora < b.hora ? -1 : 1), man = l.filter(a => a.dia === diasAtras_(-1)).length, atras = l.filter(a => a.dia < h).length;
  return { hoy: hoyL.length, manana: man, atrasados: atras, lista: hoyL.slice(0, 6).map(a => ({ id: a.id, hora: a.hora, cliente: a.cliente, detalle: a.detalle, atiende: a.atiende, anticipo: a.anticipo, monto: a.monto, mascota: a.mascota || '' })), montoHoy: r2_(hoyL.reduce((t, a) => t + (Number(a.monto) || 0), 0)) };
}
/* ---- Carwash: adelantar citas cuando se libera un espacio (1.9.97) ----
 * Cada tipo de vehículo tiene sus minutos (citaMin, «Sedán=30;Camioneta=40»). Cuando un vehículo queda «Listo» en el Patio,
 * la siguiente cita de hoy se puede adelantar: si su carro ya está en el Patio entra directo; si no, se le invita a pasar
 * a una hora exacta (ahora + citaLlegar). La invitación no le quita su hora: si no responde o dice que no, la conserva. */
const cwCitas_ = () => girosActivos_().indexOf('carwash') >= 0 && modOn_('agenda');
const hmMin_ = h => Number(String(h).slice(0, 2)) * 60 + Number(String(h).slice(3, 5));
const minHm_ = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const hora12_ = t => { const h = Number(String(t).slice(0, 2)); return (h % 12 || 12) + ':' + String(t).slice(3, 5) + (h < 12 ? ' a. m.' : ' p. m.'); };
const placaN_ = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const palabras_ = t => ' ' + norm_(t).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
function citaMins_(cfg) {
  return String(cfg.citaMin || '').split(';').map(x => x.split('=')).map(x => [txt_(x[0], 40), Math.round(Number(x[1]))])
    .filter(x => x[0] && x[1] > 0 && x[1] <= 600);
}
// El tipo de vehículo que aparece en el texto (la opción «Tamaño: Camioneta» del servicio o el tipo elegido) y sus minutos; si no hay, 30
function citaDura_(cfg, texto) {
  const t = palabras_(texto), x = citaMins_(cfg).find(m => t.indexOf(palabras_(m[0])) >= 0);
  return x ? { tipo: x[0], min: x[1] } : { tipo: '', min: 30 };
}
// La cita de hoy de un vehículo que llega al Patio: misma placa o mismo teléfono, sin otro vehículo ya ligado
function citaDeVehiculo_(placa, tel) {
  const pl = placaN_(placa), t8 = tel8_(tel), h = hoy_();
  if (pl.length < 3 && t8.length < 8) return null;
  const ocup = {}; rows_('Ordenes').forEach(o => { if (o.citaId && o.estado !== 'cancelado') ocup[o.citaId] = 1; });
  return rows_('Agenda').filter(a => a.tipo === 'cita' && a.dia === h && a.estado === 'pendiente' && !a.ventaId && !ocup[a.id])
    .sort((a, b) => a.hora < b.hora ? -1 : 1)
    .find(a => (pl.length >= 3 && placaN_(a.placa) === pl) || (t8.length === 8 && tel8_(a.telefono) === t8)) || null;
}
// Siguiente cita que se puede adelantar ahora (o null)
function citaSiguiente_() {
  const cfg = config_();
  if (!cwCitas_() || cfg.citaAdelanta === 'no') return null;
  const ah = ahora_(), h = ah.slice(0, 10), hm = ah.slice(11, 16), nueva = citaHoraNueva_(cfg);
  const ords = rows_('Ordenes'), peds = rows_('Pedidos');
  const l = rows_('Agenda').filter(a => a.tipo === 'cita' && a.estado === 'pendiente' && !a.ventaId && a.dia === h && a.hora > hm && !a.adelanto)
    .filter(a => !ords.some(o => o.citaId === a.id && ['proceso', 'listo', 'entregado'].indexOf(o.estado) >= 0))
    .sort((a, b) => a.hora < b.hora ? -1 : 1);
  for (let i = 0; i < l.length; i++) {
    const a = l[i], o = ords.find(x => x.citaId === a.id && x.estado === 'recibido');
    if (!o && nueva >= a.hora) continue; // no le sirve: ya casi es su hora
    return citaInfo_(cfg, a, o, peds.find(x => x.citaId === a.id), nueva);
  }
  return null;
}
function citaHoraNueva_(cfg) {
  const hm = ahora_().slice(11, 16), llegar = Math.max(0, Math.min(120, parseInt(cfg.citaLlegar, 10) >= 0 ? parseInt(cfg.citaLlegar, 10) : 10));
  return minHm_(Math.min(23 * 60 + 55, Math.ceil((hmMin_(hm) + llegar) / 5) * 5));
}
function citaInfo_(cfg, a, o, pe, nueva) {
  return { id: a.id, cliente: a.cliente, telefono: a.telefono || '', hora: a.hora, horaNueva: nueva, dura: a.dura || String(citaDura_(cfg, a.detalle).min),
    tipoVeh: a.tipoVeh || '', detalle: a.detalle, placa: a.placa || (o ? o.placa : '') || (pe ? pe.placa : '') || '', vehiculo: (pe && pe.vehiculo) || (o && o.equipo) || '',
    chat: !!(pe && !pe.origen && cfg.tienda === 'si' && cfg.tiendaChat !== 'no' && tel8_(pe.telefono).length === 8), ordenId: o ? o.id : '', pedidoId: pe ? pe.id : '' };
}
// Adelantar una cita a mano desde la Agenda (por ejemplo, si el primero que se invitó prefirió su hora)
function citaOferta_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const cfg = config_(), a = rows_('Agenda').find(x => x.id === d.id && x.tipo === 'cita'), ah = ahora_();
  if (!a || a.estado !== 'pendiente' || a.ventaId) throw new Error('Esa cita ya se atendió o se canceló');
  if (a.dia !== ah.slice(0, 10) || !a.hora || a.hora <= ah.slice(11, 16)) throw new Error('Solo se adelantan citas de hoy cuya hora todavía no llega');
  if (a.adelanto) throw new Error(a.adelanto === 'rechazo' ? 'Ese cliente prefirió mantener su hora' : 'Esa cita ya se adelantó o se invitó');
  const o = rows_('Ordenes').find(x => x.citaId === a.id && x.estado === 'recibido'), nueva = citaHoraNueva_(cfg);
  if (!o && nueva >= a.hora) throw new Error('Ya casi es su hora: no hace falta adelantarla');
  return citaInfo_(cfg, a, o, rows_('Pedidos').find(x => x.citaId === a.id), nueva);
}
function citaAdelantar_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const a = rows_('Agenda').find(x => x.id === d.id && x.tipo === 'cita');
  if (!a) throw new Error('La cita ya no existe');
  if (a.estado !== 'pendiente' || a.ventaId) throw new Error('Esa cita ya se atendió o se canceló');
  if (a.adelanto) throw new Error(a.adelanto === 'rechazo' ? 'Ese cliente prefirió mantener su hora' : a.adelanto === 'invitado' ? 'Ya se le invitó: espera su respuesta' : 'Esa cita ya se adelantó');
  const ah = ahora_(), hm = ah.slice(11, 16), pe = rows_('Pedidos').find(x => x.citaId === a.id);
  if (d.modo === 'adentro') { // su vehículo ya está esperando en el Patio: entra a lavado ahora
    const o = rows_('Ordenes').find(x => x.citaId === a.id && x.estado === 'recibido');
    if (!o) throw new Error('Ese vehículo ya no está en espera en el Patio');
    upsert_('Ordenes', { id: o.id, estado: 'proceso', actualizado: ah });
    if (pe) upsert_('Pedidos', { id: pe.id, hora: hm, actualizado: ah });
    return upsert_('Agenda', { id: a.id, adelanto: 'adentro', horaOrig: a.hora, hora: hm, horaNueva: '', actualizado: ah });
  }
  const hora = String(d.hora || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('Hora no válida');
  if (a.dia !== hoy_() || hora >= a.hora) throw new Error('La hora nueva tiene que ser antes de su hora (' + hora12_(a.hora) + ')');
  if (hora < hm) throw new Error('Esa hora ya pasó');
  const g = upsert_('Agenda', { id: a.id, adelanto: 'invitado', horaNueva: hora, actualizado: ah });
  let enviado = false;
  if (d.canal === 'chat' && pe) {
    const cfg = config_();
    if (!pe.origen && cfg.tienda === 'si' && cfg.tiendaChat !== 'no') {
      const c = chatDePedido_(pe);
      if (c) enviado = !!autoMensaje_(c, '🚿 ¡Hola ' + String(pe.nombre || a.cliente || '').split(' ')[0] + '! Se liberó un espacio en ' + (cfg.nombre || 'el carwash') + ': puedes traer tu ' + (pe.vehiculo || 'vehículo') +
        ' a las ' + hora12_(hora) + ' en vez de las ' + hora12_(a.hora) + '. Toca «Voy» en tu pedido o respóndenos aquí. Si no puedes, tu hora sigue apartada.');
    }
  }
  return Object.assign({}, g, { enviado: enviado });
}
// Respuesta a la invitación: acepta → la cita pasa a la hora nueva (se guarda la original); no → conserva su hora
function citaAplicar_(a, acepta) {
  if (!a || a.estado !== 'pendiente' || a.ventaId) throw new Error('Esa cita ya no está apartada. Escríbele al negocio.');
  if (a.adelanto !== 'invitado' || !a.horaNueva) throw new Error('Ya respondiste o la invitación ya no está disponible.');
  const ah = ahora_();
  if (acepta && (a.dia !== ah.slice(0, 10) || hmMin_(ah.slice(11, 16)) - hmMin_(a.horaNueva) > 15)) throw new Error('Ese espacio ya se ocupó. Tu hora de las ' + hora12_(a.hora) + ' sigue apartada.');
  const pe = rows_('Pedidos').find(x => x.citaId === a.id);
  if (acepta && pe) upsert_('Pedidos', { id: pe.id, hora: a.horaNueva, actualizado: ah });
  return upsert_('Agenda', acepta ? { id: a.id, hora: a.horaNueva, horaOrig: a.hora, horaNueva: '', adelanto: 'acepto', actualizado: ah }
    : { id: a.id, horaNueva: '', adelanto: 'rechazo', actualizado: ah });
}
function citaRespuesta_(u, d) { // el negocio anota lo que el cliente respondió por WhatsApp
  req_(u, ['admin', 'cajero', 'bodega']);
  return citaAplicar_(rows_('Agenda').find(x => x.id === d.id && x.tipo === 'cita'), !!d.acepta);
}
function citaResponder_(d) { // el cliente responde desde «Tus pedidos» de la tienda (se comprueba con su WhatsApp)
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p || !tel8_(d.telefono) || tel8_(p.telefono) !== tel8_(d.telefono)) throw new Error('No encontramos tu pedido');
  const a = p.citaId ? rows_('Agenda').find(x => x.id === p.citaId) : null, antes = a ? a.hora : '', nueva = a ? a.horaNueva : '';
  const g = citaAplicar_(a, !!d.acepta);
  try { // queda en el chat para que el negocio lo vea
    const c = chatDePedido_(p), f = ahora_(), texto = d.acepta ? '✅ Voy a las ' + hora12_(nueva) + ' (antes ' + hora12_(antes) + ')' : '🕐 Mantengo mi hora de las ' + hora12_(antes);
    if (c) { upsert_('Mensajes', { chatId: c.id, de: 'cliente', texto: '⟦🚿 Cita ' + p.numero + '⟧' + texto, usuarioId: '', fecha: f });
      upsert_('Chats', { id: c.id, ultimo: f, ultimoTexto: texto, deCliente: true, sinLeer: (Number(c.sinLeer) || 0) + 1 }); }
  } catch (e) {}
  return { hora: g.hora, adelanto: g.adelanto };
}
/* ===================== VETERINARIA: mascotas, consultas, recetas y vacunas =====================
 * Cada mascota tiene un dueño (un cliente de la hoja Clientes). La consulta guarda el historial clínico
 * y la receta (con su número R-00001); lo que se usó se cobra con una venta normal que queda ligada a la consulta.
 * Las vacunas y desparasitaciones guardan su próxima fecha: la más reciente de cada una es el recordatorio. */
const TIPOS_CONSULTA = ['consulta', 'vacuna', 'estetica', 'control', 'cirugia', 'nota'];
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
function vetReq_(u) {
  req_(u, ['admin', 'cajero']);
  if (!modOn_('mascotas')) throw new Error('Activa «Mascotas» en Ajustes › Funciones por tipo de negocio');
}
function vacAviso_() { return Math.max(1, Math.min(30, parseInt(config_().vacAviso, 10) || 7)); }
// Clave de una vacuna: el producto si viene del inventario; si no, el nombre escrito
function vacClave_(v) { return v.mascotaId + '|' + (v.productoId || norm_(v.nombre)); }
// Recordatorios: la aplicación más reciente de cada vacuna de cada mascota, si tiene próxima fecha y no se descartó
function vacPendientes_(lista, masc) {
  const ult = Object.create(null);
  lista.forEach(v => {
    if (v.estado === 'anulada') return;
    const k = vacClave_(v), p = ult[k];
    if (!p || (v.fecha + v.creado) > (p.fecha + p.creado)) ult[k] = v;
  });
  return Object.keys(ult).map(k => ult[k]).filter(v => v.proxima && v.estado !== 'omitida' && (!masc || (masc[v.mascotaId] && masc[v.mascotaId].activo)));
}
function vacunaLimpia_(x) {
  x = x || {};
  return { tipo: x.tipo === 'desparasitacion' ? 'desparasitacion' : 'vacuna', nombre: txt_(x.nombre, 80), productoId: txt_(x.productoId, 24), lote: txt_(x.lote, 40),
    proxima: FECHA_RE.test(String(x.proxima || '')) ? String(x.proxima) : '' };
}
function vetResumen_() {
  const ms = porId_(rows_('Mascotas')), h = hoy_(), lim = diasAtras_(-vacAviso_()), mes = h.slice(0, 7);
  const pend = vacPendientes_(rows_('Vacunas'), ms), precio = Object.create(null);
  rows_('Productos').forEach(p => { precio[p.id] = Number(p.precio) || 0; });
  const sem = pend.filter(v => v.proxima >= h && v.proxima <= lim), venc = pend.filter(v => v.proxima < h && v.proxima >= diasAtras_(60));
  const act = Object.keys(ms).map(k => ms[k]).filter(m => m.activo);
  return { mascotas: act.length, nuevas: act.filter(m => String(m.creado).slice(0, 7) === mes).length, semana: sem.length, vencidas: venc.length, hoy: pend.filter(v => v.proxima === h).length,
    monto: r2_(sem.concat(venc).reduce((t, v) => t + (precio[v.productoId] || 0), 0)), dias: vacAviso_() };
}

function mascotas_(u, d) {
  vetReq_(u);
  const cli = porId_(rows_('Clientes')), h = hoy_(), ms = rows_('Mascotas'), mm = porId_(ms);
  const pv = Object.create(null);
  vacPendientes_(rows_('Vacunas'), mm).forEach(v => { const x = pv[v.mascotaId]; if (!x || v.proxima < x.proxima) pv[v.mascotaId] = v; });
  const ult = Object.create(null), ctl = Object.create(null);
  rows_('Consultas').forEach(c => {
    if (c.anulada) return;
    if (!ult[c.mascotaId] || c.fecha > ult[c.mascotaId]) ult[c.mascotaId] = c.fecha;
    if (c.control && c.control >= h && (!ctl[c.mascotaId] || c.control < ctl[c.mascotaId])) ctl[c.mascotaId] = c.control;
  });
  // En la clínica ahora: hospedaje, estética u observación (órdenes abiertas ligadas por el nombre de la mascota y su dueño)
  const dentro = Object.create(null);
  if (modOn_('ordenes')) rows_('Ordenes').filter(o => ['recibido', 'proceso', 'listo'].indexOf(o.estado) >= 0).forEach(o => { dentro[o.clienteId + '|' + norm_(o.equipo)] = o.estado; });
  return ms.map(m => {
    const c = cli[m.clienteId] || {}, v = pv[m.id];
    return Object.assign({}, m, { dueno: c.nombre || '', telefono: c.telefono || '', ultima: ult[m.id] || '', control: ctl[m.id] || '',
      vacuna: v ? { nombre: v.nombre, proxima: v.proxima } : null, clinica: dentro[m.clienteId + '|' + norm_(m.nombre)] || '' });
  }).sort((a, b) => (Number(b.activo) - Number(a.activo)) || a.nombre.localeCompare(b.nombre));
}

function mascotaGuardar_(u, d) {
  vetReq_(u);
  const r = Object.assign({}, d.registro || {});
  const prev = r.id ? rows_('Mascotas').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('La mascota ya no existe');
  ['nombre', 'raza', 'color', 'chip'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 60); });
  ['alergias', 'notas'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 300); });
  if (r.especie !== undefined) r.especie = txt_(r.especie, 30) || 'Perro';
  if (r.sexo !== undefined) r.sexo = ['Macho', 'Hembra'].indexOf(r.sexo) >= 0 ? r.sexo : '';
  if (r.esterilizado !== undefined) r.esterilizado = r.esterilizado === 'si' || r.esterilizado === 'no' ? r.esterilizado : '';
  if (r.nacimiento !== undefined && r.nacimiento && !(FECHA_RE.test(String(r.nacimiento)) && String(r.nacimiento) <= hoy_())) r.nacimiento = '';
  if (r.peso !== undefined) r.peso = Math.max(0, Math.min(999, r2_(r.peso)));
  if (r.activo !== undefined) r.activo = r.activo !== false;
  // Dueño: un cliente que ya existe, o uno nuevo con el nombre y teléfono escritos (si ese teléfono ya es de un cliente, se usa ese)
  let nuevoCli = null;
  const dueno = txt_(r.dueno, 80), tel = txt_(r.telefono, 30);
  delete r.dueno; delete r.telefono;
  if (r.clienteId !== undefined || dueno) {
    let c = r.clienteId ? rows_('Clientes').find(x => x.id === r.clienteId) : null;
    if (r.clienteId && !c) throw new Error('El dueño ya no existe en Clientes');
    if (!c && dueno) {
      c = tel ? rows_('Clientes').find(x => tel8_(x.telefono) && tel8_(x.telefono) === tel8_(tel)) : null;
      if (!c) { c = upsert_('Clientes', { nombre: dueno, telefono: tel, activo: true, creado: ahora_() }); c.saldo = 0; nuevoCli = c; }
    }
    if (c) r.clienteId = c.id; else if (prev) delete r.clienteId;
  }
  if (!prev && !r.nombre) throw new Error('Escribe el nombre de la mascota');
  if (prev && r.nombre !== undefined && !r.nombre) throw new Error('Escribe el nombre de la mascota');
  if (!prev && !r.clienteId) throw new Error('Escribe el nombre del dueño');
  if (!prev) { r.activo = r.activo !== false; r.creado = ahora_(); if (!r.especie) r.especie = 'Perro'; }
  r.actualizado = ahora_();
  return { mascota: upsert_('Mascotas', r), cliente: nuevoCli };
}

function expediente_(u, d) {
  vetReq_(u);
  const m = rows_('Mascotas').find(x => x.id === d.id);
  if (!m) throw new Error('La mascota ya no existe');
  const c = m.clienteId ? rows_('Clientes').find(x => x.id === m.clienteId) : null;
  const cons = desc_(rows_('Consultas').filter(x => x.mascotaId === m.id && !x.anulada), 'fecha');
  const vac = desc_(rows_('Vacunas').filter(x => x.mascotaId === m.id && x.estado !== 'anulada'), 'fecha');
  // Si la venta de una consulta se anuló, la consulta vuelve a quedar por cobrar
  const ids = new Set(cons.map(x => x.ventaId).filter(Boolean));
  if (ids.size) {
    const vi = columna_('Ventas', 'id'), va = columna_('Ventas', 'anulada'), anul = new Set();
    for (let i = 0; i < vi.length; i++) if (va[i] && ids.has(vi[i])) anul.add(vi[i]);
    cons.forEach(x => { if (anul.has(x.ventaId)) x.ventaAnulada = true; });
  }
  return { mascota: m, dueno: c ? { id: c.id, nombre: c.nombre, telefono: c.telefono } : null, consultas: cons, vacunas: vac,
    pendientes: vacPendientes_(vac, null).sort((a, b) => a.proxima < b.proxima ? -1 : 1) };
}

function consultaGuardar_(u, d) {
  vetReq_(u);
  const r = Object.assign({}, d.registro || {});
  const prev = r.id ? rows_('Consultas').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('La consulta ya no existe');
  const m = rows_('Mascotas').find(x => x.id === (prev ? prev.mascotaId : r.mascotaId));
  if (!m) throw new Error('La mascota ya no existe');
  if (prev && r.anulada === true) { // quitar del historial (sus vacunas también)
    if (prev.ventaId && u.rol !== 'admin') throw new Error('Esta consulta ya se cobró: solo el administrador la puede quitar');
    rows_('Vacunas').filter(v => v.consultaId === prev.id && v.estado !== 'anulada').forEach(v => upsert_('Vacunas', { id: v.id, estado: 'anulada' }));
    return { consulta: upsert_('Consultas', { id: prev.id, anulada: true, actualizado: ahora_() }) };
  }
  delete r.anulada; delete r.ventaId; delete r.numero; delete r.usuarioId; delete r.creado;
  ['motivo', 'atiende'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], k === 'motivo' ? 300 : 80); });
  ['diagnostico', 'tratamiento', 'indicaciones'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 800); });
  if (r.tipo !== undefined && TIPOS_CONSULTA.indexOf(r.tipo) < 0) r.tipo = 'consulta';
  if (r.peso !== undefined) r.peso = Math.max(0, Math.min(999, r2_(r.peso)));
  if (r.temperatura !== undefined) r.temperatura = Math.max(0, Math.min(50, r2_(r.temperatura)));
  if (r.control !== undefined && r.control && !FECHA_RE.test(String(r.control))) r.control = '';
  if (r.total !== undefined) r.total = Math.max(0, r2_(r.total));
  if (r.agendaId !== undefined && r.agendaId && !rows_('Agenda').some(x => x.id === r.agendaId)) r.agendaId = '';
  if (r.receta !== undefined) {
    const meds = (Array.isArray(r.receta) ? r.receta : parseJ_(r.receta, [])).slice(0, 15).map(x => ({ n: txt_(x && x.n, 80), productoId: txt_(x && x.productoId, 24), dosis: txt_(x && x.dosis, 60),
      via: txt_(x && x.via, 30), cada: txt_(x && x.cada, 20), dias: Math.max(0, Math.min(365, parseInt(x && x.dias, 10) || 0)), ind: txt_(x && x.ind, 200), lleva: !!(x && x.lleva),
      cant: Math.max(0, Math.min(999, r3_(x && x.cant))), alerta: !!(x && x.alerta) })).filter(x => x.n);
    r.receta = meds.length ? JSON.stringify(meds) : '';
    if (meds.length && !(prev && prev.numero)) r.numero = siguiente_('R'); // número de receta: solo la primera vez que lleva medicamentos
  }
  if (!prev) {
    Object.assign(r, { mascotaId: m.id, clienteId: m.clienteId, fecha: ahora_(), usuarioId: u.id, creado: ahora_(), anulada: false });
    if (!r.tipo) r.tipo = 'consulta';
    if (!r.atiende) r.atiende = txt_(config_().vetNombre || u.nombre, 80);
  } else { delete r.mascotaId; delete r.clienteId; delete r.fecha; }
  r.actualizado = ahora_();
  const c = upsert_('Consultas', r);
  // La mascota queda con su último peso y, si se anotaron, sus alergias
  const mu = { id: m.id, actualizado: ahora_() };
  if (!prev && r.peso > 0) mu.peso = r.peso;
  if (d.alergias !== undefined) mu.alergias = txt_(d.alergias, 300);
  upsert_('Mascotas', mu);
  // Vacunas y desparasitaciones aplicadas en esta consulta (solo al crearla)
  let nv = 0;
  if (!prev) (Array.isArray(d.vacunas) ? d.vacunas : []).slice(0, 10).map(vacunaLimpia_).filter(x => x.nombre).forEach(v => {
    upsert_('Vacunas', Object.assign(v, { mascotaId: m.id, consultaId: c.id, fecha: hoy_(), estado: '', avisado: '', usuarioId: u.id, creado: ahora_() })); nv++;
  });
  return { consulta: c, vacunas: nv };
}

function vacunas_(u, d) {
  vetReq_(u);
  const ms = porId_(rows_('Mascotas')), cli = porId_(rows_('Clientes')), todas = rows_('Vacunas').filter(v => v.estado !== 'anulada'), precio = Object.create(null);
  rows_('Productos').forEach(p => { precio[p.id] = Number(p.precio) || 0; });
  const extra = v => { const m = ms[v.mascotaId] || {}, c = cli[m.clienteId] || {}; return Object.assign({}, v, { mascota: m.nombre || '', especie: m.especie || '', clienteId: m.clienteId || '', dueno: c.nombre || '', telefono: c.telefono || '', precio: precio[v.productoId] || 0 }); };
  const lim = diasAtras_(60);
  return { pendientes: vacPendientes_(todas, ms).map(extra).sort((a, b) => a.proxima < b.proxima ? -1 : 1),
    aplicadas: desc_(todas.filter(v => v.fecha >= lim && ms[v.mascotaId]), 'fecha').slice(0, 150).map(extra), aviso: vacAviso_() };
}

function vacunaGuardar_(u, d) {
  vetReq_(u);
  const r = d.registro || {};
  const prev = r.id ? rows_('Vacunas').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('El registro ya no existe');
  if (prev) {
    const o = { id: prev.id };
    if (r.proxima !== undefined) o.proxima = FECHA_RE.test(String(r.proxima || '')) ? String(r.proxima) : '';
    if (r.lote !== undefined) o.lote = txt_(r.lote, 40);
    if (r.estado !== undefined) o.estado = ['', 'omitida', 'anulada'].indexOf(r.estado) >= 0 ? r.estado : prev.estado;
    if (r.avisado) o.avisado = hoy_();
    return upsert_('Vacunas', o);
  }
  // Una vacuna puesta antes (en otra clínica): queda en el carnet sin cobrarse
  const m = rows_('Mascotas').find(x => x.id === r.mascotaId);
  if (!m) throw new Error('La mascota ya no existe');
  const o = Object.assign(vacunaLimpia_(r), { mascotaId: m.id, consultaId: '', estado: '', avisado: '', usuarioId: u.id, creado: ahora_() });
  if (!o.nombre) throw new Error(o.tipo === 'vacuna' ? 'Escribe qué vacuna se le puso' : 'Escribe qué desparasitante se le dio');
  o.fecha = FECHA_RE.test(String(r.fecha || '')) && String(r.fecha) <= hoy_() ? String(r.fecha) : hoy_();
  return upsert_('Vacunas', o);
}

/* ===================== COTIZACIONES, CONTRATO Y ACTA (servicios) =====================
 * Una cotización lleva los servicios (items), el plan de pagos (pagos) y las condiciones. Al aceptarla se crea el proyecto
 * (los items son sus entregables) y cada pago queda agendado; cada pago cobrado entra a caja como anticipo ligado a la
 * cotización y al final la venta del proyecto los descuenta. El contrato y el acta se firman con el dedo y se guardan aquí. */
const EST_COT = ['borrador', 'enviada', 'aceptada', 'rechazada', 'vencida'];
function cotReq_(u) { req_(u, ['admin', 'cajero']); if (!modOn_('cotizaciones')) throw new Error('Activa «Cotizaciones y contratos» en Ajustes › Funciones por tipo de negocio'); }
function cotItems_(l) {
  return (Array.isArray(l) ? l : parseJ_(l, [])).slice(0, 40).map(x => ({ n: txt_(x && x.n, 120), cat: txt_(x && x.cat, 40), cant: Math.max(0, Math.min(99999, r3_(x && x.cant))) || 1, precio: Math.max(0, r2_(x && x.precio)), productoId: txt_(x && x.productoId, 24), nota: txt_(x && x.nota, 200) })).filter(x => x.n);
}
function cotPagos_(l) {
  return (Array.isArray(l) ? l : parseJ_(l, [])).slice(0, 24).map(x => ({ id: txt_(x && x.id, 12) || Utilities.getUuid().slice(0, 8), n: txt_(x && x.n, 80), f: FECHA_RE.test(String(x && x.f || '')) ? String(x.f) : '', m: Math.max(0, r2_(x && x.m)), pct: Math.max(0, Math.min(100, r2_(x && x.pct))),
    estado: ['', 'cobrado'].indexOf(x && x.estado) >= 0 ? (x.estado || '') : '', abonoId: txt_(x && x.abonoId, 24), cobradoEl: txt_(x && x.cobradoEl, 16), avisado: txt_(x && x.avisado, 10) })).filter(x => x.n);
}
function cotTotales_(q) {
  const items = cotItems_(q.items), cfg = config_();
  const sub = r2_(items.reduce((t, x) => t + x.cant * x.precio, 0)), desc = r2_(sub * (Number(q.descuento) || 0) / 100), base = r2_(sub - desc);
  const isv = q.conIsv === 'si' ? r2_(base * (Number(cfg.isv) || 0)) : 0;
  return { subtotal: sub, descuentoMonto: desc, isvMonto: isv, total: r2_(base + isv) };
}
// Pagos cobrados según los abonos reales (ligados por ref = id de la cotización)
function cotCobrado_(q) {
  const ab = rows_('Abonos').filter(a => a.ref === q.id && !a.anulado).reduce((t, a) => t + (Number(a.monto) || 0), 0);
  // La venta final del proyecto: lo que se pagó al cobrarla (el anticipo ya está en los abonos) menos lo que quedó al crédito
  const v = rows_('Ventas').filter(x => x.cotizacionId === q.id && !x.anulada).reduce((t, x) => t + Math.max(0, (Number(x.total) || 0) - (Number(x.anticipo) || 0) - (Number(x.saldo) || 0)), 0);
  return r2_(ab + v);
}
function cotLlena_(q) {
  q.items = cotItems_(q.items); q.pagos = cotPagos_(q.planPagos); delete q.planPagos;
  Object.assign(q, cotTotales_(q));
  q.cobrado = cotCobrado_(q); q.saldo = r2_(q.total - q.cobrado);
  const h = hoy_();
  if (q.estado === 'enviada' && q.validez > 0 && q.fecha && addDiasIso_(String(q.fecha).slice(0, 10), Number(q.validez)) < h) q.estadoR = 'vencida'; else q.estadoR = q.estado;
  q.pagos.forEach(p => { p.dias = p.f ? Math.round((new Date(p.f + 'T12:00:00') - new Date(h + 'T12:00:00')) / 86400000) : null; });
  return q;
}
function cotizaciones_(u, d) {
  cotReq_(u);
  const lim = diasAtras_(365);
  return desc_(rows_('Cotizaciones').filter(q => q.estado !== 'aceptada' || q.fecha >= lim || true), 'fecha').slice(0, 300).map(q => { cotLlena_(q); delete q.condiciones; delete q.contrato; delete q.acta; delete q.contratoFirma; delete q.actaFirma; return q; });
}
function cotizacion_(u, d) {
  cotReq_(u);
  const q = rows_('Cotizaciones').find(x => x.id === d.id); if (!q) throw new Error('La cotización ya no existe');
  cotLlena_(q);
  if (q.proyectoId) { const p = rows_('Proyectos').find(x => x.id === q.proyectoId); if (p) q.proyectoEstado = p.estado; }
  return q;
}
function cotizacionGuardar_(u, d) {
  cotReq_(u);
  const r = Object.assign({}, d.registro || {}), cfg = config_();
  const prev = r.id ? rows_('Cotizaciones').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('La cotización ya no existe');
  if (prev && prev.estado === 'aceptada') { // aceptada: solo se puede cambiar el plan de pagos y las notas desde sus propias acciones
    const o = { id: prev.id, actualizado: ahora_() };
    if (r.notas !== undefined) o.notas = txt_(r.notas, 500);
    if (r.entrega !== undefined) o.entrega = FECHA_RE.test(String(r.entrega || '')) ? String(r.entrega) : '';
    return cotLlena_(upsert_('Cotizaciones', o));
  }
  ['proyecto', 'cliente', 'telefono', 'gracias'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], k === 'gracias' ? 200 : 80); });
  ['condiciones', 'notas'].forEach(k => { if (r[k] !== undefined) r[k] = String(r[k] || '').trim().slice(0, 1500); });
  if (r.clienteId !== undefined) { const c = r.clienteId ? rows_('Clientes').find(x => x.id === r.clienteId) : null; if (r.clienteId && !c) throw new Error('El cliente ya no existe'); if (c) { r.cliente = c.nombre; r.telefono = c.telefono; } }
  if (!prev && !r.cliente && !r.clienteId) throw new Error('Escribe el nombre del cliente');
  if (!prev && !r.proyecto) throw new Error('Escribe el nombre del proyecto o servicio');
  if (r.items !== undefined) { r.items = cotItems_(r.items); if (!r.items.length) throw new Error('Agrega al menos un servicio o producto'); r.items = JSON.stringify(r.items); }
  if (r.pagos !== undefined) { r.planPagos = JSON.stringify(cotPagos_(r.pagos)); delete r.pagos; }
  if (r.descuento !== undefined) r.descuento = Math.max(0, Math.min(100, r2_(r.descuento)));
  if (r.isv !== undefined) { r.conIsv = r.isv === 'si' || r.isv === true ? 'si' : 'no'; delete r.isv; }
  if (r.anticipo !== undefined) r.anticipo = Math.max(0, Math.min(100, r2_(r.anticipo)));
  if (r.validez !== undefined) r.validez = Math.max(0, Math.min(365, parseInt(r.validez, 10) || 0));
  if (r.entrega !== undefined && r.entrega && !FECHA_RE.test(String(r.entrega))) r.entrega = '';
  if (r.fecha !== undefined && !FECHA_RE.test(String(r.fecha || ''))) delete r.fecha;
  if (r.estado !== undefined && ['borrador', 'enviada', 'rechazada'].indexOf(r.estado) < 0) delete r.estado;
  delete r.proyectoId; delete r.aceptadaEl; delete r.contrato; delete r.contratoFirma; delete r.contratoPor; delete r.contratoEl; delete r.acta; delete r.actaFirma; delete r.actaPor; delete r.actaEl; delete r.numero; delete r.usuarioId; delete r.creado;
  if (!prev) {
    Object.assign(r, { numero: siguiente_('Q').replace('Q-', 'COT-'), fecha: r.fecha || hoy_(), estado: r.estado || 'borrador', usuarioId: u.id, creado: ahora_() });
    if (r.condiciones === undefined) r.condiciones = cfg.cotCond; if (r.gracias === undefined) r.gracias = cfg.cotGracias;
    if (r.validez === undefined) r.validez = parseInt(cfg.cotValidez, 10) || 15; if (r.anticipo === undefined) r.anticipo = Number(cfg.cotAnticipo) || 50;
    if (r.conIsv === undefined) r.conIsv = 'no'; if (r.descuento === undefined) r.descuento = 0; if (r.planPagos === undefined) r.planPagos = '[]';
  }
  r.actualizado = ahora_();
  const q = upsert_('Cotizaciones', r);
  const tot = cotTotales_(q); upsert_('Cotizaciones', { id: q.id, subtotal: tot.subtotal, total: tot.total });
  return cotizacion_(u, { id: q.id });
}
function cotizacionEstado_(u, d) {
  cotReq_(u);
  const q = rows_('Cotizaciones').find(x => x.id === d.id); if (!q) throw new Error('La cotización ya no existe');
  if (q.estado === 'aceptada') throw new Error('Esta cotización ya se aceptó y tiene su proyecto');
  if (['borrador', 'enviada', 'rechazada'].indexOf(d.estado) < 0) throw new Error('Estado no válido');
  upsert_('Cotizaciones', { id: q.id, estado: d.estado, actualizado: ahora_() });
  return cotizacion_(u, { id: q.id });
}
// Aceptada: se crea el proyecto con los items como entregables, los pagos quedan agendados y, si ya se recibió el anticipo, entra a caja
function cotizacionAceptar_(u, d) {
  cotReq_(u);
  const q = rows_('Cotizaciones').find(x => x.id === d.id); if (!q) throw new Error('La cotización ya no existe');
  if (q.estado === 'aceptada' && q.proyectoId) throw new Error('Esta cotización ya se aceptó');
  cotLlena_(q);
  let pagos = cotPagos_(d.pagos !== undefined ? d.pagos : q.pagos);
  if (!pagos.length) pagos = [{ id: Utilities.getUuid().slice(0, 8), n: 'Pago total', f: hoy_(), m: q.total, pct: 100, estado: '', abonoId: '', cobradoEl: '', avisado: '' }];
  pagos.forEach(p => { if (!p.f) throw new Error('Ponle fecha al pago «' + p.n + '»'); if (!(p.m > 0)) p.m = r2_(q.total * p.pct / 100); });
  const suma = r2_(pagos.reduce((t, p) => t + p.m, 0));
  if (Math.abs(suma - q.total) > 0.05) { // la diferencia por redondeo va al último pago
    const dif = r2_(q.total - suma); if (Math.abs(dif) > q.total * 0.02 + 1) throw new Error('Los pagos suman ' + money_(suma, config_()) + ' y el total es ' + money_(q.total, config_()) + '. Ajusta el plan de pagos.');
    pagos[pagos.length - 1].m = r2_(pagos[pagos.length - 1].m + dif);
  }
  // Cliente: si no estaba registrado, se registra (para poder agendar sus pagos y cobrarle)
  let cliId = q.clienteId;
  if (!cliId) { const ya = q.telefono ? rows_('Clientes').find(c => tel8_(c.telefono) && tel8_(c.telefono) === tel8_(q.telefono)) : null; const c = ya || upsert_('Clientes', { nombre: q.cliente, telefono: q.telefono || '', activo: true, creado: ahora_() }); cliId = c.id; }
  const p = upsert_('Proyectos', { nombre: q.proyecto, cliente: q.cliente, clienteId: cliId, cotizacionId: q.id, entrega: q.entrega || '', descripcion: ('De la cotización ' + q.numero).slice(0, 300), estado: 'curso', inicio: hoy_(), fin: '',
    margen: VERDE_PROY, presupuesto: q.total, usuarioId: u.id, nota: '', creado: ahora_(), actualizado: ahora_() });
  q.items.forEach(it => upsert_('ProyectoProductos', { proyectoId: p.id, nombre: it.n, cantidad: it.cant, unidad: 'unidad', peso: 1, precio: it.precio, productoId: it.productoId || '', inventario: '', creado: ahora_(), estado: 'pendiente', entregado: '' }));
  upsert_('Cotizaciones', { id: q.id, estado: 'aceptada', proyectoId: p.id, clienteId: cliId, aceptadaEl: ahora_(), planPagos: JSON.stringify(pagos), actualizado: ahora_() });
  // Anticipo recibido hoy
  if (d.cobrarPrimero && pagos[0] && pagos[0].m > 0) cotizacionPago_(u, { id: q.id, pagoId: pagos[0].id, metodo: d.metodo, monto: pagos[0].m });
  return cotizacion_(u, { id: q.id });
}
// Cobrar un pago del plan: entra a caja como anticipo ligado a la cotización (se descuenta en la venta final del proyecto)
function cotizacionPago_(u, d) {
  cotReq_(u);
  const q = rows_('Cotizaciones').find(x => x.id === d.id); if (!q) throw new Error('La cotización ya no existe');
  if (q.estado !== 'aceptada') throw new Error('Primero acepta la cotización');
  if (q.actaEl) throw new Error('El proyecto ya está cerrado con su acta');
  const pagos = cotPagos_(q.planPagos), p = pagos.find(x => x.id === d.pagoId); if (!p) throw new Error('Ese pago ya no existe');
  if (p.estado === 'cobrado') throw new Error('Ese pago ya se cobró');
  const monto = esNum_(d.monto) && r2_(d.monto) > 0 ? r2_(d.monto) : p.m, cfg = config_();
  const ya = cotCobrado_(q); if (ya + monto > Number(q.total) + 0.004) throw new Error('Con este pago se cobraría más que el total (' + money_(q.total, cfg) + ')');
  anticipoRegistrar_(u, monto, q.clienteId, 'Pago ' + q.numero + ' · ' + p.n, q.id, d.metodo, d);
  const ab = rows_('Abonos').filter(a => a.ref === q.id && !a.anulado).sort((a, b) => a.fecha < b.fecha ? 1 : -1)[0];
  p.estado = 'cobrado'; p.m = monto; p.abonoId = ab ? ab.id : ''; p.cobradoEl = ahora_();
  upsert_('Cotizaciones', { id: q.id, planPagos: JSON.stringify(pagos), actualizado: ahora_() });
  if (q.proyectoId) tocarProyecto_(q.proyectoId);
  return cotizacion_(u, { id: q.id });
}
// Cambiar fechas o montos de los pagos pendientes (después de aceptar)
function cotizacionPagos_(u, d) {
  cotReq_(u);
  const q = rows_('Cotizaciones').find(x => x.id === d.id); if (!q) throw new Error('La cotización ya no existe');
  const antes = cotPagos_(q.planPagos), nuevos = cotPagos_(d.pagos);
  const cobrados = antes.filter(p => p.estado === 'cobrado');
  cobrados.forEach(c => { const n = nuevos.find(x => x.id === c.id); if (!n) throw new Error('El pago «' + c.n + '» ya está cobrado y no se puede quitar'); Object.assign(n, c); });
  if (d.avisado) { const n = nuevos.find(x => x.id === d.avisado); if (n) n.avisado = hoy_(); }
  upsert_('Cotizaciones', { id: q.id, planPagos: JSON.stringify(nuevos), actualizado: ahora_() });
  return cotizacion_(u, { id: q.id });
}
// Al cobrar la venta final del proyecto, los pagos pendientes quedan cerrados
function cotCerrarPagos_(q, venta) {
  const pagos = cotPagos_(q.planPagos); let cambio = false;
  pagos.forEach(p => { if (p.estado !== 'cobrado') { p.estado = 'cobrado'; p.cobradoEl = ahora_(); p.abonoId = 'venta:' + venta.id; cambio = true; } });
  const upd = { id: q.id, actualizado: ahora_() };
  if (cambio) upd.planPagos = JSON.stringify(pagos);
  upsert_('Cotizaciones', upd);
}
// Contrato de aceptación y acta de finalización: texto final + firma del cliente (con huella)
function cotizacionFirmar_(u, d) {
  cotReq_(u);
  const q = rows_('Cotizaciones').find(x => x.id === d.id); if (!q) throw new Error('La cotización ya no existe');
  const tipo = d.tipo === 'acta' ? 'acta' : 'contrato';
  if (q.estado !== 'aceptada') throw new Error('Primero acepta la cotización');
  const texto = String(d.texto || '').trim().slice(0, 6000);
  const o = { id: q.id, actualizado: ahora_() };
  if (d.soloTexto) { o[tipo] = texto; upsert_('Cotizaciones', o); return cotizacion_(u, { id: q.id }); } // guardar el texto sin firmar
  if (q[tipo + 'El']) throw new Error((tipo === 'acta' ? 'El acta' : 'El contrato') + ' ya está firmado');
  const firma = String(d.firma || '');
  if (firma.indexOf('data:image/') !== 0 || firma.length < 200) throw new Error('El cliente debe dibujar su firma en el recuadro');
  if (firma.length > 48000) throw new Error('La firma quedó muy grande. Bórrala y fírmala de nuevo con trazos más simples.');
  if (tipo === 'acta') {
    const pend = rows_('ProyectoProductos').filter(x => x.proyectoId === q.proyectoId && x.estado !== 'listo');
    if (pend.length) throw new Error('Todavía hay ' + pend.length + (pend.length === 1 ? ' entregable pendiente' : ' entregables pendientes') + '. Márcalos como listos antes de cerrar.');
  }
  const el = ahora_().replace('T', ' ');
  o[tipo] = texto || q[tipo] || ''; o[tipo + 'Firma'] = firma; o[tipo + 'Por'] = txt_(d.nombre, 80) || q.cliente; o[tipo + 'El'] = el;
  upsert_('Cotizaciones', o);
  if (tipo === 'acta' && q.proyectoId) upsert_('Proyectos', { id: q.proyectoId, estado: 'terminado', fin: hoy_(), actualizado: ahora_() });
  return cotizacion_(u, { id: q.id });
}
// Entregables del proyecto (pendiente → proceso → listo)
function entregable_(u, d) {
  req_(u, ['admin', 'cajero', 'bodega']);
  const x = rows_('ProyectoProductos').find(y => y.id === d.id); if (!x) throw new Error('El entregable ya no existe');
  const e = ['pendiente', 'proceso', 'listo'].indexOf(d.estado) >= 0 ? d.estado : 'pendiente';
  upsert_('ProyectoProductos', { id: x.id, estado: e, entregado: e === 'listo' ? hoy_() : '' });
  tocarProyecto_(x.proyectoId);
  return { id: x.id, estado: e, entregado: e === 'listo' ? hoy_() : '' };
}
// Resumen para Inicio: pagos agendados que tocan hoy o están atrasados
function cotResumen_() {
  const h = hoy_(), lim = diasAtras_(-7), out = { hoy: 0, atrasados: 0, semana: 0, monto: 0, montoAtras: 0, enviadas: 0, lista: [] };
  rows_('Cotizaciones').forEach(q => {
    if (q.estado === 'enviada') out.enviadas++;
    if (q.estado !== 'aceptada' || q.actaEl) return;
    cotPagos_(q.planPagos).forEach(p => { if (p.estado === 'cobrado' || !p.f) return;
      if (p.f === h) { out.hoy++; out.monto += p.m; } else if (p.f < h) { out.atrasados++; out.montoAtras += p.m; } else if (p.f <= lim) { out.semana++; out.monto += p.m; }
      if (p.f <= lim && out.lista.length < 6) out.lista.push({ id: q.id, pagoId: p.id, cliente: q.cliente, proyecto: q.proyecto, n: p.n, f: p.f, m: p.m, telefono: q.telefono }); });
  });
  out.monto = r2_(out.monto); out.montoAtras = r2_(out.montoAtras); out.lista.sort((a, b) => a.f < b.f ? -1 : 1);
  return out;
}

// El anticipo entra a caja como un abono (sin venta todavía) ligado a la orden o encargo
function anticipoRegistrar_(u, monto, clienteId, nota, ref, metodo, d) {
  metodo = ['Efectivo','Tarjeta','Transferencia'].indexOf(metodo) >= 0 ? metodo : 'Efectivo';
  const act = tiendasAct_(); // con varias tiendas, el anticipo entra a la caja de la tienda donde se recibió
  upsert_('Abonos', { fecha: ahora_(), clienteId: clienteId || '', monto: r2_(monto), metodo: metodo, aplicado: '[]', usuarioId: u.id, nota: txt_(nota, 200), anulado: false, ref: ref,
    sucursal: act.length > 1 ? (tiendaReq_(u, d || {}) || act[0]) : '' });
}
// Anticipo pendiente de aplicar de una orden/cita (lo que ya pagó el cliente y aún no se descontó de una venta)
function anticipoDe_(ref) {
  if (!ref) return 0;
  const o = rows_('Ordenes').find(x => x.id === ref) || rows_('Agenda').find(x => x.id === ref) || rows_('Pedidos').find(x => x.id === ref) || (modOn_('cotizaciones') ? rows_('Cotizaciones').find(x => x.id === ref) : null);
  if (!o || (o.ventaId && !(o.numero && String(o.numero).indexOf('COT') === 0 && (rows_('Ventas').find(v => v.id === o.ventaId) || { anulada: true }).anulada))) return 0;
  return r2_(rows_('Abonos').filter(a => a.ref === ref && !a.anulado).reduce((t, a) => t + (Number(a.monto) || 0), 0));
}
// Al cobrar una venta ligada a una orden, cita o encargo, se cierra solo
// Lo que salió del inventario con una venta (si un artículo era servicio al venderse, no se devuelve nada)
function salidoDe_(v) { return movDe_(v.id, 'venta', (idMs_(v.id) || 0) - 60000); }
// Carwash (1.9.102): el lavado cobrado directo en Vender queda anotado en el Patio como entregado, con su lavador,
// para que cuente en los carros de cada lavador igual que los que pasan por el Patio
function cwVentaPatio_(u, d, venta, detalle, cfg) {
  const cw = d.cw && typeof d.cw === 'object' ? d.cw : null, lav = cw ? txt_(cw.lavador, 80) : '';
  if (!lav || d.ordenId || d.agendaId || d.pedidoId || d.cuentaId) return;
  if (girosActivos_(cfg).indexOf('carwash') < 0) return;
  const c = venta.clienteId ? rows_('Clientes').find(x => x.id === venta.clienteId) : null, tipo = txt_(cw.tipoVeh, 40), ah = ahora_();
  const its = detalle.map((x, n) => ({ k: 'V' + n, productoId: x.productoId || '', nombre: txt_(String(x.descripcion || '').split(' · ')[0], 120), variante: '', cantidad: Number(x.cantidad) || 1, precio: r2_(x.precio), lavador: lav, hora: ah }));
  upsert_('Ordenes', { numero: siguiente_('O'), clienteId: c ? c.id : '', cliente: c ? c.nombre : txt_(d.clienteNombre || 'Cliente de mostrador', 80), telefono: c ? c.telefono : '',
    equipo: tipo || 'Vehículo', placa: txt_(cw.placa, 80), falla: txt_(its.map(i => i.nombre).join(', '), 400), estado: 'entregado', presupuesto: venta.total, ventaId: venta.id,
    nota: 'Cobrado en Vender', lavador: lav, usuarioId: u.id, creado: ah, actualizado: ah, items: JSON.stringify(its), tipoVeh: tipo });
}
// Pedido que se entrega con esta venta: el que se cobra o, si se cobra su cita o su orden (carwash, salón), el de esa cita
function pedLigado_(d) {
  if (d.pedidoId) return rows_('Pedidos').find(x => x.id === d.pedidoId) || null;
  const o = d.ordenId && !d.agendaId ? rows_('Ordenes').find(x => x.id === d.ordenId) : null, cid = d.agendaId || (o && o.citaId) || '';
  return cid ? rows_('Pedidos').find(x => x.citaId === cid && !x.ventaId && ['nuevo', 'confirmado', 'listo'].indexOf(x.estado) >= 0) || null : null;
}
function cerrarLigados_(d, venta) {
  if (d.ordenId) { const o = rows_('Ordenes').find(x => x.id === d.ordenId); if (o && o.estado !== 'entregado') upsert_('Ordenes', { id: o.id, estado: 'entregado', ventaId: venta.id, actualizado: ahora_() });
    // Carwash: el vehículo que vino con cita se cobra en el Patio → su cita queda atendida y su pedido entregado
    if (o && o.citaId && !d.agendaId) { const a = rows_('Agenda').find(x => x.id === o.citaId); if (a && a.estado === 'pendiente' && !a.ventaId) upsert_('Agenda', { id: a.id, estado: 'atendido', ventaId: venta.id, actualizado: ahora_() });
      const pe = rows_('Pedidos').find(x => x.citaId === o.citaId && !x.ventaId && ['nuevo', 'confirmado', 'listo'].indexOf(x.estado) >= 0); if (pe && !d.pedidoId) upsert_('Pedidos', { id: pe.id, estado: 'entregado', ventaId: venta.id, actualizado: ahora_() }); } }
  // …y si se cobra desde la cita o desde su pedido, su vehículo sale del Patio
  { const cid = d.agendaId || (d.pedidoId ? (rows_('Pedidos').find(x => x.id === d.pedidoId) || {}).citaId : '');
    if (cid) rows_('Ordenes').filter(x => x.citaId === cid && x.id !== d.ordenId && ['recibido', 'proceso', 'listo'].indexOf(x.estado) >= 0).forEach(x => upsert_('Ordenes', { id: x.id, estado: 'entregado', ventaId: venta.id, actualizado: ahora_() })); }
  if (d.agendaId) { const a = rows_('Agenda').find(x => x.id === d.agendaId); if (a && a.estado === 'pendiente') upsert_('Agenda', { id: a.id, estado: 'atendido', ventaId: venta.id, actualizado: ahora_() }); }
  // Pedido en línea con cita (carwash): al cobrar el pedido su cita queda atendida, y al cobrar la cita su pedido queda entregado
  // (antes quedaba el otro abierto y el mismo servicio se podía cobrar dos veces)
  if (d.pedidoId) { const pe = rows_('Pedidos').find(x => x.id === d.pedidoId), a = pe && pe.citaId ? rows_('Agenda').find(x => x.id === pe.citaId) : null;
    if (a && a.estado === 'pendiente') upsert_('Agenda', { id: a.id, estado: 'atendido', ventaId: venta.id, actualizado: ahora_() }); }
  if (d.agendaId && !d.pedidoId) { const pe = rows_('Pedidos').find(x => x.citaId === d.agendaId && !x.ventaId && ['nuevo', 'confirmado', 'listo'].indexOf(x.estado) >= 0);
    if (pe) upsert_('Pedidos', { id: pe.id, estado: 'entregado', ventaId: venta.id, actualizado: ahora_() }); }
  if (d.cotizacionId && modOn_('cotizaciones')) { const q = rows_('Cotizaciones').find(x => x.id === d.cotizacionId); if (q) { cotCerrarPagos_(q, venta); } }
  if (d.consultaId) { // si la venta anterior de la consulta se anuló, queda ligada a la nueva
    const c = rows_('Consultas').find(x => x.id === d.consultaId);
    if (c && !c.anulada && (!c.ventaId || (rows_('Ventas').find(v => v.id === c.ventaId) || { anulada: true }).anulada)) upsert_('Consultas', { id: c.id, ventaId: venta.id, total: venta.total, actualizado: ahora_() });
  }
}

/* ===================== MESAS (restaurante) ===================== */
/* Cada mesa ocupada tiene su cuenta abierta: el mesero (o el cajero) va agregando platos durante la comida, los manda a cocina
 * y al final la cuenta se cobra en caja como una venta normal (queda a nombre del mesero que atendió la mesa).
 * Estados: abierta (ocupada) → cuenta (pidió la cuenta) → pagada (por limpiar) → cerrada (mesa libre). También: cancelada.
 * items: [{ k, productoId, descripcion, variante, cantidad, precio, env (cuánto ya salió a cocina), nota, quien (la persona de la mesa: vacío = toda la mesa), por (usuario que lo anotó), hora }] */
const EST_MESA_ACT = ['abierta', 'cuenta', 'pagada'];
// Zonas del local: [{ z: 'Salón', n: 8 }, { z: 'Terraza', n: 4 }] → mesas 1 a 8 en Salón y 9 a 12 en Terraza
function zonasMesa_(cfg) {
  const z = parseJ_((cfg || config_()).mesasZonas, null);
  const l = Array.isArray(z) ? z.map(x => ({ z: txt_(x && x.z, 30), n: Math.max(0, Math.min(60, parseInt(x && x.n, 10) || 0)) })).filter(x => x.z && x.n) : [];
  return l.length ? l.slice(0, 8) : [{ z: 'Salón', n: 10 }];
}
function cuentaMesa_(c) { const o = Object.assign({}, c); o.items = parseJ_(c.items, []); o.ventaIds = String(c.ventaIds || '').split(',').filter(Boolean); if (c.pedidoId) { try { o.anticipo = anticipoDe_(c.pedidoId); } catch (e) {} } return o; }
function cuentasMesaActivas_() { return rows_('MesaCuentas').filter(c => EST_MESA_ACT.indexOf(c.estado) >= 0); }
function guardarCuentaMesa_(c, items, extra) {
  const l = items.filter(i => i.cantidad > 0.0004);
  const rec = Object.assign({ id: c.id, items: JSON.stringify(l), total: r2_(l.reduce((a, i) => a + r2_(i.cantidad * i.precio), 0)), actualizado: ahora_() }, extra || {});
  return cuentaMesa_(upsert_('MesaCuentas', rec));
}
// Lo vendido hoy por cada mesero (las ventas de mesa quedan a su nombre aunque las cobre el cajero)
function meserosHoy_(soloId) {
  const h = hoy_(), m = {};
  rowsDesde_('Ventas', ventanaMs_()).forEach(v => {
    if (v.anulada || !v.mesero || String(v.fecha).slice(0, 10) !== h || (soloId && v.mesero !== soloId)) return;
    const x = m[v.mesero] || (m[v.mesero] = { meseroId: v.mesero, total: 0, n: 0 }); x.total += v.total; x.n++;
  });
  return Object.keys(m).map(k => { m[k].total = r2_(m[k].total); return m[k]; }).sort((a, b) => b.total - a.total);
}
// Cuántas comandas de cada cuenta están en cocina (nueva o preparando) y cuántas ya están listas para llevar a la mesa
function conCocina_(l) {
  const m = {}; rows_('Comandas').forEach(k => { if (['nueva', 'preparando', 'lista'].indexOf(k.estado) < 0) return; const x = m[k.cuentaId] || (m[k.cuentaId] = { enCocina: 0, listas: 0, listo: [] }); if (k.estado === 'lista') { x.listas++; parseJ_(k.items, []).forEach(i => x.listo.push(i)); } else x.enCocina++; });
  l.forEach(c => { c.cocina = m[c.id] || { enCocina: 0, listas: 0, listo: [] }; });
  return l;
}
function mesasResumen_() {
  const todas = cuentasMesaActivas_(), l = todas.filter(c => !c.tipo || c.tipo === 'mesa'), ab = l.filter(c => c.estado !== 'pagada');
  return { ocupadas: ab.length, cuenta: l.filter(c => c.estado === 'cuenta').length, porLimpiar: l.filter(c => c.estado === 'pagada').length, abierto: r2_(ab.reduce((a, c) => a + (Number(c.total) || 0), 0)), total: zonasMesa_().reduce((a, z) => a + z.n, 0) };
}
function mesas_(u, d) {
  req_(u, ['admin', 'cajero', 'mesero']);
  if (!modOn_('mesas')) throw new Error('Las mesas no están activadas en este negocio');
  const out = { zonas: zonasMesa_(), cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)), ahora: ahora_() };
  out.meseros = meserosHoy_(u.rol === 'mesero' ? u.id : '');
  out.pedidos = rows_('Pedidos').filter(p => p.estado === 'nuevo' && p.entrega === 'mesa').map(p => ({ id: p.id, numero: p.numero, mesa: String(p.direccion || ''), nombre: p.nombre, fecha: p.fecha, total: p.total, nota: p.nota, items: parseJ_(p.items, []).map(i => ({ nombre: i.nombre, cantidad: i.cantidad, precio: i.precio })) }));
  return out;
}
function mesaAccion_(u, d) {
  req_(u, ['admin', 'cajero', 'mesero']);
  if (!modOn_('mesas')) throw new Error('Las mesas no están activadas en este negocio');
  const op = String(d.op || ''), caja = u.rol === 'admin' || u.rol === 'cajero';
  const ocupada = (mesa, menos) => cuentasMesaActivas_().find(c => c.mesa === mesa && c.id !== menos);
  const meseroValido = id => { const x = id ? rows_('Usuarios').find(y => y.id === id && y.activo) : null; return x ? x.id : ''; };
  let c = null;
  if (op === 'pedido') { // pedido hecho desde el celular en la mesa (QR): el mesero lo acepta (va a cocina) o no
    const p = rows_('Pedidos').find(x => x.id === d.pedidoId);
    if (!p || p.entrega !== 'mesa') throw new Error('Ese pedido ya no existe');
    if (p.estado !== 'nuevo') throw new Error('Este pedido ya se atendió');
    if (d.ok) { const c2 = pedidoACocina_(u, p); upsert_('Pedidos', { id: p.id, estado: 'confirmado', actualizado: ahora_() }); return { cuenta: cuentaMesa_(rows_('MesaCuentas').find(x => x.id === c2.id)), cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)) }; }
    upsert_('Pedidos', { id: p.id, estado: 'cancelado', actualizado: ahora_(), nota: ((p.nota ? p.nota + ' · ' : '') + 'No aceptado en la mesa por ' + u.nombre + (d.motivo ? ': ' + txt_(d.motivo, 100) : '')).slice(-1000) });
    return { cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)) };
  }
  if (op === 'abrir' && (d.tipo === 'llevar' || d.tipo === 'domicilio')) { // pedido para llevar o a domicilio: una cuenta como la de una mesa, con el nombre del cliente
    const cliente = txt_(d.cliente, 60); if (!cliente) throw new Error('Escribe el nombre del cliente');
    const base = d.tipo === 'llevar' ? 'Llevar ' : 'Domicilio ', usados = cuentasMesaActivas_().filter(x => x.tipo === d.tipo).map(x => parseInt(String(x.mesa).replace(base, ''), 10) || 0);
    let n = 1; while (usados.indexOf(n) >= 0) n++;
    c = cuentaMesa_(upsert_('MesaCuentas', { mesa: base + n, zona: '', tipo: d.tipo, cliente: cliente, telefono: txt_(d.telefono, 20), estado: 'abierta', personas: 1, meseroId: u.rol === 'mesero' ? u.id : meseroValido(d.meseroId) || u.id,
      items: '[]', total: 0, nota: txt_(d.nota, 160), abierta: ahora_(), actualizado: ahora_(), cerrada: '', ventaIds: '', usuarioId: u.id, pedidoId: '' }));
    return { cuenta: c, cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)) };
  }
  if (op === 'abrir') {
    const mesa = txt_(d.mesa, 20); if (!mesa) throw new Error('Elige la mesa');
    const ya = ocupada(mesa);
    if (ya && ya.estado !== 'pagada') throw new Error('La mesa ' + mesa + ' ya tiene una cuenta abierta');
    if (ya) upsert_('MesaCuentas', { id: ya.id, estado: 'cerrada', cerrada: ahora_(), actualizado: ahora_() }); // pagada y sin limpiar: se da por limpia
    const personas = Math.max(1, Math.min(99, parseInt(d.personas, 10) || 1));
    c = cuentaMesa_(upsert_('MesaCuentas', { mesa: mesa, zona: txt_(d.zona, 30), estado: 'abierta', personas: personas,
      meseroId: u.rol === 'mesero' ? u.id : meseroValido(d.meseroId) || u.id, items: '[]', total: 0, nota: txt_(d.nota, 120), abierta: ahora_(), actualizado: ahora_(), cerrada: '', ventaIds: '', usuarioId: u.id }));
    if (Array.isArray(d.items) && d.items.length) { d = { id: c.id, items: d.items }; return mesaAgregar_(u, c, d); }
    return { cuenta: c, cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)) };
  }
  const r = rows_('MesaCuentas').find(x => x.id === d.id);
  if (!r || EST_MESA_ACT.indexOf(r.estado) < 0) throw new Error('Esta cuenta ya no está abierta. Actualiza la pantalla de Mesas.');
  c = cuentaMesa_(r);
  const abierta = () => { if (c.estado === 'pagada') throw new Error('Esta mesa ya se cobró'); };
  const listo = x => ({ cuenta: x, cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)) });
  switch (op) {
    case 'agregar': abierta(); return mesaAgregar_(u, c, d);
    case 'cantidad': {
      abierta();
      const it = c.items.find(i => i.k === d.k); if (!it) throw new Error('Ese plato ya no está en la cuenta');
      if (!esNum_(d.cantidad)) throw new Error('Cantidad no válida');
      const n = Math.max(0, r3_(d.cantidad));
      if (n < (Number(it.env) || 0) && !caja) throw new Error('«' + it.descripcion + '» ya salió a cocina. Para quitarlo pídeselo al cajero.');
      it.cantidad = n; it.env = Math.min(Number(it.env) || 0, n);
      return listo(guardarCuentaMesa_(c, c.items));
    }
    case 'quien': { // a qué persona de la mesa le toca ese plato (vacío = toda la mesa)
      abierta();
      const it = c.items.find(i => i.k === d.k); if (!it) throw new Error('Ese plato ya no está en la cuenta');
      it.quien = txt_(d.quien, 30);
      return listo(guardarCuentaMesa_(c, c.items));
    }
    case 'nota': {
      abierta();
      const it = c.items.find(i => i.k === d.k); if (!it) throw new Error('Ese plato ya no está en la cuenta');
      it.nota = txt_(d.nota, 80);
      return listo(guardarCuentaMesa_(c, c.items));
    }
    case 'cocina': {
      abierta();
      const sale = c.items.filter(i => i.cantidad - (Number(i.env) || 0) > 0.0004).map(i => ({ descripcion: i.descripcion, cantidad: r3_(i.cantidad - (Number(i.env) || 0)), nota: i.nota || '', quien: i.quien || '' }));
      if (!sale.length) throw new Error('Todo lo de esta mesa ya salió a cocina');
      c.items.forEach(i => { i.env = i.cantidad; });
      const x = guardarCuentaMesa_(c, c.items, c.estado === 'cuenta' ? {} : { estado: 'abierta' });
      appendRows_('Comandas', [{ id: newId_('Comandas'), cuentaId: c.id, tipo: c.tipo || 'mesa', mesa: c.mesa, zona: c.zona || '', cliente: c.cliente || '', items: JSON.stringify(sale), estado: 'nueva', meseroId: c.meseroId, creada: ahora_(), actualizado: ahora_(), lista: '', usuarioId: u.id }]);
      return { cuenta: x, cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)), comanda: sale, hora: ahora_() };
    }
    case 'estado': {
      abierta();
      const e = d.estado === 'cuenta' ? 'cuenta' : 'abierta';
      if (e === 'cuenta' && !c.items.length) throw new Error('La mesa todavía no ha pedido nada');
      return listo(guardarCuentaMesa_(c, c.items, { estado: e }));
    }
    case 'mover': {
      const mesa = txt_(d.mesa, 20); if (!mesa) throw new Error('Elige la mesa');
      if (c.tipo === 'llevar' || c.tipo === 'domicilio') throw new Error('Un pedido para llevar no se cambia de mesa');
      if (mesa === c.mesa) return listo(c);
      const ya = ocupada(mesa, c.id);
      if (ya && ya.estado !== 'pagada') throw new Error('La mesa ' + mesa + ' está ocupada');
      if (ya) upsert_('MesaCuentas', { id: ya.id, estado: 'cerrada', cerrada: ahora_(), actualizado: ahora_() });
      return listo(guardarCuentaMesa_(c, c.items, { mesa: mesa, zona: txt_(d.zona, 30) }));
    }
    case 'datos': {
      const ex = {};
      if (d.personas !== undefined) ex.personas = Math.max(1, Math.min(99, parseInt(d.personas, 10) || 1));
      if (d.nota !== undefined) ex.nota = txt_(d.nota, 160);
      if (d.cliente !== undefined && (c.tipo === 'llevar' || c.tipo === 'domicilio')) { ex.cliente = txt_(d.cliente, 60); if (!ex.cliente) throw new Error('Escribe el nombre del cliente'); }
      if (d.telefono !== undefined) ex.telefono = txt_(d.telefono, 20);
      if (d.meseroId !== undefined) { if (!caja) throw new Error('Solo el cajero o el administrador cambian el mesero de la mesa'); ex.meseroId = meseroValido(d.meseroId) || c.meseroId; }
      return listo(guardarCuentaMesa_(c, c.items, ex));
    }
    case 'limpiar': {
      if (c.estado !== 'pagada') throw new Error('Esta mesa todavía no se ha cobrado');
      return listo(cuentaMesa_(upsert_('MesaCuentas', { id: c.id, estado: 'cerrada', cerrada: ahora_(), actualizado: ahora_() })));
    }
    case 'cancelar': {
      if (!caja) throw new Error('Solo el cajero o el administrador cancelan una mesa');
      abierta();
      if (c.ventaIds.length) throw new Error('Esta mesa ya tiene una parte cobrada: cobra lo que falta o quita los platos que no se consumieron');
      if (c.items.some(i => Number(i.env) > 0) && u.rol !== 'admin') throw new Error('Esta mesa ya mandó platos a cocina. Solo el administrador puede cancelarla.');
      rows_('Comandas').filter(k => k.cuentaId === c.id && ['nueva', 'preparando', 'lista'].indexOf(k.estado) >= 0).forEach(k => upsert_('Comandas', { id: k.id, estado: 'cancelada', actualizado: ahora_() }));
      return listo(cuentaMesa_(upsert_('MesaCuentas', { id: c.id, estado: 'cancelada', cerrada: ahora_(), actualizado: ahora_(), nota: (c.nota ? c.nota + ' · ' : '') + 'Cancelada por ' + u.nombre + (d.motivo ? ': ' + txt_(d.motivo, 100) : '') })));
    }
  }
  throw new Error('Acción no válida');
}
function mesaAgregar_(u, c, d) {
  if (!Array.isArray(d.items) || !d.items.length) throw new Error('Elige qué pidió la mesa');
  const pm = porId_(rows_('Productos')), hora = ahora_(), O = ofertas_();
  d.items.slice(0, 60).forEach(i => {
    const p = i && pm[i.productoId];
    if (!p || !p.activo) throw new Error('Un producto ya no existe o está desactivado');
    if (!esNum_(i.cantidad) || !(Number(i.cantidad) > 0)) throw new Error('Cantidad no válida');
    const vk = varsDe_(p) || opsDe_(p).length ? varKey_(p, i.variante) : '';
    if (varsDe_(p) && !vk && p.tipo === 'producto') throw new Error('Elige ' + opsDe_(p).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + p.nombre + '»');
    const variante = txt_(i.variante, 60), nota = txt_(i.nota, 80), quien = txt_(i.quien, 30), n = r3_(i.cantidad);
    // Lo mismo, para la misma persona, con la misma nota y que aún no sale a cocina, se suma a la misma línea
    const ya = c.items.find(x => x.productoId === p.id && (x.variante || '') === variante && (x.nota || '') === nota && (x.quien || '') === quien && !(Number(x.env) > 0));
    if (ya) ya.cantidad = r3_(ya.cantidad + n);
    else c.items.push({ k: 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), productoId: p.id, descripcion: p.nombre + (variante ? ' · ' + variante : ''), variante: variante,
      cantidad: n, precio: precioHoy_(p, vk, O), env: 0, nota: nota, quien: quien, por: u.id, hora: hora });
  });
  const x = guardarCuentaMesa_(c, c.items, c.estado === 'cuenta' ? { estado: 'abierta' } : {}); // si ya había pedido la cuenta y pide más, vuelve a ocupada
  return { cuenta: x, cuentas: cuentasMesaActivas_().map(cuentaMesa_) };
}
// Al cobrar: la mesa queda pagada (por limpiar). Si se cobró solo una parte (cuenta dividida), se descuenta lo cobrado y la mesa sigue abierta.
function mesaCobrada_(cta, d, venta) {
  const c = cuentaMesa_(cta);
  c.ventaIds.push(venta.id);
  // Siempre se descuenta lo que de verdad se cobró (por línea). Así, lo que el mesero agregó mientras el cajero tenía abierta
  // la pantalla de cobro NO se pierde: queda en la mesa, que sigue abierta, para cobrarlo después.
  const conMk = (d.items || []).some(i => i && i.mk);
  if (d.cuentaParte || conMk) {
    const pag = {}; (d.items || []).forEach(i => { if (i && i.mk) pag[i.mk] = (pag[i.mk] || 0) + (Number(i.cantidad) || 0); });
    c.items.forEach(i => { if (pag[i.k]) { i.cantidad = r3_(Math.max(0, i.cantidad - pag[i.k])); i.env = Math.min(Number(i.env) || 0, i.cantidad); } });
  }
  const queda = d.cuentaParte || conMk ? c.items.filter(i => i.cantidad > 0.0004) : [];
  const llevar = c.tipo === 'llevar' || c.tipo === 'domicilio';
  guardarCuentaMesa_(c, queda, queda.length ? { ventaIds: c.ventaIds.join(',') } : llevar ? { ventaIds: c.ventaIds.join(','), estado: 'cerrada', cerrada: ahora_() } : { ventaIds: c.ventaIds.join(','), estado: 'pagada' });
  // Lo que ya estaba listo en cocina se da por entregado al cobrar todo; los pedidos en línea de esta cuenta quedan entregados
  if (!queda.length) {
    const ks = rows_('Comandas').filter(k => k.cuentaId === c.id);
    ks.filter(k => k.estado === 'lista').forEach(k => upsert_('Comandas', { id: k.id, estado: 'entregada', actualizado: ahora_() }));
    const peds = [...new Set(ks.map(k => k.pedidoId).concat([c.pedidoId]).filter(Boolean))];
    rows_('Pedidos').filter(p => peds.indexOf(p.id) >= 0 && ['confirmado', 'listo', 'nuevo'].indexOf(p.estado) >= 0).forEach(p => upsert_('Pedidos', { id: p.id, estado: 'entregado', ventaId: p.ventaId || venta.id, actualizado: ahora_() }));
  }
  return !d.cuentaParte && queda.length ? r2_(queda.reduce((t, i) => t + i.cantidad * i.precio, 0)) : 0; // quedó algo que se agregó mientras se cobraba
}
// Pantalla de Cocina: lo que está por preparar y lo que se terminó hace poco
function cocina_(u, d) {
  req_(u, ['admin', 'cajero', 'cocina', 'mesero']);
  if (!modOn_('mesas')) throw new Error('Las mesas no están activadas en este negocio');
  const lim = ahora_().slice(0, 10), l = rows_('Comandas').filter(k => ['nueva', 'preparando'].indexOf(k.estado) >= 0 || (k.estado === 'lista' && String(k.lista).slice(0, 10) >= lim));
  return { comandas: l.map(k => Object.assign({}, k, { items: parseJ_(k.items, []) })), ahora: ahora_() };
}
function comandaAccion_(u, d) {
  req_(u, ['admin', 'cajero', 'cocina', 'mesero']);
  if (!modOn_('mesas')) throw new Error('Las mesas no están activadas en este negocio');
  if (d.op === 'entregada') { // el mesero llevó a la mesa lo que estaba listo
    rows_('Comandas').filter(k => k.cuentaId === d.cuentaId && k.estado === 'lista').forEach(k => upsert_('Comandas', { id: k.id, estado: 'entregada', actualizado: ahora_() }));
    return { cuentas: conCocina_(cuentasMesaActivas_().map(cuentaMesa_)) };
  }
  if (u.rol === 'mesero') throw new Error('Solo la cocina, el cajero o el administrador cambian el estado de una comanda');
  const k = rows_('Comandas').find(x => x.id === d.id); if (!k) throw new Error('La comanda ya no existe');
  const e = { preparando: 'preparando', lista: 'lista', nueva: 'nueva' }[d.estado]; if (!e) throw new Error('Estado no válido');
  if (['entregada', 'cancelada'].indexOf(k.estado) >= 0) throw new Error('Esta comanda ya se entregó o se canceló');
  upsert_('Comandas', { id: k.id, estado: e, actualizado: ahora_(), lista: e === 'lista' ? ahora_() : '' });
  if (e === 'lista' && k.pedidoId) { const p = rows_('Pedidos').find(x => x.id === k.pedidoId); if (p && p.estado === 'confirmado') autoPedido_(upsert_('Pedidos', { id: p.id, estado: 'listo', actualizado: ahora_() }), 'listo'); } // al cliente le sale «¡Listo!» (y el aviso en el chat)
  return cocina_(u, d);
}

/* ===================== SUSCRIPCIONES (streaming, mensualidades) ===================== */
/* Para negocios que venden Netflix, Disney+, IPTV, gimnasio, internet…: cada venta de una suscripción queda con fecha de vencimiento,
 * la cuenta/perfil que se entregó y los datos de acceso. Las cuentas madre viven en la hoja «Cuentas». */
function susActivas_() { return modOn_('suscripciones'); }
// "Netflix:1|Disney+:1" → [{ plataforma, n }]
function incluye_(t) { return String(t || '').split('|').map(x => x.trim()).filter(Boolean).map(x => { const p = x.split(':'); return { plataforma: txt_(p[0], 40), n: Math.max(1, Math.min(10, parseInt(p[1], 10) || 1)) }; }).filter(x => x.plataforma).slice(0, 6); }
function susDeProducto_(p) { // qué se entrega al vender este producto: una lista de plataformas
  if (!p) return [];
  if (p.incluye) return incluye_(p.incluye).map(x => ({ plataforma: x.plataforma, n: x.n, entrega: 'perfil' }));
  if (p.plataforma) return [{ plataforma: p.plataforma, n: 1, entrega: p.entrega === 'cuenta' ? 'cuenta' : 'perfil' }];
  return [];
}
function mesesSumar_(fechaIso, meses) {
  const d = new Date(fechaIso + 'T12:00:00'); const dia = d.getDate();
  d.setMonth(d.getMonth() + meses); if (d.getDate() !== dia) d.setDate(0);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}
function perfilN_(p) { return p === '' || p === undefined || p === null ? '' : Number(p); }
function susEstadoDe_(s, h) { if (s.estado === 'cancelada' || s.estado === 'renovada') return s.estado; return s.vence < h ? 'vencida' : 'activa'; }
// Perfiles ocupados: { cuentaId: { perfil: suscripción } } (solo activas o vencidas hace menos de 7 días, para dar margen a renovar)
function ocupados_() {
  const h = hoy_(), lim = diasAtras_(7), o = {};
  rows_('Suscripciones').forEach(s => { if (!s.cuentaId || s.estado === 'cancelada' || s.estado === 'renovada' || s.vence < lim) return; (o[s.cuentaId] = o[s.cuentaId] || {})[String(s.perfil || '0')] = s; });
  return o;
}
function susCuentas_(u) {
  req_(u, ['admin', 'cajero']);
  const oc = ocupados_(), h = hoy_(), cl = porId_(rows_('Clientes'));
  return rows_('Cuentas').map(c => {
    const n = Math.max(1, Number(c.perfiles) || 1), perfiles = [];
    for (let i = 1; i <= n; i++) { const s = (oc[c.id] || {})[String(i)]; perfiles.push(s ? { n: i, susId: s.id, cliente: s.cliente || (cl[s.clienteId] ? cl[s.clienteId].nombre : ''), vence: s.vence, estado: susEstadoDe_(s, h), pin: s.pin } : { n: i }); }
    const completa = (oc[c.id] || {})['0'];
    const o = Object.assign({}, c, { perfilesL: perfiles, ocupados: perfiles.filter(p => p.susId).length, completa: completa ? { susId: completa.id, cliente: completa.cliente, vence: completa.vence, estado: susEstadoDe_(completa, h) } : null });
    if (u.rol !== 'admin') { o.clave = o.clave ? '••••' : ''; }
    return o;
  });
}
function suscripciones_(u) {
  req_(u, ['admin', 'cajero']);
  const h = hoy_(), cu = porId_(rows_('Cuentas')), cl = porId_(rows_('Clientes'));
  return rows_('Suscripciones').map(s => {
    const c = cu[s.cuentaId], cli = cl[s.clienteId];
    return Object.assign({}, s, { perfil: perfilN_(s.perfil), estadoR: susEstadoDe_(s, h), dias: Math.ceil((msDeLocal_(s.vence + 'T00:00') - msDeLocal_(h + 'T00:00')) / 86400000),
      cuentaNombre: c ? c.nombre : '', correo: c ? c.correo : '', clave: c && u.rol === 'admin' ? c.clave : '', telefono: cli ? cli.telefono : s.telefono, cliente: cli ? cli.nombre : s.cliente });
  }).sort((a, b) => a.vence < b.vence ? -1 : a.vence > b.vence ? 1 : 0);
}
function susEstado_(u, d) {
  req_(u, ['admin', 'cajero']);
  const s = rows_('Suscripciones').find(x => x.id === d.id); if (!s) throw new Error('La suscripción no existe');
  const r = { id: s.id };
  if (d.estado !== undefined) r.estado = d.estado === 'cancelada' ? 'cancelada' : 'activa';
  if (d.nota !== undefined) r.nota = txt_(d.nota, 120);
  if (d.pin !== undefined) r.pin = txt_(d.pin, 12);
  if (d.vence !== undefined) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.vence))) throw new Error('Fecha no válida'); r.vence = String(d.vence); }
  upsert_('Suscripciones', r);
  return suscripciones_(u);
}
// Asignar (o cambiar) la cuenta de una suscripción ya vendida: cuenta guardada + perfil, o cuenta nueva (correo y clave).
// No toca la venta, la caja ni el inventario.
function susAsignar_(u, d) {
  req_(u, ['admin', 'cajero']);
  const s = rows_('Suscripciones').find(x => x.id === d.id); if (!s) throw new Error('La suscripción no existe');
  if (s.estado === 'cancelada' || s.estado === 'renovada') throw new Error('Esta suscripción ya no está activa');
  const completa = d.entrega === 'cuenta';
  let cuentaId = String(d.cuentaId || ''), perfil = completa ? 0 : Math.max(1, parseInt(d.perfil, 10) || 1);
  if (d.nueva) {
    req_(u, ['admin']);
    const n = d.nueva, correo = txt_(n.correo, 80), clave = txt_(n.clave, 80);
    if (!correo) throw new Error('Escribe el correo de la cuenta');
    if (!clave) throw new Error('Escribe la contraseña de la cuenta');
    const plat = txt_(s.plataforma, 40) || 'Cuenta', mismas = rows_('Cuentas').filter(c => String(c.plataforma).toLowerCase() === plat.toLowerCase());
    const ya = mismas.find(c => String(c.correo).toLowerCase() === correo.toLowerCase());
    if (ya) cuentaId = ya.id; // el mismo correo ya está guardado: se usa esa cuenta
    else {
      const perfiles = completa ? 1 : Math.max(perfil, Math.min(20, parseInt(n.perfiles, 10) || 5));
      cuentaId = upsert_('Cuentas', { plataforma: plat, nombre: txt_(n.nombre, 80) || plat + ' ' + (mismas.length + 1), correo: correo, clave: clave, perfiles: perfiles, costo: 0, vence: '', nota: '', activo: true, creado: ahora_() }).id;
    }
  }
  const c = rows_('Cuentas').find(x => x.id === cuentaId); if (!c) throw new Error('Elige una cuenta');
  if (!completa && perfil > Math.max(1, Number(c.perfiles) || 1)) throw new Error('«' + c.nombre + '» solo tiene ' + c.perfiles + ' perfiles');
  const oc = ocupados_()[c.id] || {}, otra = completa ? Object.keys(oc).map(k => oc[k]).find(x => x.id !== s.id) : (oc[String(perfil)] && oc[String(perfil)].id !== s.id ? oc[String(perfil)] : (oc['0'] && oc['0'].id !== s.id ? oc['0'] : null));
  if (otra) throw new Error(completa ? '«' + c.nombre + '» ya tiene perfiles vendidos' : 'El perfil ' + perfil + ' de «' + c.nombre + '» ya es de ' + (otra.cliente || 'otro cliente'));
  const r = { id: s.id, cuentaId: c.id, perfil: perfil };
  if (d.pin !== undefined) r.pin = txt_(d.pin, 12);
  if (d.vence) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.vence))) throw new Error('Fecha no válida'); r.vence = String(d.vence); }
  upsert_('Suscripciones', r);
  return suscripciones_(u);
}
// Al registrar una venta: crea las suscripciones que vienen en d.sus = [{ idx, meses, vence, renuevaId, asig: [{ plataforma, cuentaId, perfil, pin }] }]
// Arma (y valida) las suscripciones de una venta SIN escribir nada: así un perfil ocupado no deja la venta grabada a medias
function susPlan_(d, items, clienteId) {
  if (!Array.isArray(d.sus) || !d.sus.length) return [];
  const h = hoy_(), oc = ocupados_(), cu = porId_(rows_('Cuentas')), cli = clienteId ? rows_('Clientes').find(x => x.id === clienteId) : null;
  const plan = [];
  d.sus.forEach(sd => {
    const it = items[Number(sd.idx)]; if (!it || !it.p) return;
    const entregas = susDeProducto_(it.p); if (!entregas.length) return;
    const meses = Math.max(1, Math.min(24, parseInt(sd.meses, 10) || 1));
    const vence = /^\d{4}-\d{2}-\d{2}$/.test(String(sd.vence || '')) ? String(sd.vence) : mesesSumar_(h, meses);
    if (vence < h) throw new Error('La fecha de vencimiento de «' + it.p.nombre + '» ya pasó');
    const asig = Array.isArray(sd.asig) ? sd.asig : [];
    const veces = Math.max(1, Math.min(10, Math.round(it.cantidad) || 1)), total = entregas.reduce((t, x) => t + x.n, 0) * veces;
    const prevR = sd.renuevaId ? rows_('Suscripciones').find(x => x.id === sd.renuevaId) : null;
    const renuevaId = prevR && entregas.some(e => norm_(e.plataforma) === norm_(prevR.plataforma)) ? prevR.id : ''; // solo se renueva una de la misma plataforma
    // Combo (varias plataformas en una venta): al renovar se renuevan TODAS las de esa venta, cada una con la de su plataforma.
    // Antes solo se renovaba una y la otra quedaba «activa» (vencida después) y su perfil contaba como ocupado por otro.
    const hermanas = renuevaId ? rows_('Suscripciones').filter(x => x.id === prevR.id || (prevR.ventaId && x.ventaId === prevR.ventaId && x.productoId === prevR.productoId && x.estado !== 'cancelada' && x.estado !== 'renovada')) : [];
    const esHermana = id => hermanas.some(x => x.id === id), usadas = {};
    let k = 0;
    entregas.forEach(e => {
      for (let i = 0; i < e.n * veces; i++) {
        let a = asig[k++] || {};
        const her = hermanas.find(x => !usadas[x.id] && norm_(x.plataforma) === norm_(e.plataforma)); if (her) usadas[her.id] = 1;
        if (her && !a.cuentaId && her.cuentaId && cu[her.cuentaId]) a = Object.assign({}, a, { cuentaId: her.cuentaId, perfil: her.perfil, pin: a.pin || her.pin }); // sigue con su misma cuenta y perfil
        const venceA = /^\d{4}-\d{2}-\d{2}$/.test(String(a.vence || '')) ? String(a.vence) : vence;
        if (venceA < h) throw new Error('La fecha de vencimiento de ' + e.plataforma + ' ya pasó');
        const c = a.cuentaId ? cu[a.cuentaId] : null;
        if (a.cuentaId && !c) throw new Error('La cuenta elegida para ' + e.plataforma + ' ya no existe');
        if (c && norm_(c.plataforma) !== norm_(e.plataforma)) throw new Error('La cuenta ' + c.nombre + ' es de ' + c.plataforma + ', no de ' + e.plataforma + '. Revisa los perfiles del cobro.');
        const perfil = c ? (e.entrega === 'cuenta' ? 0 : Math.max(1, Math.min(Number(c.perfiles) || 1, parseInt(a.perfil, 10) || 1))) : '';
        if (c) {
          const ocC = oc[c.id] || {}, ya = ocC[String(perfil)];
          if (ya && ya.id !== renuevaId && !esHermana(ya.id)) throw new Error((perfil ? 'El perfil ' + perfil + ' de ' : 'La cuenta ') + c.nombre + ' ya está ocupado por ' + (ya.cliente || 'otro cliente'));
          if (perfil !== 0 && ocC['0'] && ocC['0'].id !== renuevaId && !esHermana(ocC['0'].id)) throw new Error('La cuenta ' + c.nombre + ' se vendió completa a ' + (ocC['0'].cliente || 'otro cliente'));
          if (perfil === 0 && Object.keys(ocC).some(p => p !== '0' && ocC[p].id !== renuevaId && !esHermana(ocC[p].id))) throw new Error('La cuenta ' + c.nombre + ' tiene perfiles vendidos por separado');
          (oc[c.id] = ocC)[String(perfil)] = { id: '_', cliente: cli ? cli.nombre : '' };
        }
        plan.push({ it: it, e: e, c: c, perfil: perfil, pin: a.pin, venceA: venceA, meses: meses, total: total, cliente: cli, nombre: sd.cliente, renuevaId: her ? her.id : renuevaId });
      }
    });
  });
  return plan;
}
function susRegistrar_(u, plan, venta) {
  const nuevas = [], renovadas = {};
  (plan || []).forEach(x => {
    const s = upsert_('Suscripciones', { ventaId: venta.id, clienteId: venta.clienteId || '', cliente: x.cliente ? x.cliente.nombre : txt_(x.nombre, 60), telefono: x.cliente ? x.cliente.telefono : '',
      productoId: x.it.p.id, producto: x.it.p.nombre, plataforma: x.e.plataforma, cuentaId: x.c ? x.c.id : '', perfil: x.perfil, pin: txt_(x.pin, 12), inicio: hoy_(), vence: x.venceA, meses: x.meses,
      precio: r2_(x.it.precio * x.it.cantidad / x.total), estado: 'activa', nota: '', creado: ahora_(), renueva: x.renuevaId });
    nuevas.push(s);
    if (x.renuevaId) renovadas[x.renuevaId] = 1;
  });
  Object.keys(renovadas).forEach(id => upsert_('Suscripciones', { id: id, estado: 'renovada' }));
  return nuevas;
}
// Si se anula la venta de una renovación, la suscripción anterior vuelve a estar vigente
function susDeshacer_(lista, nota) {
  lista.forEach(x => {
    if (x.estado === 'cancelada' || x.estado === 'renovada') return;
    upsert_('Suscripciones', { id: x.id, estado: 'cancelada', nota: nota });
    if (x.renueva && !rows_('Suscripciones').some(y => y.renueva === x.renueva && y.id !== x.id && y.estado !== 'cancelada')) {
      const ant = rows_('Suscripciones').find(y => y.id === x.renueva); if (ant && ant.estado === 'renovada') upsert_('Suscripciones', { id: ant.id, estado: 'activa' });
    }
  });
}
// Datos de acceso para el comprobante del cliente
function susAccesos_(lista) {
  const cu = porId_(rows_('Cuentas'));
  return lista.map(s => { const c = cu[s.cuentaId]; return { plataforma: s.plataforma, producto: s.producto, vence: s.vence, perfil: perfilN_(s.perfil), pin: s.pin, correo: c ? c.correo : '', clave: c ? c.clave : '', cuenta: c ? c.nombre : '' }; });
}
function susResumen_() {
  const h = hoy_(), dias = Math.max(1, Math.min(30, parseInt(config_().susAviso, 10) || 7)), sem = diasAtras_(-dias), l = rows_('Suscripciones').filter(s => s.estado !== 'cancelada' && s.estado !== 'renovada');
  const venc = l.filter(s => s.vence < h), hoyL = l.filter(s => s.vence === h), semL = l.filter(s => s.vence > h && s.vence <= sem);
  const suma = a => r2_(a.reduce((t, s) => t + (Number(s.precio) || 0), 0));
  const cu = rows_('Cuentas').filter(c => c.activo), oc = ocupados_();
  const perfiles = cu.reduce((t, c) => t + Math.max(1, Number(c.perfiles) || 1), 0), ocupados = cu.reduce((t, c) => t + (oc[c.id] ? (oc[c.id]['0'] ? Math.max(1, Number(c.perfiles) || 1) : Object.keys(oc[c.id]).length) : 0), 0);
  return { vencidas: venc.length, montoVencidas: suma(venc), hoy: hoyL.length, semana: semL.length, montoSemana: suma(semL.concat(hoyL)), activas: l.filter(s => s.vence >= h).length, cuentas: cu.length, perfiles: perfiles, ocupados: ocupados, dias: dias };
}
/* ===== Productos por giro (función en prueba «giroaparte», dic-2026) =====
 * Para quien cambia de giro a cada rato (por ejemplo, un vendedor que enseña el programa). Al cambiar, los productos del giro
 * anterior se guardan: quedan inactivos y con giro '~tienda' ('~tienda:0' si el dueño ya lo tenía desactivado). Nunca se mandan
 * a la app (los quita route_), así que no salen en Productos, Vender ni en las categorías. Al volver quedan como estaban.
 * Config.gaSem = giros que ya recibieron sus 3 artículos de prueba (no se vuelven a poner si los borra).
 * Solo con un giro y sin sucursales. */
const GA_TRES = {
  tienda: ['Arroz 1 lb', 'Frijoles rojos 1 lb', 'Refresco 2 L'],
  variedades: ['Termo de acero 750 ml', 'Mochila escolar', 'Lámpara LED recargable'],
  ferreteria: ['Martillo de uña 16 oz', 'Foco LED 9 W', 'Cemento bolsa 42.5 kg'],
  comida: ['Baleada con todo', 'Pollo frito (2 piezas)', 'Licuado de frutas'],
  boutique: ['Vestido de verano', 'Jeans', 'Tenis deportivos'],
  farmacia: ['Acetaminofén 500 mg (10)', 'Suero oral', 'Alcohol 250 ml'],
  vitaminas: ['Multivitamínico adulto', 'Omega 3 · 90 cápsulas', 'Proteína whey 2 lb'],
  repuestos: ['Pastillas de freno delanteras', 'Kit de arrastre (cadena y piñones)', 'Cambio de aceite (mano de obra)'],
  carwash: ['Lavado y aspirado', 'Pulido y encerado', 'Aromatizante'],
  tecnologia: ['Celular gama media', 'Cargador 20 W', 'Cambio de pantalla'],
  belleza: ['Corte de cabello', 'Manicure', 'Shampoo 500 ml'],
  catalogo: ['Base líquida acabado mate', 'Labial líquido mate', 'Loción para dama 100 ml'],
  panaderia: ['Semita', 'Pastel de cumpleaños', 'Rosquillas (bolsa)'],
  servicios: ['Servicio básico', 'Visita a domicilio', 'Materiales'],
  streaming: ['Netflix · 1 perfil', 'Disney+ · 1 perfil', 'Combo Netflix + Disney+'],
  compras: ['Tenis blancos', 'Organizador de cocina', 'Bolso de mano'],
  recargas: ['Free Fire · 100 diamantes', 'PUBG Mobile · 60 UC', 'Roblox · 400 Robux'],
  floristeria: ['Arreglo de rosas rojas', 'Ramo de girasoles', 'Rosa (unidad)'],
  manualidades: ['Taza personalizada', 'Caja sorpresa decorada', 'Lazo de regalo'],
  joyeria: ['Anillo solitario plata 925', 'Cadena de oro 14k', 'Reloj clásico de acero'],
  veterinaria: ['Consulta general', 'Vacuna antirrábica', 'Alimento perro adulto 4 kg'],
  otro: ['Producto de ejemplo 1', 'Producto de ejemplo 2', 'Servicio de ejemplo']
};
function gAparte_() {
  if (!MULTI_NEGOCIO || !NEG || !NEG.lic) return false;
  try { return betaDe_(NEG.lic).indexOf('giroaparte') >= 0 && girosActivos_().length === 1 && !esSuc_(); } catch (e) { return false; }
}
const gaDe_ = p => { const m = /^~([a-z]+)(:0)?$/.exec(String(p && p.giro || '')); return m ? { g: m[1], act: !m[2] } : null; };
// Los productos del giro actual: con la función apagada son todos
function prodsGiro_() { const l = rows_('Productos'); return gAparte_() ? l.filter(p => !gaDe_(p)) : l; }
const gaGuardar_ = (p, g) => upsert_('Productos', { id: p.id, giro: '~' + g + (p.activo ? '' : ':0'), activo: false });
// Ejemplos de otros giros que quedaron desactivados en cambios anteriores: cada uno pasa al giro de donde salió
function gaRepartir_(actual) {
  const n_ = x => String(x).trim().toLowerCase(), mios = {}; GIROS[actual].ej.forEach(x => { mios[n_(x[0])] = 1; });
  const de = {}; Object.keys(GIROS).forEach(g => GIROS[g].ej.forEach(x => { if (!de[n_(x[0])]) de[n_(x[0])] = g; }));
  rows_('Productos').forEach(p => { const k = n_(p.nombre); if (!p.activo && !gaDe_(p) && /^EJ\d/.test(String(p.codigo || '')) && !mios[k] && de[k]) gaGuardar_(p, de[k]); });
}
// La primera vez que se entra a un giro: sus 3 artículos de prueba (si ya los tenía desactivados, se vuelven a activar)
function gaSembrar_(u, giro) {
  const sem = String(config_().gaSem || '').split(',').filter(Boolean);
  if (sem.indexOf(giro) >= 0) return 0;
  const tres = GA_TRES[giro] || [], hay = {}; let n = 0;
  prodsGiro_().forEach(p => { const k = String(p.nombre).trim().toLowerCase(); if (!hay[k] || p.activo) hay[k] = p; });
  tres.forEach(t => { const p = hay[t.toLowerCase()]; if (p && !p.activo) { upsert_('Productos', { id: p.id, activo: true }); n++; } });
  n += cargarEjemplos_(u, { giro: giro, solo: tres }).agregados;
  guardarConfig_({ gaSem: sem.concat(giro).join(',') });
  return n;
}
// Para la app: cuántos productos activos hay guardados en cada giro, cuáles ya tienen sus artículos de prueba y cuáles son
function gaEstado_() {
  const n = {}; rows_('Productos').forEach(p => { const x = gaDe_(p); if (x && x.act) n[x.g] = (n[x.g] || 0) + 1; });
  return { n: n, sem: String(config_().gaSem || '').split(',').filter(Boolean), tres: GA_TRES };
}
// La app lo pide una sola vez, cuando el giro actual todavía no tiene sus artículos de prueba (función recién encendida)
function giroPreparar_(u) {
  req_(u, ['admin']);
  if (!gAparte_()) throw new Error('Esta función no está disponible para tu negocio');
  const g = girosActivos_()[0];
  gaRepartir_(g);
  const n = gaSembrar_(u, g);
  return { productos: rows_('Productos'), config: sinInternos_(config_()), agregados: n, gAparte: gaEstado_() };
}
function gaCambiar_(u, ant, nuevo) {
  if (own_(GIROS, ant)) gaRepartir_(ant);
  const l = rows_('Productos').slice();
  if (own_(GIROS, ant)) l.filter(p => !gaDe_(p)).forEach(p => gaGuardar_(p, ant));
  l.forEach(p => { const x = gaDe_(p); if (x && x.g === nuevo) upsert_('Productos', { id: p.id, giro: '', activo: x.act }); });
}

// Cambiar el tipo de negocio desde Ajustes: conserva todos los datos; opcionalmente carga ejemplos y desactiva los productos del tipo anterior
function cambiarGiro_(u, d) {
  req_(u, ['admin']);
  if (!own_(GIROS, d.giro)) throw new Error('Tipo de negocio no válido');
  const cfg = config_(), ant = cfg.giro;
  if (ant === d.giro) return { config: sinInternos_(config_()), productos: rows_('Productos'), girosActivos: girosActivos_() };
  let desactivados = 0;
  const aparte = gAparte_(); // cada giro guarda sus productos
  if (aparte) gaCambiar_(u, ant, d.giro);
  if (!aparte && d.desactivar && own_(GIROS, ant)) {
    const cats = GIROS[ant].cats.map(c => c.toLowerCase());
    rows_('Productos').forEach(p => { if (p.activo && cats.indexOf(String(p.categoria).toLowerCase()) >= 0) { upsert_('Productos', { id: p.id, activo: false }); desactivados++; } });
  }
  // Con varias tiendas (giros extra), cambiar el principal es un intercambio: el giro anterior queda como sección extra
  // y sus productos sin giro se marcan, para que ninguna sección desaparezca de la tienda en línea, los reportes ni las cajas.
  let girosExtra = null;
  if (MULTI_NEGOCIO && NEG && girosExtra_().length) {
    const activos = girosActivos_(cfg);
    rows_('Productos').forEach(p => { if (!p.giro && giroDeProd_(p, activos) === ant) upsert_('Productos', { id: p.id, giro: ant }); });
    girosExtra = girosExtra_().filter(g => g !== d.giro); if (girosExtra.indexOf(ant) < 0 && own_(GIROS, ant)) girosExtra.push(ant);
  }
  guardarConfig_({ giro: d.giro });
  let agregados = 0;
  if (aparte) agregados = gaSembrar_(u, d.giro);
  else if (d.ejemplos) agregados = cargarEjemplos_(u, { giro: d.giro }).agregados;
  if (MULTI_NEGOCIO && NEG) { try { const upd = { giro: GIROS[d.giro].n }; if (girosExtra) { upd.giros = girosExtra.join(','); NEG.lic.giros = upd.giros; } mSet_('Licencias', NEG.lic, upd); CacheService.getScriptCache().remove('L_' + NEG.id); } catch (e) {} }
  return { config: sinInternos_(config_()), productos: rows_('Productos'), agregados: agregados, desactivados: desactivados, girosActivos: girosActivos_(), gAparte: aparte ? gaEstado_() : undefined };
}

/* ===================== PANEL MOLINA (súper admin) Y SOPORTE ===================== */
/* El panel se abre en …/?panel con la clave guardada en Propiedades del script → PANEL_CLAVE.
 * Desde ahí se administran todos los negocios: licencias, Plus, prueba, pagos, seguimiento y el chat de soporte. */
/* ---- Cuenta de muestra (1.9.100): Vic entra con 0000-0000 y su clave de muestra para enseñar el programa por giro.
 * El servidor solo revisa la clave (con el mismo bloqueo por intentos que el Panel): no crea cuenta ni deja rastro en el Panel. */
function muestraEntrar_(d, ip) {
  const k = ip ? 'm' + ip : 'MUESTRA';
  bloqueado_(k, 'Demasiados intentos.');
  const clave = String(PropertiesService.getScriptProperties().getProperty('MUESTRA_CLAVE') || '');
  if (!clave) throw new Error('Todavía no hay clave de muestra: créala en el Panel Molina › Marketing › Clave de la cuenta de muestra.');
  if (String(d.clave || '') !== clave) { const seg = fallo_(k, 5); throw new Error('Clave de muestra incorrecta' + (seg ? '. Espera ' + bloqTexto_(seg) + '.' : '')); }
  acierto_(k);
  return { ok: true };
}
function panelMuestraClave_(d) {
  const c = String(d.clave || '').trim();
  if (c.length < 4 || c.length > 30) throw new Error('La clave de muestra debe tener de 4 a 30 caracteres');
  PropertiesService.getScriptProperties().setProperty('MUESTRA_CLAVE', c);
  return { ok: true };
}
function panelClave_() { return String(PropertiesService.getScriptProperties().getProperty('PANEL_CLAVE') || ''); }
function panelLogin_(d, ip) {
  if (!MULTI_NEGOCIO) throw new Error('El panel solo funciona en modo multi-negocio');
  // El bloqueo es solo para la conexión que falla (nadie puede dejar fuera a Vic); sin huella de conexión, se cuenta en general
  const k = ip ? 'p' + ip : 'PANEL', c = CacheService.getScriptCache();
  bloqueado_(k, 'Demasiados intentos.');
  const clave = panelClave_();
  if (!clave) throw new Error('Falta la clave del panel: en el Apps Script, Configuración del proyecto → Propiedades del script, crea PANEL_CLAVE.');
  if (String(d.clave || '') !== clave) {
    const seg = fallo_(k, 5);
    if (seg) mAppend_('Seguimiento', { id: mId_('SG'), negocioId: '', tipo: 'seguridad-panel', fecha: ahora_().replace('T', ' '), nota: 'Alguien intentó la clave del Panel 5 veces y quedó bloqueado ' + bloqTexto_(seg) + '.' });
    throw new Error('Clave incorrecta' + (seg ? '. Espera ' + bloqTexto_(seg) + '.' : ''));
  }
  acierto_(k);
  const tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  c.put('P_' + tok, '1', PANEL_SEG);
  return { token: tok, plantillas: plantillas_() };
}
function panelAuth_(req) {
  const t = String(req.panel || ''), c = CacheService.getScriptCache();
  if (!t || !c.get('P_' + t)) throw new Error('PANEL');
  c.put('P_' + t, '1', PANEL_SEG);
}
function rutaPanel_(a, d) {
  switch (a) {
    case 'panelResumen':           return panelResumen_();
    case 'panelMuestraClave':      return panelMuestraClave_(d);
    case 'panelNegocio':           return panelNegocio_(d);
    case 'panelImportar':          return panelImportar_(d);
    case 'panelImportarDeudas':    return panelImportarDeudas_(d);
    case 'panelDeudasDeshacer':    return panelDeudasDeshacer_(d);
    case 'panelImportarPagar':     return panelImportarPagar_(d);
    case 'panelPagarDeshacer':     return panelPagarDeshacer_(d);
    case 'panelVerApp':            return panelVerApp_(d);
    case 'panelAnunciar':          return panelAnunciar_(d);
    case 'panelAnuncios':          return panelAnuncios_();
    case 'panelAnuncioQuitar':     return panelAnuncioQuitar_(d);
    case 'panelComprobantes':      return panelComprobantes_();
    case 'panelDatosPago':         { PropertiesService.getScriptProperties().setProperty('DATOS_PAGO_LIC', txt_(d.texto, 300)); return { datosPago: txt_(d.texto, 300) }; }
    case 'panelAccion':            return panelAccion_(d);
    case 'panelLimpiarDuplicados': return panelLimpiarDuplicados_();
    case 'panelContacto':          return panelContacto_(d);
    case 'panelPago':              return panelPago_(d);
    case 'panelCuotas':            return panelCuotas_(d);
    case 'panelMensual':           return panelMensual_(d);
    case 'panelNota':              return panelNota_(d);
    case 'panelPrecio':            return panelPrecio_(d);
    case 'panelContrato':          return panelContrato_(d);
    case 'panelContratosEnl':      return panelContratosEnl_(d);
    case 'panelContratoEnl':       return panelContratoEnl_(d);
    case 'panelPlantillas':        return plantillas_();
    case 'panelPlantillasGuardar': return plantillasGuardar_(d);
    case 'panelSoporte':           return panelSoporte_();
    case 'panelSoporteVer':        return panelSoporteVer_(d);
    case 'panelSoporteResponder':  return panelSoporteResponder_(d);
    case 'panelSoporteEstado':     return panelSoporteEstado_(d);
    case 'panelGastos':            return panelGastos_();
    case 'panelGastoGuardar':      return panelGastoGuardar_(d);
    case 'panelGastoAnular':       return panelGastoAnular_(d);
    case 'panelCuentaAjustar':     return panelCuentaAjustar_(d);
    case 'panelTasa':              return { tasa: tasaDolar_(d && d.forzar) };
    case 'panelLlego':             return panelLlego_(d);
    case 'panelVisitas':           return panelVisitas_(d);
    case 'panelSolicitudes':       return panelSolicitudes_();
    case 'panelCatrachas':         return panelCatrachas_(d);
    case 'panelSolicitudEstado':   return panelSolicitudEstado_(d);
    case 'panelVendedores':        return panelVendedores_();
    case 'panelVendedorGuardar':   return panelVendedorGuardar_(d);
    case 'panelVendedorQuitar':    return panelVendedorQuitar_(d);
    case 'panelVendedorLigar':     return panelVendedorLigar_(d);
    case 'panelVendedorAcceso':    return panelVendedorAcceso_(d);
    case 'panelVendedorRegistro':  return panelVendedorRegistro_(d);
    case 'panelVendedorContrato':  return panelVendedorContrato_(d);
    case 'panelProdCats':          return panelProdCats_(d);
    case 'panelProductoUno':       return panelProductoUno_(d);
    case 'panelVendContratoTexto': return panelVendContratoTexto_(d);
    case 'panelTCMarcar':          return panelTCMarcar_(d);
    case 'panelResenaMarcar':      return panelResenaMarcar_(d);
    case 'panelOpinion':           return panelOpinion_(d);
    case 'panelBeta':              return panelBeta_(d);
    case 'panelMaxFotos':          return panelMaxFotos_(d);
    case 'panelMaxSuc':            return panelMaxSuc_(d);
    case 'panelMaxEquipos':        return panelMaxEquipos_(d);
    case 'panelCerrarSesiones':    return panelCerrarSesiones_(d);
    case 'panelErrores':           return panelErrores_();
    case 'panelErrorEstado':       return panelErrorEstado_(d);
    case 'panelSalir':             { try { if (d && d._tok) CacheService.getScriptCache().remove('P_' + d._tok); } catch (e) {} return true; }
  }
  throw new Error('Acción no válida: ' + a);
}
const PLANTILLAS_DEF = {
  dia3: 'Hola {dueno}, ¿qué tal te ha parecido Gestión de Negocio VM en {negocio}? Si algo no te cuadra, me decís y lo vemos 🙂',
  vence: 'Hola {dueno}, mañana termina tu prueba gratis de Gestión de Negocio VM. Si querés seguir usándolo en {negocio}, activamos tu licencia hoy mismo.',
  inactivo: 'Hola {dueno}, vi que no has vuelto a entrar a Gestión de Negocio VM. ¿Te trabó algo? Te ayudo por acá.',
  vencida: 'Hola {dueno}, tu prueba de Gestión de Negocio VM ya terminó, pero tus datos de {negocio} siguen guardados. Cuando querás, activamos tu licencia y seguís donde lo dejaste.',
  activada: '¡Listo {dueno}! Tu licencia de Gestión de Negocio VM para {negocio} ya está activa. Con ella tenés el derecho de usar el programa; el programa sigue siendo propiedad de Molina Soluciones Digitales y tus datos son tuyos. Gracias por confiar 🙌 Cualquier duda, me escribís.',
  bienvenida: '¡Hola {dueno}! 👋 Te damos la bienvenida a *Gestión de Negocio VM*.\n\n¿Todavía llevas las cuentas de *{negocio}* en papel? Las hojas se pierden, se manchan y no te dicen cuánto ganaste. Es hora de pasarlas a tu celular: ventas, inventario, gastos y hasta tu tienda en línea, todo en un solo lugar.\n\nEmpieza hoy con tu primer producto:\n👉 {enlace}\n\nEntra con tu WhatsApp y tu PIN. Luego registra una venta y mira cómo el programa saca las cuentas por ti.\n\nTienes *7 días gratis* para probarlo. Si algo no te queda claro, escríbeme por aquí y te ayudo.\n\n_Molina Soluciones Digitales_'
};
// Texto del contrato de licencia. Se edita desde Panel › Mensajes; los {campos} se rellenan al crear cada contrato.
const CONTRATO_DEF = `Entre MOLINA SOLUCIONES DIGITALES, representada por José Vicdonio Molina Izaguirre, en adelante «el Licenciante», y {dueno}, en representación del negocio {negocio}{rtn}{direccion}, con WhatsApp {whatsapp}, en adelante «el Cliente», se celebra el presente contrato bajo las siguientes cláusulas:

PRIMERA · Objeto y alcance. El Licenciante otorga al Cliente una licencia de uso no exclusiva e intransferible del programa «Gestión de Negocio VM», que funciona en internet desde el celular o la computadora, para administrar el negocio {negocio}: ventas, inventario, clientes, compras, gastos, caja, reportes y las funciones propias del tipo de negocio elegido, según el plan contratado ({plan}). El plan Plus (tienda en línea con catálogo, fotos, pedidos y mensajes de los compradores), la Contabilidad, los negocios adicionales y los giros extra se contratan por separado. Las mejoras y actualizaciones del programa se aplican de forma automática y sin costo adicional.

SEGUNDA · Se compra el uso, no la propiedad. Con el pago de la licencia el Cliente compra el derecho de usar el programa; no compra el programa ni su propiedad. El programa, su código, su diseño, sus mejoras y actualizaciones, las marcas «Molina Soluciones Digitales», «Gestión de Negocio VM» y «Tiendas Catrachas» y sus logos son y seguirán siendo propiedad de José Vicdonio Molina Izaguirre, sin importar el monto o la forma de pago, y también cuando una función se haga o se adapte a pedido del Cliente. Son propiedad del Cliente la información que registra, sus fotos, el nombre de su negocio y su logo.

TERCERA · Vigencia, precio y forma de pago. La licencia rige desde el {desde} y {vigencia}. El valor de la licencia es de {monto}. {cuotas} El Cliente paga por transferencia, depósito o efectivo a los datos de cobro que el programa le muestra, y puede enviar el comprobante desde el mismo programa; el pago queda registrado cuando el Licenciante lo confirma. Unos días antes de cada vencimiento el programa se lo recuerda al Cliente; si un pago no se recibe en la fecha acordada y pasan los días de gracia, el acceso se pausa hasta que el pago se registre. Los datos no se pierden durante la pausa. Los montos pagados no son reembolsables.

CUARTA · Datos del Cliente. La información registrada pertenece al Cliente y se guarda en una base de datos en la nube, separada por negocio y administrada por el Licenciante, quien no vende ni comparte estos datos y los usa únicamente para el funcionamiento del programa, los respaldos y el soporte. Las fotos de productos se guardan en el mismo servicio; las fotos de productos agotados y sin movimiento por más de noventa (90) días se eliminan de forma automática para no ocupar espacio. El Cliente puede pedir en cualquier momento una copia de su información, que se le entrega en formato de Excel. Los datos de los clientes finales del negocio (nombres, teléfonos, direcciones, saldos) los registra el Cliente bajo su responsabilidad y con el consentimiento de esas personas.

QUINTA · Respaldos. El Licenciante hace cada noche una copia de respaldo de la información del negocio, siempre que haya tenido cambios desde la copia anterior. Las copias se conservan por un máximo de treinta (30) días y después se eliminan de forma automática; la copia más reciente se conserva siempre. A solicitud del Cliente, el Licenciante puede devolver la información completa, o solo los productos o los clientes, a como estaba en alguna de las copias disponibles; lo registrado después de la fecha de esa copia se reemplaza, y antes de restaurar se guarda una copia del estado actual. El Licenciante no está obligado a recuperar información de fechas para las que no exista una copia disponible.

SEXTA · Soporte y acceso del Licenciante. El Licenciante brinda soporte por WhatsApp y desde la sección «Ayuda» del programa, en horario hábil y sin costo adicional, para dudas de uso y fallas del programa; la capacitación presencial, la carga de la lista inicial de productos a partir de un archivo del Cliente y los desarrollos a medida se cotizan aparte. Para atender el soporte, el Cliente autoriza al Licenciante a ver su programa en modo de solo lectura, sin necesidad del PIN del Cliente, durante sesiones de hasta dos (2) horas que quedan anotadas en el historial del negocio; en ese modo el Licenciante no puede registrar, modificar ni borrar información. El Licenciante puede enviar al Cliente avisos dentro del programa y al teléfono sobre novedades, mantenimiento y pagos; el Cliente puede desactivar los avisos al teléfono cuando lo desee.

SÉPTIMA · Obligaciones y responsabilidad. El Cliente es responsable del resguardo de sus PIN de acceso y de los usuarios que cree; de la veracidad de los datos que registra, incluidos los datos fiscales (RTN, CAI y rangos de facturación autorizados por el SAR) y sus declaraciones ante las autoridades; de los precios, productos y condiciones que publique en su tienda en línea y de la entrega de los pedidos que reciba; y de contar con conexión a internet. El Cliente no puede copiar, vender, alquilar, ceder ni modificar el programa, ni intentar obtener su código. El programa es una herramienta de apoyo administrativo: el Licenciante no responde por decisiones comerciales o fiscales del Cliente ni por interrupciones causadas por los proveedores de nube e internet, por el equipo del Cliente o por causas de fuerza mayor, y su responsabilidad se limita en todo caso al monto pagado por la licencia en los últimos doce (12) meses.

OCTAVA · Terminación y aceptación. El Cliente puede dejar de usar el programa cuando lo desee. El Licenciante puede dar por terminado el contrato por falta de pago mayor a sesenta (60) días o por uso indebido del programa. Al terminar el contrato termina también el derecho de uso. En ambos casos, el Cliente puede solicitar una copia de su información dentro de los treinta (30) días siguientes; pasado ese plazo, la información y sus respaldos pueden eliminarse de forma definitiva. Este contrato se acepta mediante firma electrónica desde el programa, en el celular o la computadora del Cliente; ambas partes reconocen que esa firma, junto con la fecha, la hora y la huella digital del documento, tiene la misma validez que una firma manuscrita.

Honduras, {fecha}.`;
function textoLargo_(s, max) { return String(s === undefined || s === null ? '' : s).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max || 6000); }
function plantillas_() {
  let p = {}; try { p = JSON.parse(PropertiesService.getScriptProperties().getProperty('PANEL_PLANTILLAS') || '{}'); } catch (e) { p = {}; }
  const r = Object.assign({}, PLANTILLAS_DEF, p);
  // El enlace corto de Bitly pasaba por una página intermedia: los mensajes ya guardados que lo traigan salen con el enlace directo
  Object.keys(r).forEach(k => { if (typeof r[k] === 'string') r[k] = r[k].split('https://bit.ly/negociovm').join(URL_APP).split('bit.ly/negociovm').join(URL_APP); });
  r.contrato = PropertiesService.getScriptProperties().getProperty('PANEL_CONTRATO') || CONTRATO_DEF; // va en su propia propiedad: es largo y conserva los saltos de línea
  return r;
}
// Se guardan con sus saltos de línea (la bienvenida lleva el enlace en su propio renglón)
function plantillasGuardar_(d) {
  const p = {}; Object.keys(PLANTILLAS_DEF).forEach(k => { if (d.plantillas && d.plantillas[k] !== undefined) p[k] = textoLargo_(d.plantillas[k], 1200); });
  const ps = PropertiesService.getScriptProperties();
  ps.setProperty('PANEL_PLANTILLAS', JSON.stringify(p));
  if (d.plantillas && d.plantillas.contrato !== undefined) { const c = textoLargo_(d.plantillas.contrato, 9000); if (c && c !== CONTRATO_DEF) ps.setProperty('PANEL_CONTRATO', c); else ps.deleteProperty('PANEL_CONTRATO'); }
  return plantillas_();
}
// Días de calendario (hora de Honduras) desde una fecha «aaaa-mm-dd hh:mm»: ayer a las 16:30 es 1 aunque no hayan pasado 24 horas
function diasCal_(f) { const d = String(f || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 9999; return Math.max(0, Math.round((Date.parse(hoy_() + 'T00:00:00Z') - Date.parse(d + 'T00:00:00Z')) / 86400000)); }
function diasDesde_(f) { const ms = msDeLocal_(String(f || '').replace(' ', 'T')); return ms ? (Date.now() - ms) / 86400000 : 9999; }
// Ficha resumida de un negocio para el panel
/* ---- Encuesta de satisfacción (Panel › «Opiniones de tus clientes») ----
 * Se le pregunta al dueño (administrador sin tienda asignada) en el día 5 de la prueba y al mes del primer pago de licencia.
 * «Ahora no» la aplaza 3 días; después de dos veces ya no se pregunta. Se guarda en Licencias.encuesta:
 * { r: [{ t, n, c, f }], s: { prueba: { v, h }, mes: { v, h } } }  (t: prueba | mes · n: 1 a 5 · c: comentario · v: veces que dijo «ahora no» · h: no preguntar antes de)
 * Reseñas del programa (2026-12-17): cada respuesta puede traer b (lo que más le ha servido), p: 1 (dio permiso de publicarlo) y q (el nombre con que sale).
 * Vic decide cuáles salen en molinasoluciones.com/para-tu-negocio/ (w: 1, panelOpinion_); las lee opiniones_programa() en Supabase. c («¿qué le mejorarías?») nunca se publica.
 * s.ver = 2: Vic le pidió permiso a quien ya había respondido (s.pp = { f: cuándo, no: 1 si dijo «ahora no» }) */
// «Kimberly Yamileth Orellana» → «Kimberly Y.»: así sale en la página
function nomCorto_(n) { const p = txt_(n, 60).split(/\s+/).filter(Boolean); return p[0] ? p[0] + (p[1] ? ' ' + p[1].charAt(0).toUpperCase() + '.' : '') : ''; }
function encuestaDe_(l) { const x = parseJ_(l && l.encuesta, {}) || {}; return { r: Array.isArray(x.r) ? x.r : [], s: x.s && typeof x.s === 'object' ? x.s : {} }; }
function encuestaToca_(l) {
  const e = encuestaDe_(l);
  const q = nomCorto_(l.dueno);
  if (e.s.ver === 2 && e.r.length) { const x = e.r[e.r.length - 1]; return { t: x.t, otra: 1, n: x.n, q: q }; } // Vic le pidió permiso para publicar lo que ya opinó
  if (e.s.ver) return { t: 'mes', q: q }; // para verla una vez (aunque sea colaborador): Licencias.encuesta.s.ver = 1; se borra al responder o al decir «ahora no»
  if (esColab_(l)) return null;
  const h = hoy_(), lic = licNegocio_(l), ya = t => e.r.some(x => x.t === t), pausa = t => { const s = e.s[t] || {}; return (Number(s.v) || 0) >= 2 || (s.h && s.h > h); };
  if (lic.estado === 'prueba' && diaPrueba_(l) >= 5 && !ya('prueba') && !pausa('prueba')) return { t: 'prueba', dia: diaPrueba_(l), q: q };
  if (lic.estado === 'completa' && !ya('mes') && !pausa('mes')) {
    const p1 = mRows_('PagosLic').filter(p => p.negocioId === l.id && Number(p.monto) > 0).map(p => fecha10_(p.fecha)).sort()[0];
    if (p1 && addDiasIso_(p1, 30) <= h) return { t: 'mes', q: q };
  }
  return null;
}
function encuestaGuardar_(u, d) {
  if (!MULTI_NEGOCIO || !NEG) return true;
  if (u.rol !== 'admin') throw new Error('Solo el administrador responde la encuesta');
  const t = d.t === 'mes' ? 'mes' : 'prueba', l = NEG.lic, e = encuestaDe_(l), otra = e.s.ver === 2;
  delete e.s.ver;
  if (d.omitir && otra) e.s.pp = { f: (e.s.pp || {}).f || hoy_(), no: 1 };
  else if (d.omitir) { const s = e.s[t] || {}; e.s[t] = { v: (Number(s.v) || 0) + 1, h: addDiasIso_(hoy_(), 3) }; }
  else {
    const n = Math.round(Number(d.n)); if (!(n >= 1 && n <= 5)) throw new Error('Elige una carita');
    const antes = e.r.find(x => x.t === t) || {}, b = txt_(d.b, 300), x = { t: t, n: n, c: txt_(d.c, 300) || (otra ? antes.c || '' : ''), f: ahora_().replace('T', ' ') };
    if (b) x.b = b;
    if (d.p) { if (!b) throw new Error('Escribe qué es lo que más te ha servido para poder publicarlo'); x.p = 1; x.q = nomCorto_(l.dueno) || 'Cliente'; }
    e.r = e.r.filter(y => y.t !== t).concat([x]); delete e.s.pp;
    mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Opinión: ' + n + ' de 5' + (b ? ' · «' + txt_(b, 120) + '»' : '') + (d.p ? ' · dio permiso de publicarla' : '') + (d.c ? ' · Mejoraría: «' + txt_(d.c, 120) + '»' : '') });
  }
  mSet_('Licencias', l, { encuesta: JSON.stringify(e) });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (x) {}
  return true;
}
// Para el Panel: todas las respuestas y a cuántos se les preguntó (respondieron o dijeron «ahora no»)
function opinionesTodas_(lics) {
  const out = [], preg = {};
  lics.forEach(x => { const l = mRows_('Licencias').find(k => k.id === x.id); if (!l || !l.encuesta) return; const e = encuestaDe_(l);
    if (e.r.length || Object.keys(e.s).length) preg[x.id] = 1;
    e.r.forEach(r => out.push({ id: x.id, negocio: x.negocio, dueno: x.dueno, whatsapp: x.whatsapp, t: r.t, n: r.n, c: r.c, f: r.f, b: r.b || '', p: r.p ? 1 : 0, w: r.w ? 1 : 0, q: r.q || '', colab: esColab_(l) ? 1 : 0, pp: e.s.pp || null, ult: r === e.r[e.r.length - 1] ? 1 : 0 })); });
  return { lista: out.sort((a, b) => a.f < b.f ? 1 : -1), preguntados: Object.keys(preg).length };
}
// Panel: { id, t, op: 'publicar' | 'quitar' } pone o quita una opinión de la página; { id, op: 'pedir' } le pide permiso al cliente la próxima vez que abra el programa
function panelOpinion_(d) {
  const l = licDe_(d.id), e = encuestaDe_(l);
  if (esColab_(l)) throw new Error('Es una cuenta de colaborador: no cuenta como opinión de un cliente');
  if (d.op === 'pedir') {
    if (!e.r.length) throw new Error('Este cliente todavía no ha respondido la encuesta');
    if (e.r[e.r.length - 1].p) throw new Error('Este cliente ya dio permiso');
    e.s.ver = 2; e.s.pp = { f: hoy_() };
  } else {
    const x = e.r.find(y => y.t === d.t); if (!x) throw new Error('La opinión no existe');
    if (d.op === 'publicar') { if (!x.p || !x.b) throw new Error('El cliente no ha dado permiso de publicar su opinión'); x.w = 1; }
    else if (d.op === 'quitar') delete x.w;
    else throw new Error('Acción no válida');
  }
  mSet_('Licencias', l, { encuesta: JSON.stringify(e) });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (x) {}
  return { pp: e.s.pp || null };
}
/* ---- Cerrar sesiones desde el Panel (ficha › «Dónde lo usa») ----
 * Cada sesión guarda la «generación» del negocio y del usuario al entrar (código|usuario|firma||n.u). Licencias.sesiones = { n, u: { idUsuario: n } }.
 * Cerrar = subir la generación: todas las sesiones anteriores dejan de valer y tienen que volver a entrar con su PIN. Sin nada guardado = «0.0». */
/* ---- Equipos a la vez (2026-12-10) ----
 * Cada negocio puede tener abiertos a la vez hasta maxEquipos equipos (teléfonos o computadoras, sumando todos sus usuarios;
 * sin decidir = 2; lo cambia Vic en el Panel). Licencias.sesiones guarda, además de n/u: e = { equipo: { t, u } } (abiertos, con
 * la última vez que abrieron el programa) y x = { equipo: cuándo se cerró solo }. Al abrir el programa en un equipo nuevo, si
 * pasa del límite se cierra el que abrió el programa hace más tiempo: sus sesiones creadas antes de ese momento dejan de valer
 * (auth_ › equipoVigente_) y al volver a entrar con su PIN se cierra otro. El modo soporte de Vic no cuenta. */
function maxEquiposDe_(l) { const v = l ? l.maxEquipos : ''; return v === '' || v === null || v === undefined || !isFinite(Number(v)) || Number(v) < 1 ? 2 : Math.floor(Number(v)); }
function equipoVigente_(lic, dev, creado) {
  dev = String(dev || '').replace(/[^a-z0-9]/gi, '').slice(0, 16); if (!dev) return;
  const j = parseJ_(lic && lic.sesiones, {}) || {}, x = j.x && typeof j.x === 'object' ? j.x : {};
  if (Number(x[dev]) > (parseInt(creado || '0', 36) || 0)) throw new Error('SESION_EQUIPO|' + maxEquiposDe_(lic));
}
// Anota que este equipo abrió el programa y cierra los que pasen del límite. Devuelve el JSON nuevo de sesiones (o null sin equipo)
function equiposSes_(l, u, dev) {
  dev = String(dev || '').replace(/[^a-z0-9]/gi, '').slice(0, 16); if (!dev) return null;
  const j = parseJ_(l && l.sesiones, {}) || {}, ahora = Date.now(), lim = ahora - 30 * 864e5;
  const e = j.e && typeof j.e === 'object' ? j.e : {}, x = j.x && typeof j.x === 'object' ? j.x : {};
  Object.keys(e).forEach(k => { if (!(Number(e[k] && e[k].t) > lim)) delete e[k]; });
  Object.keys(x).forEach(k => { if (!(Number(x[k]) > lim)) delete x[k]; });
  e[dev] = { t: ahora, u: u.id }; delete x[dev];
  const viejos = Object.keys(e).filter(k => k !== dev).sort((a, b) => e[a].t - e[b].t), max = maxEquiposDe_(l);
  while (Object.keys(e).length > max && viejos.length) { const k = viejos.shift(); delete e[k]; x[k] = ahora; }
  j.e = e; j.x = x;
  return JSON.stringify(j);
}
// Al salir con «Salir» el equipo deja de contar
function equipoSale_(dev) {
  dev = String(dev || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
  if (!MULTI_NEGOCIO || !NEG || !dev || SOLO_VER) return;
  const j = parseJ_(NEG.lic.sesiones, {}) || {};
  if (!j.e || !j.e[dev]) return;
  delete j.e[dev]; mSet_('Licencias', NEG.lic, { sesiones: JSON.stringify(j) });
  try { CacheService.getScriptCache().remove('L_' + NEG.id); } catch (e) {}
}
function panelMaxEquipos_(d) {
  const n = Number(d.n); if (d.n === '' || d.n === null || !Number.isInteger(n) || n < 1 || n > 20) throw new Error('Escribe un número de 1 a 20');
  const l = licDe_(d.id); mSet_('Licencias', l, { maxEquipos: n });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
  return { id: l.id, maxEquipos: n };
}
// Fotos por producto (2026-12-22): de 1 a 6, lo decide Vic en el Panel. Los negocios nuevos empiezan con 1; los que ya existían, con 2.
function maxFotosDe_(l) { const v = Number(l ? l.maxFotos : ''); return v >= 1 ? Math.min(6, Math.floor(v)) : 1; }
function panelMaxFotos_(d) {
  const n = Number(d.n); if (d.n === '' || d.n === null || !Number.isInteger(n) || n < 1 || n > 6) throw new Error('Escribe un número de 1 a 6');
  const l = licDe_(d.id); mSet_('Licencias', l, { maxFotos: n });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
  return { id: l.id, maxFotos: n };
}
// Todas las fotos de un producto en orden: principal, segunda y las demás (fotosMas, separadas por «|»)
function fotosProd_(p) { return p ? [p.foto, p.foto2].concat(String(p.fotosMas || '').split('|')).filter(Boolean) : []; }
function genSes_(l, uid) { const j = parseJ_(l && l.sesiones, {}) || {}; return (Number(j.n) || 0) + '.' + (Number((j.u || {})[uid]) || 0); }
function panelCerrarSesiones_(d) {
  const l = licDe_(d.id), j = parseJ_(l.sesiones, {}) || {}, uid = String(d.uid || '');
  if (uid) { j.u = j.u || {}; j.u[uid] = (Number(j.u[uid]) || 0) + 1; } else j.n = (Number(j.n) || 0) + 1;
  // Los equipos de esas sesiones dejan de contar para el límite de equipos a la vez
  if (j.e && typeof j.e === 'object') Object.keys(j.e).forEach(k => { if (!uid || (j.e[k] && j.e[k].u === uid)) delete j.e[k]; });
  mSet_('Licencias', l, { sesiones: JSON.stringify(j) });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
  const quien = uid ? txt_(d.nombre || 'un usuario', 60) : '';
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: uid ? 'Vic cerró la sesión de ' + quien : 'Vic cerró la sesión en todos sus equipos' });
  return true;
}
/* ---- Funciones en prueba (Panel › Marketing › «Funciones en prueba») ----
 * Lo nuevo sale apagado: la app solo lo muestra si la clave está en Licencias.beta del negocio o en la propiedad BETA_TODOS
 * (publicada para todos). La lista de funciones (nombre, ícono) vive en la app (BETA de index.html). */
const betaLista_ = v => String(v || '').split(',').map(x => x.trim()).filter(x => /^[a-z0-9_]{2,30}$/.test(x)).filter((x, i, a) => a.indexOf(x) === i);
function betaDe_(l) { return betaLista_(String(l && l.beta || '') + ',' + (PropertiesService.getScriptProperties().getProperty('BETA_TODOS') || '')); }
// d: { clave, ids: [negocios donde queda encendida] } · { clave, todos: true|false } · { clave, id, on }
// Cuántas sucursales puede tener un negocio (lo decide Molina desde el Panel; sin decidir = 1)
function maxSucDe_(l) { const v = l ? l.maxSuc : ''; return v === '' || v === null || v === undefined || !isFinite(Number(v)) ? 1 : Math.max(0, Math.floor(Number(v))); }
function panelMaxSuc_(d) {
  const n = Number(d.n); if (d.n === '' || d.n === null || !Number.isInteger(n) || n < 0 || n > 50) throw new Error('Escribe un número de 0 a 50');
  const l = licDe_(d.id); mSet_('Licencias', l, { maxSuc: n });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
  return { id: l.id, maxSuc: n };
}
function panelBeta_(d) {
  let aviso = '';
  const k = String(d.clave || ''); if (!/^[a-z0-9_]{2,30}$/.test(k)) throw new Error('Función no válida');
  if (d.todos !== undefined) {
    const pr = PropertiesService.getScriptProperties(), t = betaLista_(pr.getProperty('BETA_TODOS')).filter(x => x !== k);
    pr.setProperty('BETA_TODOS', (d.todos ? t.concat(k) : t).join(','));
  } else {
    const ids = d.ids ? (Array.isArray(d.ids) ? d.ids : []).map(String) : null, apagados = [];
    mRows_('Licencias').filter(l => ids ? true : l.id === d.id).forEach(l => {
      const a = betaLista_(l.beta), on = ids ? ids.indexOf(l.id) >= 0 : !!d.on, tiene = a.indexOf(k) >= 0;
      if (on === tiene) return;
      if (k === 'sucursales' && !on) apagados.push(l);
      mSet_('Licencias', l, { beta: (on ? a.concat(k) : a.filter(x => x !== k)).join(',') });
      try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
    });
    // Sucursales: si alguno tenía existencia en sus sucursales, se avisa (se conserva y vuelve a verse al encender de nuevo)
    const conExist = apagados.filter(l => { try { setNegocio_(l); return rows_('ExistSuc').some(x => Math.abs(Number(x.stock) || 0) > 0.0005); } catch (e) { return false; } finally { NEG = null; delete MEMO._ss; Object.keys(MEMO).forEach(m => { delete MEMO[m]; }); } });
    if (conExist.length) aviso = 'Hay existencia en sucursales (' + conExist.map(l => l.negocio).join(', ') + '): se conserva y vuelve a verse al encender de nuevo';
  }
  if (aviso) return { aviso: aviso, todos: betaLista_(PropertiesService.getScriptProperties().getProperty('BETA_TODOS')), negocios: mRows_('Licencias').filter(l => betaLista_(l.beta).indexOf(k) >= 0).map(l => l.id) };
  return { todos: betaLista_(PropertiesService.getScriptProperties().getProperty('BETA_TODOS')), negocios: mRows_('Licencias').filter(l => betaLista_(l.beta).indexOf(k) >= 0).map(l => l.id) };
}
/* ---- Panel › Revisar Tiendas Catrachas: lo que Vic marca para el directorio (no cambia la tienda del negocio) ----
 * Licencias.catrachas = { o: 1 (oculta), d: 1 (destacada), x: [ids de productos ocultos], s: 1 (sin el enlace a Tiendas Catrachas
 * al pie de su tienda) }. Lo lee directorio_tiendas2 (Supabase); «s» lo lee tiendaInfo_. */
function panelTCMarcar_(d) {
  const l = licDe_(d.id), m = parseJ_(l.catrachas, {}) || {};
  if (d.d !== undefined) { if (d.d) m.d = 1; else delete m.d; }
  if (d.o !== undefined) { if (d.o) m.o = 1; else delete m.o; }
  if (d.s !== undefined) { if (d.s) m.s = 1; else delete m.s; }
  if (d.x) { const id = String(d.x).slice(0, 40), x = Array.isArray(m.x) ? m.x.map(String) : []; m.x = x.indexOf(id) >= 0 ? x.filter(y => y !== id) : x.concat(id); if (!m.x.length) delete m.x; }
  mSet_('Licencias', l, { catrachas: Object.keys(m).length ? JSON.stringify(m) : '' });
  return { destacada: m.d === 1, oculta: m.o === 1, ocultos: m.x || [], sinEnlace: m.s === 1 };
}
// Vic oculta (o vuelve a mostrar) una reseña de un negocio en Tiendas Catrachas. El negocio no puede: solo responde o la reporta
function panelResenaMarcar_(d) {
  setNegocio_(licDe_(d.id));
  const x = rows_('Resenas').find(y => y.id === String(d.rid || ''));
  if (!x || x.estado === 'pedida') throw new Error('La reseña no existe');
  const g = upsert_('Resenas', { id: x.id, estado: d.o ? 'oculta' : 'visible', reporte: '' }); // ya la revisó: deja de salir como reportada
  resenasCambio_();
  return { oculta: g.estado === 'oculta' };
}
/* ---- Panel › Cartera de licencias: los pagos programados pendientes de todos los clientes y los recibidos este mes ----
 * Lo que debe cada cliente en total (precio acordado o cuotas) ya viene en porCobrar. Sin colaboradores ni eliminados. */
function carteraLic_(lics, mes) {
  const vivos = {}; lics.forEach(x => { vivos[x.id] = x; });
  return mRows_('CuotasLic').filter(c => vivos[c.negocioId] && (c.estado === 'pendiente' || (c.estado === 'pagada' && (String(c.pagadaEl || '').slice(0, 7) === mes || String(c.fecha).slice(0, 7) === mes))))
    .map(c => { const l = vivos[c.negocioId]; return { id: c.id, negocioId: c.negocioId, negocio: l.negocio, dueno: l.dueno, whatsapp: l.whatsapp, fecha: String(c.fecha).slice(0, 10), monto: Number(c.monto) || 0, concepto: c.concepto || 'Pago', estado: c.estado, pagadaEl: String(c.pagadaEl || '').slice(0, 10) }; })
    .sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
}
/* ---- Panel › ficha «Qué usa del programa»: qué funciones usó el negocio en los últimos 30 días ----
 * Solo conteos (y por qué importa lo que no usa). La vista de todos los negocios la arma el motor (servidor.js, panelFunciones). */
function funcionesDe_(v30, cfg, negId) {
  const limD = diaMenos_(30), d10 = x => String(x || '').slice(0, 10), anul = x => x === true || esSi_(x);
  const ult = l => l.map(x => String(x.fecha || x.fechaGasto || x.hasta || '')).sort().pop() || '';
  const cred = v30.filter(v => v.metodo === 'Crédito'), credCli = {}; cred.forEach(v => { if (v.clienteId) credCli[v.clienteId] = 1; });
  const ab = rows_('Abonos').filter(x => !anul(x.anulado) && d10(x.fecha) >= limD);
  const sc = saldosClientes_(), porCobrar = r2_(Object.keys(sc).reduce((a, k) => a + (Number(sc[k]) > 0 ? Number(sc[k]) : 0), 0));
  const ci = rows_('Cierres'), ci30 = ci.filter(x => d10(x.hasta || x.desde) >= limD);
  const ga = rows_('Gastos').filter(x => !anul(x.anulado) && d10(x.fechaGasto || x.creado) >= limD);
  const co = rows_('Compras').filter(x => !anul(x.anulada) && d10(x.fecha) >= limD);
  const pe = rows_('Pedidos').filter(x => d10(x.fecha) >= limD);
  let vis = 0; try { vis = mRows_('Visitas').filter(x => x.pagina === 't-' + String(negId).toLowerCase() && d10(x.fecha) >= limD).length; } catch (e) {}
  const pr = rows_('Productos').filter(p => p.activo && !/^EJ\d/.test(String(p.codigo || ''))), conFoto = pr.filter(p => p.foto).length;
  return { vender: { n: v30.length, ult: ult(v30) }, credito: { n: cred.length, clientes: Object.keys(credCli).length }, abonos: { n: ab.length, porCobrar: porCobrar },
    cierre: { n: ci30.length, nunca: !ci.length, ult: ult(ci) }, gastos: { n: ga.length }, compras: { n: co.length },
    tienda: { on: cfg.tienda === 'si', pedidos: pe.length, visitas: vis }, fotos: { con: conFoto, total: pr.length } };
}
/* ---- Dónde usa el programa cada negocio (Panel › ficha «Dónde lo usa» y filtros «Instaló») ----
 * Cada vez que alguien abre el programa, la app dice con qué lo abrió: play (app de Play Store), apk (app descargada),
 * app (instalada desde el navegador), web (navegador del celular) o pc (computadora). Se guarda en Licencias.equipos
 * una lista corta por equipo (dev): origen, sistema, quién y cuándo. Lo de más de 30 días sin abrir se quita. */
const INS_OK = ['play', 'apk', 'app', 'web', 'pc'];
function equiposLista_(l) { const x = parseJ_(l && l.equipos, []); return Array.isArray(x) ? x : []; }
function equiposVivos_(l) { const lim = diaMenos_(30); return equiposLista_(l).filter(e => e && String(e.t || '').slice(0, 10) >= lim); }
// null = no hace falta guardar (nada cambió y se anotó hace menos de 6 horas)
function equiposAct_(l, u, d) {
  const o = INS_OK.indexOf(d.ins) >= 0 ? d.ins : '', dev = String(d._dev || ''); if (!o || !dev) return null;
  const so = txt_(d.so, 24), ahora = ahora_().replace('T', ' '), l0 = equiposVivos_(l), x = l0.find(e => e.d === dev);
  if (x && x.o === o && x.u === u.id && x.so === so && msDeLocal_(String(x.t).replace(' ', 'T')) > Date.now() - 6 * 3600000) return null;
  const nuevo = { d: dev, o: o, so: so, u: u.id, n: txt_(u.nombre || u.usuario, 30), r: u.rol, t: ahora };
  return JSON.stringify([nuevo].concat(l0.filter(e => e.d !== dev)).slice(0, 10));
}
function panelFicha_(l, segs) {
  const lic = licNegocio_(l), mis = segs.filter(x => x.negocioId === l.id);
  const hecho = tipo => mis.filter(x => x.tipo === tipo).map(x => x.fecha).sort().pop() || '';
  const est = esColab_(l) ? 'colaborador' : lic.estado === 'completa' ? 'activa' : lic.estado, dia = diaPrueba_(l), sin = diasDesde_(l.ultimaConexion);
  const o = { id: l.id, negocio: l.negocio, giro: l.giro, dueno: l.dueno, whatsapp: l.whatsapp, registro: l.registro, vencePrueba: l.vencePrueba, estado: est, diasRestantes: lic.diasRestantes || 0, dia: dia,
    usuarios: Number(l.usuarios) || 1, ultimaConexion: l.ultimaConexion, sinEntrar: diasCal_(l.ultimaConexion), plus: ['sí', 'si'].indexOf(String(l.plus).toLowerCase()) >= 0, contab: ['sí', 'si'].indexOf(String(l.contab).toLowerCase()) >= 0, notas: l.notas || '', contactar: '',
    ultimaVenta: l.ultimaVenta || '', sinVender: diasCal_(l.ultimaVenta), ventas7: diasDesde_(l.ultimaVenta) >= 7 ? 0 : Number(l.ventas7) || 0, // ventas7 se anota cuando el negocio usa la app: si su última venta ya tiene 7 días o más, esta semana no vendió
    version: l.version || '', etiqueta: l.etiqueta || '', enlace: l.enlace || '', precio: Number(l.precio) || 0,
    giros: String(l.giros || '').split(',').map(x => x.trim()).filter(x => x && own_(GIROS, x)), persona: l.persona || '', cobro: cobroDe_(l), colab: esColab_(l) };
  if (o.colab) { o.plus = true; o.contab = true; }
  o.salud = saludDe_(o, l.nProductos, l.nClientes); o.respaldo = l.respaldo || '';
  o.pasos = pasosDe_(l); // primeros pasos guardados la última vez que entró (1.9.83)
  o.beta = betaLista_(l.beta); // funciones en prueba encendidas solo para este negocio
  o.maxFotos = maxFotosDe_(l); // fotos por producto
  o.mensual = mensualFicha_(l); // licencia mensual (null = pago único)
  o.maxSuc = maxSucDe_(l); // cuántas sucursales puede tener
  // Equipos a la vez: el límite y qué equipos están abiertos o se cerraron solos (códigos de equipo, como en «Dónde lo usa»)
  { const js = parseJ_(l.sesiones, {}) || {}; o.maxEquipos = maxEquiposDe_(l); o.eqAbiertos = js.e && typeof js.e === 'object' ? Object.keys(js.e) : []; o.eqCerrados = js.x && typeof js.x === 'object' ? Object.keys(js.x) : []; }
  o.ins = equiposVivos_(l).map(e => e.o).filter((v, i, a) => a.indexOf(v) === i); // con qué lo abren (Play, APK, navegador…)
  // ¿Toca contactarlo hoy?
  if (est === 'prueba' && dia >= 3 && !hecho('dia3')) o.contactar = 'dia3';
  else if (est === 'prueba' && lic.diasRestantes <= 1 && !hecho('vence')) o.contactar = 'vence';
  else if (est === 'vencida' && diasDesde_(hecho('vencida')) > 14) o.contactar = 'vencida';
  else if ((est === 'prueba' || est === 'activa') && sin >= 5 && diasDesde_(hecho('inactivo')) > 7) o.contactar = 'inactivo';
  return o;
}
/* Salud del negocio (0-100) para el Panel: entra a la app, vende, productos cargados y clientes registrados.
 * Productos y clientes se cuentan en el respaldo de cada noche; mientras no haya, la nota sale solo de entrar y vender. */
function saludDe_(o, np, nc) {
  const num = x => (x === '' || x === null || x === undefined || !isFinite(Number(x))) ? null : Number(x);
  np = num(np); nc = num(nc);
  const sin = Number(o.sinEntrar), v7 = Number(o.ventas7) || 0, sv = Number(o.sinVender);
  const entra = !o.ultimaConexion ? 0 : sin <= 1 ? 35 : sin <= 3 ? 25 : sin <= 7 ? 12 : 0;
  const vende = v7 >= 10 ? 35 : v7 >= 3 ? 25 : v7 >= 1 ? 15 : (o.ultimaVenta && sv <= 14) ? 5 : 0;
  const prod = np === null ? null : np >= 20 ? 15 : np >= 5 ? 10 : np >= 1 ? 5 : 0;
  const cli = nc === null ? null : nc >= 10 ? 15 : nc >= 3 ? 10 : nc >= 1 ? 5 : 0;
  const max = 70 + (prod === null ? 0 : 15) + (cli === null ? 0 : 15);
  return { n: Math.round((entra + vende + (prod || 0) + (cli || 0)) * 100 / max), entra: entra, vende: vende, prod: prod, cli: cli, np: np, nc: nc };
}
// Filas de Licencias a las que nadie entra: sin acceso en la hoja Accesos (registros repetidos) o ya marcadas como Duplicada
function licsDuplicadas_() {
  const conAcceso = {};
  mRows_('Accesos').forEach(a => { conAcceso[a.negocioId] = true; });
  return mRows_('Licencias').filter(l => !esEliminada_(l) && (!conAcceso[l.id] || String(l.estado).toLowerCase() === 'duplicada'));
}
function panelLimpiarDuplicados_() {
  const dup = licsDuplicadas_(), vivas = {};
  mRows_('Licencias').forEach(l => { if (dup.indexOf(l) < 0 && l.hojaId) vivas[l.hojaId] = true; });
  let n = 0;
  dup.forEach(l => {
    if (String(l.estado).toLowerCase() !== 'duplicada') { mSet_('Licencias', l, { estado: 'Duplicada', notas: ('Registro repetido · hoja a la papelera ' + hoy_() + (l.notas ? ' · ' + l.notas : '')).slice(0, 200) }); CacheService.getScriptCache().remove('L_' + l.id); n++; }
    if (l.hojaId && !vivas[l.hojaId]) { try { DriveApp.getFileById(l.hojaId).setTrashed(true); } catch (e) {} }
  });
  return { marcadas: n, total: dup.length };
}
function panelResumen_() {
  try { const cs = CacheService.getScriptCache(); if (!cs.get('VPURGA')) { cs.put('VPURGA', '1', 21600); lock_(() => borrarVisitasViejas_()); } } catch (e) {} // visitas viejas: cada 6 horas
  const segs = mRows_('Seguimiento'), dup = licsDuplicadas_(), vivas = mRows_('Licencias').filter(l => dup.indexOf(l) < 0 && !esEliminada_(l)), org = origenesLic_(vivas);
  const todasL = vivas.map(l => { const f = panelFicha_(l, segs); f.canal = (org[l.id] || {}).canal || ''; return f; });
  const colabs = todasL.filter(x => x.colab), lics = todasL.filter(x => !x.colab);
  lics.sort((a, b) => a.ultimaConexion < b.ultimaConexion ? 1 : -1);
  const mes = hoy_().slice(0, 7), todosPagos = mRows_('PagosLic'), pagos = todosPagos.filter(p => String(p.fecha).slice(0, 7) === mes);
  // Conversión: de las pruebas que ya terminaron (o se activaron antes de terminar), cuántas compraron
  // Los eliminados por inactividad (prueba vencida y más de 30 días sin entrar) siguen contando como pruebas que terminaron sin comprar
  const inactivas = mRows_('Licencias').filter(l => dup.indexOf(l) < 0 && esEliminada_(l) && /\|inactividad$/.test(String(l.eliminadoEl || '')));
  const terminadas = lics.filter(x => x.estado === 'activa' || x.estado === 'vencida' || x.estado === 'bloqueada').concat(inactivas), pagoLicDe = {}, compraron = (todosPagos.forEach(p => { if (Number(p.monto) > 0) pagoLicDe[p.negocioId] = 1; }), lics.filter(x => x.estado === 'activa' || (x.estado === 'bloqueada' && pagoLicDe[x.id]))); // quien pagó y está en pausa también compró
  const porMes = {};
  lics.concat(inactivas).forEach(x => { const m = String(x.registro).slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) return; const o = porMes[m] = porMes[m] || { mes: m, registros: 0, activos: 0 }; o.registros++; if (x.estado === 'activa') o.activos++; });
  // Activados sin pago anotado: sin ningún abono y sin pagos programados (si ya abonó o tiene plan de pagos, va a «porCobrar»)
  const abonadoDe = {}; todosPagos.forEach(p => { if (Number(p.monto) > 0) abonadoDe[p.negocioId] = r2_((abonadoDe[p.negocioId] || 0) + Number(p.monto)); });
  const licPorId = {}; vivas.forEach(l => { licPorId[l.id] = l; });
  const sinPago = [], porCobrar = [], hoyP = hoy_();
  lics.forEach(x => {
    const activo = x.estado === 'activa' || (x.plus && x.estado !== 'prueba');
    if (!activo && x.estado !== 'bloqueada') return;
    const abonado = abonadoDe[x.id] || 0, pend = parseJ_((licPorId[x.id] || {}).cobro, []), cu = Array.isArray(pend) ? pend : [];
    if (!abonado && !cu.length) { if (activo) sinPago.push({ id: x.id, negocio: x.negocio, dueno: x.dueno, que: x.estado === 'activa' ? (x.plus ? 'Licencia y Plus' : 'Licencia') : 'Plus' }); return; }
    // Con precio acordado, lo que falta es el precio menos lo abonado; sin él, la suma de los pagos programados
    // Licencia mensual: solo debe lo que ya venció (el mes que viene todavía no es deuda) y no cuenta el precio de pago único
    if (x.mensual) {
      const v = cu.filter(c => c.id !== x.mensual.q || c.f <= hoyP); if (!v.length) return;
      porCobrar.push({ id: x.id, negocio: x.negocio, abonado: 0, falta: r2_(v.reduce((a, c) => a + (Number(c.m) || 0), 0)), precio: 0, cuotas: v.length, prox: v[0].f, monto: Number(v[0].m) || 0, atrasado: v[0].f < hoyP }); return;
    }
    const precio = x.precio || 0, falta = precio > 0 ? r2_(Math.max(0, precio - abonado)) : r2_(cu.reduce((a, c) => a + (Number(c.m) || 0), 0));
    if (precio > 0 ? !(falta > 0) : !cu.length) return; // ya pagó todo
    porCobrar.push({ id: x.id, negocio: x.negocio, abonado: abonado, falta: falta, precio: precio, cuotas: cu.length, prox: cu.length ? cu[0].f : '', monto: cu.length ? Number(cu[0].m) || 0 : falta, atrasado: !!cu.length && cu[0].f < hoyP });
  });
  porCobrar.sort((a, b) => (b.atrasado - a.atrasado) || (a.prox < b.prox ? -1 : 1));
  const sop = mRows_('Soporte');
  // Soporte sin responder, dentro de la tarjeta de cada cliente
  const sopDe = {};
  sop.filter(c => Number(c.sinLeerAdm) > 0).sort((a, b) => a.ultimo < b.ultimo ? 1 : -1).forEach(c => {
    const o = sopDe[c.negocioId] || (sopDe[c.negocioId] = { sin: 0, id: c.id, texto: String(c.ultimoTexto || '').slice(0, 90), motivo: c.motivo });
    o.sin += Number(c.sinLeerAdm) || 0;
  });
  lics.forEach(x => { x.sop = sopDe[x.id] || null; });
  const n = k => lics.filter(x => x.estado === k).length;
  const gastos = mRows_('GastosPanel').filter(g => !esSi_(g.anulado) && esGastoNeg_(g)), gastosMes = r2_(gastos.filter(g => fecha10_(g.fecha).slice(0, 7) === mes).reduce((a, g) => a + (Number(g.monto) || 0), 0));
  const ingresosMes = r2_(pagos.reduce((a, p) => a + (Number(p.monto) || 0), 0));
  const rc = resumenCampanas_(), mens = lics.filter(x => x.estado === 'activa' && x.mensual);
  const orden = { dia3: 0, vence: 1, inactivo: 2, vencida: 3 };
  return { kpis: { activos: n('activa'), prueba: n('prueba'), vencidos: n('vencida'), bloqueados: n('bloqueada'), plus: lics.filter(x => x.plus).length, venceManana: lics.filter(x => x.estado === 'prueba' && x.diasRestantes <= 1).length,
      mensualN: mens.length, mensualMes: r2_(mens.reduce((a, x) => a + x.mensual.m, 0)), ingresosMes: ingresosMes, pagosMes: pagos.length, gastosMes: gastosMes, gastosMesN: gastos.filter(g => fecha10_(g.fecha).slice(0, 7) === mes).length, resultadoMes: r2_(ingresosMes - gastosMes),
      invertidoPub: rc.invertido, recuperadoPub: rc.recuperado, registrosSemana: lics.filter(x => diasDesde_(x.registro) <= 7).length,
      terminadas: terminadas.length, compraron: compraron.length, conversion: terminadas.length ? Math.round(compraron.length * 100 / terminadas.length) : 0, ingresosTotal: r2_(todosPagos.reduce((a, p) => a + (Number(p.monto) || 0), 0)), sinVender7: lics.filter(x => x.estado !== 'vencida' && x.estado !== 'bloqueada' && x.sinVender >= 7).length },
    porMes: Object.keys(porMes).sort().slice(-6).map(k => porMes[k]), sinPago: sinPago, porCobrar: porCobrar, etiquetas: ETIQUETAS_LIC, appVer: VERSION, colaboradores: colabs.length,
    visitas: visitasMini_(), errores: erroresMini_(), betaTodos: betaLista_(PropertiesService.getScriptProperties().getProperty('BETA_TODOS')), cartera: carteraLic_(lics, mes), opiniones: opinionesTodas_(lics), vendedores: vendedores_().map(v => ({ codigo: v.codigo, nombre: v.nombre })),
    // Las cuentas eliminadas quedan para siempre en el Panel: a los 30 días se borran sus datos (purgado), pero no el registro de que existió
    eliminadas: mRows_('Licencias').filter(l => esEliminada_(l) && l.eliminadoEl).map(l => { const p = String(l.eliminadoEl).split('|'); return { id: l.id, negocio: l.negocio, dueno: l.dueno, giro: l.giro, whatsapp: l.whatsapp, estado: 'eliminada', fecha: p[0], antes: p[1] || '', motivo: p[2] || '', inactivo: p[3] === 'inactividad', borraEl: addDiasIso_(p[0], 30), purgado: l.purgado === 'si', registro: l.registro, origen: l.origen || '', ultimaConexion: l.ultimaConexion, plus: false, giros: [], cobro: null }; }),
    avisosCli: segs.filter(x => x.tipo === 'cliente' && diasDesde_(x.fecha) <= 7).sort((a, b) => a.fecha < b.fecha ? 1 : -1).slice(0, 10).map(x => { const l = vivas.concat(mRows_('Licencias').filter(esEliminada_)).find(k => k.id === x.negocioId) || {}; return { id: x.negocioId, negocio: l.negocio || '', fecha: x.fecha, nota: x.nota }; }),
    contactar: lics.filter(x => x.contactar).sort((a, b) => orden[a.contactar] - orden[b.contactar]),
    negocios: lics.concat(colabs), duplicados: dup.map(l => ({ id: l.id, negocio: l.negocio, dueno: l.dueno, whatsapp: l.whatsapp, registro: l.registro, estado: l.estado, limpiada: String(l.estado).toLowerCase() === 'duplicada' })),
    comprobantes: panelComprobantes_(), datosPagoLic: PropertiesService.getScriptProperties().getProperty('DATOS_PAGO_LIC') || '', muestraClave: !!PropertiesService.getScriptProperties().getProperty('MUESTRA_CLAVE'), contratosNuevos: Number(PropertiesService.getScriptProperties().getProperty('CONTR_ENL_NUEVOS') || 0), soporteSin: sop.filter(c => Number(c.sinLeerAdm) > 0).length, erroresAbiertos: sop.filter(c => c.motivo === 'error' && c.estado !== 'resuelto').length, plantillas: plantillas_(), hoy: hoy_() };
}
/* ---- Panel: entrar a ver la app de un negocio (modo soporte, solo ver, 2 horas) ---- */
function panelVerApp_(d) {
  const l = licDe_(d.id);
  if (!l.hojaId || esEliminada_(l)) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const us = rows_('Usuarios'), adm = us.find(x => x.rol === 'admin' && x.activo && !x.sucursal) || us.find(x => x.rol === 'admin' && x.activo) || us.find(x => x.rol === 'admin');
  if (!adm) throw new Error('El negocio no tiene administrador');
  const tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('S_' + tok, l.id + '|' + adm.id + '|' + String(adm.salt).slice(0, 8) + '|ver', 7200);
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Vic entró a ver la app (modo soporte)' });
  return { token: tok, negocio: l.negocio };
}

/* ---- Panel: mensajes a los negocios (aviso al teléfono y/o banner en la app) ---- */
function destinosAnuncio_(filtro, ids) {
  const vivas = mRows_('Licencias').filter(l => l.hojaId && !esEliminada_(l) && String(l.estado).toLowerCase() !== 'duplicada');
  const f = String(filtro || 'todos');
  if (f === 'ids') { const set = (Array.isArray(ids) ? ids : []).map(String); return vivas.filter(l => set.indexOf(l.id) >= 0); }
  if (f === 'prueba') return vivas.filter(l => licNegocio_(l).estado === 'prueba');
  if (f === 'activos') return vivas.filter(l => licNegocio_(l).estado === 'completa');
  if (f.indexOf('giro:') === 0) { const g = f.slice(5); return vivas.filter(l => String(l.giros || '').split(',').concat([giroIdDeLic_(l)]).indexOf(g) >= 0); }
  return vivas;
}
// Los giros renombrados guardan su nombre anterior (ant): las licencias viejas lo siguen reconociendo
function giroIdDeLic_(l) { const n = String(l.giro || ''); return Object.keys(GIROS).find(k => GIROS[k].n === n || (GIROS[k].ant || []).indexOf(n) >= 0) || ''; }
function panelAnunciar_(d) {
  const texto = txt_(d.texto, 400), titulo = txt_(d.titulo, 60) || 'Gestión de Negocio VM';
  if (texto.length < 3) throw new Error('Escribe el mensaje');
  const push = !!d.push, banner = !!d.banner; if (!push && !banner) throw new Error('Elige cómo enviarlo: aviso al teléfono, banner o los dos');
  const ls = destinosAnuncio_(d.filtro, d.ids); if (!ls.length) throw new Error('No hay negocios con ese filtro');
  const dias = Math.max(1, Math.min(30, parseInt(d.dias, 10) || 7));
  mAppend_('Anuncios', { id: mId_('AN'), fecha: ahora_().replace('T', ' '), titulo: titulo, texto: texto, filtro: String(d.filtro || 'todos').slice(0, 40), destinos: ls.map(l => l.id).join(','),
    canales: [push ? 'push' : '', banner ? 'banner' : ''].filter(Boolean).join(','), vence: addDiasIso_(hoy_(), dias), vistos: '', creado: ahora_(), mostrados: '' });
  return panelAnuncios_();
}
function panelAnuncios_() {
  return mRows_('Anuncios').slice().reverse().slice(0, 30).map(a => { const ds = String(a.destinos || '').split(',').filter(Boolean), vs = String(a.vistos || '').split(',').filter(Boolean), ms = String(a.mostrados || '').split(',').filter(Boolean);
    const uno = String(a.filtro) === 'ids' && ds.length === 1 ? mRows_('Licencias').find(l => l.id === ds[0]) : null;
    return { id: a.id, fecha: a.fecha, titulo: a.titulo, texto: a.texto, filtro: a.filtro, canales: a.canales, vence: a.vence, enviados: ds.length, vistos: vs.length, mostrados: ms.filter(x => vs.indexOf(x) < 0).length, activo: String(a.vence) >= hoy_(), paraId: uno ? uno.id : '', para: uno ? uno.negocio : '' }; });
}
function panelAnuncioQuitar_(d) { const a = mRows_('Anuncios').find(x => x.id === d.id); if (!a) throw new Error('Ese mensaje ya no existe'); mSet_('Anuncios', a, { vence: addDiasIso_(hoy_(), -1) }); return panelAnuncios_(); }
// Banner para este negocio: el mensaje vigente más reciente que no ha marcado como visto
function anuncioPara_() {
  if (!MULTI_NEGOCIO || !NEG) return null;
  try {
    const h = hoy_(), a = mRows_('Anuncios').slice().reverse().find(x => String(x.vence) >= h && String(x.canales).indexOf('banner') >= 0 && (',' + x.destinos + ',').indexOf(',' + NEG.id + ',') >= 0 && (',' + x.vistos + ',').indexOf(',' + NEG.id + ',') < 0);
    return a ? { id: a.id, titulo: a.titulo, texto: a.texto, fecha: String(a.fecha).slice(0, 10), directo: String(a.filtro) === 'ids' } : null; // directo = mensaje solo para este negocio: puede responder
  } catch (e) { return null; }
}
function anuncioVisto_(u, d) {
  const a = mRows_('Anuncios').find(x => x.id === d.id);
  if (!a || !NEG || (',' + a.vistos + ',').indexOf(',' + NEG.id + ',') >= 0) return true;
  mSet_('Anuncios', a, { vistos: (a.vistos ? a.vistos + ',' : '') + NEG.id });
  return true;
}
// El mensaje flotante le apareció en pantalla (aunque todavía no toque «Entendido»): el Panel lo muestra como «Le apareció»
function anuncioMostrado_(u, d) {
  const a = mRows_('Anuncios').find(x => x.id === d.id);
  if (!a || !NEG || (',' + a.mostrados + ',').indexOf(',' + NEG.id + ',') >= 0) return true;
  mSet_('Anuncios', a, { mostrados: (a.mostrados ? a.mostrados + ',' : '') + NEG.id });
  return true;
}

/* ---- Cobro de la licencia con comprobante: el administrador del negocio lo manda desde la app y Vic lo aprueba en el Panel ---- */
function cobroComprobante_(u, d) {
  req_(u, ['admin']);
  if (!MULTI_NEGOCIO || !NEG) throw new Error('No disponible');
  const h = hoy_(), lim = addDiasIso_(h, 7);
  const cs = cuotasDe_(NEG.id).filter(c => c.estado === 'pendiente' && String(c.fecha).slice(0, 10) <= lim && (!Array.isArray(d.cuotas) || !d.cuotas.length || d.cuotas.indexOf(c.id) >= 0));
  if (!cs.length) throw new Error('No tienes pagos pendientes por ahora');
  const url = guardarComprobante_(d.foto, 'licencia');
  cs.forEach(c => { if (c.comprobante && c.comprobante !== url && !cs.some(x => x !== c && x.comprobante === c.comprobante)) borrarFoto_(c.comprobante); mSet_('CuotasLic', c, { comprobante: url, compFecha: ahora_().replace('T', ' '), compEstado: 'revisar' }); });
  cobroResumen_(NEG.id);
  return cobroDe_(licDe_(NEG.id));
}
// Panel: comprobantes de licencia por revisar (de todos los negocios)
function panelComprobantes_() {
  const ls = porId_(mRows_('Licencias'));
  return mRows_('CuotasLic').filter(c => c.estado === 'pendiente' && c.compEstado === 'revisar').map(c => ({ id: c.id, negocioId: c.negocioId, negocio: (ls[c.negocioId] || {}).negocio || '', fecha: String(c.fecha).slice(0, 10),
    monto: Number(c.monto) || 0, concepto: c.concepto, comprobante: c.comprobante, compFecha: c.compFecha })).sort((a, b) => a.compFecha < b.compFecha ? 1 : -1);
}

/* ---- Panel: cargar los productos de un negocio desde una hoja de Excel ----
   d.filas: [{ _fila, nombre, categoria, sub, precio, costo, existencia, codigo, op1, val1, op2, val2, op3, val3, precioEsp, minEsp,
              descripcion, lema, puntos, preciosOp, existOp, tienda }] · d.revisar = true solo revisa (no guarda nada) */
/* ===================== DEUDAS ANTERIORES (Treinta) =====================
 * Cada deuda pendiente entra como una venta a crédito con su fecha original y solo el saldo (clave SALDOINI_…).
 * No lleva detalle de productos: no mueve inventario ni caja, y ventasNetas_ la deja fuera de ventas, ganancia y cierres.
 * Se cobra y se abona como cualquier venta a crédito. Solo desde el Panel Molina. */
const PREF_SALDO_INI = 'SALDOINI';
function esSaldoIni_(v) { return !!v && String(v.clave || '').indexOf(PREF_SALDO_INI) === 0; }
function importarDeudasFilas_(d, quien) {
  const filas = Array.isArray(d.filas) ? d.filas.slice(0, 100) : [];
  if (!filas.length) throw new Error('No hay deudas para cargar');
  const adm = quien();
  const cli = {}, claves = {};
  rows_('Clientes').forEach(c => { const k = String(c.nombre).trim().toLowerCase(); if (!cli[k]) cli[k] = c; });
  rows_('Ventas').forEach(v => { if (esSaldoIni_(v)) claves[v.clave] = 1; });
  let seq = Number(config_().seqSI) || 0;
  const ventas = [], res = { cargados: 0, clientesNuevos: 0, repetidas: 0, errores: [], total: 0, deshacer: [] };
  filas.forEach((f, i) => {
    const fila = Number(f._fila) || i + 1;
    try {
      const nombre = txt_(f.cliente, 80); if (!nombre) throw new Error('falta el cliente');
      const saldo = r2_(Number(f.saldo)); if (!(saldo > 0)) throw new Error('el saldo debe ser mayor que cero');
      const fe = String(f.fecha || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(fe)) throw new Error('la fecha no se entiende');
      const base = [PREF_SALDO_INI, fe.replace(/-/g, ''), nombre.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16), Math.round(saldo * 100)].join('_');
      const clave = base + '_' + (Math.max(1, Math.floor(Number(f._k)) || 1));
      if (claves[clave]) { res.repetidas++; return; } // ya estaba cargada (se subió el mismo archivo dos veces)
      claves[clave] = 1;
      const kc = nombre.toLowerCase();
      let c = cli[kc], nuevo = false;
      if (!c) { c = upsert_('Clientes', { nombre: nombre, telefono: '', activo: true, creado: ahora_() }); cli[kc] = c; nuevo = true; res.clientesNuevos++; }
      const desc = txt_(f.descripcion, 150);
      const id = newId_('Ventas');
      ventas.push({ id: id, numero: 'SI-' + String(++seq).padStart(5, '0'), fecha: fe + 'T12:00', clienteId: c.id, clienteNombre: c.nombre, usuarioId: adm.id,
        subtotal: saldo, descuento: 0, isv: 0, total: saldo, costo: 0, metodo: 'Crédito', recibido: 0, cambio: 0, saldo: saldo, anulada: false,
        nota: txt_('Saldo anterior (Treinta)' + (desc ? ' · ' + desc : ''), 200), clave: clave, interes: 0, plazo: '', recibo: '', usado: 0, pagoRec: '' });
      res.deshacer.push({ id: id, c: nuevo ? c.id : '' });
      res.total = r2_(res.total + saldo);
    } catch (e) { res.errores.push({ fila: fila, nombre: txt_(f.cliente, 80), error: e.message }); }
  });
  appendRows_('Ventas', ventas);
  if (ventas.length) guardarConfig_({ seqSI: String(seq) });
  res.cargados = ventas.length;
  return res;
}
function panelImportarDeudas_(d) {
  const l = licDe_(d.negocio);
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const res = importarDeudasFilas_(d, () => {
    const adm = rows_('Usuarios').find(x => x.rol === 'admin' && x.activo && !x.sucursal) || rows_('Usuarios').find(x => x.rol === 'admin' && x.activo) || rows_('Usuarios').find(x => x.rol === 'admin');
    if (!adm) throw new Error('El negocio no tiene administrador');
    return adm;
  });
  const ac = d.sinProductos ? null : (d.acum || {}), hechos = ac ? res.cargados + (Number(ac.cargados) || 0) : 0, tot = r2_(Number(d.totalGeneral) || 0);
  if (hechos) try { mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Carga de deudas anteriores (Treinta) · ' + hechos + ' deuda' + (hechos === 1 ? '' : 's') + ' · L ' + tot.toFixed(2) }); } catch (e) {}
  return res;
}
// Deshacer: las deudas cargadas se borran (no tienen stock ni detalle). Si alguna ya tiene abonos, se deja y se avisa.
function panelDeudasDeshacer_(d) {
  const l = licDe_(d.negocio);
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const lista = Array.isArray(d.lista) ? d.lista.slice(0, 1500) : [];
  if (!lista.length) throw new Error('No hay nada que deshacer');
  const ab = rows_('Abonos').filter(a => !a.anulado), res = { borradas: 0, conAbonos: 0, clientesBorrados: 0 };
  const conAb = new Set(); ab.forEach(a => parseJ_(a.aplicado, []).forEach(x => conAb.add(x.id)));
  const vm = porId_(rows_('Ventas')), propias = new Set();
  lista.forEach(x => {
    const v = x && x.id ? vm[x.id] : null; if (!v || !esSaldoIni_(v)) return;
    if (conAb.has(v.id)) { res.conAbonos++; propias.add(v.clienteId); return; }
    deleteRow_('Ventas', v.id); res.borradas++;
  });
  const quedan = rows_('Ventas');
  lista.forEach(x => {
    if (!x || !x.c || propias.has(x.c)) return;
    if (quedan.some(v => v.clienteId === x.c && !esSaldoIni_(v)) || ab.some(a => a.clienteId === x.c)) return;
    if (quedan.some(v => v.clienteId === x.c && esSaldoIni_(v) && conAb.has(v.id))) return;
    try { deleteRow_('Clientes', x.c); res.clientesBorrados++; } catch (e) {}
  });
  return res;
}

/* Deudas por pagar anteriores (los «Gasto» de Treinta): cada una entra como una compra al crédito del proveedor, con fecha original y saldo.
 * Sin detalle de productos: no mueve inventario ni caja. Se reconoce por el número SI-… y el reporte de compras la deja fuera. */
function esSaldoIniC_(c) { return !!c && String(c.numero || '').indexOf('SI-') === 0; }
function importarPagarFilas_(d, quien) {
  const filas = Array.isArray(d.filas) ? d.filas.slice(0, 100) : [];
  if (!filas.length) throw new Error('No hay deudas por pagar para cargar');
  const adm = quien();
  const prv = {}, ya = {};
  rows_('Proveedores').forEach(x => { const k = String(x.nombre).trim().toLowerCase(); if (!prv[k]) prv[k] = x; });
  const cen = n => Math.round(Number(n) * 100);
  rows_('Compras').forEach(c => { if (esSaldoIniC_(c)) { const k = c.fecha.slice(0, 10) + '|' + c.proveedorId + '|' + cen(c.total); ya[k] = (ya[k] || 0) + 1; } });
  let seq = Number(config_().seqSIC) || 0;
  const compras = [], res = { cargados: 0, proveedoresNuevos: 0, repetidas: 0, errores: [], total: 0, deshacer: [] };
  filas.forEach((f, i) => {
    const fila = Number(f._fila) || i + 1;
    try {
      const nombre = txt_(f.proveedor, 80); if (!nombre) throw new Error('falta el proveedor');
      const saldo = r2_(Number(f.saldo)); if (!(saldo > 0)) throw new Error('el saldo debe ser mayor que cero');
      const fe = String(f.fecha || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(fe)) throw new Error('la fecha no se entiende');
      const kc = nombre.toLowerCase();
      let p = prv[kc], nuevo = false;
      if (!p) { p = upsert_('Proveedores', { nombre: nombre, telefono: '', contacto: '', rtn: '', direccion: '', notas: '', activo: true, creado: ahora_() }); prv[kc] = p; nuevo = true; res.proveedoresNuevos++; }
      const k = fe + '|' + p.id + '|' + cen(saldo), n = Math.max(1, Math.floor(Number(f._k)) || 1);
      if ((ya[k] || 0) >= n) { res.repetidas++; if (nuevo) { res.proveedoresNuevos--; } return; } // ya estaba cargada
      const desc = txt_(f.descripcion, 150), id = newId_('Compras');
      compras.push({ id: id, numero: 'SI-C' + String(++seq).padStart(4, '0'), fecha: fe + 'T12:00', proveedorId: p.id, factura: '', total: saldo, saldo: saldo, metodo: 'Crédito',
        usuarioId: adm.id, anulada: false, nota: txt_('Saldo anterior (Treinta)' + (desc ? ' · ' + desc : ''), 200), anulacion: '', proyectoId: '' });
      res.deshacer.push({ id: id, p: nuevo ? p.id : '' });
      res.total = r2_(res.total + saldo);
    } catch (e) { res.errores.push({ fila: fila, nombre: txt_(f.proveedor, 80), error: e.message }); }
  });
  appendRows_('Compras', compras);
  if (compras.length) guardarConfig_({ seqSIC: String(seq) });
  res.cargados = compras.length;
  return res;
}
function panelImportarPagar_(d) {
  const l = licDe_(d.negocio);
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const res = importarPagarFilas_(d, () => {
    const adm = rows_('Usuarios').find(x => x.rol === 'admin' && x.activo && !x.sucursal) || rows_('Usuarios').find(x => x.rol === 'admin' && x.activo) || rows_('Usuarios').find(x => x.rol === 'admin');
    if (!adm) throw new Error('El negocio no tiene administrador');
    return adm;
  });
  const ac = d.sinProductos ? null : (d.acum || {}), hechos = ac ? res.cargados + (Number(ac.cargados) || 0) : 0, tot = r2_(Number(d.totalGeneral) || 0);
  if (hechos) try { mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Carga de deudas por pagar anteriores (Treinta) · ' + hechos + ' deuda' + (hechos === 1 ? '' : 's') + ' · L ' + tot.toFixed(2) }); } catch (e) {}
  return res;
}
function panelPagarDeshacer_(d) {
  const l = licDe_(d.negocio);
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const lista = Array.isArray(d.lista) ? d.lista.slice(0, 500) : [];
  if (!lista.length) throw new Error('No hay nada que deshacer');
  const pg = rows_('Pagos').filter(a => !a.anulado), res = { borradas: 0, conPagos: 0, proveedoresBorrados: 0 };
  const conPg = new Set(); pg.forEach(a => parseJ_(a.aplicado, []).forEach(x => conPg.add(x.id)));
  const cm = porId_(rows_('Compras')), quedan = new Set();
  lista.forEach(x => {
    const c = x && x.id ? cm[x.id] : null; if (!c || !esSaldoIniC_(c)) return;
    if (conPg.has(c.id)) { res.conPagos++; quedan.add(c.proveedorId); return; }
    deleteRow_('Compras', c.id); res.borradas++;
  });
  const restan = rows_('Compras');
  lista.forEach(x => {
    if (!x || !x.p || quedan.has(x.p)) return;
    if (restan.some(c => c.proveedorId === x.p) || pg.some(a => a.proveedorId === x.p)) return;
    try { deleteRow_('Proveedores', x.p); res.proveedoresBorrados++; } catch (e) {}
  });
  return res;
}

/* ---- Un producto a la vez (Panel Molina y panel del vendedor) ----
 * Crea UN producto nuevo en el negocio del cliente con el mismo guardar_ que usa la app (código automático por giro,
 * categoría, existencia inicial). La foto se guarda en la carpeta de fotos de ese negocio. Si ya existe un producto activo
 * con el mismo nombre no lo toca: para cambiar productos que ya tiene está la carga desde Excel. */
function prodAdmin_() {
  return rows_('Usuarios').find(x => x.rol === 'admin' && x.activo && !x.sucursal) || rows_('Usuarios').find(x => x.rol === 'admin' && x.activo) || rows_('Usuarios').find(x => x.rol === 'admin');
}
function prodCats_(l) {
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const ps = rows_('Productos').filter(p => p.activo !== false), c = {};
  ps.forEach(p => { const k = String(p.categoria || '').trim(); if (k) c[k] = (c[k] || 0) + 1; });
  NEG = null; delete MEMO._ss;
  return { categorias: Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)), total: ps.length };
}
function productoUno_(l, d) {
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  const nombre = txt_(d.nombre, 80), categoria = txt_(d.categoria, 40), vacio = x => x === undefined || x === null || String(x).trim() === '';
  if (!nombre) throw new Error('Escribe el nombre del producto');
  if (!categoria) throw new Error('Elige o escribe la categoría');
  if (vacio(d.precio)) throw new Error('Escribe el precio de venta');
  const precio = numImp_(d.precio, true); if (!(precio > 0)) throw new Error('El precio debe ser mayor que cero');
  const costo = vacio(d.costo) ? null : numImp_(d.costo); if (costo !== null && !(costo >= 0)) throw new Error('El costo no se entiende');
  const exist = vacio(d.existencia) ? null : numImp_(d.existencia); if (exist !== null && !(exist >= 0)) throw new Error('La existencia no se entiende');
  setNegocio_(l);
  try {
    const clave = nombre.toLowerCase();
    if (prodsGiro_().some(p => p.activo !== false && String(p.nombre).trim().toLowerCase() === clave)) throw new Error('Ya tiene un producto llamado «' + nombre + '». Para cambiarlo usa la carga desde Excel.');
    const adm = prodAdmin_(); if (!adm) throw new Error('El negocio no tiene administrador');
    const reg = { nombre: nombre, categoria: categoria, precio: r2_(precio), tienda: d.tienda !== false };
    if (costo !== null) reg.costo = r4_(costo);
    if (exist !== null) reg.stock = exist;
    if (!vacio(d.descripcion)) reg.descripcion = txt_(d.descripcion, 300);
    if (d.foto) {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(d.foto));
      if (!m) throw new Error('La foto no es válida');
      if (m[2].length > 900000) throw new Error('La foto es muy pesada');
      const f = carpetaFotos_().createFile(conMini_(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'producto-' + Date.now() + '.jpg'), d.mini));
      try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
      reg.foto = f.getId();
    }
    const g = guardar_(adm, { entidad: 'Productos', registro: reg });
    return { id: g.id, codigo: g.codigo || '', nombre: g.nombre || nombre, foto: !!reg.foto };
  } finally { NEG = null; delete MEMO._ss; }
}
function panelProdCats_(d) { return prodCats_(licDe_(d.negocio)); }
function panelProductoUno_(d) {
  const l = licDe_(d.negocio), r = productoUno_(l, d);
  try { mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Producto agregado desde el Panel: ' + r.nombre }); } catch (e) {}
  return r;
}
function panelImportar_(d) {
  const l = licDe_(d.negocio);
  if (esEliminada_(l) || !l.hojaId) throw new Error('Ese negocio no está activo');
  setNegocio_(l);
  const res = importarFilas_(d, () => {
    const adm = rows_('Usuarios').find(x => x.rol === 'admin' && x.activo && !x.sucursal) || rows_('Usuarios').find(x => x.rol === 'admin' && x.activo) || rows_('Usuarios').find(x => x.rol === 'admin');
    if (!adm) throw new Error('El negocio no tiene administrador');
    return adm;
  });
  // Carga por partes: el historial se anota una sola vez, en la última parte, con el total (acum = lo de las partes anteriores)
  const ac = d.sinProductos ? null : (d.acum || {}), hechos = ac ? (res.cargados || 0) + (Number(ac.cargados) || 0) : 0;
  const nuevosT = res.nuevos + (ac ? Number(ac.nuevos) || 0 : 0), actT = res.actualizados + (ac ? Number(ac.actualizados) || 0 : 0);
  if (hechos) try { mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Carga desde Excel · ' + hechos + ' producto' + (hechos === 1 ? '' : 's') + ' (' + nuevosT + ' nuevos, ' + actT + ' actualizados)' + (res.errores.length ? ' · ' + res.errores.length + ' con error' : '') }); } catch (e) {}
  delete res.deshacer; delete res.productos; // desde el Panel se deshace con el respaldo
  return res;
}
// El dueño carga sus productos desde Excel (Productos › Cargar desde Excel): su plantilla, su lista o el Excel de Treinta
function importarProductos_(u, d) {
  req_(u, ['admin']);
  const res = importarFilas_(d, () => u);
  const ac = d.sinProductos ? null : (d.acum || {}), n = ac ? (res.cargados || 0) + (Number(ac.cargados) || 0) : 0; // por partes: se anota una vez, al final, con el total
  if (n && MULTI_NEGOCIO && NEG) try { mAppend_('Seguimiento', { id: mId_('S'), negocioId: NEG.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'El negocio cargó ' + n + ' producto' + (n === 1 ? '' : 's') + ' desde Excel (' + (res.nuevos + (Number(ac.nuevos) || 0)) + ' nuevos, ' + (res.actualizados + (Number(ac.actualizados) || 0)) + ' actualizados)' }); } catch (e) {}
  return res;
}
// Campos de un producto que la carga puede cambiar: se guardan antes para poder deshacerla
const CAMPOS_IMP = ['nombre', 'categoria', 'precio', 'costo', 'codigo', 'opciones', 'sub', 'lema', 'descripcion', 'parte', 'alterno', 'marcaRep', 'compat', 'puntos', 'precioEsp', 'minEsp', 'variantes', 'tienda', 'activo'];
// Deshacer una carga del dueño: lo nuevo se borra (o se desactiva si ya tuvo movimientos) y lo actualizado vuelve a como estaba
function importarDeshacer_(u, d) {
  req_(u, ['admin']);
  const lista = Array.isArray(d.lista) ? d.lista.slice(0, 1000) : [];
  if (!lista.length) throw new Error('No hay nada que deshacer');
  const pm = porId_(rows_('Productos')), res = { borrados: 0, desactivados: 0, restaurados: 0, errores: 0 };
  lista.forEach(x => {
    const p = x && x.id ? pm[x.id] : null; if (!p) return;
    try {
      if (x.nuevo) {
        const usado = rows_('VentaDetalle').some(y => y.productoId === p.id) || rows_('CompraDetalle').some(y => y.productoId === p.id)
          || rows_('ProyectoGastos').some(y => y.productoId === p.id) || rows_('ProyectoProductos').some(y => y.productoId === p.id)
          || rows_('Pedidos').some(y => ['nuevo', 'confirmado', 'listo'].indexOf(y.estado) >= 0 && String(y.items).indexOf(p.id) >= 0);
        if (usado) { upsert_('Productos', { id: p.id, activo: false }); res.desactivados++; return; }
        rows_('Inventario').filter(y => y.productoId === p.id).forEach(y => deleteRow_('Inventario', y.id));
        fotosProd_(p).forEach(f => borrarFoto_(f));
        deleteRow_('Productos', p.id); res.borrados++; return;
      }
      const reg = { id: p.id }; CAMPOS_IMP.forEach(k => { if (x.antes && x.antes[k] !== undefined) reg[k] = x.antes[k]; });
      const g = guardar_(u, { entidad: 'Productos', registro: reg });
      const st = x.antes ? Number(x.antes.stock) : NaN;
      if (isFinite(st) && !varsDe_(g) && g.tipo === 'producto' && Math.abs(Number(g.stock) - st) > 0.0005) ajusteStock_(u, { id: g.id, modo: 'conteo', cantidad: st, motivo: 'Deshacer carga desde Excel' });
      res.restaurados++;
    } catch (e) { res.errores++; }
  });
  res.productos = rows_('Productos');
  return res;
}
function importarFilas_(d, quien) {
  const filas = Array.isArray(d.filas) ? d.filas.slice(0, 1000) : [];
  if (!filas.length) throw new Error('La hoja no tiene productos');
  const prods = prodsGiro_(), porCod = {}, porNom = {};
  prods.forEach(p => { if (p.codigo) porCod[String(p.codigo).toLowerCase()] = p; porNom[String(p.nombre).trim().toLowerCase()] = p; });
  const n_ = numImp_, catDef = txt_(d.catDefecto, 40);
  const vacio = x => x === undefined || x === null || String(x).trim() === '';
  const res = { nuevos: 0, actualizados: 0, errores: [], lista: [] }, plan = [], vistos = {};
  filas.forEach((f, i) => {
    const fila = Number(f._fila) || i + 2, nombre = txt_(f.nombre, 80);
    try {
      if (!nombre) throw new Error('falta el nombre');
      const clave = nombre.toLowerCase(); if (vistos[clave]) throw new Error('está repetido (fila ' + vistos[clave] + ')'); vistos[clave] = fila;
      const categoria = txt_(f.categoria, 40) || catDef; if (!categoria) throw new Error('falta la categoría');
      if (vacio(f.precio)) throw new Error('falta el precio');
      const precio = n_(f.precio, true); if (isNaN(precio)) throw new Error('el precio «' + String(f.precio).slice(0, 20) + '» no se entiende'); if (!(precio > 0)) throw new Error('el precio debe ser mayor que cero');
      const costo = vacio(f.costo) ? null : n_(f.costo); if (costo !== null && !(costo >= 0)) throw new Error('el costo «' + String(f.costo).slice(0, 20) + '» no se entiende');
      const exist = vacio(f.existencia) ? null : n_(f.existencia); if (exist !== null && !(exist >= 0)) throw new Error('la existencia «' + String(f.existencia).slice(0, 20) + '» no se entiende');
      const codigo = txt_(f.codigo, 40);
      const opciones = opciones_([[f.op1, f.val1], [f.op2, f.val2], [f.op3, f.val3]].filter(x => !vacio(x[0]) && !vacio(x[1])).map(x => txt_(x[0], 30) + ': ' + String(x[1])).join('|'));
      const ex = (codigo && porCod[codigo.toLowerCase()]) || porNom[clave] || null;
      const reg = { nombre: nombre, categoria: categoria, precio: r2_(precio), tienda: !/^no$/i.test(String(f.tienda || '').trim()) };
      if (!txt_(f.categoria, 40)) reg._catDef = 1;
      if (ex && vacio(f.tienda)) delete reg.tienda; // columna vacía en un producto que ya existe: se respeta si el dueño lo tenía oculto de la tienda
      if (ex) reg.id = ex.id;
      if (ex && ex.activo === false) reg.activo = true; // si lo vuelve a cargar es porque lo quiere vender otra vez
      if (codigo) reg.codigo = codigo;
      if (costo !== null) reg.costo = r4_(costo);
      if (opciones) reg.opciones = opciones;
      ['sub', 'lema', 'descripcion'].forEach(k => { if (!vacio(f[k])) reg[k] = txt_(f[k], k === 'descripcion' ? 300 : 90); });
      // Repuestos: nº de parte, código alterno, marca, «Es para» (carro / moto / ambos) y «Le queda a» (Toyota Corolla 2009-2013; …)
      ['parte', 'alterno', 'marcaRep'].forEach(k => { if (!vacio(f[k])) reg[k] = txt_(f[k], 40); });
      if (!vacio(f.espara) || !vacio(f.lequeda)) {
        const ep = String(f.espara || ''), tipoV = /amb/i.test(ep) ? 'ambos' : /moto/i.test(ep) ? 'moto' : /carro|auto|veh/i.test(ep) ? 'carro' : 'ambos';
        reg.compat = compat_({ t: tipoV, v: vacio(f.lequeda) ? [] : compatTexto_(f.lequeda) });
      }
      if (!vacio(f.puntos)) reg.puntos = String(f.puntos).split(/\||\n/).map(x => txt_(x, 80)).filter(Boolean).slice(0, 6).join('|');
      if (!vacio(f.precioEsp)) { reg.precioEsp = r2_(n_(f.precioEsp, true) || 0); reg.minEsp = Math.floor(n_(f.minEsp) || 0); if (reg.precioEsp > 0 && reg.minEsp < 2) throw new Error('falta desde cuántas piezas vale el precio especial'); if (reg.precioEsp >= reg.precio) throw new Error('el precio especial debe ser menor que el normal'); }
      // Precio y existencia por opción: «50 ml = 450; 100 ml = 650» · con dos opciones «M / Negro = 3»
      const base = { nombre: nombre, opciones: opciones || (ex ? ex.opciones : '') }, por = {};
      [['preciosOp', 'p'], ['existOp', 's']].forEach(([col, campo]) => {
        if (vacio(f[col])) return;
        if (!opsDe_(base).length) throw new Error('para poner ' + (campo === 'p' ? 'precios' : 'existencias') + ' por opción, primero escribe las opciones');
        String(f[col]).split(/;|\n/).map(x => x.trim()).filter(Boolean).forEach(par => {
          const j = par.lastIndexOf('='); if (j < 0) throw new Error('«' + par + '» debe ser como «Nude 1 = 10»');
          const k = varKey_(base, par.slice(0, j).replace(/\//g, ',')), v = n_(par.slice(j + 1));
          if (!k) throw new Error('la opción «' + par.slice(0, j).trim() + '» no está en las opciones del producto');
          if (!(v >= 0)) throw new Error('el número de «' + par + '» no es válido');
          (por[k] = por[k] || {})[campo] = v;
        });
      });
      if (Object.keys(por).length) { const V = {}; combosDe_(base).forEach(k => { V[k] = { p: por[k] && por[k].p || 0, s: por[k] && por[k].s !== undefined ? por[k].s : 0 }; }); reg.variantes = V; }
      plan.push({ fila: fila, ex: ex, reg: reg, exist: reg.variantes ? null : exist });
    } catch (e) { res.errores.push({ fila: fila, nombre: nombre, error: e.message }); }
  });
  res.nuevos = plan.filter(x => !x.ex).length; res.actualizados = plan.length - res.nuevos;
  res.lista = plan.slice(0, 400).map(x => { const r = x.reg, V = r.variantes, ops = opsDe_(r.opciones ? r : (x.ex || {}));
    let ex = x.exist; if (V) ex = Object.keys(V).reduce((a, k) => a + Number(V[k].s || 0), 0);
    return { fila: x.fila, nombre: r.nombre, categoria: r.categoria, catDef: !!r._catDef, precio: r.precio, existencia: ex, nuevo: !x.ex,
      det: [ops.map(o => o.v.length + ' ' + o.n.toLowerCase()).join(' · '), r.compat && JSON.parse(r.compat).v.length ? (n => n + (n === 1 ? ' vehículo' : ' vehículos'))(JSON.parse(r.compat).v.length) : '', r.parte ? 'nº ' + r.parte : '', r.precioEsp ? 'esp. ' + r.precioEsp + ' desde ' + r.minEsp : '', V && Object.keys(V).some(k => V[k].p > 0) ? 'precio por opción' : ''].filter(Boolean).join(' · ') }; });
  if (d.revisar) return res;
  const adm = quien();
  let hechos = 0; res.deshacer = [];
  plan.forEach(x => {
    try {
      const reg = Object.assign({}, x.reg); if (reg.variantes) reg.variantes = JSON.stringify(reg.variantes); delete reg._catDef;
      if (!x.ex && x.exist !== null) reg.stock = x.exist;
      const antes = x.ex ? CAMPOS_IMP.concat(['stock']).reduce((o, k) => { o[k] = x.ex[k] === undefined ? '' : x.ex[k]; return o; }, {}) : null;
      const g = guardar_(adm, { entidad: 'Productos', registro: reg });
      if (x.ex && x.exist !== null && !varsDe_(g) && g.tipo === 'producto' && Math.abs(Number(g.stock) - x.exist) > 0.0005) ajusteStock_(adm, { id: g.id, modo: 'conteo', cantidad: x.exist, motivo: 'Carga desde Excel' });
      res.deshacer.push(antes ? { id: g.id, antes: antes } : { id: g.id, nuevo: 1 });
      hechos++;
    } catch (e) { res.errores.push({ fila: x.fila, nombre: x.reg.nombre, error: e.message }); }
  });
  res.cargados = hechos;
  if (!d.sinProductos) res.productos = rows_('Productos'); // en una carga por partes solo la última parte trae la lista
  return res;
}
/* Números que vienen del Excel del cliente: «L 1,200.50», «1.200,50», «1,200», «12,5». Si un texto no se entiende devuelve NaN.
   En precios (estricto), «1.200» con un solo punto y tres cifras puede ser mil doscientos o uno punto dos: se rechaza para no guardar un precio equivocado.
   En costos y existencias el punto es decimal (12.125), como se escribe en Honduras. */
function numImp_(x, estricto) {
  if (typeof x === 'number') return isFinite(x) ? x : NaN;
  let s = String(x === undefined || x === null ? '' : x).trim().replace(/[^\d.,\-]/g, '');
  if (!/\d/.test(s)) return NaN;
  const neg = s.charAt(0) === '-'; s = s.replace(/-/g, '');
  const uP = s.lastIndexOf('.'), uC = s.lastIndexOf(',');
  if (uP >= 0 && uC >= 0) { const dec = uP > uC ? '.' : ','; s = s.split(dec === '.' ? ',' : '.').join(''); if (dec === ',') s = s.replace(',', '.'); }
  else if (uC >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.split(',').join('') : s.split(',').length === 2 ? s.replace(',', '.') : 'x';
  else if (uP >= 0 && s.split('.').length > 2) s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.split('.').join('') : 'x';
  else if (estricto && /^[1-9]\d{0,2}\.\d{3}$/.test(s)) throw new Error('«' + String(x).trim().slice(0, 20) + '» puede ser mil o uno con decimales: escríbelo sin punto (1200) o con dos decimales (1.20)');
  const v = Number(s); return isFinite(v) ? (neg ? -v : v) : NaN;
}
function licDe_(id) { const l = mRows_('Licencias').find(x => x.id === id); if (!l) throw new Error('Ese negocio no existe'); return l; }
function panelNegocio_(d) {
  const l = licDe_(d.id), f = panelFicha_(l, mRows_('Seguimiento'));
  if (esEliminada_(l) && l.eliminadoEl) { const p = String(l.eliminadoEl).split('|'); f.estado = 'eliminada'; f.eliminada = { fecha: p[0], antes: p[1] || '', motivo: p[2] || '', inactivo: p[3] === 'inactividad', borraEl: addDiasIso_(p[0], 30), purgado: l.purgado === 'si' }; }
  const camps = campanas_(), og = origenesLic_([l])[l.id] || {}, c = campanaDe_(l, camps, og.canal);
  f.origen = og;
  f.llego = c ? { id: c.id, nombre: c.plataforma + ' · «' + c.nombre + '»', desde: c.desde, hasta: c.hasta, auto: !l.llegoPor } : { id: '', nombre: '', directo: l.llegoPor === 'directo' };
  // ¿Había publicidad ese día aunque no sea de su canal? (para explicarlo en la ficha)
  const dReg = fecha10_(l.registro); f.otraPub = c ? null : (camps.find(x => dReg >= x.desde && dReg <= (x.hasta || hoy_())) || null);
  if (f.otraPub) f.otraPub = { nombre: f.otraPub.plataforma + ' · «' + f.otraPub.nombre + '»' };
  f.campanas = camps.map(x => ({ id: x.id, nombre: x.plataforma + ' · «' + x.nombre + '»', desde: x.desde, hasta: x.hasta }));
  f.seguimiento = mRows_('Seguimiento').filter(x => x.negocioId === l.id).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
  try { f.bienv = bienvenidaDe_(l, mRows_('Seguimiento')); } catch (e) { f.bienv = null; }
  f.opiniones = encuestaDe_(l).r.map(x => ({ t: x.t, n: x.n, c: x.c, f: x.f, b: x.b || '' }));
  f.equipos = equiposVivos_(l).map(e => ({ d: e.d, o: e.o, so: e.so, u: e.u, n: e.n, r: e.r, t: e.t })); // «Dónde lo usa»
  f.pagos = mRows_('PagosLic').filter(x => x.negocioId === l.id).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
  f.contratos = contratosDe_(l.id).map(contratoPublico_);
  f.cuotas = cuotasDe_(l.id).map(c => ({ id: c.id, fecha: String(c.fecha).slice(0, 10), monto: Number(c.monto) || 0, concepto: c.concepto, gracia: esNum_(c.gracia) ? Number(c.gracia) : GRACIA_DEF, estado: c.estado, pagadaEl: c.pagadaEl, nota: c.nota }));
  f.soporte = mRows_('Soporte').filter(x => x.negocioId === l.id).sort((a, b) => a.ultimo < b.ultimo ? 1 : -1).map(c => sopPublico_(c, 'adm'));
  // Negocios de la misma persona y giros que se pueden activar
  f.grupo = grupoDe_(l).map(x => { const e = licNegocio_(x).estado; return { id: x.id, negocio: x.negocio, giro: x.giro, estado: e === 'completa' ? 'activa' : e, principal: x.id === (l.persona || l.id) || (!x.persona && !l.persona && x.id === l.id), yo: x.id === l.id }; });
  f.girosTodos = Object.keys(GIROS).map(k => ({ id: k, n: GIROS[k].n }));
  f.giroId = giroIdDe_(l.giro);
  // Visitas a su tienda en línea en 7 días (para ver si está compartiendo su enlace)
  try { const tv = visitasTienda_(l.id, 7); f.tiendaVis = { hoy: tv.hoyN, semana: tv.total, unicos: tv.unicos, origen: tv.origen.slice(0, 3) }; } catch (e) { f.tiendaVis = null; }
  // Uso (solo conteos, nunca sus datos): se lee la hoja del negocio
  f.uso = null;
  try {
    Object.keys(MEMO).forEach(k => { if (k.indexOf('_m_') !== 0 && k.indexOf('_hm_') !== 0) delete MEMO[k]; });
    setNegocio_(l);
    const lim = Date.now() - 30 * 86400000, v30 = ventasNetas_(rowsDesde_('Ventas', lim).filter(v => !v.anulada && msDeLocal_(v.fecha) >= lim));
    const cfg = config_();
    f.giroId = own_(GIROS, cfg.giro) ? cfg.giro : f.giroId;
    f.datos = { rtn: cfg.sarRtn || cfg.rtn || '', direccion: cfg.sarDireccion || cfg.direccion || '', razon: cfg.sarRazon || '', telefono: cfg.telefono || '', correo: cfg.correo || '' }; // para rellenar el contrato
    // ¿Ya creó productos propios o solo tiene los de ejemplo? (los de ejemplo llevan código EJ001, EJ002…; solo conteos y la fecha del último)
    const prodsAct = rows_('Productos').filter(p => p.activo), propios = prodsAct.filter(p => !/^EJ\d/.test(String(p.codigo || '')));
    f.uso = { propios: propios.length, ejemplos: prodsAct.length - propios.length, ultimoPropio: propios.map(p => String(p.creado || '')).sort().pop() || '', ventas30: v30.length, monto30: r2_(v30.reduce((a, v) => a + (Number(v.total) || 0), 0)), productos: rows_('Productos').filter(p => p.activo).length, clientes: rows_('Clientes').filter(c => c.activo).length,
      pedidos: rows_('Pedidos').length, tienda: cfg.tienda === 'si', usuarios: rows_('Usuarios').filter(u => u.activo).length };
    try { f.funciones = funcionesDe_(v30, cfg, l.id); } catch (e) { f.funciones = null; } // Panel › «Qué usa del programa»
    try { f.pasos = pasos_(); pasosGuardar_(l, f.pasos); } catch (e) { f.pasos = pasosDe_(l); }
    const lim7 = Date.now() - 7 * 86400000; f.ventas7 = v30.filter(v => msDeLocal_(v.fecha) >= lim7).length; // en la ficha, las ventas de 7 días se cuentan al momento
    f.salud = saludDe_(f, f.uso.productos, f.uso.clientes); // en la ficha, con los conteos de hoy
    // Si el negocio cambió de tipo o de nombre desde Ajustes, la ficha se corrige aquí mismo
    const dsf = licDesfase_(cfg);
    if (Object.keys(dsf).length) { mSet_('Licencias', l, dsf); Object.assign(f, dsf); CacheService.getScriptCache().remove('L_' + l.id); }
  } catch (e) { f.usoError = String(e.message || e); }
  NEG = null; delete MEMO._ss;
  try { const lim = diaMenos_(7), er = mRows_('ErroresApp').filter(x => x.negocioId === l.id); f.errores = { veces7: er.filter(x => String(x.ultimo).slice(0, 10) >= lim).reduce((a, x) => a + (Number(x.veces) || 0), 0), nuevos: er.filter(x => x.estado === 'nuevo').length, total: er.length }; } catch (e) { f.errores = null; }
  return f;
}
/* ---- Enlace personal de la bienvenida (dic-2026) ----
 * Cada cliente recibe …/?src=b-<código de su negocio>. Con eso la ficha dice, desde que se le envió:
 *  · si volvió a entrar: las entradas de sus usuarios (página «c-código»), use o no ese enlace;
 *  · si lo compartió: navegadores que lo abrieron y que no son de ese negocio (ni el del registro ni uno donde ya ingresó);
 *  · quién se registró con él (Licencias.origen). */
function bienvCod_(l) { return 'b-' + String(l.id).toLowerCase(); }
function bienvenidaDe_(l, segs) {
  const cod = bienvCod_(l), env = segs.filter(x => x.negocioId === l.id && x.tipo === 'bienvenida' && String(x.nota).indexOf('su enlace') >= 0).map(x => String(x.fecha).replace('T', ' ').slice(0, 16)).sort();
  const desde = env[0] || '', pag = 'c-' + String(l.id).toLowerCase(), mios = {};
  if (l.vid) mios[l.vid] = 1;
  const ent = visitasFilas_(60000, 'cli').filter(x => x.pagina === pag);
  ent.forEach(x => { const v = String(x.ref || '').split('|')[2]; if (v) mios[v] = 1; });
  const dias = {}; if (desde) ent.filter(x => x.fecha > desde).forEach(x => { const k = x.fecha.slice(0, 10), y = dias[k] = dias[k] || { f: x.fecha, q: '', d: x.disp }; if (x.fecha >= y.f) { y.f = x.fecha; y.q = String(x.ref || '').split('|')[0]; y.d = x.disp; } });
  const per = {}; visitasFilas_(60000).filter(x => x.origen === cod && !mios[x.vid]).forEach(x => { const k = x.vid || x.fecha, y = per[k] = per[k] || { f: x.fecha, d: x.disp, n: 0 }; y.n++; if (x.fecha < y.f) y.f = x.fecha; });
  const nuevo = (a, b) => a.f < b.f ? 1 : -1, lista = o => Object.keys(o).map(k => o[k]).sort(nuevo);
  const dup = licsDuplicadas_(), regs = mRows_('Licencias').filter(x => x.origen === cod && x.id !== l.id && dup.indexOf(x) < 0 && !esEliminada_(x)).map(x => ({ id: x.id, n: x.negocio, f: String(x.registro).replace('T', ' ').slice(0, 16) })).sort(nuevo);
  const vol = lista(dias), otros = lista(per);
  return { enviado: desde, veces: env.length, dias: vol.length, volvio: vol.slice(0, 5), personas: otros.length, otros: otros.slice(0, 8), registros: regs.slice(0, 8), nReg: regs.length };
}
// Licencias de la misma persona: la principal (persona vacía) y las que la tienen anotada en «persona»
function grupoDe_(l) {
  const k = l.persona || l.id;
  return mRows_('Licencias').filter(x => !esEliminada_(x) && String(x.estado).toLowerCase() !== 'duplicada' && (x.id === k || x.persona === k))
    .sort((a, b) => (a.id === k ? -1 : b.id === k ? 1 : String(a.registro) < String(b.registro) ? -1 : 1));
}
function giroIdDe_(nombre) { const n = norm_(nombre); return Object.keys(GIROS).find(k => norm_(GIROS[k].n) === n || k === n || (GIROS[k].ant || []).some(a => norm_(a) === n)) || 'otro'; }
// Usuario administrador (el dueño) de un negocio: el que entra con el WhatsApp de la licencia
function duenoDe_(lic) {
  const acc = mRows_('Accesos').find(a => a.negocioId === lic.id && String(a.whatsapp) === String(lic.whatsapp)) || mRows_('Accesos').find(a => a.negocioId === lic.id);
  if (!acc) throw new Error('No encuentro el acceso del dueño de ' + lic.negocio);
  cambiarA_(lic);
  const u = rows_('Usuarios').find(x => x.id === acc.usuarioId);
  if (!u) throw new Error('No encuentro el usuario del dueño de ' + lic.negocio);
  return { acc: acc, u: u };
}
// Crea otro negocio para la misma persona: hoja nueva, mismo WhatsApp y PIN; la prueba es por persona (comparte la fecha de vencimiento)
function baseViva_(l) { // el negocio principal de la persona; si se eliminó, el primero que siga vivo
  const b = mRows_('Licencias').find(x => x.id === (l.persona || l.id)) || l;
  return esEliminada_(b) ? (grupoDe_(b)[0] || l) : b;
}
function panelAgregarNegocio_(l, d) {
  const base = baseViva_(l);
  const negocio = txt_(d.negocio, 60), giro = own_(GIROS, d.giro) ? d.giro : 'otro';
  if (!negocio) throw new Error('Escribe el nombre del nuevo negocio');
  if (grupoDe_(base).some(x => norm_(x.negocio) === norm_(negocio))) throw new Error('Esta persona ya tiene un negocio con ese nombre');
  const du = duenoDe_(base), cfgBase = config_(), copiar = d.copiar || {};
  const otrosU = copiar.usuarios ? rows_('Usuarios').filter(x => x.activo && x.id !== du.u.id) : [];
  const clientes = copiar.clientes ? rows_('Clientes').filter(x => x.activo) : [];
  const libro = SpreadsheetApp.create('Negocio – ' + negocio);
  try { DriveApp.getFileById(libro.getId()).moveTo(carpeta_()); } catch (e) {}
  const id = 'N' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase(), ahora = ahora_().replace('T', ' ');
  const lic = { id: id, negocio: negocio, giro: GIROS[giro].n, dueno: base.dueno, whatsapp: base.whatsapp, registro: ahora, vencePrueba: String(base.vencePrueba || '').slice(0, 10),
    estado: d.activar ? 'Activa' : 'Prueba', usuarios: 1 + otrosU.length, ultimaConexion: '', hojaId: libro.getId(), persona: base.persona || base.id, llegoPor: 'directo', origen: base.origen || '' }; // es otro negocio de la misma persona: no es un registro nuevo de publicidad
  cambiarA_(lic); MEMO._ss = libro;
  instalarNegocio_({ nombre: negocio, giro: giro, telefono: cfgBase.telefono, admin: { usuario: du.u.usuario, nombre: du.u.nombre, pin: Utilities.getUuid() } });
  const adm = rows_('Usuarios').find(x => x.usuario === du.u.usuario);
  upsert_('Usuarios', { id: adm.id, hash: du.u.hash, salt: du.u.salt, color: du.u.color || '#d10f6f' }); // mismo PIN
  const accesos = [{ whatsapp: du.acc.whatsapp, negocioId: id, usuarioId: adm.id, activo: true }];
  otrosU.forEach(x => { const nu = upsert_('Usuarios', { usuario: x.usuario, nombre: x.nombre, rol: x.rol, color: x.color, hash: x.hash, salt: x.salt, activo: true, creado: ahora_() }); accesos.push({ whatsapp: x.usuario, negocioId: id, usuarioId: nu.id, activo: true }); });
  clientes.forEach(x => { const o = Object.assign({}, x); delete o.id; upsert_('Clientes', o); });
  if (copiar.apariencia) guardarConfig_({ tema: cfgBase.tema, logo: cfgBase.logo, eslogan: cfgBase.eslogan, direccion: cfgBase.direccion, rtn: cfgBase.rtn, correo: cfgBase.correo, mensajeRecibo: cfgBase.mensajeRecibo });
  mAppend_('Licencias', lic);
  accesos.forEach(a => mAppend_('Accesos', a));
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: id, tipo: 'accion', fecha: ahora, nota: 'Creado desde el Panel como otro negocio de ' + base.dueno + ' (' + base.negocio + ')' });
  NEG = null; delete MEMO._ss;
  return lic;
}
// Une a esta persona un negocio que se registró con otro número: su dueño pasa a entrar con el WhatsApp y PIN de la persona
function panelVincularNegocio_(l, d) {
  const base = baseViva_(l);
  const otro = mRows_('Licencias').find(x => x.id === String(d.otroId || ''));
  if (!otro || esEliminada_(otro)) throw new Error('Elige el negocio que quieres vincular');
  if (grupoDe_(base).some(x => x.id === otro.id)) throw new Error('Ese negocio ya es de esta persona');
  if (mRows_('Licencias').some(x => x.persona === otro.id && !esEliminada_(x))) throw new Error(otro.negocio + ' tiene sus propios negocios vinculados. Vincula esta persona a ese grupo desde su ficha.');
  const du = duenoDe_(base), duO = duenoDe_(otro);
  cambiarA_(otro);
  upsert_('Usuarios', { id: duO.u.id, usuario: du.u.usuario, nombre: du.u.nombre, hash: du.u.hash, salt: du.u.salt });
  mSet_('Accesos', duO.acc, { whatsapp: du.acc.whatsapp, activo: true });
  mSet_('Licencias', otro, { persona: base.persona || base.id, dueno: base.dueno, whatsapp: base.whatsapp, notas: ('Antes entraba con ' + otro.whatsapp + (otro.notas ? ' · ' + otro.notas : '')).slice(0, 500) });
  CacheService.getScriptCache().remove('L_' + otro.id);
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: otro.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Vinculado a ' + base.dueno + ' (' + base.negocio + '). Ahora entra con ' + base.whatsapp });
  NEG = null; delete MEMO._ss;
  return otro;
}
// Al reanudar vuelve el estado de antes de la pausa: una licencia pagada no regresa a prueba y una prueba no se vuelve pagada
function estadoAntesPausa_(l) {
  const seg = mRows_('Seguimiento').filter(x => x.negocioId === l.id).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : (b._fila || 0) - (a._fila || 0));
  // El evento más reciente que dice cómo estaba: la pausa (anota el estado previo), una activación o una extensión de prueba
  const ev = seg.find(x => /^(Acceso pausado · estaba (Activa|Prueba|Vencida)|Licencia activada|Prueba extendida)/.test(String(x.nota)));
  const vencida = !((msDeLocal_(String(l.vencePrueba).slice(0, 10) + 'T23:59') || 0) > Date.now());
  let e = ev ? (/estaba Activa|^Licencia activada/.test(ev.nota) ? 'Activa' : 'Prueba') : (vencida ? 'Activa' : 'Prueba'); // sin historial: la regla de antes
  // Una prueba ya vencida con pagos anotados es de alguien que pagó (por ejemplo, activado a mano en la hoja).
  // Pero si la pausa dejó escrito «estaba Vencida», vuelve exactamente a Vencida: un anticipo o un pago de giro no activan la licencia.
  if (ev && /estaba Vencida/.test(ev.nota)) e = 'Prueba';
  else if (e === 'Prueba' && vencida && mRows_('PagosLic').some(x => x.negocioId === l.id && Number(x.monto) > 0)) e = 'Activa';
  return e; // una prueba con la fecha pasada queda «Vencida» sola
}
const ETIQUETAS_LIC = ['Interesado', 'Precio alto', 'Ya tiene otro sistema', 'Perdido'];
function panelAccion_(d) {
  const l = licDe_(d.id), f = ahora_().replace('T', ' ');
  const upd = {}; let nota = '';
  let cuotasPagadas = 0; // pagos programados que el pago de la licencia o del Plus dejó saldados
  const pago = (concepto, idNeg, aCuotas) => { if (!(Number(d.monto) > 0)) return; const pid = mId_('G');
    mAppend_('PagosLic', { id: pid, negocioId: idNeg || l.id, fecha: f, monto: r2_(Number(d.monto)), concepto: txt_(d.concepto, 60) || concepto, metodo: txt_(d.metodo, 20) || 'Efectivo', nota: '' });
    if (aCuotas && !idNeg) cuotasPagadas += aplicarPagoACuotas_(l.id, d.monto, pid, txt_(d.concepto, 60) || concepto); };
  switch (d.accion) {
    case 'activar':    upd.estado = 'Activa'; nota = 'Licencia activada'; pago('Licencia', '', true); break;
    case 'recuperar': { // cuenta que el cliente eliminó: vuelve al estado que tenía y sus usuarios entran de nuevo
      if (!esEliminada_(l) || !l.eliminadoEl) throw new Error('Esta cuenta no la eliminó el cliente');
      if (l.purgado === 'si') throw new Error('Sus datos ya se borraron definitivamente');
      const antes = String(l.eliminadoEl).split('|')[1] || 'Prueba';
      const sa = masterSheet_('Accesos'), ha = SCHEMA_M.Accesos;
      mRows_('Accesos').filter(a => a.negocioId === l.id && a._fila && String(a.whatsapp).indexOf('x') === 0).forEach(a => sa.getRange(a._fila, ha.indexOf('whatsapp') + 1).setValue(String(a.whatsapp).slice(1)));
      delete MEMO._m_Accesos;
      upd.estado = antes === 'Eliminada' ? 'Prueba' : antes; upd.eliminadoEl = ''; nota = /\|inactividad$/.test(String(l.eliminadoEl)) ? 'Cuenta recuperada (se había eliminado por inactividad)' : 'Cuenta recuperada (el cliente la había eliminado)'; break;
    }
    case 'colaborador': mensualQuitar_(l); upd.estado = 'Colaborador'; upd.cobro = ''; nota = 'Marcado como colaborador · todo activo sin cobro' + (d.nota ? ' · ' + txt_(d.nota, 120) : ''); break;
    case 'quitarColab': upd.estado = (msDeLocal_(String(l.vencePrueba).slice(0, 10) + 'T23:59') || 0) > Date.now() ? 'Prueba' : 'Vencida'; nota = 'Ya no es colaborador'; break;
    case 'plus':       upd.plus = 'Sí'; nota = 'Plus activado'; pago('Plus', '', true); break;
    case 'quitarPlus': upd.plus = ''; nota = 'Plus desactivado'; break;
    case 'contab':     upd.contab = 'Sí'; nota = 'Contabilidad activada'; pago('Contabilidad'); break;
    case 'quitarContab': upd.contab = ''; nota = 'Contabilidad desactivada'; break;
    case 'extender': { { const eA = String(l.estado || '').trim().toLowerCase(), eP = String(estadoAntesPausa_(l) || '').trim().toLowerCase();
        if (eA === 'activa' || eA === 'colaborador' || (eA === 'bloqueada' && (eP === 'activa' || eP === 'colaborador'))) throw new Error('Este cliente ya tiene licencia: no se le pone prueba. Si está en pausa, usa «Reanudar».'); }
      const dias = Math.max(1, Math.min(90, Number(d.dias) || 7)); const base = Math.max(Date.now(), msDeLocal_(String(l.vencePrueba).slice(0, 10) + 'T00:00') || 0);
      upd.vencePrueba = Utilities.formatDate(new Date(base + dias * 86400000), TZ, 'yyyy-MM-dd'); upd.estado = 'Prueba'; nota = 'Prueba extendida ' + dias + ' días'; break; }
    case 'pausar': { // se anota cómo estaba para devolverlo igual al reanudar
      const e0 = String(l.estado || '').trim().toLowerCase();
      upd.estado = 'Bloqueada'; nota = 'Acceso pausado' + (['activa', 'prueba', 'vencida'].indexOf(e0) >= 0 ? ' · estaba ' + e0.charAt(0).toUpperCase() + e0.slice(1) : ''); break; }
    case 'reanudar':   upd.estado = estadoAntesPausa_(l); nota = 'Acceso reanudado'; break;
    case 'eliminar': {
      if (norm_(d.confirmar) !== norm_(l.negocio)) throw new Error('El nombre no coincide. Escribe el nombre del negocio tal como aparece.');
      // 1) Nadie de ese negocio vuelve a entrar y su WhatsApp queda libre
      const acc = mRows_('Accesos').filter(a => a.negocioId === l.id).map(a => a._fila).filter(Boolean).sort((a, b) => b - a);
      const sa = masterSheet_('Accesos'); acc.forEach(f => sa.deleteRow(f)); delete MEMO['_m_Accesos'];
      // 2) Su hoja de datos a la papelera de Drive (recuperable 30 días), si ningún otro registro la usa
      if (l.hojaId && !mRows_('Licencias').some(x => x.id !== l.id && x.hojaId === l.hojaId && !esEliminada_(x))) { try { DriveApp.getFileById(l.hojaId).setTrashed(true); } catch (e) {} }
      upd.estado = 'Eliminada'; upd.notas = ('Eliminado ' + hoy_() + (d.motivo ? ' · ' + txt_(d.motivo, 80) : '') + (l.notas ? ' · ' + l.notas : '')).slice(0, 500);
      nota = 'Cliente eliminado' + (d.motivo ? ' · ' + txt_(d.motivo, 80) : '');
      break;
    }
    case 'etiqueta': { const e = ETIQUETAS_LIC.indexOf(d.etiqueta) >= 0 ? d.etiqueta : ''; upd.etiqueta = e; nota = e ? 'Etiqueta: ' + e : 'Etiqueta quitada'; break; }
    case 'giros': {
      // Giros extra de la tienda (el principal no se cuenta). Durante la prueba solo se permite un giro.
      const princ = giroIdDe_(l.giro), antes = String(l.giros || '').split(',').map(x => x.trim()).filter(Boolean);
      const lista = (Array.isArray(d.giros) ? d.giros : []).map(String).filter((g, i, a) => own_(GIROS, g) && g !== princ && a.indexOf(g) === i);
      const nuevos = lista.filter(g => antes.indexOf(g) < 0), quitados = antes.filter(g => lista.indexOf(g) < 0);
      if (nuevos.length && licNegocio_(l).estado !== 'completa') throw new Error('Durante la prueba gratis solo se permite un giro. Activa la licencia y luego enciende los giros extra.');
      upd.giros = lista.join(',');
      nota = [nuevos.length ? 'Giros activados: ' + nuevos.map(g => GIROS[g].n).join(', ') : '', quitados.length ? 'Giros quitados: ' + quitados.filter(g => own_(GIROS, g)).map(g => GIROS[g].n).join(', ') : ''].filter(Boolean).join(' · ') || 'Giros sin cambios';
      if (nuevos.length && !esColab_(l)) pago(nuevos.length === 1 ? 'Giro extra: ' + GIROS[nuevos[0]].n : nuevos.length + ' giros extra');
      break;
    }
    case 'agregarNegocio': { const nuevo = panelAgregarNegocio_(l, d); nota = 'Negocio agregado a esta persona: ' + nuevo.negocio + (d.activar ? ' (licencia activada)' : ' (comparte la prueba de la persona)'); if (d.activar) pago('Licencia · ' + nuevo.negocio, nuevo.id); break; }
    case 'vincularNegocio': { const otro = panelVincularNegocio_(l, d); nota = 'Negocio vinculado a esta persona: ' + otro.negocio; break; }
    default: throw new Error('Acción no válida');
  }
  mSet_('Licencias', l, upd);
  CacheService.getScriptCache().remove('L_' + l.id);
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: f, nota: nota + (d.nota ? ' · ' + txt_(d.nota, 120) : '') + cuotasNota_(cuotasPagadas) });
  if (d.accion === 'eliminar') return { eliminado: true, negocio: l.negocio };
  const res = panelNegocio_({ id: l.id }); res.cuotasPagadas = cuotasPagadas; return res;
}
function panelContacto_(d) {
  const l = licDe_(d.id), tipo = String(d.tipo || 'manual').replace(/[^a-z0-9]/gi, '').slice(0, 20);
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: tipo, fecha: ahora_().replace('T', ' '), nota: txt_(d.nota, 160) || 'Contactado por WhatsApp' });
  return panelNegocio_({ id: l.id });
}
function panelPago_(d) {
  const l = licDe_(d.id), monto = r2_(Number(d.monto) || 0);
  if (!(monto > 0)) throw new Error('Escribe el monto');
  const pid = mId_('G');
  mAppend_('PagosLic', { id: pid, negocioId: l.id, fecha: ahora_().replace('T', ' '), monto: monto, concepto: txt_(d.concepto, 60) || 'Pago', metodo: txt_(d.metodo, 20) || 'Efectivo', nota: txt_(d.nota, 120) });
  const n = aplicarPagoACuotas_(l.id, monto, pid, txt_(d.concepto, 60) || 'Pago');
  if (n) mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Pago anotado: ' + money_(monto, { moneda: 'L' }) + cuotasNota_(n) });
  const res = panelNegocio_({ id: l.id }); res.cuotasPagadas = n; return res;
}
// Un pago anotado (al activar la licencia o el Plus, o con «Anotar pago») salda los pagos programados pendientes que alcanza
// a cubrir completos, del más viejo al más nuevo. Así no se pide marcarlos «Recibido» otra vez ni se pausa la app del cliente.
// Si lo que queda no cubre la siguiente cuota completa, esa cuota se queda pendiente.
// El cobro de la licencia mensual solo lo salda un pago de licencia o mensualidad (uno de Plus o de un giro no adelanta meses).
function aplicarPagoACuotas_(id, monto, pagoId, concepto) {
  let resto = r2_(Number(monto) || 0), n = 0;
  if (!(resto > 0)) return 0;
  const me = mensualDe_(licDe_(id)), pend = cuotasDe_(id).filter(c => c.estado === 'pendiente' && !(me && c.id === me.q));
  for (let i = 0; i < pend.length; i++) {
    const c = pend[i], m = r2_(Number(c.monto) || 0);
    if (!(m > 0) || resto + 0.004 < m) break;
    mSet_('CuotasLic', c, { estado: 'pagada', pagoId: pagoId, pagadaEl: ahora_().replace('T', ' '), compEstado: c.comprobante ? 'ok' : c.compEstado });
    resto = r2_(resto - m); n++;
  }
  const cm = me && /licencia|mensual/i.test(String(concepto || '')) ? cuotasDe_(id).find(c => c.id === me.q && c.estado === 'pendiente') : null, mm = cm ? r2_(cm.monto) : 0;
  if (mm > 0 && resto + 0.004 >= mm) { const meses = Math.min(24, Math.floor((resto + 0.004) / mm)); mensualAvanzar_(id, cm, meses, r2_(mm * meses), pagoId); n++; }
  if (n) cobroResumen_(id);
  return n;
}
function cuotasNota_(n) { return n ? ' · ' + (n === 1 ? '1 pago programado quedó marcado' : n + ' pagos programados quedaron marcados') + ' como recibido' + (n === 1 ? '' : 's') : ''; }
/* ===================== PAGOS PROGRAMADOS (Panel Molina) =====================
 * En la ficha del cliente, Vic programa las fechas y montos que debe pagarle (cuotas del programa, Plus, giros extra…).
 * Desde la fecha de pago, la app del cliente le muestra un recordatorio cada vez que la abre. Si pasan los días de
 * gracia sin que Vic marque el pago, el programa se pausa (como cuando vence la prueba) hasta que lo marque como pagado.
 * La columna «cobro» de Licencias guarda las cuotas pendientes de cada negocio, para revisarlas sin leer otra hoja. */
function cuotasDe_(id) { return mRows_('CuotasLic').filter(c => c.negocioId === id && c.estado !== 'anulada').sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0); }
function cobroResumen_(id) {
  const l = licDe_(id), pend = cuotasDe_(id).filter(c => c.estado === 'pendiente')
    .map(c => ({ id: c.id, f: String(c.fecha).slice(0, 10), m: Number(c.monto) || 0, c: c.concepto, g: esNum_(c.gracia) ? Number(c.gracia) : GRACIA_DEF, r: c.compEstado === 'revisar' || c.compEstado === 'no' ? c.compEstado : '' }));
  mSet_('Licencias', l, { cobro: pend.length ? JSON.stringify(pend) : '' });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
}
// Lo que el cliente debe a hoy: cuotas vencidas, total, días de atraso y desde cuándo se pausa
function cobroDe_(l) {
  if (esColab_(l)) return null; // los colaboradores no pagan
  const pend = parseJ_(l && l.cobro, []), h = hoy_();
  if (!Array.isArray(pend) || !pend.length) return null;
  const venc = pend.filter(c => c.f <= h), prox = pend.find(c => c.f > h) || null;
  if (!venc.length) return { vencidas: [], proxima: prox };
  const pausaEl = venc.map(c => addDiasIso_(c.f, (Number(c.g) || 0) + 1)).sort()[0];
  return { vencidas: venc, total: r2_(venc.reduce((a, c) => a + c.m, 0)), desde: venc[0].f, atraso: Math.round((new Date(h + 'T12:00:00') - new Date(venc[0].f + 'T12:00:00')) / 86400000),
    pausaEl: pausaEl, pausado: h >= pausaEl, proxima: prox };
}
/* ===================== LICENCIA MENSUAL (Panel Molina) =====================
 * En vez del pago único, el cliente paga cada mes. Siempre hay un solo cobro pendiente (en CuotasLic, así el recordatorio, el comprobante,
 * la cartera y la pausa funcionan igual); al recibirlo se crea solo el del mes siguiente. Licencias.mensual guarda (JSON):
 * m monto, g días de gracia, dia día de cobro, desde, hasta (hasta cuándo tiene pagado), q id del cobro pendiente, n meses ya pagados. */
const CONC_MES = 'Licencia mensual';
function mensualDe_(l) { const x = parseJ_(l && l.mensual, null); return x && Number(x.m) > 0 ? x : null; }
function mensualFicha_(l) {
  const x = mensualDe_(l); if (!x) return null;
  const c = (parseJ_(l.cobro, []) || []).find(k => k.id === x.q), prox = c ? c.f : x.hasta;
  return { m: Number(x.m), g: Number(x.g) || 0, dia: x.dia, desde: x.desde, hasta: x.hasta, n: Number(x.n) || 0, q: x.q, prox: prox, pausaEl: addDiasIso_(prox, (Number(x.g) || 0) + 1), r: c ? c.r : '' };
}
// Suma meses conservando el día de cobro: si cobra los 31, en febrero cae el 28 y en marzo vuelve al 31
function mesesAncla_(iso, n, dia) {
  const t = Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1 + n, y = Math.floor(t / 12), m = t % 12;
  const ult = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), p2 = v => ('0' + v).slice(-2);
  return y + '-' + p2(m + 1) + '-' + p2(Math.min(dia, ult));
}
function mensualCobro_(l, x, fecha) {
  const id = mId_('Q');
  mAppend_('CuotasLic', { id: id, negocioId: l.id, fecha: fecha, monto: x.m, concepto: CONC_MES, gracia: x.g, estado: 'pendiente', pagoId: '', pagadaEl: '', nota: '', creado: ahora_().replace('T', ' ') });
  return id;
}
// Marca recibido el cobro pendiente por esos meses y programa el siguiente. Si estuvo en pausa y el mes que paga ya habría pasado
// completo, no se le cobra lo que no usó: su mes empieza hoy.
function mensualAvanzar_(id, c, meses, monto, pagoId) {
  const l = licDe_(id), x = mensualDe_(l), h = hoy_();
  const enPausa = h >= addDiasIso_(String(c.fecha).slice(0, 10), (Number(c.gracia) || 0) + 1);
  if (enPausa && mesesAncla_(x.hasta, 1, x.dia) <= h) { x.hasta = h; x.dia = Number(h.slice(8, 10)); }
  x.hasta = mesesAncla_(x.hasta, meses, x.dia); x.n = (Number(x.n) || 0) + meses;
  mSet_('CuotasLic', c, { estado: 'pagada', monto: monto, concepto: CONC_MES + (meses > 1 ? ' · ' + meses + ' meses' : ''), pagoId: pagoId, pagadaEl: ahora_().replace('T', ' '), compEstado: c.comprobante ? 'ok' : c.compEstado });
  x.q = mensualCobro_(l, x, x.hasta);
  mSet_('Licencias', l, { mensual: JSON.stringify(x) });
  cobroResumen_(id);
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Licencia mensual: recibido ' + money_(monto, { moneda: 'L' }) + (meses > 1 ? ' por ' + meses + ' meses' : '') + ' · pagada hasta el ' + x.hasta });
}
// Vuelve a pago único: quita el cobro pendiente. No toca el estado de la licencia ni los pagos recibidos.
function mensualQuitar_(l) {
  const x = mensualDe_(l); if (!x) return false;
  const c = mRows_('CuotasLic').find(k => k.id === x.q && k.negocioId === l.id && k.estado === 'pendiente');
  if (c) mSet_('CuotasLic', c, { estado: 'anulada' });
  mSet_('Licencias', l, { mensual: '' });
  return true;
}
function panelMensual_(d) {
  const l = licDe_(d.id), L = v => money_(v, { moneda: 'L' }), anota = t => mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: t });
  if (esEliminada_(l)) throw new Error('Esa cuenta está eliminada');
  if (d.accion === 'quitar') {
    if (!mensualQuitar_(l)) throw new Error('Este cliente no tiene licencia mensual');
    cobroResumen_(l.id); anota('Licencia mensual quitada: pasa a pago único');
    return panelNegocio_({ id: l.id });
  }
  if (d.accion !== 'guardar') throw new Error('Acción no válida');
  if (esColab_(l)) throw new Error('Los colaboradores no pagan. Quítalo primero como colaborador.');
  const monto = r2_(Number(d.monto) || 0); if (!(monto > 0)) throw new Error('Escribe cuánto paga al mes');
  const f = String(d.fecha || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || isNaN(new Date(f + 'T12:00:00'))) throw new Error('Elige la fecha de cobro');
  const g = parseInt(d.gracia, 10), gracia = Math.max(0, Math.min(60, isNaN(g) ? GRACIA_DEF : g));
  const x0 = mensualDe_(l), c0 = x0 ? cuotasDe_(l.id).find(c => c.id === x0.q && c.estado === 'pendiente') : null, igual = !!c0 && String(c0.fecha).slice(0, 10) === f;
  if (!igual && f < hoy_()) throw new Error('La fecha de cobro no puede ser antes de hoy');
  const x = Object.assign({ desde: f, n: 0 }, x0 || {}, { m: monto, g: gracia });
  if (!igual) { x.hasta = f; x.dia = Number(f.slice(8, 10)); }
  if (c0) mSet_('CuotasLic', c0, { monto: monto, gracia: gracia, fecha: f }); else x.q = mensualCobro_(l, x, f);
  const upd = { mensual: JSON.stringify(x), plus: d.plus ? 'Sí' : '' }, activa = String(l.estado).toLowerCase() === 'activa';
  if (!x0) upd.estado = 'Activa';
  mSet_('Licencias', l, upd);
  cobroResumen_(l.id);
  anota((x0 ? 'Licencia mensual cambiada: ' : activa ? 'Pasa a licencia mensual: ' : 'Licencia activada · mensual: ') + L(monto) + ' al mes · ' + (x0 ? 'próximo' : 'primer') + ' cobro ' + f + (d.plus ? ' · con Plus' : ''));
  return panelNegocio_({ id: l.id });
}
function panelCuotas_(d) {
  const l = licDe_(d.id), acc = d.accion;
  if (acc === 'programar') {
    const monto = r2_(Number(d.monto) || 0); if (!(monto > 0)) throw new Error('Escribe el monto');
    const f0 = String(d.fecha || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(f0)) throw new Error('Elige la fecha del primer pago');
    const veces = Math.max(1, Math.min(24, parseInt(d.veces, 10) || 1)), g = parseInt(d.gracia, 10), gracia = Math.max(0, Math.min(60, isNaN(g) ? GRACIA_DEF : g));
    const concepto = txt_(d.concepto, 60) || 'Pago';
    for (let i = 0; i < veces; i++) mAppend_('CuotasLic', { id: mId_('Q') + i, negocioId: l.id, fecha: i ? mesesSumar_(f0, i) : f0, monto: monto, concepto: veces > 1 ? concepto + ' ' + (i + 1) + '/' + veces : concepto,
      gracia: gracia, estado: 'pendiente', pagoId: '', pagadaEl: '', nota: txt_(d.nota, 120), creado: ahora_().replace('T', ' ') });
    mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Pagos programados: ' + (veces > 1 ? veces + ' × ' : '') + money_(monto, { moneda: 'L' }) + ' · ' + concepto + ' desde ' + f0 });
  } else {
    const c = mRows_('CuotasLic').find(x => x.id === d.cuotaId && x.negocioId === l.id);
    if (!c || c.estado === 'anulada') throw new Error('Ese pago programado ya no existe');
    const me = mensualDe_(l), esMes = !!me && me.q === c.id;
    if (acc === 'pagar') {
      if (c.estado === 'pagada') throw new Error('Ese pago ya está marcado como recibido');
      const monto = r2_(Number(d.monto) || Number(c.monto) || 0), pid = mId_('G');
      const meses = !esMes ? 0 : Math.max(1, Math.min(24, parseInt(d.meses, 10) || Math.floor((monto + 0.004) / Number(c.monto)) || 1));
      mAppend_('PagosLic', { id: pid, negocioId: l.id, fecha: ahora_().replace('T', ' '), monto: monto, concepto: c.concepto + (meses > 1 ? ' · ' + meses + ' meses' : ''), metodo: txt_(d.metodo, 20) || 'Transferencia', nota: txt_(d.nota, 120) });
      if (esMes) mensualAvanzar_(l.id, c, meses, monto, pid);
      else mSet_('CuotasLic', c, { estado: 'pagada', pagoId: pid, pagadaEl: ahora_().replace('T', ' '), compEstado: c.comprobante ? 'ok' : c.compEstado });
    } else if (acc === 'rechazar') {
      if (c.estado === 'pagada') throw new Error('Ese pago ya está marcado como recibido');
      mSet_('CuotasLic', c, { compEstado: 'no' });
      mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Comprobante rechazado: ' + c.concepto + (d.nota ? ' · ' + txt_(d.nota, 120) : '') });
    } else if (acc === 'quitar') {
      if (c.estado === 'pagada') throw new Error('Ese pago ya se recibió; para quitarlo, borra el pago anotado');
      if (esMes) throw new Error('Es su licencia mensual: cámbiala en «Forma de pago» de su ficha');
      mSet_('CuotasLic', c, { estado: 'anulada' });
    } else if (acc === 'mover') {
      const f = String(d.fecha || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) throw new Error('Elige la nueva fecha');
      mSet_('CuotasLic', c, { fecha: f });
      mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Prórroga: ' + c.concepto + ' pasa del ' + String(c.fecha).slice(0, 10) + ' al ' + f });
    } else throw new Error('Acción no válida');
  }
  cobroResumen_(l.id);
  return panelNegocio_({ id: l.id });
}
// Precio acordado con el cliente (a veces se le baja al costo del programa). 0 = sin definir. Con él, el Panel calcula cuánto le falta.
function panelPrecio_(d) {
  const l = licDe_(d.id), antes = Number(l.precio) || 0, p = r2_(Number(d.precio) || 0);
  if (p < 0) throw new Error('El precio no puede ser negativo');
  mSet_('Licencias', l, { precio: p > 0 ? String(p) : '' });
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: (p > 0 ? 'Precio acordado: ' + money_(p, { moneda: 'L' }) + (antes ? ' (antes ' + money_(antes, { moneda: 'L' }) + ')' : '') : 'Precio acordado quitado') + (d.nota ? ' · ' + txt_(d.nota, 120) : '') });
  try { CacheService.getScriptCache().remove('L_' + l.id); } catch (e) {}
  return panelNegocio_({ id: l.id });
}
function panelNota_(d) { const l = licDe_(d.id); mSet_('Licencias', l, { notas: txt_(d.notas, 500) }); return panelNegocio_({ id: l.id }); }

/* ---- Contratos de licencia: se crean en el Panel y el dueño los firma desde la app ---- */
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fechaCorta_(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Number(m[3]) + ' ' + MESES_C[Number(m[2]) - 1] + ' ' + m[1] : String(iso || ''); }
function fechaLetras_(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Number(m[3]) + ' de ' + MESES_L[Number(m[2]) - 1] + ' de ' + m[1] : String(iso || ''); }
function escH_(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function waBonito_(w) { const d = String(w || '').replace(/\D/g, ''); return d.length === 11 && d.indexOf('504') === 0 ? '+504 ' + d.slice(3, 7) + '-' + d.slice(7) : d ? '+' + d : ''; }
// Filas de una hoja maestra que son de un negocio (el servidor en la nube las lee solas, sin bajar las de todos)
function mDeNeg_(name, id) { return mRows_(name).filter(x => x.negocioId === id); }
function contratosDe_(id) { return mDeNeg_('Contratos', id).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0); }
function contratoPublico_(c) {
  return { id: c.id, fecha: String(c.fecha).slice(0, 10), titulo: c.titulo, monto: Number(c.monto) || 0, desde: c.desde, hasta: c.hasta, estado: c.estado, firmadoEl: c.firmadoEl, firmadoPor: c.firmadoPor, huella: c.huella ? String(c.huella).slice(0, 12) : '', pdf: c.pdfId ? (/^https?:\/\//.test(String(c.pdfId)) ? String(c.pdfId) : 'https://drive.google.com/file/d/' + c.pdfId + '/view') : '' };
}
// Lo que ve el administrador del negocio al abrir la app: el contrato pendiente de firma (si hay) y cuántos tiene firmados
function contratosResumen_(negocioId) {
  const l = contratosDe_(negocioId).filter(c => c.estado !== 'anulado');
  if (!l.length) return null;
  const p = l.find(c => c.estado === 'pendiente');
  return { pendiente: p ? contratoPublico_(p) : null, firmados: l.filter(c => c.estado === 'firmado').map(contratoPublico_) };
}
// Rellena los {campos} del texto con los datos del negocio
function contratoTexto_(txt, l, d) {
  const cfg = d.datos || {}, monto = r2_(Number(d.monto) || 0), cu = cuotasDe_(l.id).filter(c => c.estado === 'pendiente');
  const me = mensualDe_(l);
  const plan = ['Licencia del programa'].concat(esSi_(l.plus) ? ['Plus'] : [], esSi_(l.contab) ? ['Contabilidad'] : []).join(' + ');
  const cuotas = me ? 'Se paga cada mes, el día ' + me.dia + (me.dia > 28 ? ' (o el último día del mes si no lo tiene)' : '') + '.' : cu.length ? 'Se paga en ' + cu.length + (cu.length === 1 ? ' pago' : ' pagos') + ': ' + cu.map(c => money_(Number(c.monto) || 0, { moneda: 'L' }) + ' el ' + fechaLetras_(String(c.fecha).slice(0, 10))).join(', ') + '.' : 'Se paga en un solo pago.';
  const campos = { negocio: l.negocio, dueno: l.dueno, whatsapp: waBonito_(l.whatsapp), rtn: cfg.rtn ? ', RTN ' + cfg.rtn : '', direccion: cfg.direccion ? ', con domicilio en ' + cfg.direccion : '',
    monto: monto > 0 ? money_(monto, { moneda: 'L' }) + ' (lempiras)' + (me ? ' al mes' : '') : 'el acordado entre las partes', fecha: fechaLetras_(d.fecha || hoy_()), desde: fechaLetras_(d.desde || hoy_()), hasta: d.hasta ? fechaLetras_(d.hasta) : '',
    vigencia: d.hasta ? 'vence el ' + fechaLetras_(d.hasta) : me ? 'se renueva cada mes mientras el Cliente esté al día con su pago mensual' : 'da derecho de uso de por vida (pago único, sin mensualidades). «De por vida» significa que ese derecho no tiene fecha de vencimiento, no que el programa pase a ser del Cliente', plan: plan, cuotas: cuotas };
  return String(txt || '').replace(/\{(\w+)\}/g, (m, k) => own_(campos, k) ? campos[k] : m);
}
// El documento completo: contrato, firma (si ya firmó) y al final el recibo de los pagos recibidos
function contratoHtml_(c, l) {
  const pagos = mRows_('PagosLic').filter(p => p.negocioId === c.negocioId).sort((a, b) => a.fecha < b.fecha ? -1 : 1), tot = r2_(pagos.reduce((a, p) => a + (Number(p.monto) || 0), 0));
  const M = n => money_(n, { moneda: 'L' }), firmado = c.estado === 'firmado';
  const parr = String(c.texto || '').split(/\n\s*\n/).map(x => { const t = escH_(x.trim()); if (!t) return ''; const m = /^([A-ZÁÉÍÓÚÑ]+ · [^.]+\.)\s*/.exec(x.trim()); return m ? '<p><b>' + escH_(m[1]) + '</b> ' + escH_(x.trim().slice(m[0].length)) + '</p>' : '<p>' + t.replace(/\n/g, '<br>') + '</p>'; }).join('');
  const ref = 'Contrato Nº ' + escH_(c.id) + (c.huella ? ' · Huella ' + escH_(String(c.huella).slice(0, 12)) : '');
  return `<div class="cdoc"><div class="cdoc-h"><div><b>Molina Soluciones Digitales</b><small>Gestión de Negocio VM · WhatsApp +504 3313-0265</small></div><div class="cdoc-ref"><small>${ref}</small><small>${escH_(fechaLetras_(String(c.fecha).slice(0, 10)))}</small></div></div>
    <h1>${escH_(c.titulo)}</h1>${parr}
    <div class="cdoc-firmas"><div class="cdoc-f"><div class="cdoc-img"><span style="font-family:cursive;font-size:20px">José Vicdonio Molina Izaguirre</span></div><b>José Vicdonio Molina Izaguirre</b><small>Molina Soluciones Digitales · El Licenciante</small></div>
    <div class="cdoc-f ${firmado ? 'ok' : 'pend'}"><div class="cdoc-img">${firmado && c.firma ? `<img src="${escH_(c.firma)}" alt="Firma">` : '<span class="cdoc-pend">Pendiente de firma</span>'}</div><b>${escH_(firmado ? c.firmadoPor || l.dueno : l.dueno)}</b><small>${escH_(l.negocio)} · El Cliente</small>${firmado ? `<small>Firmado el ${escH_(fechaLetras_(String(c.firmadoEl).slice(0, 10)))} a las ${escH_(String(c.firmadoEl).slice(11, 16))}</small>` : ''}</div></div>
    ${contratoRecibo_(c, l, pagos, tot)}</div>`;
}
// El recibo al pie del contrato: quién pagó, cuánto (en números y letras), detalle, y si queda saldo
function contratoRecibo_(c, l, pagos, tot) {
  const M = n => money_(n, { moneda: 'L' }), me = mensualDe_(l), saldo = me ? 0 : Math.max(0, r2_((Number(c.monto) || 0) - tot)), ult = pagos[pagos.length - 1];
  const est = !pagos.length ? ['pend', 'Sin pagos'] : saldo > 0 ? ['pend', 'Saldo pendiente'] : ['ok', me || !(Number(c.monto) > 0) ? 'Pago recibido' : 'Pagado'];
  const dato = (t, v) => v ? `<div><small>${t}</small><b>${escH_(v)}</b></div>` : '';
  return `<div class="cdoc-rec"><div class="lr-h"><img src="iconos/molina-sello.png" alt="" width="44" height="44"><div class="lr-m"><b>Molina</b><small>SOLUCIONES DIGITALES</small></div><div class="lr-e ${est[0]}">${est[1]}</div></div>
    <h2>Recibo de pago</h2>
    ${pagos.length ? `<div class="lr-tot"><small>Total recibido</small><b>${escH_(M(tot))}</b><i>${escH_(letras_(tot))}</i></div>
    <div class="lr-d">${dato('Recibido de', l.dueno)}${dato('Negocio', l.negocio)}${dato('Por', 'Licencia de uso · Gestión de Negocio VM')}${dato('Último pago', fechaLetras_(String(ult.fecha).slice(0, 10)))}</div>
    <table><thead><tr><th>Fecha</th><th>Concepto</th><th>Forma de pago</th><th class="n">Monto</th></tr></thead><tbody>${pagos.map(p => `<tr><td>${escH_(fechaCorta_(String(p.fecha).slice(0, 10)))}</td><td>${escH_(p.concepto)}${p.nota ? '<br><small>' + escH_(p.nota) + '</small>' : ''}</td><td>${escH_(p.metodo)}</td><td class="n">${escH_(M(Number(p.monto) || 0))}</td></tr>`).join('')}</tbody><tfoot>${saldo > 0 ? `<tr><td colspan="3">Valor de la licencia</td><td class="n">${escH_(M(Number(c.monto)))}</td></tr>` : ''}<tr><td colspan="3">Total recibido</td><td class="n">${escH_(M(tot))}</td></tr>${saldo > 0 ? `<tr class="sal"><td colspan="3">Saldo pendiente</td><td class="n">${escH_(M(saldo))}</td></tr>` : ''}</tfoot></table>`
      : '<p class="cdoc-np">Aún no hay pagos registrados.</p>'}
    ${String(c.texto || '').indexOf('compra el derecho de usar el programa') >= 0 ? '<div class="lr-n"><small>Estos pagos corresponden a la licencia de uso del programa. No incluyen la compra ni la propiedad del programa.</small></div>' : ''}
    <small class="cdoc-pie">Contrato Nº ${escH_(c.id)} · Generado el ${escH_(fechaLetras_(hoy_()))} con los pagos anotados por Molina Soluciones Digitales · WhatsApp +504 3313-0265 · Honduras</small></div>`;
}
function contratoPdf_(c, l) {
  try {
    const css = '<style>body{font-family:Arial,sans-serif;font-size:11pt;color:#222;margin:28px}h1{font-size:15pt;text-align:center;margin:18px 0}h2{font-size:13pt;margin:0 0 4px}p{line-height:1.5;text-align:justify;margin:0 0 9px}.cdoc-h{display:flex;justify-content:space-between;border-bottom:2px solid #222;padding-bottom:8px}.cdoc-h small,.cdoc-ref small{display:block;color:#555;font-size:9pt}.cdoc-ref{text-align:right}.cdoc-firmas{display:flex;gap:30px;margin:30px 0 24px}.cdoc-f{flex:1;text-align:center}.cdoc-f b,.cdoc-f small{display:block}.cdoc-f small{color:#555;font-size:9pt}.cdoc-img{height:80px;border-bottom:1px solid #222;display:flex;align-items:flex-end;justify-content:center;margin-bottom:6px}.cdoc-img img{max-height:76px;max-width:100%}.cdoc-pend{color:#999;font-style:italic;font-size:10pt;padding-bottom:10px}.cdoc-rec{border:1px solid #bbb;border-radius:8px;padding:14px 16px;page-break-inside:avoid}.cdoc-rec small{color:#555;font-size:9pt}table{width:100%;border-collapse:collapse;margin-top:10px;font-size:10pt}th,td{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left}th{font-size:9pt;color:#555;text-transform:uppercase}.n{text-align:right;white-space:nowrap}tfoot td{font-weight:bold;border-bottom:0}.sal td{color:#b00}.cdoc-pie{display:block;margin-top:10px}</style>';
    const html = '<!doctype html><html><head><meta charset="utf-8">' + css + '</head><body>' + contratoHtml_(c, l) + '</body></html>';
    const nombre = 'Contrato ' + String(l.negocio || '').replace(/[\\/:*?"<>|]/g, ' ') + ' ' + String(c.firmadoEl || c.fecha).slice(0, 10) + '.pdf';
    const f = carpeta_().createFile(Utilities.newBlob(html, 'text/html', nombre).getAs('application/pdf').setName(nombre));
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    return f.getId();
  } catch (e) { return ''; }
}
function contratoDe_(id, negocioId) {
  const c = mRows_('Contratos').find(x => x.id === String(id || '') && (!negocioId || x.negocioId === negocioId));
  if (!c) throw new Error('Ese contrato no existe');
  return c;
}
function panelContrato_(d) {
  const l = licDe_(d.id), acc = d.accion;
  if (acc === 'previa' || acc === 'crear') {
    const titulo = txt_(d.titulo, 120) || 'Contrato de licencia de uso · Gestión de Negocio VM';
    const texto = contratoTexto_(textoLargo_(d.texto || plantillas_().contrato, 12000), l, d);
    if (texto.length < 50) throw new Error('Escribe el texto del contrato');
    const monto = r2_(Number(d.monto) || 0), desde = /^\d{4}-\d{2}-\d{2}$/.test(String(d.desde || '')) ? d.desde : hoy_(), hasta = /^\d{4}-\d{2}-\d{2}$/.test(String(d.hasta || '')) ? d.hasta : '';
    if (hasta && hasta < desde) throw new Error('La fecha de vencimiento no puede ser antes del inicio');
    const c = { id: mId_('K'), negocioId: l.id, fecha: hoy_(), titulo: titulo, texto: texto, monto: monto, desde: desde, hasta: hasta, estado: 'pendiente', firma: '', firmadoEl: '', firmadoPor: '', huella: '', pdfId: '', creado: ahora_().replace('T', ' ') };
    if (acc === 'previa') return { html: contratoHtml_(c, l), texto: texto };
    if (contratosDe_(l.id).some(x => x.estado === 'pendiente')) throw new Error('Ya hay un contrato pendiente de firma. Anúlalo antes de crear otro.');
    mAppend_('Contratos', c);
    mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Contrato enviado a firma: ' + titulo + (monto > 0 ? ' · ' + money_(monto, { moneda: 'L' }) : '') });
    CacheService.getScriptCache().remove('L_' + l.id);
    return panelNegocio_({ id: l.id });
  }
  const c = contratoDe_(d.contratoId, l.id);
  if (acc === 'ver') return { contrato: contratoPublico_(c), html: contratoHtml_(c, l) };
  if (acc === 'anular') {
    if (c.estado === 'anulado') throw new Error('Ese contrato ya está anulado');
    if (c.estado === 'firmado' && !d.confirmar) throw new Error('Ese contrato ya está firmado. Confirma que quieres anularlo.');
    mSet_('Contratos', c, { estado: 'anulado' });
    mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'accion', fecha: ahora_().replace('T', ' '), nota: 'Contrato anulado: ' + c.titulo });
    return panelNegocio_({ id: l.id });
  }
  if (acc === 'pdf') { // vuelve a generar el PDF (por ejemplo, después de anotar más pagos)
    const pdfId = contratoPdf_(c, l); if (!pdfId) throw new Error('No se pudo generar el PDF en Drive');
    mSet_('Contratos', c, { pdfId: pdfId });
    return { contrato: contratoPublico_(Object.assign({}, c, { pdfId: pdfId })) };
  }
  throw new Error('Acción no válida');
}
function contratoVer_(u, d) {
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Los contratos solo existen en la versión multi-negocio');
  if (u.rol !== 'admin') throw new Error('Solo el administrador del negocio puede ver el contrato');
  const c = contratoDe_(d.id, NEG.id);
  if (c.estado === 'anulado') throw new Error('Ese contrato fue anulado');
  return { contrato: contratoPublico_(c), html: contratoHtml_(c, NEG.lic) };
}
function contratoFirmar_(u, d) {
  if (!MULTI_NEGOCIO || !NEG) throw new Error('Los contratos solo existen en la versión multi-negocio');
  if (u.rol !== 'admin') throw new Error('Solo el administrador del negocio puede firmar el contrato');
  const c = contratoDe_(d.id, NEG.id);
  if (c.estado === 'firmado') throw new Error('Este contrato ya está firmado');
  if (c.estado !== 'pendiente') throw new Error('Este contrato ya no está vigente');
  if (!d.acepto) throw new Error('Marca que leíste y aceptas el contrato');
  const firma = String(d.firma || '');
  if (firma.indexOf('data:image/') !== 0 || firma.length < 200) throw new Error('Dibuja tu firma en el recuadro');
  if (firma.length > 48000) throw new Error('La firma quedó muy grande. Bórrala y fírmala de nuevo con trazos más simples.');
  const nombre = txt_(d.nombre, 80) || u.nombre || NEG.lic.dueno, el = ahora_().replace('T', ' ');
  const huella = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, c.id + '|' + c.texto + '|' + firma + '|' + el, Utilities.Charset.UTF_8).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
  const upd = { estado: 'firmado', firma: firma, firmadoEl: el, firmadoPor: nombre, huella: huella };
  mSet_('Contratos', c, upd); Object.assign(c, upd);
  const pdfId = contratoPdf_(c, NEG.lic); if (pdfId) { mSet_('Contratos', c, { pdfId: pdfId }); c.pdfId = pdfId; }
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: NEG.id, tipo: 'accion', fecha: el, nota: 'Contrato firmado por ' + nombre + ': ' + c.titulo });
  return { contrato: contratoPublico_(c), html: contratoHtml_(c, NEG.lic), resumen: contratosResumen_(NEG.id) };
}

/* ===================== CONTRATOS POR ENLACE (Panel › Contratos) =====================
 * Para proyectos a medida: el cliente no usa el programa ni tiene cuenta. Vic crea el contrato en el Panel, manda el enlace
 * (…/contrato/#código de 64 letras) y el cliente escoge su forma de pago y firma con el dedo. Al firmar queda cerrado: con sus datos dentro del texto,
 * fecha, hora y huella digital. Los textos y precios de cada proyecto viven en la base de datos, nunca en este código (es público). */
const URL_CONTRATO = 'https://app.molinasoluciones.com/contrato/#';
const CENL_RAYA = '____________________';
function cenlHex_(t) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
function cenlOps_(c) { try { const l = JSON.parse(c.opciones || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function cenlPide_(c) { const t = String(c.texto || ''); return { identidad: t.indexOf('{identidad}') >= 0, domicilio: t.indexOf('{domicilio}') >= 0 }; }
// Lo que el cliente está leyendo: si Vic lo corrige mientras tanto, la firma no pasa y se le muestra el nuevo
function cenlRev_(c) { return cenlHex_([c.titulo, c.subtitulo, c.miIdentidad, c.texto, c.opciones].join('\n|\n')).slice(0, 16); }
function cenlTexto_(c) {
  const v = { cliente: c.firmadoPor || c.cliente, identidad: c.identidad, domicilio: c.domicilio, miidentidad: c.miIdentidad };
  return String(c.texto || '').replace(/\{(cliente|identidad|domicilio|miidentidad)\}/g, (_m, k) => v[k] || CENL_RAYA);
}
// Texto sencillo → documento: «PRIMERA · Objeto.» en negrita, renglones con «- » en lista, «| a | b |» en tabla, **negrita** y {opciones}
function cenlHtml_(c) {
  const neg = t => escH_(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'), firmado = !!c.firma, ops = cenlOps_(c);
  const opsHtml = ops.length ? '<div class="cx-ops">' + ops.map((o, i) => { const si = firmado && String(c.opcion) === String(i); return `<div class="cx-op${si ? ' si' : ''}"><i>${si ? '✓' : ''}</i><div><b>${escH_(o.t)}</b><span>${neg(o.d)}</span></div></div>`; }).join('') + '</div>' : '';
  const cuerpo = cenlTexto_(c).split(/\n\s*\n/).map(x => {
    x = x.trim(); if (!x) return ''; if (x === '{opciones}') return opsHtml;
    const ls = x.split('\n').map(z => z.trim());
    if (ls.every(z => /^- /.test(z))) return '<ul>' + ls.map(z => '<li>' + neg(z.slice(2)) + '</li>').join('') + '</ul>';
    if (ls.length > 1 && ls.every(z => /^\|.*\|$/.test(z))) { const f = ls.filter(z => !/^[|\s:-]+$/.test(z)).map(z => z.slice(1, -1).split('|').map(y => neg(y.trim()))); return '<div class="cx-tw"><table class="cx-t"><thead><tr>' + f[0].map(y => '<th>' + y + '</th>').join('') + '</tr></thead><tbody>' + f.slice(1).map(r => '<tr>' + r.map(y => '<td>' + y + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'; }
    const m = /^([A-ZÁÉÍÓÚÑ]+ · [^.\n]+\.)\s*/.exec(x);
    return m ? '<h2>' + escH_(m[1]) + '</h2>' + (x.length > m[0].length ? '<p>' + neg(x.slice(m[0].length)).replace(/\n/g, '<br>') + '</p>' : '') : '<p>' + neg(x).replace(/\n/g, '<br>') + '</p>';
  }).join('');
  return `<div class="cdoc cx"><div class="cdoc-h"><div><b>Molina Soluciones Digitales</b><small>WhatsApp +504 3313-0265 · molinasoluciones.com</small></div><div class="cdoc-ref"><small>Contrato Nº ${escH_(c.id)}</small><small>${escH_(fechaLetras_(String(c.fecha).slice(0, 10)))}</small></div></div>
    <h1>${escH_(c.titulo)}</h1>${c.subtitulo ? '<p class="cx-sub">' + escH_(c.subtitulo) + '</p>' : ''}${cuerpo}
    <div class="cdoc-firmas"><div class="cdoc-f"><div class="cdoc-img"><span style="font-family:cursive;font-size:17px">José Vicdonio Molina Izaguirre</span></div><b>José Vicdonio Molina Izaguirre</b><small>Molina Soluciones Digitales</small></div>
    <div class="cdoc-f ${firmado ? 'ok' : 'pend'}"><div class="cdoc-img">${firmado ? `<img src="${escH_(c.firma)}" alt="Firma">` : '<span class="cdoc-pend">Pendiente de firma</span>'}</div><b>${escH_(c.firmadoPor || c.cliente)}</b>${firmado ? `${c.identidad ? '<small>Identidad ' + escH_(c.identidad) + '</small>' : ''}<small>Firmado el ${escH_(fechaLetras_(String(c.firmadoEl).slice(0, 10)))} a las ${escH_(String(c.firmadoEl).slice(11, 16))}</small>` : ''}</div></div>
    ${firmado ? `<small class="cdoc-pie">Firmado por medio electrónico · Huella digital del documento: ${escH_(c.huella)}</small>` : ''}</div>`;
}
function cenlFila_(c) { const o = cenlOps_(c)[Number(c.opcion)]; return { id: c.id, estado: c.estado, fecha: c.fecha, cliente: c.cliente, whatsapp: c.whatsapp, titulo: c.titulo, subtitulo: c.subtitulo, firmadoPor: c.firmadoPor, firmadoEl: c.firmadoEl, visto: c.visto, opcion: c.estado !== 'borrador' && c.opcion !== '' && o ? o.t : '', url: c.estado === 'borrador' ? '' : URL_CONTRATO + c.token }; }
const CENL_BASE = `Entre MOLINA SOLUCIONES DIGITALES, representada por José Vicdonio Molina Izaguirre, con identidad {miidentidad}, en adelante «el Desarrollador», y {cliente}, con identidad {identidad} y domicilio en {domicilio}, en adelante «el Cliente», se celebra este contrato bajo las siguientes cláusulas.

PRIMERA · Objeto. El Desarrollador hará para el Cliente lo siguiente:

- Escriba aquí qué incluye el proyecto

SEGUNDA · Precio y forma de pago. El Cliente escoge una opción al firmar:

{opciones}

TERCERA · Entregas. Escriba aquí las fechas y qué incluye cada entrega.

CUARTA · Soporte. El soporte es la ayuda para que lo entregado siga funcionando. Incluye:

- Corregir fallas
- Responder dudas de uso por WhatsApp, en días y horas hábiles

QUINTA · Desarrollos nuevos. Todo lo que no esté en este contrato es un desarrollo nuevo y se cotiza aparte. El trabajo empieza solo cuando el Cliente acepta la cotización por escrito, que puede ser por WhatsApp.

SEXTA · Propiedad y licencia. El Cliente recibe el derecho de usar el programa, no la propiedad del programa. Su marca y su información son del Cliente.

SÉPTIMA · Acuerdos finales. Cualquier cambio a este contrato se hace por escrito y lo aceptan las dos partes. Ambas partes aceptan firmar por medio electrónico. La firma queda guardada con el nombre, la fecha, la hora y una huella digital del documento.`;
function panelContratosEnl_(d) {
  const l = mRows_('ContratosEnlace').slice().reverse(), ps = PropertiesService.getScriptProperties();
  if (Number(ps.getProperty('CONTR_ENL_NUEVOS') || 0)) ps.setProperty('CONTR_ENL_NUEVOS', '0');
  const mio = l.find(c => c.miIdentidad);
  return { lista: l.map(cenlFila_), base: CENL_BASE, miIdentidad: mio ? mio.miIdentidad : '' };
}
function cenlDe_(id) { const c = mRows_('ContratosEnlace').find(x => x.id === String(id || '')); if (!c) throw new Error('Ese contrato no existe'); return c; }
// Para usar de base un contrato firmado: se le quitan los datos de quien lo firmó
function cenlBase_(c) {
  let t = String(c.texto || ''); if (!c.firma) return t;
  [['domicilio', c.domicilio], ['identidad', c.identidad], ['cliente', c.firmadoPor], ['miidentidad', c.miIdentidad]].forEach(p => { if (p[1]) t = t.split(p[1]).join('{' + p[0] + '}'); });
  return t;
}
function cenlLeer_(d) {
  const ops = (Array.isArray(d.opciones) ? d.opciones : []).slice(0, 6).map(o => ({ t: txt_(o && o.t, 120), d: textoLargo_(o && o.d, 700) })).filter(o => o.t);
  const r = { cliente: txt_(d.cliente, 80), whatsapp: waNorm_(d.whatsapp).slice(0, 15), titulo: txt_(d.titulo, 120) || 'Contrato de desarrollo y licencia de uso', subtitulo: txt_(d.subtitulo, 160), miIdentidad: txt_(d.miIdentidad, 25), texto: textoLargo_(d.texto, 20000), opciones: ops.length ? JSON.stringify(ops) : '' };
  if (r.cliente.length < 2) throw new Error('Escribe el nombre del cliente');
  if (r.texto.length < 50) throw new Error('Escribe el texto del contrato');
  if (ops.length === 1) throw new Error('Escribe por lo menos dos formas de pago, o quítalas todas y ponla en el texto');
  if (ops.length && r.texto.indexOf('{opciones}') < 0) throw new Error('Deja {opciones} en el texto, en un renglón aparte: ahí salen las formas de pago');
  if (!ops.length && r.texto.indexOf('{opciones}') >= 0) throw new Error('El texto dice {opciones} pero no hay formas de pago. Agrégalas o quita esa palabra del texto.');
  return r;
}
function panelContratoEnl_(d) {
  const acc = String(d.accion || '');
  if (acc === 'previa') { const p = Object.assign({ id: 'borrador', fecha: hoy_(), estado: 'borrador' }, cenlLeer_(d)); return { html: cenlHtml_(p) }; }
  if (acc === 'guardar') {
    const r = cenlLeer_(d);
    if (d.enviar && r.texto.indexOf('{miidentidad}') >= 0 && !r.miIdentidad) throw new Error('Escribe tu número de identidad: sale en el contrato');
    let c;
    if (d.id) {
      c = cenlDe_(d.id);
      if (c.estado === 'firmado') throw new Error('Este contrato ya está firmado y no se puede cambiar');
      if (c.estado === 'anulado') throw new Error('Este contrato está anulado. Crea uno nuevo a partir de él.');
      if (d.enviar && c.estado === 'borrador') { r.estado = 'pendiente'; r.fecha = hoy_(); }
      if (c.estado === 'pendiente' && cenlRev_(Object.assign({}, c, r)) !== cenlRev_(c)) r.visto = '';
      mSet_('ContratosEnlace', c, r);
    } else {
      c = Object.assign({ id: mId_('CE'), token: (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), estado: d.enviar ? 'pendiente' : 'borrador', fecha: hoy_(), creado: ahora_() }, r);
      mAppend_('ContratosEnlace', c);
    }
    c = cenlDe_(c.id); return { fila: cenlFila_(c) };
  }
  const c = cenlDe_(d.id);
  if (acc === 'ver') return { fila: cenlFila_(c), html: cenlHtml_(c), datos: { cliente: c.cliente, whatsapp: c.whatsapp, titulo: c.titulo, subtitulo: c.subtitulo, miIdentidad: c.miIdentidad, texto: cenlBase_(c), opciones: cenlOps_(c) } };
  if (acc === 'anular') { if (c.estado !== 'anulado') mSet_('ContratosEnlace', c, { estado: 'anulado' }); return { fila: cenlFila_(cenlDe_(c.id)) }; }
  throw new Error('Acción no válida');
}
/* ---- Lado del cliente (público) ---- */
function cenlPorToken_(d, ip) {
  const c = CacheService.getScriptCache(), k = 'CEI_' + (ip || 'x') + '_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd'), n = Number(c.get(k) || 0);
  if (n >= 40) throw new Error('Demasiados intentos. Prueba mañana o escríbenos por WhatsApp.');
  const t = String(d && d.t || ''), r = /^[a-f0-9]{64}$/.test(t) ? mRows_('ContratosEnlace').find(x => x.token === t) : null;
  if (!r || r.estado === 'borrador') { c.put(k, String(n + 1), 90000); return null; }
  return r;
}
function cenlPublico_(c) {
  if (c.estado === 'anulado') return { estado: 'anulado' };
  const p = cenlPide_(c), f = c.estado === 'firmado';
  return { estado: c.estado, id: c.id, titulo: c.titulo, cliente: c.cliente, html: cenlHtml_(c), rev: cenlRev_(c), pide: f ? {} : p, opciones: f ? [] : cenlOps_(c), firmadoEl: c.firmadoEl };
}
function contratoEnlaceVer_(d, ip) {
  const c = cenlPorToken_(d, ip); if (!c) return { estado: 'no' };
  if (c.estado === 'pendiente' && !c.visto && !d.yo) mSet_('ContratosEnlace', c, { visto: ahora_().replace('T', ' ') });
  return cenlPublico_(c);
}
function contratoEnlaceFirmar_(d, ip) {
  const c = cenlPorToken_(d, ip); if (!c || c.estado === 'anulado') throw new Error('Este contrato ya no está vigente. Escríbenos por WhatsApp.');
  if (c.estado === 'firmado') throw new Error('Este contrato ya está firmado');
  if (String(d.rev || '') !== cenlRev_(c)) throw new Error('CAMBIO|El contrato tuvo un cambio mientras lo leías. Revísalo otra vez antes de firmar.');
  const ops = cenlOps_(c), p = cenlPide_(c), op = String(d.opcion === undefined || d.opcion === null ? '' : d.opcion);
  if (ops.length && !(/^\d$/.test(op) && ops[Number(op)])) throw new Error('Escoge tu forma de pago');
  const nombre = txt_(d.nombre, 80), ident = txt_(d.identidad, 25), dom = txt_(d.domicilio, 160);
  if (nombre.length < 5 || nombre.indexOf(' ') < 0) throw new Error('Escribe tu nombre completo');
  if (p.identidad && (ident.replace(/[^0-9A-Za-z]/g, '').length < 6 || !/^[0-9A-Za-z -]+$/.test(ident))) throw new Error('Escribe tu número de identidad completo');
  if (p.domicilio && dom.length < 5) throw new Error('Escribe tu domicilio');
  if (d.leido !== true || d.acepto !== true) throw new Error('Marca las dos casillas para poder firmar');
  const firma = String(d.firma || '');
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(firma) || firma.length < 200) throw new Error('Dibuja tu firma en el recuadro');
  if (firma.length > 48000) throw new Error('La firma quedó muy grande. Bórrala y fírmala de nuevo con trazos más simples.');
  const el = ahora_().replace('T', ' '), upd = { estado: 'firmado', opcion: ops.length ? op : '', firma: firma, firmadoPor: nombre, identidad: p.identidad ? ident : '', domicilio: p.domicilio ? dom : '', firmadoEl: el, visto: c.visto || el };
  const f = Object.assign({}, c, upd); upd.texto = f.texto = cenlTexto_(f); // el texto queda con los datos puestos
  upd.huella = f.huella = cenlHex_([f.id, f.titulo, f.subtitulo, f.texto, f.opciones, f.opcion, nombre, f.identidad, f.domicilio, firma, el].join('|'));
  mSet_('ContratosEnlace', c, upd);
  const ps = PropertiesService.getScriptProperties(); ps.setProperty('CONTR_ENL_NUEVOS', String(Number(ps.getProperty('CONTR_ENL_NUEVOS') || 0) + 1));
  return cenlPublico_(f);
}

/* ---- Soporte: chat del negocio con el administrador ---- */
function sopPublico_(c, lado) {
  return { id: c.id, negocioId: c.negocioId, negocio: c.negocio, dueno: c.dueno, whatsapp: c.whatsapp, motivo: c.motivo, motivoT: MOTIVOS[c.motivo] || c.motivo, modulo: c.modulo, estado: c.estado || 'abierto', version: c.version, diaPrueba: c.diaPrueba,
    ultimo: c.ultimo, ultimoTexto: c.ultimoTexto, deCliente: String(c.deCliente) === 'true', sinLeer: Number(lado === 'adm' ? c.sinLeerAdm : c.sinLeerCli) || 0, creado: c.creado };
}
function sopMsgs_(id) { return mRows_('SoporteMsg').filter(m => m.chatId === id).sort((a, b) => a.fecha < b.fecha ? -1 : 1).map(m => ({ id: m.id, de: m.de, texto: m.texto, foto: m.foto || '', quien: m.quien, fecha: m.fecha })); }
function fotoChat_(f) { f = String(f || ''); if (!f) return ''; if (f.indexOf('data:image/') !== 0 || f.length > 48000) throw new Error('La captura es muy grande. Prueba con una más pequeña.'); return f; }
function soporteCrear_(u, d) {
  if (!MULTI_NEGOCIO || !NEG) throw new Error('El chat con el administrador solo funciona en la versión multi-negocio');
  const motivo = own_(MOTIVOS, d.motivo) ? d.motivo : 'otro', texto = String(d.texto || '').trim().slice(0, 800);
  if (texto.length < 3) throw new Error('Cuéntanos qué pasó');
  if (mRows_('Soporte').filter(c => c.negocioId === NEG.id && c.estado !== 'resuelto').length >= 5) throw new Error('Ya tienes 5 conversaciones abiertas. Continúa en una de ellas.');
  const foto = fotoChat_(d.foto); // si la captura no sirve, no queda una conversación vacía
  const f = ahora_().replace('T', ' '), lic = NEG.lic, id = mId_('T');
  const c = { id: id, negocioId: NEG.id, negocio: lic.negocio, dueno: u.nombre || lic.dueno, whatsapp: lic.whatsapp, motivo: motivo, modulo: txt_(d.modulo, 40), estado: 'abierto', version: txt_(d.version, 12),
    diaPrueba: licNegocio_(lic).estado === 'prueba' ? diaPrueba_(lic) : '', ultimo: f, ultimoTexto: texto.slice(0, 120), deCliente: true, sinLeerAdm: 1, sinLeerCli: 0, creado: f };
  mAppend_('Soporte', c);
  mAppend_('SoporteMsg', { id: mId_('M'), chatId: id, de: 'cli', texto: texto, foto: foto, quien: u.nombre || '', fecha: f });
  return { chat: sopPublico_(c, 'cli'), mensajes: sopMsgs_(id) };
}
function soporteLista_(u) {
  if (!MULTI_NEGOCIO || !NEG) return [];
  return mRows_('Soporte').filter(c => c.negocioId === NEG.id).sort((a, b) => a.ultimo < b.ultimo ? 1 : -1).map(c => sopPublico_(c, 'cli'));
}
function sopDe_(id, negocioId) { const c = mRows_('Soporte').find(x => x.id === id && (!negocioId || x.negocioId === negocioId)); if (!c) throw new Error('Esta conversación ya no existe'); return c; }
function soporteVer_(u, d) {
  const c = sopDe_(d.id, NEG ? NEG.id : '');
  if (Number(c.sinLeerCli) > 0) { mSet_('Soporte', c, { sinLeerCli: 0 }); c.sinLeerCli = 0; }
  return { chat: sopPublico_(c, 'cli'), mensajes: sopMsgs_(c.id) };
}
function soporteEnviar_(u, d) {
  const c = sopDe_(d.id, NEG ? NEG.id : ''), texto = String(d.texto || '').trim().slice(0, 800);
  if (!texto && !d.foto) throw new Error('Escribe tu mensaje');
  const f = ahora_().replace('T', ' ');
  mAppend_('SoporteMsg', { id: mId_('M'), chatId: c.id, de: 'cli', texto: texto, foto: fotoChat_(d.foto), quien: u.nombre || '', fecha: f });
  mSet_('Soporte', c, { ultimo: f, ultimoTexto: (texto || '📷 Captura').slice(0, 120), deCliente: true, sinLeerAdm: (Number(c.sinLeerAdm) || 0) + 1, sinLeerCli: 0, estado: 'abierto' });
  return soporteVer_(u, { id: c.id });
}
function panelSoporte_() { return mRows_('Soporte').sort((a, b) => a.ultimo < b.ultimo ? 1 : -1).map(c => sopPublico_(c, 'adm')); }
function panelSoporteVer_(d) {
  const c = sopDe_(d.id);
  if (Number(c.sinLeerAdm) > 0) { mSet_('Soporte', c, { sinLeerAdm: 0 }); c.sinLeerAdm = 0; }
  const l = mRows_('Licencias').find(x => x.id === c.negocioId);
  return { chat: sopPublico_(c, 'adm'), mensajes: sopMsgs_(c.id), negocio: l ? panelFicha_(l, mRows_('Seguimiento')) : null };
}
function panelSoporteResponder_(d) {
  const c = sopDe_(d.id), texto = String(d.texto || '').trim().slice(0, 800);
  if (!texto) throw new Error('Escribe tu respuesta');
  const f = ahora_().replace('T', ' ');
  mAppend_('SoporteMsg', { id: mId_('M'), chatId: c.id, de: 'adm', texto: texto, foto: '', quien: 'Soporte', fecha: f });
  mSet_('Soporte', c, { ultimo: f, ultimoTexto: texto.slice(0, 120), deCliente: false, sinLeerAdm: 0, sinLeerCli: (Number(c.sinLeerCli) || 0) + 1 });
  return panelSoporteVer_({ id: c.id });
}
function panelSoporteEstado_(d) { const c = sopDe_(d.id); mSet_('Soporte', c, { estado: d.estado === 'resuelto' ? 'resuelto' : 'abierto' }); return panelSoporteVer_({ id: c.id }); }

/* ---- Correo diario al administrador: a quién contactar y soporte pendiente ---- */
function resumenPanelDiario() {
  const r = panelResumen_(), P = r.plantillas;
  const correo = PropertiesService.getScriptProperties().getProperty('PANEL_CORREO') || Session.getEffectiveUser().getEmail();
  const sop = mRows_('Soporte').filter(c => Number(c.sinLeerAdm) > 0);
  if (!r.contactar.length && !sop.length) return;
  const wa = (x, t) => 'https://wa.me/' + x.whatsapp + '?text=' + encodeURIComponent(String(P[t] || '').replace(/\{dueno\}/g, String(x.dueno || '').split(' ')[0]).replace(/\{negocio\}/g, x.negocio));
  const T = { dia3: 'Día 3 de prueba · ¿qué tal?', vence: 'Vence mañana', inactivo: 'Sin entrar hace días', vencida: 'Prueba vencida' };
  const e = t => String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let h = '<h2 style="font-family:sans-serif">Gestión de Negocio VM · ' + r.hoy + '</h2>';
  h += '<p style="font-family:sans-serif">Activos ' + r.kpis.activos + ' · En prueba ' + r.kpis.prueba + ' · Vencidos ' + r.kpis.vencidos + ' · Ingresos del mes L ' + r.kpis.ingresosMes + '</p>';
  if (r.contactar.length) h += '<h3 style="font-family:sans-serif">Para contactar hoy</h3><ul style="font-family:sans-serif">' + r.contactar.map(x => '<li><b>' + e(x.negocio) + '</b> (' + e(x.dueno) + ') · ' + T[x.contactar] + ' · <a href="' + e(wa(x, x.contactar)) + '">WhatsApp</a></li>').join('') + '</ul>';
  if (sop.length) h += '<h3 style="font-family:sans-serif">Soporte sin responder</h3><ul style="font-family:sans-serif">' + sop.map(c => '<li><b>' + e(c.negocio) + '</b> · ' + e(MOTIVOS[c.motivo] || c.motivo) + (c.modulo ? ' · ' + e(c.modulo) : '') + ': ' + e(c.ultimoTexto) + '</li>').join('') + '</ul>';
  h += '<p style="font-family:sans-serif"><a href="' + URL_APP + '?panel">Abrir el Panel Molina</a></p>';
  MailApp.sendEmail({ to: correo, subject: 'Negocio VM · ' + r.contactar.length + ' por contactar · ' + sop.length + ' en soporte', htmlBody: h });
}
// Ejecútala una vez: el resumen llega cada mañana a las 7
function instalarResumenDiario() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'resumenPanelDiario').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('resumenPanelDiario').timeBased().everyDays(1).atHour(7).create();
  Logger.log('Listo: el resumen del panel llegará cada día a las 7 a. m.');
}

/* ===================== CATÁLOGOS (productos, clientes, proveedores) ===================== */

function guardar_(u, d) {
  const ent = d.entidad;
  if (ent === 'Config') {
    req_(u, ['admin']);
    const reg = {};
    Object.keys(d.registro || {}).forEach(k => { if (CONFIG_EDITABLE.indexOf(k) >= 0) reg[k] = String(d.registro[k]); });
    { if (SUC_REQ && tiendaAsignada_(u, tiendasAct_())) throw new Error('Esto solo lo puede cambiar el dueño del negocio'); // con sucursales, lo de todo el negocio es del dueño
      const actC = girosActivos_(), cfg0 = config_(), enc = tiendaAsignada_(u, actC);
      if (enc) { // encargado: solo enciende o apaga su tienda en la página y sus funciones
        Object.keys(reg).forEach(k => { if (k !== 'tiendaOff' && k !== 'modTiendas') delete reg[k]; });
        if (!Object.keys(reg).length) throw new Error('Esto solo lo puede cambiar el dueño del negocio');
      }
      if (reg.tiendaOff !== undefined) {
        const quiere = reg.tiendaOff.split(',').filter(g => actC.indexOf(g) >= 0);
        let off = String(cfg0.tiendaOff || '').split(',').filter(g => actC.indexOf(g) >= 0);
        if (enc) { off = off.filter(g => g !== enc); if (quiere.indexOf(enc) >= 0) off.push(enc); } else off = quiere;
        if (actC.length > 1 && off.length >= actC.length) throw new Error('Deja al menos una tienda en tu página. Para no recibir pedidos apaga «Tienda abierta».');
        reg.tiendaOff = off.join(',');
      }
      if (reg.modTiendas !== undefined) { // { módulo: [tiendas] }; la casilla general queda encendida si está en alguna tienda
        const q = parseJ_(reg.modTiendas, {}) || {}, mt = parseJ_(cfg0.modTiendas, {}) || {}, out = {};
        MODULOS_SRV.forEach(k => {
          const antes = Array.isArray(mt[k]) ? mt[k].filter(g => actC.indexOf(g) >= 0) : cfg0[k] === 'si' ? actC.slice() : [];
          let l = antes;
          if (Array.isArray(q[k])) { const pide = q[k].filter(g => actC.indexOf(g) >= 0); l = enc ? antes.filter(g => g !== enc).concat(pide.indexOf(enc) >= 0 ? [enc] : []) : pide; }
          out[k] = l.filter((g, i) => l.indexOf(g) === i);
          if (Array.isArray(q[k]) || Array.isArray(mt[k])) reg[k] = out[k].length ? 'si' : '';
        });
        reg.modTiendas = JSON.stringify(out);
      }
    }
    if (reg.tiendaSecciones !== undefined) { // catálogo: { categoría: { c: color, f: foto } }
      const o = parseJ_(reg.tiendaSecciones, {}), out = {};
      Object.keys(o || {}).slice(0, 40).forEach(k => { const x = o[k] || {}, c = /^#[0-9a-f]{6}$/i.test(String(x.c || '')) ? String(x.c) : '', f = x.f && (String(x.f).indexOf('data:image/') === 0 ? String(x.f).length <= 160000 : fotoPropia_(String(x.f))) ? String(x.f) : '', t = txt_(x.t, 60); if (c || f || t) out[txt_(k, 40)] = { c: c, f: f, t: t }; });
      reg.tiendaSecciones = JSON.stringify(out);
    }
    Object.keys(reg).forEach(k => { if (k !== 'logo' && k !== 'duenoFoto' && k !== 'tiendaPortada' && k !== 'vetFirma' && k !== 'tiendaSecciones' && reg[k].length > 3000) throw new Error('Uno de los textos es demasiado largo'); });
    if (reg.vetFirma && (reg.vetFirma.length > 48000 || reg.vetFirma.indexOf('data:image/') !== 0)) throw new Error('La firma no es válida. Súbela de nuevo.');
    if (reg.vacAviso !== undefined) reg.vacAviso = String(Math.max(1, Math.min(30, parseInt(reg.vacAviso, 10) || 7)));
    if (reg.duenoFoto && (reg.duenoFoto.length > 48000 || reg.duenoFoto.indexOf('data:image/') !== 0)) throw new Error('La foto del propietario no es válida. Súbela de nuevo.');
    if (reg.tiendaPortada !== undefined) {
      const prev = config_().tiendaPortada;
      if (reg.tiendaPortada && !(reg.tiendaPortada.indexOf('data:image/') === 0 ? reg.tiendaPortada.length <= 160000 : fotoPropia_(reg.tiendaPortada))) throw new Error('La foto de portada no es válida. Súbela de nuevo.');
      if (prev && prev !== reg.tiendaPortada) borrarFoto_(prev);
    }
    ['tiendaAbre', 'tiendaCierra'].forEach(k => { if (reg[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reg[k])) throw new Error('Escribe la hora con el formato 08:00'); });
    // Cobros en línea: el enlace de pago es del banco o PixelPay del negocio (el dinero llega directo a su cuenta)
    if (reg.tiendaEnlacePago !== undefined) { const t = reg.tiendaEnlacePago.trim();
      if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^https?:\/\//i.test(t)) throw new Error('El enlace de pago debe ser una dirección web (https://…)');
      if (t && !/^https:\/\/[^\s"'<>]+$/i.test(/^https?:\/\//i.test(t) ? t.replace(/^http:/i, 'https:') : 'https://' + t)) throw new Error('El enlace de pago debe ser una dirección web (https://…)');
      reg.tiendaEnlacePago = !t ? '' : (/^https?:\/\//i.test(t) ? t.replace(/^http:/i, 'https:') : 'https://' + t).slice(0, 400); }
    if (reg.tiendaTigo !== undefined) reg.tiendaTigo = txt_(reg.tiendaTigo, 120);
    // Tiendas Catrachas (directorio público): ciudad y frase corta
    if (reg.dirOn !== undefined) reg.dirOn = reg.dirOn === 'si' ? 'si' : 'no';
    if (reg.dirCiudad !== undefined) reg.dirCiudad = txt_(reg.dirCiudad, 40);
    // Montos de la configuración: se guardan como número aunque se escriban «1,500» o «L 500» (antes la Caja los contaba como 0)
    ['fondoCaja'].forEach(k => { if (reg[k] !== undefined) { const n = Number(String(reg[k]).replace(/[^0-9.\-]/g, '')); reg[k] = String(isFinite(n) && n > 0 ? r2_(n) : 0); } });
    if (reg.dirFrase !== undefined) reg.dirFrase = txt_(reg.dirFrase, 80);
    // Con Tiendas Catrachas encendido no se puede guardar esa sección sin ciudad (los negocios viejos sin ciudad siguen saliendo como «Honduras» hasta que la escriban)
    if (reg.dirCiudad !== undefined && (reg.dirCiudad.match(/[a-záéíóúüñ]/gi) || []).length < 3 && (reg.dirOn !== undefined ? reg.dirOn : config_().dirOn) === 'si') throw new Error('Escribe la ciudad de tu negocio: con ella te encuentran en Tiendas Catrachas.');
    if (reg.tiendaPagos !== undefined) reg.tiendaPagos = reg.tiendaPagos.split(',').filter(x => ['Efectivo', 'Transferencia', 'Tarjeta', 'Tigo Money'].indexOf(x) >= 0).join(',') || 'Efectivo';
    if (reg.tiendaMapa) { const t = reg.tiendaMapa.trim(); if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^https?:\/\//i.test(t)) throw new Error('El enlace de Google Maps debe ser una dirección web (https://…)'); reg.tiendaMapa = /^https?:\/\//i.test(t) ? t : 'https://' + t; }
    if (reg.nombre !== undefined && !txt_(reg.nombre)) throw new Error('Escribe el nombre del negocio');
    if (reg.isv !== undefined && !(Number(reg.isv) >= 0 && Number(reg.isv) < 1)) throw new Error('ISV no válido');
    if (reg.tienda === 'si' && !plus_()) throw new Error('La tienda en línea es parte del plan Plus');
    if (reg.tiendaFuente !== undefined && ['elegante', 'moderna', 'clasica', 'amigable', 'urbana', 'manuscrita'].indexOf(reg.tiendaFuente) < 0) reg.tiendaFuente = 'elegante';
    if (reg.tiendaDiseno !== undefined && DISENOS_T.indexOf(reg.tiendaDiseno) < 0) reg.tiendaDiseno = '';
    if (reg.tiendaModo !== undefined && ['auto', 'claro', 'oscuro'].indexOf(reg.tiendaModo) < 0) reg.tiendaModo = 'auto';
    const c = guardarConfig_(reg);
    if (MULTI_NEGOCIO && NEG && reg.nombre) { try { mSet_('Licencias', NEG.lic, { negocio: txt_(reg.nombre, 60) }); CacheService.getScriptCache().remove('L_' + NEG.id); } catch (e) {} }
    return sinInternos_(c);
  }
  if (!own_(ESCRITURA, ent)) throw new Error('Entidad no válida');
  req_(u, ESCRITURA[ent]);
  const r = Object.assign({}, d.registro || {});
  const prev = r.id ? rows_(ent).find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('El registro ya no existe');
  if (ent === 'Productos') delete r.sucursal; // de quién es el producto lo decide el servidor
  if (ent === 'Productos' && LOC_STOCK) { // en una sucursal: su precio va aparte; de los productos de la principal solo cambia su precio; los suyos los maneja completos
    if (prev && r.precioSuc !== undefined) precioSuc_(LOC_STOCK, prev.id, r.precioSuc);
    delete r.precioSuc;
    if (LOC_VER && prev && prev.sucursal !== LOC_VER) return rows_('Productos').find(p => p.id === prev.id);
    if (LOC_VER && !prev) {
      const cod = String(r.codigo || '').trim().toLowerCase(), dup = cod && conLocal_('', () => rows_('Productos')).find(p => !p.sucursal && p.activo && String(p.codigo || '').trim().toLowerCase() === cod);
      if (dup) throw new Error('El código ' + r.codigo + ' ya es de «' + dup.nombre + '» de la principal: pídele que te lo envíe (o cárgalo en la carga inicial)');
      r.sucursal = LOC_VER; // lo que crea la sucursal es solo de ella
    }
  }
  if (r.nombre !== undefined) r.nombre = txt_(r.nombre, 80);
  if (!prev && !r.nombre) throw new Error('El nombre es obligatorio');
  if (!prev) { r.creado = ahora_(); if (r.activo === undefined) r.activo = true; }
  if (ent === 'Cuentas') {
    if (r.plataforma !== undefined) r.plataforma = txt_(r.plataforma, 40);
    if (!prev && !r.plataforma) throw new Error('Elige la plataforma');
    ['correo', 'clave', 'nota'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], k === 'nota' ? 200 : 80); });
    if (r.perfiles !== undefined) { r.perfiles = Math.max(1, Math.min(20, parseInt(r.perfiles, 10) || 1)); if (prev && r.perfiles < Number(prev.perfiles)) { const oc = ocupados_()[prev.id] || {}; if (Object.keys(oc).some(p => Number(p) > r.perfiles)) throw new Error('Hay perfiles vendidos con un número mayor; no se puede reducir'); } }
    if (r.costo !== undefined) r.costo = r2_(r.costo);
    if (r.vence !== undefined && r.vence && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.vence))) r.vence = '';
    return upsert_('Cuentas', r);
  }
  if (ent === 'Productos') {
    // Bodega con tienda asignada: solo sus productos y solo en su tienda (igual que precios_ y ajusteStock_)
    const actP = girosActivos_(), fija = tiendaAsignada_(u, actP);
    if (fija) {
      if (prev && giroDeProd_(prev, actP) !== fija) throw new Error('«' + prev.nombre + '» es de otra tienda');
      if (r.giro !== undefined && r.giro && r.giro !== fija) throw new Error('Solo puedes crear productos en tu tienda (' + GIROS[fija].n + ')');
      if (!prev && !r.giro) r.giro = fija;
    }
    if (r.codigo !== undefined) r.codigo = txt_(r.codigo, 40);
    // El código repetido solo se revisa si el producto es nuevo o si le cambian el código (si dos ya lo comparten, igual se pueden editar)
    if (r.codigo && (!prev || String(prev.codigo || '').toLowerCase() !== r.codigo.toLowerCase())) {
      const dupC = prodsGiro_().find(p => p.codigo && String(p.codigo).toLowerCase() === r.codigo.toLowerCase() && p.id !== r.id);
      if (dupC) throw new Error('El código ' + r.codigo + ' ya es de «' + dupC.nombre + '». Cámbialo o déjalo en blanco.');
    }
    if (!prev && !r.codigo) r.codigo = codigoAuto_(r.giro && actP.indexOf(r.giro) >= 0 ? r.giro : giroDeProd_(r, actP)); // sin código → prefijo del giro + número
    if (r.categoria !== undefined) r.categoria = txt_(r.categoria, 40) || 'General';
    if (!prev && !r.categoria) r.categoria = 'General';
    if (r.tipo !== undefined && ['producto','servicio'].indexOf(r.tipo) < 0) r.tipo = 'producto';
    if (!prev && !r.tipo) r.tipo = 'producto';
    if (r.dura !== undefined) { const m = Math.floor(Number(r.dura) || 0); r.dura = m >= 5 && m <= 480 ? String(m) : ''; } // 1.9.140: cuánto dura el servicio (salón)
    ['precio','costo','stockMin','margen'].forEach(k => { if (r[k] !== undefined) { r[k] = k === 'costo' ? r4_(r[k]) : r2_(r[k]); if (r[k] < 0) throw new Error('Los montos no pueden ser negativos'); } });
    if (prev && r.tipo && r.tipo !== prev.tipo && Math.abs(prev.stock) > 0.0005) throw new Error('«' + prev.nombre + '» todavía tiene existencias (' + prev.stock + '). Déjalas en cero con un ajuste antes de cambiar si controla existencias.');
    if (r.tasaIsv !== undefined && ['', '0', '15', '18'].indexOf(String(r.tasaIsv)) < 0) r.tasaIsv = '';
    delete r.isv;
    // Fotos: principal, segunda y las demás (fotosMas). Solo se revisan las nuevas; al bajar el límite, las que ya tenía se quedan
    if (r.foto !== undefined || r.foto2 !== undefined || r.fotosMas !== undefined) {
      const antes = fotosProd_(prev), pv = prev || {}, fs = fotosProd_({ foto: r.foto !== undefined ? r.foto : pv.foto, foto2: r.foto2 !== undefined ? r.foto2 : pv.foto2, fotosMas: r.fotosMas !== undefined ? r.fotosMas : pv.fotosMas })
        .map(String).filter((f, i, l) => l.indexOf(f) === i), nuevas = fs.filter(f => antes.indexOf(f) < 0);
      nuevas.forEach(f => {
        if (f.length > 60000) throw new Error('La foto es muy pesada');
        if (!plus_()) throw new Error('Las fotos de productos son parte del plan Plus');
        if (!fotoPropia_(f)) throw new Error('La foto no es válida. Súbela de nuevo.');
      });
      const mx = maxFotosDe_(NEG && NEG.lic);
      if (nuevas.length && fs.length > mx) throw new Error('Tu negocio puede poner ' + mx + (mx === 1 ? ' foto' : ' fotos') + ' por producto. Para tener más, escríbenos a Molina Soluciones Digitales por WhatsApp (3313-0265).');
      if (nuevas.length) r.fotoFecha = ahora_();
      r.foto = fs[0] || ''; r.foto2 = fs[1] || ''; r.fotosMas = fs.slice(2).join('|'); // sin principal, la siguiente pasa a serlo
    }
    if (r.foto === '') r.fotoFecha = '';
    if (r.opciones !== undefined) r.opciones = opciones_(r.opciones);
    if (r.plataforma !== undefined) r.plataforma = txt_(r.plataforma, 40);
    if (r.entrega !== undefined) r.entrega = r.entrega === 'cuenta' ? 'cuenta' : (r.entrega ? 'perfil' : '');
    if (r.incluye !== undefined) r.incluye = incluye_(r.incluye).map(x => x.plataforma + ':' + x.n).join('|');
    if (r.caduca !== undefined && r.caduca && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.caduca))) r.caduca = '';
    if (r.garantia !== undefined) r.garantia = Math.max(0, Math.min(3650, parseInt(r.garantia, 10) || 0));
    // Vitaminas: cuántos días rinde una unidad (para avisar la recompra). Los lotes solo cambian con loteAgregar/loteBaja y el inventario
    if (r.rinde !== undefined) r.rinde = Math.max(0, Math.min(3650, parseInt(r.rinde, 10) || 0));
    delete r.lotes;
    // Repuestos: nº de parte, código alterno, marca del repuesto y a qué vehículos le queda
    ['parte', 'alterno', 'marcaRep'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 40); });
    if (r.compat !== undefined) r.compat = compat_(r.compat);
    // Restaurante: el producto que se compra entero se despieza (pollo → pechugas, piernas…) y el plato descuenta sus piezas
    if (r.despiece !== undefined) r.despiece = despieceLimpio_(r.despiece, r.id);
    if (r.receta !== undefined) r.receta = recetaLimpia_(r.receta, r.id);
    if (r.paquete !== undefined) r.paquete = Math.max(0, Math.min(100000, parseInt(r.paquete, 10) || 0)); // se compra por paquete: cuántas unidades trae normalmente
    if (r.recetaExtra !== undefined) { r.recetaExtra = r2_(Number(r.recetaExtra) || 0); if (r.recetaExtra < 0) throw new Error('Los montos no pueden ser negativos'); }
    { const rc = r.receta !== undefined ? r.receta : prev ? prev.receta : '', ex = r.recetaExtra !== undefined ? r.recetaExtra : prev ? Number(prev.recetaExtra) || 0 : 0;
      if (rc || (r.recetaExtra !== undefined && ex > 0)) r.costo = costoReceta_({ receta: rc, recetaExtra: ex }); }
    // Catálogo: subcategoría, frase destacada, beneficios y precio especial desde N piezas
    if (r.sub !== undefined) r.sub = txt_(r.sub, 40);
    if (r.lema !== undefined) r.lema = txt_(r.lema, 90);
    if (r.puntos !== undefined) r.puntos = String(r.puntos || '').split('|').map(x => txt_(x, 80)).filter(Boolean).slice(0, 6).join('|');
    if (r.precioEsp !== undefined) { r.precioEsp = r2_(Number(r.precioEsp) || 0); if (r.precioEsp < 0) throw new Error('Los montos no pueden ser negativos'); }
    if (r.minEsp !== undefined) r.minEsp = Math.max(0, Math.min(999, parseInt(r.minEsp, 10) || 0));
    { const pe = r.precioEsp !== undefined ? r.precioEsp : prev ? prev.precioEsp : 0, me = r.minEsp !== undefined ? r.minEsp : prev ? prev.minEsp : 0, pr = r.precio !== undefined ? r.precio : prev ? prev.precio : 0;
      if (pe > 0 && me < 2) throw new Error('Escribe desde cuántas piezas vale el precio especial (2 o más)');
      if (pe > 0 && pr > 0 && pe >= pr) throw new Error('El precio especial debe ser menor que el precio normal'); }
    // Existencia y precio por opción: { «Tono: Nude 1»: { s: existencia, p: precio (0 = el normal) } }
    let varQuiere = null;
    if (r.variantes !== undefined) {
      if (!r.variantes) r.variantes = '';
      else {
        const o = typeof r.variantes === 'object' ? r.variantes : parseJ_(r.variantes, null);
        if (!o || typeof o !== 'object') throw new Error('Las existencias por opción no son válidas');
        const base = { nombre: r.nombre || (prev && prev.nombre) || '', opciones: r.opciones !== undefined ? r.opciones : prev ? prev.opciones : '' };
        const combos = combosDe_(base), Vp = prev ? varsDe_(prev) || {} : {}, V = {};
        if (!combos.length) throw new Error('Para llevar existencias por opción, primero escribe las opciones (tono, talla…)');
        combos.forEach(k => { const x = o[k] || {}, pr = r2_(Number(x.p) || 0); if (pr < 0) throw new Error('Los montos no pueden ser negativos'); V[k] = { s: Vp[k] ? Number(Vp[k].s) || 0 : 0, p: pr }; });
        varQuiere = {}; combos.forEach(k => { const n = Number((o[k] || {}).s); varQuiere[k] = isFinite(n) && n >= 0 ? r3_(n) : V[k].s; });
        r.variantes = JSON.stringify(V);
      }
    }
    if (r.giro !== undefined) r.giro = own_(GIROS, r.giro) && girosActivos_().indexOf(r.giro) > 0 ? r.giro : ''; // vacío = giro principal
    // Las existencias solo cambian con compras, ventas y ajustes (queda registrado)
    const stockIni = r.stock;
    delete r.stock;
    if (!prev) r.stock = 0;
    if (r.tienda === undefined && !prev) r.tienda = true;
    // Unificar la categoría con las existentes (evita "Bebidas" y "bebidas")
    if (r.categoria) { const ex = rows_('Productos').find(p => p.categoria.toLowerCase() === r.categoria.toLowerCase()); if (ex) r.categoria = ex.categoria; }
    if (prev && r.foto !== undefined) { const quedan = fotosProd_(r); fotosProd_(prev).forEach(f => { if (quedan.indexOf(f) < 0) borrarFoto_(f); }); } // borra solo las que ya no usa (cambiar el orden no borra nada)
    let g = upsert_('Productos', r);
    if (LOC_STOCK) g = rows_('Productos').find(p => p.id === g.id) || g; // en una sucursal: la existencia (y por opción) es la de la sucursal
    if (prev && r.costo !== undefined && Math.abs((Number(prev.costo) || 0) - r.costo) > 0.00005) refrescarRecetas_([g.id]); // los platos que llevan esta pieza toman su costo nuevo
    // Las existencias por opción se dejan como las escribió, y el total del producto queda igual a la suma (con su movimiento de inventario)
    if (varQuiere && g.tipo === 'producto') {
      const V = varsDe_(g) || {}, mov = {}; let suma = 0, dv = 0;
      Object.keys(varQuiere).forEach(k => { const d0 = r3_(varQuiere[k] - (V[k] ? Number(V[k].s) || 0 : 0)); suma = r3_(suma + varQuiere[k]); if (d0) { mov[g.id + SEPV + k] = d0; dv = r3_(dv + d0); } });
      const resto = r3_(suma - (Number(g.stock) || 0) - dv); if (resto) mov[g.id] = resto;
      if (Object.keys(mov).length) moverStock_(mov, prev ? 'ajuste' : 'inicial', '', u, prev ? 'Existencias por opción' : 'Existencia inicial');
      return rows_('Productos').find(p => p.id === g.id);
    }
    if (!prev && g.tipo === 'producto' && Number(stockIni) > 0) {
      if (modOn_('lotes') && /^\d{4}-\d{2}-\d{2}$/.test(String(g.caduca || ''))) LOTE_ENT[g.id] = { l: 'Lote 1', v: String(g.caduca) };
      moverStock_({ [g.id]: r3_(stockIni) }, 'inicial', '', u, 'Existencia inicial');
      return rows_('Productos').find(p => p.id === g.id);
    }
    return g;
  }
  if (ent === 'Clientes' && r.equipo !== undefined) r.equipo = txt_(r.equipo, 120);
  if (ent === 'Clientes') { // datos para ventas a plazos y su contrato
    if (r.dni !== undefined) { r.dni = txt_(r.dni, 20); if (r.dni.replace(/\D/g, '').length && r.dni.replace(/\D/g, '').length !== 13) throw new Error('El DNI debe tener 13 números'); }
    ['trabajo', 'aval'].forEach(k => { if (r[k] !== undefined) r[k] = txt_(r[k], 160); });
    if (r.referencias !== undefined) r.referencias = String(r.referencias || '').split(/\n/).map(x => txt_(x, 120)).filter(Boolean).slice(0, 4).join('\n');
  }
  if (ent === 'Clientes') {
    if (SUC_REQ) { delete r.sucursal; if (r.id && !rows_('Clientes').some(c => c.id === r.id)) throw new Error('Cliente no encontrado'); } // el local se cambia solo con «Pasar a otro local»
    if (u.rol !== 'admin') delete r.limite; // el límite de crédito lo pone solo el administrador
    if (r.limite !== undefined) r.limite = Math.max(0, r2_(r.limite));
    if (r.telefono !== undefined) r.telefono = txt_(r.telefono, 30);
    if (r.telefono && rows_('Clientes').some(c => c.id !== r.id && tel8_(c.telefono) && tel8_(c.telefono) === tel8_(r.telefono))) throw new Error('Ya hay un cliente con ese teléfono');
    const g = upsert_('Clientes', r);
    g.saldo = saldosClientes_()[g.id] || 0;
    return g;
  }
  if (ent === 'Proveedores') {
    const g = upsert_('Proveedores', r);
    g.saldo = saldosProveedores_()[g.id] || 0;
    return g;
  }
}

function eliminar_(u, d) {
  req_(u, ['admin']);
  const ent = d.entidad;
  if (['Productos','Clientes','Proveedores','Cuentas'].indexOf(ent) < 0) throw new Error('No se puede eliminar este tipo de registro');
  if (!d.id || !rows_(ent).some(x => x.id === d.id)) throw new Error('El registro ya no existe');
  // Si ya tiene movimientos, se desactiva en lugar de borrarse (para no perder la historia)
  let usado = false;
  if (ent === 'Productos') { const pr = rows_('Productos').find(x => x.id === d.id);
    usado = Math.abs(Number(pr.stock) || 0) > 0.0005 || rows_('VentaDetalle').some(x => x.productoId === d.id) || rows_('CompraDetalle').some(x => x.productoId === d.id) || rows_('Inventario').some(x => x.productoId === d.id)
      || rows_('ProyectoGastos').some(x => x.productoId === d.id) || rows_('ProyectoProductos').some(x => x.productoId === d.id)
      || rows_('Pedidos').some(x => ['nuevo', 'confirmado', 'listo'].indexOf(x.estado) >= 0 && String(x.items).indexOf(d.id) >= 0); }
  if (ent === 'Clientes') usado = rows_('Ventas').some(x => x.clienteId === d.id) || rows_('Abonos').some(x => x.clienteId === d.id) || (modOn_('mascotas') && rows_('Mascotas').some(x => x.clienteId === d.id));
  if (ent === 'Proveedores') usado = rows_('Compras').some(x => x.proveedorId === d.id) || rows_('Pagos').some(x => x.proveedorId === d.id);
  if (ent === 'Cuentas') usado = rows_('Suscripciones').some(x => x.cuentaId === d.id);
  if (usado) { upsert_(ent, { id: d.id, activo: false }); return { desactivado: true }; }
  if (ent === 'Productos') { const p = rows_('Productos').find(x => x.id === d.id); if (p) fotosProd_(p).forEach(f => borrarFoto_(f)); }
  deleteRow_(ent, d.id);
  return { eliminado: true };
}

function cargarEjemplos_(u, d) {
  req_(u, ['admin']);
  const cfg = config_();
  const gid = own_(GIROS, d.giro) ? d.giro : own_(GIROS, cfg.giro) ? cfg.giro : 'otro', g = GIROS[gid];
  if (gid !== cfg.giro && girosActivos_(cfg).indexOf(gid) < 0) throw new Error('Ese tipo de negocio no está activo en tu tienda');
  const existentes = prodsGiro_().map(p => p.nombre.toLowerCase());
  // Códigos de ejemplo sin repetir: si ya hay EJ001… de otro giro, se sigue con el siguiente libre
  const codsUsados = {}; rows_('Productos').forEach(p => { if (p.codigo) codsUsados[String(p.codigo).toUpperCase()] = 1; });
  let sigEj = 0;
  const codEj = () => { let c; do { sigEj++; c = 'EJ' + String(sigEj).padStart(3, '0'); } while (codsUsados[c]); codsUsados[c] = 1; return c; };
  let n = 0;
  g.ej.forEach((x, i) => {
    if (existentes.indexOf(x[0].toLowerCase()) >= 0 || (Array.isArray(d.solo) && d.solo.indexOf(x[0]) < 0)) return;
    const p = upsert_('Productos', { codigo: codEj(), nombre: x[0], categoria: x[1], icono: x[2], precio: x[3], costo: x[4],
      tipo: x[5] > 0 ? 'producto' : 'servicio', unidad: 'unidad', stock: 0, stockMin: x[5] > 0 ? Math.max(1, Math.round(x[5] / 5)) : 0,
      tasaIsv: '', foto: '', descripcion: x[7] && x[7].descripcion || '', opciones: x[6] || '', tienda: true, activo: true, creado: ahora_(), plataforma: x[7] && x[7].plataforma || '', entrega: x[7] && x[7].entrega || '', incluye: x[7] && x[7].incluye || '', giro: gid === cfg.giro ? '' : gid,
      sub: x[7] && x[7].sub || '', lema: x[7] && x[7].lema || '', puntos: x[7] && x[7].puntos || '', precioEsp: x[7] && x[7].precioEsp || 0, minEsp: x[7] && x[7].minEsp || 0,
      variantes: x[7] && x[7].vars ? JSON.stringify(x[7].vars) : '', rinde: x[7] && x[7].rinde || 0, lotes: '',
      parte: x[7] && x[7].parte || '', alterno: '', marcaRep: x[7] && x[7].marcaRep || '', compat: x[7] && x[7].compat ? compat_(x[7].compat) : '', dura: x[7] && x[7].dura ? String(x[7].dura) : '' });
    if (p.tipo === 'producto' && x[5] > 0) {
      if (x[7] && x[7].vm) LOTE_ENT[p.id] = { l: 'EJ-' + String(i + 1).padStart(3, '0'), v: mesesSumar_(hoy_(), x[7].vm) };
      moverStock_({ [p.id]: x[5] }, 'inicial', '', u, 'Existencia inicial (ejemplo)');
    }
    n++;
  });
  return { agregados: n, productos: rows_('Productos') };
}

/* ===================== FOTOS DE PRODUCTOS ===================== */

function carpetaFotos_() {
  const nombre = MULTI_NEGOCIO && NEG ? 'Fotos – ' + NEG.lic.negocio + ' (' + NEG.id + ')' : 'Gestión de Negocio VM – Fotos';
  const it = DriveApp.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : DriveApp.createFolder(nombre);
}

function subirFoto_(u, d) {
  noVer_(); // en modo soporte (solo ver) no se suben archivos al negocio
  const art = d.tipo === 'articulo', abs = d.tipo === 'abonosuc';
  req_(u, art || abs ? ['admin','cajero'] : ['admin','bodega']);
  if (abs && !esSuc_()) throw new Error('Las sucursales no están activas');
  if (art && girosActivos_().indexOf('compras') < 0) throw new Error('Esta opción es del giro Compras en línea');
  if (!plus_() && !art && !abs && !(d.tipo === 'factura' && girosActivos_().indexOf('compras') >= 0)) throw new Error('Las fotos de productos son parte del plan Plus'); // la foto de la factura y las del artículo de compras en línea van sin Plus
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(d.data || ''));
  if (!m) throw new Error('La foto no es válida');
  if (m[2].length > 900000) throw new Error('La foto es muy pesada');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'producto-' + Date.now() + '.jpg');
  conMini_(blob, d.mini);
  const f = carpetaFotos_().createFile(blob);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return { foto: f.getId() };
}
// Miniatura (dic-2026): el programa manda además una copia chica de la foto; el servidor la guarda al lado como «…_m.jpg»
// y las listas y el catálogo la usan en vez de la foto grande (menos datos en Supabase). Sin miniatura todo sigue igual.
function conMini_(blob, mini) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/]+=*)$/.exec(String(mini || ''));
  if (m && m[1].length < 120000) blob.mini = m[1];
  return blob;
}

function enCarpetaFotos_(f) {
  const fin = MULTI_NEGOCIO && NEG ? '(' + NEG.id + ')' : 'Gestión de Negocio VM – Fotos';
  const it = f.getParents();
  while (it.hasNext()) { const n = it.next().getName(); if (MULTI_NEGOCIO && NEG ? n.slice(-fin.length) === fin : n === fin) return true; }
  return false;
}
function fotoPropia_(id) {
  if (String(id).indexOf('data:') === 0) return String(id).length <= 60000;
  try { return enCarpetaFotos_(DriveApp.getFileById(id)); } catch (e) { return false; }
}
function borrarFoto_(id) {
  if (!id || String(id).indexOf('data:') === 0) return;
  try { const f = DriveApp.getFileById(id); if (enCarpetaFotos_(f)) f.setTrashed(true); } catch (e) {}
}

// Ejecútala una vez desde el editor si Apps Script pide permisos de Drive para las fotos
function autorizar() {
  DriveApp.getRootFolder();
  Logger.log('Permisos listos.');
}

/* ===================== PLAN PLUS ===================== */

// Plus pagado (tienda en línea y fotos): columna «plus» en Licencias o propiedad PLUS
function plusReal_() {
  if (MULTI_NEGOCIO) {
    if (!NEG) return false;
    if (esColab_(NEG.lic)) return true;
    const v = String(NEG.lic.plus || '').trim().toLowerCase();
    return ['sí','si','activo','activa','true','1','x'].indexOf(v) >= 0;
  }
  return PropertiesService.getScriptProperties().getProperty('PLUS') === 'activo';
}
// Durante la prueba gratis, Plus va incluido. Al activar la licencia, Plus se activa aparte.
function plus_() { return plusReal_() || licencia_().estado === 'prueba'; }
function plusIncluido_() { return !plusReal_() && licencia_().estado === 'prueba'; }

function activarPlus_(u, d) {
  req_(u, ['admin']);
  if (plusReal_()) return { plus: true };
  const c = CacheService.getScriptCache(), k = 'FP_' + (NEG ? NEG.id : 'uno'), fallos = Number(c.get(k) || 0);
  if (fallos >= 5) throw new Error('Demasiados intentos. Espera 10 minutos.');
  const clave = PropertiesService.getScriptProperties().getProperty('PLUS_PASSWORD');
  if (!clave || String(d.clave || '') !== clave) { c.put(k, String(fallos + 1), 600); throw new Error('Contraseña Plus incorrecta'); }
  c.remove(k);
  if (MULTI_NEGOCIO) {
    mSet_('Licencias', NEG.lic, { plus: 'Sí' });
    CacheService.getScriptCache().remove('L_' + NEG.id);
    NEG.lic.plus = 'Sí';
  } else {
    PropertiesService.getScriptProperties().setProperty('PLUS', 'activo');
  }
  return { plus: true };
}

// Modo un solo negocio: actívalo desde el editor
function activarPlus() { PropertiesService.getScriptProperties().setProperty('PLUS', 'activo'); Logger.log('Plan Plus activado'); }

/* ===================== PRECIOS ===================== */

// Cambia precios (y margen objetivo) de varios productos a la vez
function precios_(u, d) {
  req_(u, ['admin','bodega']);
  const pm = porId_(rows_('Productos'));
  const l = Array.isArray(d.cambios) ? d.cambios : [];
  if (!l.length) throw new Error('No hay precios para cambiar');
  if (LOC_STOCK) { // en una sucursal, los precios que se cambian son los de la sucursal
    l.forEach(x => { const p = x && typeof x === 'object' ? pm[x.id] : null; if (!p) throw new Error('Un producto ya no existe'); if (!esNum_(x.precio) || !(r2_(x.precio) > 0)) throw new Error('Precio no válido en «' + p.nombre + '»'); });
    l.forEach(x => pm[x.id].sucursal === LOC_STOCK ? upsert_('Productos', { id: x.id, precio: r2_(x.precio) }) : precioSuc_(LOC_STOCK, x.id, x.precio)); // los suyos: su precio; los de la principal: el precio en la sucursal
    return { productos: rows_('Productos'), cambiados: l.length };
  }
  const actP = girosActivos_(), fija = tiendaAsignada_(u, actP);
  const upds = l.map(x => {
    const p = x && typeof x === 'object' ? pm[x.id] : null;
    if (!p) throw new Error('Un producto ya no existe');
    if (fija && giroDeProd_(p, actP) !== fija) throw new Error('«' + p.nombre + '» es de otra tienda');
    if (!esNum_(x.precio) || !(r2_(x.precio) > 0)) throw new Error('Precio no válido en «' + p.nombre + '»');
    const upd = { id: p.id, precio: r2_(x.precio) };
    if (esNum_(x.margen)) { if (!(Number(x.margen) >= 0 && Number(x.margen) <= 10000)) throw new Error('% de ganancia no válido en «' + p.nombre + '»'); upd.margen = r2_(x.margen); }
    if (esNum_(x.costo) && Number(x.costo) >= 0) upd.costo = r4_(x.costo);
    return upd;
  });
  upds.forEach(upd => upsert_('Productos', upd));
  return { productos: rows_('Productos'), cambiados: l.length };
}

/* ===================== LIMPIEZA DE FOTOS ===================== */

// Borra la foto de los productos que llevan más de DIAS_FOTO días sin movimiento (una vez al día).
// Nunca toca la foto de un producto que todavía tiene existencias.
function limpiarFotos_(forzar) {
  const cfg = config_(), h = hoy_();
  if (!forzar && cfg.sysLimpieza === h) return 0;
  guardarConfig_({ sysLimpieza: h });
  const limite = diasAtras_(DIAS_FOTO) + 'T00:00';
  // Con sucursales: se mira la existencia de la principal y de cada sucursal (nunca solo la del local de la solicitud)
  const enSuc = {}; rows_('ExistSuc').forEach(e => { if (Number(e.stock) > 0) enSuc[e.productoId] = 1; });
  const conFoto = conLocal_('', () => rows_('Productos')).filter(p => fotosProd_(p).length && !(p.tipo === 'producto' && (Number(p.stock) > 0 || enSuc[p.id])));
  if (!conFoto.length) return 0;
  const ultimo = {};
  const marca = (id, f) => { if (id && f && (!ultimo[id] || f > ultimo[id])) ultimo[id] = f; };
  rows_('Inventario').forEach(m => marca(m.productoId, m.fecha));
  const vf = {};
  rows_('Ventas').forEach(v => { if (!v.anulada) vf[v.id] = v.fecha; });
  rows_('VentaDetalle').forEach(x => marca(x.productoId, vf[x.ventaId]));
  let n = 0;
  conFoto.forEach(p => {
    const ref = [ultimo[p.id] || '', p.creado || '', p.fotoFecha || ''].sort().pop();
    if (ref && ref < limite) { fotosProd_(p).forEach(f => borrarFoto_(f)); upsert_('Productos', { id: p.id, foto: '', foto2: '', fotosMas: '', fotoFecha: '' }); n++; }
  });
  return n;
}

// Para ejecutar desde el editor o con un activador diario: limpia las fotos de todos los negocios
function limpiarFotosTodos() {
  let total = 0;
  if (!MULTI_NEGOCIO) { total = lock_(() => limpiarFotos_(true)); Logger.log('Fotos borradas: ' + total); return total; }
  mRows_('Licencias').forEach(l => {
    if (!l.hojaId) return;
    try { Object.keys(MEMO).forEach(k => { if (k.indexOf('_m_') !== 0) delete MEMO[k]; }); setNegocio_(l); total += lock_(() => limpiarFotos_(true)); } catch (e) { Logger.log(l.negocio + ': ' + e.message); }
  });
  Logger.log('Fotos borradas: ' + total);
  return total;
}

// Ejecútala una vez para que la limpieza corra sola cada madrugada
function instalarLimpiezaDiaria() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'limpiarFotosTodos').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('limpiarFotosTodos').timeBased().everyDays(1).atHour(3).create();
  Logger.log('Listo: la limpieza de fotos correrá todos los días a las 3 a. m.');
}

/* ===================== INVENTARIO ===================== */

// Cambia existencias y deja registro en la hoja Inventario. cambios = { productoId: +/-cantidad }
// cambios: { idProducto: cantidad } o { idProducto␁«Tono: Nude 1»: cantidad } (existencia por opción). El total del producto siempre se mueve.
function moverStock_(cambios, tipo, refId, u, nota, fecha, costos) {
  const ks = Object.keys(cambios);
  if (!ks.length) return;
  const pm = porId_(rows_('Productos')), mov = [], f = fecha || ahora_(), cur = {}, vars = {};
  ks.forEach(k => {
    const id = k.split(SEPV)[0], vk = k.split(SEPV)[1] || '', p = pm[id], n = r3_(Number(cambios[k]) || 0);
    if (!p || p.tipo !== 'producto' || !n) return;
    if (cur[id] === undefined) cur[id] = Number(p.stock) || 0;
    cur[id] = r3_(cur[id] + n);
    if (vk) { const V = vars[id] || (vars[id] = varsDe_(p)); if (V && V[vk]) V[vk].s = r3_((Number(V[vk].s) || 0) + n); }
    mov.push({ id: newId_('Inventario'), fecha: f, productoId: id, tipo: tipo, cantidad: n, stock: cur[id], refId: refId || '', usuarioId: u ? u.id : '', nota: nota || '', variante: vk,
      costo: r4_(costos && costos[id] !== undefined ? costos[id] : p.costo) }); // costo unitario del momento
  });
  if (LOC_STOCK) { // sucursal: la existencia va a ExistSuc y el kardex anota el local
    const t = ahora_();
    Object.keys(cur).forEach(id => { const row = { id: LOC_STOCK + '|' + id, productoId: id, sucursal: LOC_STOCK, stock: cur[id], actualizado: t }; if (vars[id]) row.variantes = JSON.stringify(vars[id]); upsert_('ExistSuc', row); });
    mov.forEach(m => { m.sucursal = LOC_STOCK; });
    Object.keys(LOTE_ENT).forEach(k => { delete LOTE_ENT[k]; }); Object.keys(LOTE_SIN).forEach(k => { delete LOTE_SIN[k]; });
    appendRows_('Inventario', mov);
    return;
  }
  Object.keys(cur).forEach(id => { const upd = { id: id, stock: cur[id] }; if (vars[id]) upd.variantes = JSON.stringify(vars[id]);
    const lt = lotesMover_(pm[id], cur[id], ks.filter(k => k.split(SEPV)[0] === id).reduce((a, k) => r3_(a + (Number(cambios[k]) || 0)), 0), tipo);
    if (lt) { upd.lotes = lt.lotes; upd.caduca = lt.caduca; }
    upsert_('Productos', upd); });
  Object.keys(LOTE_ENT).forEach(k => { delete LOTE_ENT[k]; }); Object.keys(LOTE_SIN).forEach(k => { delete LOTE_SIN[k]; });
  appendRows_('Inventario', mov);
}

/* ---- Lotes con fecha de vencimiento (vitaminas, farmacia): [{ l: código, v: 'yyyy-MM-dd', n: cantidad }] ----
   Las salidas consumen primero el lote que vence antes. Una entrada solo crea lote si viene en LOTE_ENT (loteAgregar).
   Lo que no tiene lote queda «sin lote» (existencia − suma de lotes). La caducidad del producto = el lote más próximo. */
const LOTE_ENT = {}, LOTE_SIN = {};
function lotesDe_(p) { const a = parseJ_(p && p.lotes, null); return Array.isArray(a) ? a.filter(x => x && Number(x.n) > 0).map(x => ({ l: String(x.l || ''), v: String(x.v || ''), n: r3_(Number(x.n) || 0) })) : null; }
function lotesOrden_(a) { return a.sort((x, y) => (x.v || '9999') < (y.v || '9999') ? -1 : (x.v || '9999') > (y.v || '9999') ? 1 : 0); }
function lotesMover_(p, stockNuevo, neto, tipo) {
  const ent = LOTE_ENT[p.id], prev = lotesDe_(p);
  if (!ent && !prev) return null;
  let a = lotesOrden_((prev || []).slice());
  if (ent && neto > 0) { const ex = a.find(x => x.l === ent.l && x.v === ent.v); if (ex) ex.n = r3_(ex.n + neto); else a.push({ l: ent.l, v: ent.v, n: neto }); a = lotesOrden_(a); }
  else if (!ent && neto > 0 && tipo === 'anulación' && a.length) a[0].n = r3_(a[0].n + neto); // lo que vuelve al anular o editar una venta regresa al lote que vence primero (antes quedaba «sin lote»)
  else if (neto < 0 && !LOTE_SIN[p.id]) { let q = -neto; for (const x of a) { if (q <= 0) break; const t = Math.min(x.n, q); x.n = r3_(x.n - t); q = r3_(q - t); } }
  // Los lotes nunca suman más que la existencia: lo que sobra sale de los que vencen antes
  let exceso = r3_(a.reduce((s, x) => s + x.n, 0) - Math.max(0, Number(stockNuevo) || 0));
  for (const x of a) { if (exceso <= 0) break; const t = Math.min(x.n, exceso); x.n = r3_(x.n - t); exceso = r3_(exceso - t); }
  a = a.filter(x => x.n > 0);
  return { lotes: JSON.stringify(a), caduca: a.length ? a[0].v : (prev ? '' : p.caduca || '') };
}
function lotes_(u, d) {
  req_(u, ['admin', 'bodega', 'cajero']);
  const h = hoy_();
  const l = [];
  rows_('Productos').filter(p => p.activo && p.tipo === 'producto').forEach(p => {
    const a = lotesDe_(p) || [];
    a.forEach((x, i) => l.push({ productoId: p.id, nombre: p.nombre, icono: p.icono, foto: p.foto, i: i, l: x.l, v: x.v, n: x.n,
      dias: x.v ? Math.round((msDeLocal_(x.v + 'T00:00') - msDeLocal_(h + 'T00:00')) / 86400000) : null }));
    const sin = r3_((Number(p.stock) || 0) - a.reduce((s, x) => s + x.n, 0));
    if (a.length && sin > 0) l.push({ productoId: p.id, nombre: p.nombre, icono: p.icono, foto: p.foto, i: -1, l: '', v: '', n: sin, dias: null });
  });
  return l.sort((a, b) => (a.v || '9999') < (b.v || '9999') ? -1 : (a.v || '9999') > (b.v || '9999') ? 1 : a.nombre.localeCompare(b.nombre));
}
function loteAgregar_(u, d) {
  req_(u, ['admin', 'bodega']);
  const p = rows_('Productos').find(x => x.id === d.productoId);
  if (!p || p.tipo !== 'producto') throw new Error('El producto ya no existe');
  const n = r3_(Number(d.cantidad) || 0), v = String(d.vence || '');
  if (!(n > 0)) throw new Error('Escribe cuántas unidades trae el lote');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Escribe la fecha de vencimiento del lote');
  LOTE_ENT[p.id] = { l: txt_(d.lote, 30) || 'Lote ' + v.slice(0, 7), v: v };
  const vk = d.variante && (varsDe_(p) || {})[d.variante] ? p.id + SEPV + d.variante : p.id;
  moverStock_({ [vk]: n }, 'entrada', '', u, 'Lote ' + LOTE_ENT[p.id].l + ' · vence ' + v);
  return rows_('Productos').find(x => x.id === p.id);
}
// Sacar un lote (vencido o dañado): baja su existencia con registro en el inventario
function loteBaja_(u, d) {
  req_(u, ['admin', 'bodega']);
  const p = rows_('Productos').find(x => x.id === d.productoId);
  const a = p ? lotesDe_(p) : null, x = a ? lotesOrden_(a)[Number(d.i)] : null;
  if (!x) throw new Error('El lote ya no existe');
  // Se quita ese lote y la existencia baja lo mismo, sin tocar los demás lotes
  upsert_('Productos', { id: p.id, lotes: JSON.stringify(a.filter(y => y !== x)) });
  LOTE_SIN[p.id] = true;
  moverStock_({ [p.id]: -x.n }, 'ajuste', '', u, 'Baja del lote ' + (x.l || '') + (x.v ? ' (vence ' + x.v + ')' : ''));
  return lotes_(u, d);
}
function loteEditar_(u, d) {
  req_(u, ['admin', 'bodega']);
  const p = rows_('Productos').find(x => x.id === d.productoId);
  const a = p ? lotesOrden_(lotesDe_(p) || []) : [], x = a[Number(d.i)];
  if (!x) throw new Error('El lote ya no existe');
  if (d.vence !== undefined) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.vence))) throw new Error('Fecha no válida'); x.v = String(d.vence); }
  if (d.lote !== undefined) x.l = txt_(d.lote, 30);
  lotesOrden_(a);
  upsert_('Productos', { id: p.id, lotes: JSON.stringify(a), caduca: a.length ? a[0].v : '' });
  return lotes_(u, d);
}

/* ---- Recompra (vitaminas): a quién se le termina lo que compró, según los días que rinde cada unidad ---- */
function recompra_(u, d) {
  req_(u, ['admin', 'cajero']);
  const cfg = config_(), h = hoy_(), dias = Math.max(1, Math.min(30, parseInt(cfg.recAviso, 10) || 7));
  const prods = porId_(rows_('Productos').filter(p => Number(p.rinde) > 0));
  if (!Object.keys(prods).length) return { lista: [], semana: 0, avisados: 0, sinRinde: true };
  const desde = diasAtras_(400) + 'T00:00', cl = porId_(rows_('Clientes'));
  const vs = porId_(rows_('Ventas').filter(v => !v.anulada && v.clienteId && String(v.fecha) >= desde));
  const ult = {}; // cliente|producto → última compra
  rows_('VentaDetalle').forEach(x => {
    const v = vs[x.ventaId], p = prods[x.productoId]; if (!v || !p) return;
    const k = v.clienteId + '|' + p.id, f = String(v.fecha).slice(0, 10), o = ult[k];
    if (!o || f > o.f) ult[k] = { f: f, n: Number(x.cantidad) || 1, ventaId: v.id };
    else if (f === o.f) o.n += Number(x.cantidad) || 1;
  });
  const av = parseJ_(cfg.recompraAv, {}) || {}, out = [];
  Object.keys(ult).forEach(k => {
    const [cid, pid] = k.split('|'), o = ult[k], c = cl[cid], p = prods[pid]; if (!c || !p || c.activo === false) return;
    const fin = fechaMas_(o.f, Math.round(Number(p.rinde) * Math.max(1, o.n)));
    const faltan = Math.round((msDeLocal_(fin + 'T00:00') - msDeLocal_(h + 'T00:00')) / 86400000);
    if (faltan > dias || faltan < -45) return;
    out.push({ clienteId: cid, cliente: c.nombre, telefono: c.telefono, productoId: pid, producto: p.nombre, icono: p.icono, compro: o.f, cantidad: o.n,
      ventaId: o.ventaId, haceDias: Math.round((msDeLocal_(h + 'T00:00') - msDeLocal_(o.f + 'T00:00')) / 86400000), termina: fin, faltan: faltan, avisado: av[k] && av[k].ventaId === o.ventaId ? av[k].f : '' });
  });
  out.sort((a, b) => (a.avisado ? 1 : 0) - (b.avisado ? 1 : 0) || a.faltan - b.faltan);
  return { lista: out, semana: out.length, avisados: out.filter(x => x.avisado).length, dias: dias, sinRinde: false };
}
function recompraAvisado_(u, d) {
  req_(u, ['admin', 'cajero']);
  const cfg = config_(), av = parseJ_(cfg.recompraAv, {}) || {}, k = String(d.clienteId || '') + '|' + String(d.productoId || '');
  const lim = diasAtras_(120);
  Object.keys(av).forEach(x => { if (!av[x] || av[x].f < lim) delete av[x]; }); // se limpian los avisos viejos
  if (d.quitar) delete av[k];
  else av[k] = { f: hoy_(), ventaId: String(d.ventaId || (recompra_(u, {}).lista.find(x => x.clienteId + '|' + x.productoId === k) || {}).ventaId || '') };
  guardarConfig_({ recompraAv: JSON.stringify(av) });
  return recompra_(u, d);
}

/* ---- Existencia y precio por opción (tono, talla, presentación) ---- */
const SEPV = '\u0001';
// Opciones del producto sin el color: [{ n: 'Tono', v: ['Nude 1', …] }]
function opsDe_(p) {
  return String(p && p.opciones || '').split('|').map(g => { const i = g.indexOf(':'); if (i < 0) return null;
    return { n: g.slice(0, i).trim(), v: g.slice(i + 1).split(',').map(x => x.trim().replace(/#[0-9a-f]{6}$/i, '').trim()).filter(Boolean) }; }).filter(o => o && o.n && o.v.length);
}
function varsDe_(p) { const o = parseJ_(p && p.variantes, null); return o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length ? o : null; }
// Todas las combinaciones: «Talla: M, Color: Negro»
function combosDe_(p) {
  let l = [''];
  opsDe_(p).forEach(o => { const nl = []; l.forEach(a => o.v.forEach(v => nl.push((a ? a + ', ' : '') + o.n + ': ' + v))); l = nl; });
  return l[0] === '' ? [] : l.slice(0, 120);
}
// Texto de la opción como venga («Tono: Nude 1», «M · Negro», «Corrector (Talla: M, Color: Negro)») → llave «Talla: M, Color: Negro»
function varKey_(p, texto) {
  const ops = opsDe_(p); if (!ops.length || !texto) return '';
  let t = String(texto);
  const m = /\(([^()]*)\)\s*$/.exec(t); if (m) t = m[1]; else if (t.indexOf(p.nombre + ' · ') === 0) t = t.slice(p.nombre.length + 3);
  const toks = t.split(/,|·/).map(x => { const z = x.trim(), j = z.indexOf(':'); return (j >= 0 ? z.slice(j + 1) : z).trim().toLowerCase(); }).filter(Boolean);
  const sel = ops.map(o => { const k = toks.findIndex(x => o.v.some(v => v.toLowerCase() === x)); if (k < 0) return null; const v = o.v.find(y => y.toLowerCase() === toks[k]); toks.splice(k, 1); return v; });
  return sel.some(x => x === null) ? '' : ops.map((o, i) => o.n + ': ' + sel[i]).join(', ');
}
function precioVar_(p, vk) { const V = varsDe_(p), x = V && vk ? V[vk] : null; return x && Number(x.p) > 0 ? r2_(x.p) : Number(p.precio) || 0; }
const tienePrecioVar_ = (p, vk) => { const V = varsDe_(p), x = V && vk ? V[vk] : null; return !!(x && Number(x.p) > 0); };

/* ===================== OFERTAS (1.9.151 · función en prueba «ofertas») =====================
 * Config.ofertas = { t: título, l: { productoId: { p: % de rebaja | m: precio fijo, d: desde, h: hasta } } } (días completos, hora de Honduras).
 * El precio normal del producto nunca se cambia: la rebaja se calcula al mostrar, pedir o cobrar, y por eso termina sola.
 * Vale en la tienda en línea, Vender, pedidos anotados, Mesas y Patio. Con precio por cantidad, el cliente paga el menor de los dos.
 * No aplica en la existencia de una sucursal (tiene sus propios precios). */
const OFERTAS_MAX = 600; // 1.9.154: antes 100
// Diseños de la tienda en línea (función en prueba «disenos»). Vacío = Clásico: el negocio que ya tenía su tienda no cambia
const DISENOS_T = ['clasico', 'mercado', 'menu', 'vitrina'], DISENO_GIRO = { tienda: 'mercado', variedades: 'mercado', comida: 'menu', boutique: 'vitrina' };
const disenosOn_ = () => !!(MULTI_NEGOCIO && NEG && betaDe_(NEG.lic).indexOf('disenos') >= 0);
// Un negocio nuevo empieza con el diseño de su giro solo cuando la función ya está publicada para todos
function disenoNuevo_(giro) { return betaLista_(PropertiesService.getScriptProperties().getProperty('BETA_TODOS')).indexOf('disenos') >= 0 && own_(DISENO_GIRO, giro) ? DISENO_GIRO[giro] : ''; }
const ofertasOn_ = () => !!(MULTI_NEGOCIO && NEG && betaDe_(NEG.lic).indexOf('ofertas') >= 0);
function ofertasCfg_() { const o = parseJ_(config_().ofertas, null) || {}; return { t: txt_(o.t, 40) || 'Ofertas', l: o.l && typeof o.l === 'object' && !Array.isArray(o.l) ? o.l : {} }; }
function ofertas_() { return ofertasOn_() && !LOC_STOCK ? ofertasCfg_().l : {}; }
// La oferta de un producto que vale ese día (hoy si no se dice)
function ofertaDe_(p, O, dia) { const x = p && O && own_(O, p.id) ? O[p.id] : null; if (!x) return null; const h = dia || hoy_(); return x.d <= h && h <= x.h ? x : null; }
// Precio rebajado (0 = no rebaja nada). Un precio fijo no se aplica a una talla o presentación que tiene su propio precio
function precioOf_(x, base, propio) {
  if (!x || !(base > 0)) return 0;
  const n = Number(x.m) > 0 ? (propio ? 0 : r2_(x.m)) : r2_(base * (1 - (Number(x.p) || 0) / 100));
  return n > 0 && n < base - 0.004 ? n : 0;
}
function precioHoy_(p, vk, O, dia) { const b = precioVar_(p, vk); return precioOf_(ofertaDe_(p, O, dia), b, tienePrecioVar_(p, vk)) || b; }
// Lo que paga el cliente llevando n piezas: { precio, normal (si hay rebaja), ofp (precio de la oferta) }
function mejorPrecio_(p, vk, n, O, dia) {
  const b = precioVar_(p, vk), of = precioOf_(ofertaDe_(p, O, dia), b, tienePrecioVar_(p, vk)), esp = tienePrecioVar_(p, vk) ? 0 : precioCant_(p, n), o = { precio: b };
  if (of) { o.ofp = of; o.normal = b; o.precio = of; }
  if (esp && esp !== b && !(of && of <= esp)) { o.precio = esp; o.normal = b; }
  return o;
}
function ponerPrecios_(items, pm, suma, O) {
  items.forEach(i => {
    const p = i.productoId ? pm[i.productoId] : null;
    if (p) { const q = mejorPrecio_(p, i._vk || '', suma[p.id], O); if (q.normal) { i.normal = q.normal; if (q.ofp) i.ofp = q.ofp; i.precio = q.precio; i.total = r2_(i.cantidad * i.precio); } }
    delete i._vk;
  });
}
// Fechas de la oferta, revisadas
function ofFechas_(d, h) {
  const esDia = f => /^\d{4}-\d{2}-\d{2}$/.test(String(f || '')) && !isNaN(new Date(f + 'T12:00:00Z').getTime()), desde = d.desde ? String(d.desde) : h, hasta = String(d.hasta || '');
  if (!esDia(desde) || !esDia(hasta)) throw new Error('Elige la fecha en que empieza y la fecha en que termina');
  if (hasta < desde) throw new Error('La oferta no puede terminar antes de empezar');
  if (hasta < h) throw new Error('La fecha en que termina ya pasó');
  if (hasta > diasAtras_(-366)) throw new Error('La oferta puede durar hasta un año');
  return { desde, hasta };
}
// d: { op: 'guardar', id, pct | precio, desde, hasta, t (nombre, opcional) } · { op: 'varios', ids, pct | rebaja (lempiras), desde, hasta, t } · { op: 'quitar', id } · { op: 'quitarVarios', ids } · { op: 'titulo', t }
function oferta_(u, d) {
  req_(u, ['admin']);
  if (!ofertasOn_()) throw new Error('La función de ofertas no está activada en tu negocio');
  if (LOC_STOCK) throw new Error('Las ofertas se manejan desde la principal');
  const o = ofertasCfg_(), l = o.l, enc = encargado_(u), h = hoy_(), pm = porId_(rows_('Productos')); let n = 0, fuera = 0;
  if (d.op === 'titulo') {
    if (enc) throw new Error('Esto solo lo puede cambiar el dueño del negocio');
    o.t = txt_(d.t, 40) || 'Ofertas';
  } else if (d.op === 'varios' || d.op === 'quitarVarios') { // la misma rebaja a muchos productos de una vez
    const ids = Array.isArray(d.ids) ? d.ids.map(String).filter((x, i, a) => a.indexOf(x) === i) : [], act = enc ? girosActivos_() : null, mio = p => !enc || giroDeProd_(p, act) === enc;
    if (!ids.length) throw new Error('Elige al menos un producto');
    if (d.op === 'quitarVarios') ids.forEach(id => { if (own_(l, id) && (!pm[id] || mio(pm[id]))) { delete l[id]; n++; } });
    else {
      const f = ofFechas_(d, h), pct = r2_(Number(d.pct) || 0), rb = r2_(Number(d.rebaja) || 0);
      if (!(pct > 0) && !(rb > 0)) throw new Error('Elige cuánto rebajas');
      if (pct > 90) throw new Error('La rebaja máxima es de 90 %');
      ids.forEach(id => {
        const p = own_(pm, id) ? pm[id] : null; if (!p || !p.activo || !mio(p)) return;
        const V = varsDe_(p), propios = !!V && Object.keys(V).some(k => Number(V[k].p) > 0), b = Number(p.precio) || 0, x = { d: f.desde, h: f.hasta };
        if (pct > 0) { if (!(b > 0) && !propios) return; x.p = pct; } else { if (propios || !(r2_(b - rb) > 0)) return; x.m = r2_(b - rb); }
        l[id] = x; n++;
      });
      if (!n) throw new Error('Ninguno de esos productos se puede rebajar así');
      if (d.t !== undefined && !enc) o.t = txt_(d.t, 40) || 'Ofertas';
    }
    fuera = ids.length - n;
  } else {
    const id = String(d.id || ''), p = pm[id];
    if (!p) throw new Error('El producto ya no existe');
    if (enc && giroDeProd_(p, girosActivos_()) !== enc) throw new Error('«' + p.nombre + '» es de otra tienda');
    if (d.op === 'quitar') delete l[id];
    else if (d.op === 'guardar') {
      if (!p.activo) throw new Error('«' + p.nombre + '» está desactivado');
      const { desde, hasta } = ofFechas_(d, h);
      const V = varsDe_(p), propios = !!V && Object.keys(V).some(k => Number(V[k].p) > 0), x = { d: desde, h: hasta };
      if (d.precio !== undefined && d.precio !== '' && d.precio !== null) {
        if (propios) throw new Error('«' + p.nombre + '» tiene precios distintos por opción: ponle un porcentaje de rebaja');
        if (!esNum_(d.precio) || !(r2_(d.precio) > 0)) throw new Error('Escribe el precio de oferta');
        if (!(r2_(d.precio) < Number(p.precio) - 0.004)) throw new Error('El precio de oferta debe ser menor que el precio normal');
        x.m = r2_(d.precio);
      } else {
        const pct = r2_(Number(d.pct) || 0);
        if (!(pct > 0)) throw new Error('Elige cuánto rebajas o escribe el precio de oferta');
        if (pct > 90) throw new Error('La rebaja máxima es de 90 %');
        if (!(Number(p.precio) > 0) && !propios) throw new Error('«' + p.nombre + '» no tiene precio de venta');
        x.p = pct;
      }
      l[id] = x;
      if (d.t !== undefined && !enc) o.t = txt_(d.t, 40) || 'Ofertas'; // nombre de la promoción: es uno para todo el bloque
    } else throw new Error('Acción no válida');
  }
  const lim = diasAtras_(30); Object.keys(l).forEach(k => { if (!pm[k] || l[k].h < lim) delete l[k]; }); // las terminadas se recuerdan 30 días
  if (Object.keys(l).filter(k => l[k].h >= h).length > OFERTAS_MAX) throw new Error('Son máximo ' + OFERTAS_MAX + ' ofertas a la vez' + (d.op === 'varios' ? ': rebaja por categoría' : ''));
  const v = JSON.stringify(o); guardarConfig_({ ofertas: v });
  return { ofertas: v, n, fuera };
}

/* ===================== RESEÑAS DE COMPRADORES (1.9.153 · función en prueba «resenas») =====================
 * Solo opina quien compró: (1) el cliente de un pedido en línea entregado (se comprueba con su WhatsApp) o (2) quien abre el enlace
 * que el negocio le mandó desde una venta (id + clave, sirve una vez). Una reseña por venta. Salen en molinasoluciones.com (Tiendas Catrachas).
 * El negocio responde o reporta; no puede borrarlas ni cambiarlas. Ocultarlas es cosa de Vic (Panel › Revisar Tiendas Catrachas).
 * Config.resenasV cambia con cada reseña: así cambia la huella de la tienda y el directorio la vuelve a pedir. */
const RESENA_DIAS = 60; // días para opinar después de comprar o de recibir el enlace
function resenasOn_() { if (!MULTI_NEGOCIO || !NEG || betaDe_(NEG.lic).indexOf('resenas') < 0) return false; const c = config_(); return c.tienda === 'si' && c.dirOn === 'si'; }
function resenasReq_() { if (!resenasOn_()) throw new Error('Las reseñas no están activadas en este negocio'); }
function resenasCambio_() { guardarConfig_({ resenasV: Date.now().toString(36) }); }
// Lo que se publica: nunca el teléfono, la venta ni la clave
function resenaPub_(x) { const o = { n: Number(x.estrellas), q: x.nombre, f: String(x.fecha).slice(0, 10) }; if (x.texto) o.c = x.texto; if (x.respuesta) o.r = x.respuesta; return o; }
function resenasPub_() {
  const l = desc_(rows_('Resenas').filter(x => x.estado === 'visible' && Number(x.estrellas) > 0), 'fecha'), cu = [0, 0, 0, 0, 0];
  l.forEach(x => { cu[Math.min(5, Number(x.estrellas)) - 1]++; });
  return { n: l.length, prom: l.length ? r2_(l.reduce((a, x) => a + Number(x.estrellas), 0) / l.length) : 0, cu: cu, l: l.slice(0, 30).map(resenaPub_) };
}
// La reseña ya hecha (o el enlace ya pedido) de una venta o de su pedido en línea
function resenaDe_(ventaId, pedidoId) { const l = rows_('Resenas').filter(x => (ventaId && x.ventaId === ventaId) || (pedidoId && x.pedidoId === pedidoId)); return l.find(x => x.estado !== 'pedida') || l[0] || null; }
function resenasLista_(u) {
  req_(u, ['admin']); resenasReq_();
  const l = desc_(rows_('Resenas').filter(x => x.estado !== 'pedida'), 'fecha'), p = resenasPub_();
  return { n: p.n, prom: p.prom, pedidas: rows_('Resenas').filter(x => x.estado === 'pedida').length,
    l: l.slice(0, 200).map(x => ({ id: x.id, n: Number(x.estrellas), q: x.nombre, c: x.texto, f: x.fecha, r: x.respuesta, oculta: x.estado === 'oculta', reporte: x.reporte })) };
}
// El negocio pide la reseña de una venta: devuelve el enlace de esa venta (siempre el mismo mientras el cliente no opine)
function resenaPedir_(u, d) {
  req_(u, ['admin', 'cajero']); resenasReq_();
  const v = rows_('Ventas').find(x => x.id === String(d.ventaId || ''));
  if (!v) throw new Error('La venta no existe');
  if (v.anulada) throw new Error('Esta venta está anulada');
  if (String(v.fecha).slice(0, 10) < diasAtras_(RESENA_DIAS)) throw new Error('Solo se puede pedir la reseña de ventas de los últimos ' + RESENA_DIAS + ' días');
  const pe = rows_('Pedidos').find(x => x.ventaId === v.id), ya = resenaDe_(v.id, pe ? pe.id : '');
  if (ya && ya.estado !== 'pedida') return { ya: true };
  const x = ya ? upsert_('Resenas', { id: ya.id, pedida: ahora_() }) : upsert_('Resenas', { clave: Utilities.getUuid().replace(/-/g, '').slice(0, 16), ventaId: v.id, pedidoId: pe ? pe.id : '', pedida: ahora_(), estado: 'pedida', usuarioId: u.id });
  return { enlace: x.id + '.' + x.clave };
}
function resenaEnlace_(t) {
  const p = String(t || '').split('.'), x = p[1] && p[1].length >= 12 ? rows_('Resenas').find(y => y.id === p[0] && y.clave === p[1]) : null;
  if (!x) throw new Error('Este enlace de reseña no es válido');
  return x;
}
// El cliente abre el enlace: si ya opinó, o la venta se anuló, se le dice antes de que escriba
function resenaVer_(d) {
  if (!resenasOn_()) return { estado: 'cerrada' };
  const x = resenaEnlace_(d.t);
  if (x.estado !== 'pedida') return { estado: 'ya' };
  if (String(x.pedida).slice(0, 10) < diasAtras_(RESENA_DIAS)) return { estado: 'vencida' };
  const v = rows_('Ventas').find(y => y.id === x.ventaId);
  if (!v || v.anulada) return { estado: 'cerrada' };
  return { estado: 'abierta', fecha: String(v.fecha).slice(0, 10) };
}
function resenaEnviar_(d) {
  resenasReq_();
  const n = Math.round(Number(d.n)), texto = txt_(d.texto, 400), nombre = txt_(d.nombre, 30) || 'Cliente';
  if (!(n >= 1 && n <= 5)) throw new Error('Toca las estrellas para calificar');
  // Sin enlaces ni teléfonos: es una página pública
  [texto, nombre].forEach(t => { if (/https?:|www\.|\b[\w-]+\.(com|net|org|hn)\b/i.test(t)) throw new Error('Escribe tu reseña sin enlaces'); if (/(\d[\s.-]?){8,}/.test(t)) throw new Error('Escribe tu reseña sin números de teléfono'); });
  let rec;
  if (d.t) {
    const v = resenaVer_(d);
    if (v.estado === 'ya') throw new Error('Ya dejaste tu reseña de esta compra. ¡Gracias!');
    if (v.estado === 'vencida') throw new Error('Este enlace ya venció');
    if (v.estado !== 'abierta') throw new Error('Este enlace de reseña ya no está disponible');
    rec = { id: resenaEnlace_(d.t).id };
  } else {
    const p = rows_('Pedidos').find(x => x.id === String(d.id || ''));
    if (!p || !tel8_(d.telefono) || tel8_(p.telefono) !== tel8_(d.telefono)) throw new Error('No encontramos ese pedido');
    const ya = resenaDe_(p.ventaId, p.id);
    if (ya && ya.estado !== 'pedida') throw new Error('Ya dejaste tu reseña de esta compra. ¡Gracias!');
    if (!resenaPuede_(p)) throw new Error('Podrás opinar cuando recibas tu pedido');
    rec = ya ? { id: ya.id, pedidoId: p.id } : { clave: '', ventaId: p.ventaId || '', pedidoId: p.id, pedida: '' };
  }
  upsert_('Resenas', Object.assign(rec, { fecha: ahora_(), estrellas: n, texto: texto, nombre: nombre, estado: 'visible' }));
  resenasCambio_();
  return true;
}
// Un pedido en línea entregado hace poco y que el cliente hizo en la tienda (los que anota el negocio van por el enlace de la venta)
function resenaPuede_(p) { return p.estado === 'entregado' && !p.origen && String(p.fecha).slice(0, 10) >= diasAtras_(RESENA_DIAS); }
// d: { op: 'responder', id, texto } (vacío quita la respuesta) · { op: 'reportar', id, motivo }
function resenaAccion_(u, d) {
  req_(u, ['admin']); resenasReq_();
  const x = rows_('Resenas').find(y => y.id === String(d.id || '') && y.estado !== 'pedida');
  if (!x) throw new Error('La reseña no existe');
  if (d.op === 'responder') { const t = txt_(d.texto, 300); upsert_('Resenas', { id: x.id, respuesta: t, respondida: t ? ahora_() : '' }); resenasCambio_(); }
  else if (d.op === 'reportar') { const m = txt_(d.motivo, 200); if (!m) throw new Error('Escribe por qué la reportas'); upsert_('Resenas', { id: x.id, reporte: m }); }
  else throw new Error('Acción no válida');
  return resenasLista_(u);
}
// Lo que salió con una venta o entró con una compra, por producto y opción (para devolverlo al anular)
function movDe_(refId, tipo, desdeMs) {
  const o = {};
  rowsDesde_('Inventario', desdeMs).forEach(m => { if (m.refId === refId && m.tipo === tipo) { const k = m.productoId + (m.variante ? SEPV + m.variante : ''); o[k] = r3_((o[k] || 0) - Number(m.cantidad)); } });
  return o;
}
const totPorId_ = o => { const t = {}; Object.keys(o || {}).forEach(k => { const id = k.split(SEPV)[0]; t[id] = r3_((t[id] || 0) + o[k]); }); return t; };

function ajusteStock_(u, d) {
  req_(u, ['admin','bodega']);
  const p = rows_('Productos').find(x => x.id === d.id);
  if (!p) throw new Error('El producto no existe');
  if (p.tipo !== 'producto') throw new Error('Este artículo no controla existencias');
  const actA = girosActivos_(), fijaA = tiendaAsignada_(u, actA);
  if (fijaA && giroDeProd_(p, actA) !== fijaA) throw new Error('«' + p.nombre + '» es de otra tienda');
  const modo = d.modo; // 'entrada' | 'salida' | 'conteo'
  if (!esNum_(d.cantidad)) throw new Error('Escribe la cantidad');
  const n = r3_(d.cantidad);
  if (!(n >= 0)) throw new Error('Cantidad no válida');
  const V = varsDe_(p), vk = V ? varKey_(p, d.variante) : '';
  if (V && !vk) throw new Error('Elige ' + opsDe_(p).map(o => o.n.toLowerCase()).join(' y ') + ' que ajustas');
  const base = vk && V[vk] ? Number(V[vk].s) || 0 : p.stock;
  let delta;
  if (modo === 'conteo') delta = r3_(n - base);
  else if (modo === 'entrada') delta = n;
  else if (modo === 'salida') delta = -n;
  else throw new Error('Tipo de ajuste no válido');
  if (!delta) return rows_('Productos').find(x => x.id === p.id);
  if (modo !== 'conteo' && !(n > 0)) throw new Error('La cantidad debe ser mayor a cero');
  const motivo = txt_(d.motivo, 120) || (modo === 'conteo' ? 'Conteo físico' : modo === 'entrada' ? 'Entrada' : 'Salida');
  moverStock_({ [p.id + (vk ? SEPV + vk : '')]: delta }, 'ajuste', '', u, motivo, undefined, { [p.id]: p.costo });
  return rows_('Productos').find(x => x.id === p.id);
}

function kardex_(u, d) {
  req_(u, ['admin','bodega']);
  const us = porId_(rows_('Usuarios'));
  return desc_(rows_('Inventario').filter(m => m.productoId === d.id), 'fecha').slice(0, 200)
    .map(m => { m.usuario = us[m.usuarioId] ? us[m.usuarioId].nombre : ''; return m; });
}

/* ---- Conteo físico de inventario (1.9.93): se cuentan varios productos y se ajusta de una vez lo que no cuadra ----
   d.lineas: [{ id, v: opción ('' si el producto no tiene), c: lo contado, m: motivo }]. Lo que no se contó no se toca.
   Cada diferencia queda en el historial del producto como «ajuste» con refId = id del conteo (y entra a la contabilidad como cualquier ajuste).
   El resumen de los últimos 20 conteos se guarda en Config.sysConteos (no lo puede cambiar el cliente: no está en CONFIG_EDITABLE). */
const MOT_CONTEO = ['Dañado', 'Pérdida', 'Vencido', 'Error de registro', 'Otro'];
function conteoAplicar_(u, d) {
  req_(u, ['admin','bodega']);
  const L = Array.isArray(d.lineas) ? d.lineas.slice(0, 3000) : [];
  if (!L.length) throw new Error('No contaste ningún producto');
  const pm = porId_(rows_('Productos')), actA = girosActivos_(), fijaA = tiendaAsignada_(u, actA);
  const id = 'CT' + Date.now().toString(36).toUpperCase(), vistos = {}, porMot = {}, costos = {};
  const R = { cuadran: 0, faltanU: 0, faltanL: 0, sobranU: 0, sobranL: 0, dif: 0 };
  L.forEach(x => {
    const p = pm[x && x.id];
    if (!p || p.tipo !== 'producto') throw new Error('Un producto del conteo ya no existe o no lleva existencias. Cierra el conteo y vuelve a abrirlo.');
    if (fijaA && giroDeProd_(p, actA) !== fijaA) throw new Error('«' + p.nombre + '» es de otra tienda');
    const V = varsDe_(p), vk = V ? varKey_(p, x.v) : '';
    if (V && !vk) throw new Error('Falta la opción de «' + p.nombre + '» (talla, tono…)');
    const k = p.id + (vk ? SEPV + vk : '');
    if (vistos[k]) return; vistos[k] = 1;
    if (!esNum_(x.c)) throw new Error('Revisa lo contado de «' + p.nombre + '»');
    const c = r3_(x.c); if (!(c >= 0)) throw new Error('Lo contado de «' + p.nombre + '» no es válido');
    const base = vk ? Number(V[vk] && V[vk].s) || 0 : Number(p.stock) || 0, delta = r3_(c - base);
    if (!delta) { R.cuadran++; return; }
    const val = r2_(Math.abs(delta) * (Number(p.costo) || 0)), mot = MOT_CONTEO.indexOf(x.m) >= 0 ? x.m : '';
    if (delta < 0) { R.faltanU = r3_(R.faltanU - delta); R.faltanL = r2_(R.faltanL + val); } else { R.sobranU = r3_(R.sobranU + delta); R.sobranL = r2_(R.sobranL + val); }
    R.dif++; costos[p.id] = p.costo;
    (porMot[mot] = porMot[mot] || {})[k] = delta;
  });
  // Un movimiento por motivo (el kardex dice por qué); moverStock_ vuelve a leer las existencias en cada llamada
  Object.keys(porMot).forEach(m => moverStock_(porMot[m], 'ajuste', id, u, 'Conteo físico' + (m ? ' · ' + m : ''), undefined, costos));
  let hist = parseJ_(config_().sysConteos, []); if (!Array.isArray(hist)) hist = [];
  const res = Object.assign({ id: id, fecha: ahora_(), quien: txt_(d.quien, 40) || u.nombre, por: u.nombre, alcance: txt_(d.alcance, 60) || 'Todo el inventario',
    ciego: d.ciego === true, contados: Object.keys(vistos).length, sinContar: Math.max(0, Math.floor(Number(d.sinContar) || 0)), tienda: fijaA || '' }, R);
  hist = [res].concat(hist).slice(0, 20);
  guardarConfig_({ sysConteos: JSON.stringify(hist) });
  return { conteo: res, conteos: hist, productos: rows_('Productos') };
}
function conteos_(u) { req_(u, ['admin','bodega']); const h = parseJ_(config_().sysConteos, []); return Array.isArray(h) ? h : []; }
// Las diferencias de un conteo ya aplicado (para verlo de nuevo desde el historial)
function conteoDetalle_(u, d) {
  req_(u, ['admin','bodega']);
  const id = txt_(d.id, 30); if (!/^CT[0-9A-Z]+$/.test(id)) throw new Error('Conteo no válido');
  const pm = porId_(rows_('Productos'));
  return rows_('Inventario').filter(m => m.refId === id).map(m => { const p = pm[m.productoId] || {}, c = Number(m.cantidad) || 0;
    return { nombre: p.nombre || 'Producto borrado', variante: m.variante || '', cantidad: c, valor: r2_(Math.abs(c) * (Number(m.costo) || 0)), motivo: String(m.nota || '').replace(/^Conteo físico( · )?/, ''), stock: m.stock }; });
}

/* ===================== VENTAS ===================== */

// Recibos (1.9.117): lo usado para pagar facturas ya cuenta en esas facturas. Para sumar ventas y ganancia, cada recibo vale
// total − usado (un recibo usado por completo no se cuenta). La Caja, el SAR y los listados siguen con el total del documento.
function vNeta_(v) { return v && v.recibo ? r2_(v.total - (Number(v.usado) || 0)) : v.total; }
function ventasNetas_(l) {
  return l.filter(v => !esSaldoIni_(v) && !(v.recibo && Number(v.usado) > 0.004 && vNeta_(v) <= 0.004)).map(v => {
    if (!v.recibo || !(Number(v.usado) > 0.004)) return v;
    const f = v.total > 0 ? vNeta_(v) / v.total : 0;
    return Object.assign({}, v, { total: vNeta_(v), subtotal: r2_(v.subtotal * f), descuento: r2_(v.descuento * f) });
  });
}
function tasaLinea_(p, cfg) {
  if (p && p.tasaIsv !== '' && p.tasaIsv !== undefined && p.tasaIsv !== null) return Number(p.tasaIsv) / 100;
  return Number(cfg.isv) || 0;
}

function venta_(u, d, interno) {
  req_(u, ['admin','cajero']);
  interno = interno || {}; // datos internos de editarVenta_: nunca vienen de la app
  const cfg = config_();
  const incl = cfg.preciosConISV !== 'no';
  // Si la misma venta llega dos veces (se cortó la conexión y se volvió a tocar Cobrar), se devuelve la primera
  // ed: datos de la venta que se está corrigiendo (editarVenta_). Lo devuelto por la original cuenta como existencia.
  const ed = interno.ed || null, dev = ed ? ed.devuelto : {}, devTot = totPorId_(dev);
  const clave = ed ? '' : txt_(d.clave, 60), kc = clave ? 'VK_' + (NEG ? NEG.id : '') + '_' + clave : '';
  // Venta hecha sin señal (modo sin internet): llega cuando vuelve la conexión, a veces días después
  const off = !ed && d.offline && typeof d.offline === 'object' ? d.offline : null;
  if (kc) {
    let vid = null; try { vid = CacheService.getScriptCache().get(kc); } catch (e) {}
    // La caché dura horas; una venta sin señal puede reenviarse días después: su clave también queda guardada en la venta
    const ya = (vid ? rows_('Ventas').find(x => x.id === vid) : null) || (off ? rows_('Ventas').find(x => x.clave === clave) : null);
    if (ya) return { venta: ya, detalle: rows_('VentaDetalle').filter(x => x.ventaId === ya.id), productos: rows_('Productos'), repetida: true,
      saldoCliente: ya.clienteId ? (saldosClientes_()[ya.clienteId] || 0) : 0, sar: cfg.sarActivo === 'si' ? estadoSAR_() : null };
  }
  // Pedido en línea: debe estar pendiente; sus precios son los que vio el cliente
  const preciosPedido = Object.create(null), costosPedido = Object.create(null);
  // Precios que ya se acordaron en el pedido, la orden del Patio o la cuenta de la mesa (p. ej. con una oferta que terminó antes de cobrar)
  const acordados = Object.create(null), acuerda = l => (Array.isArray(l) ? l : []).forEach(x => { if (x && x.productoId) (acordados[x.productoId] = acordados[x.productoId] || []).push(r2_(x.precio)); });
  // Venta ligada a una cita/encargo: vale el precio acordado en la cita (lo puso quien la agendó)
  const agLig = d.agendaId ? rows_('Agenda').find(x => x.id === d.agendaId && x.estado === 'pendiente') : null;
  const precioLigado = p => !!agLig && !!agLig.productoId && agLig.productoId === p.id; // solo la línea de la cita, y solo al precio acordado en ella
  if (d.pedidoId) {
    const pe = rows_('Pedidos').find(x => x.id === d.pedidoId);
    if (!pe) throw new Error('El pedido en línea ya no existe');
    if (!d.cuentaId && !ed && modOn_('mesas') && (cuentasMesaActivas_().some(x => x.pedidoId === pe.id) || rows_('Comandas').some(k => k.pedidoId === pe.id && k.estado !== 'cancelada'))) throw new Error('Este pedido ya está en Mesas: cóbralo desde ahí');
    if ((pe.ventaId || pe.estado === 'entregado') && !(ed && (!pe.ventaId || pe.ventaId === ed.de))) throw new Error('Este pedido ya se cobró');
    if (pe.estado === 'cancelado') throw new Error('Este pedido está cancelado');
    parseJ_(pe.items, []).forEach(x => { if (x && x.productoId) preciosPedido[x.productoId] = r2_(x.precio); });
    acuerda(parseJ_(pe.items, []));
    // Compras en línea: lo apartado sale con el costo real de la factura; si todavía viene en camino no se puede entregar
    const rb = reciboDe_(pe);
    if (rb && !rb.liberado) {
      if (!rb.llego && !ed) throw new Error('El pedido ' + pe.numero + ' todavía viene en camino: toca «Ya llegó» cuando lo tengas para entregarlo');
      parseJ_(pe.items, []).forEach((x, k) => { if (esCompraLinea_(x) && rb.costos[k] !== null && rb.costos[k] !== undefined) (costosPedido[txt_(x.nombre, 80)] = costosPedido[txt_(x.nombre, 80)] || []).push(Number(rb.costos[k]) || 0); }); // una cola por nombre: dos artículos con el mismo nombre conservan cada uno su costo
    }
  }
  // Cuenta de una mesa (restaurante): debe seguir abierta; la venta queda a nombre del mesero que atendió la mesa
  const cta = d.cuentaId && !ed ? rows_('MesaCuentas').find(x => x.id === d.cuentaId) : null;
  if (d.cuentaId && !ed && (!cta || ['abierta', 'cuenta'].indexOf(cta.estado) < 0)) throw new Error('La cuenta de esta mesa ya se cobró o se cerró. Revisa en Mesas.');
  if (cta) acuerda(parseJ_(cta.items, []));
  if (d.ordenId) { const oa = rows_('Ordenes').find(x => x.id === d.ordenId); if (oa && !oa.ventaId) acuerda(parseJ_(oa.items, [])); }
  const pm = porId_(rows_('Productos'));
  if (!Array.isArray(d.items)) throw new Error('El ticket está vacío');
  if (Array.isArray(d.sus)) { // las fechas se validan antes de escribir nada
    const h0 = hoy_();
    d.sus.forEach(sd => { if (sd.vence && sd.vence < h0) throw new Error('Una fecha de vencimiento ya pasó'); (Array.isArray(sd.asig) ? sd.asig : []).forEach(a => { if (a.vence && a.vence < h0) throw new Error('La fecha de vencimiento de ' + (a.plataforma || 'una plataforma') + ' ya pasó'); }); });
  }
  const sumaP = {}; d.items.forEach(i => { if (i && i.productoId) sumaP[i.productoId] = (sumaP[i.productoId] || 0) + (Number(i.cantidad) || 0); });
  // Suscripciones por varios meses: la línea vale precio × meses (también cuando cobra un cajero)
  const mesesIdx = {}; if (Array.isArray(d.sus)) d.sus.forEach(sd => { const m = parseInt(sd && sd.meses, 10); if (sd && m >= 2 && m <= 24) mesesIdx[Number(sd.idx)] = m; });
  const OFV = ofertas_(), diaOf = off && /^\d{4}-\d{2}-\d{2}T/.test(String(off.fecha || '')) && String(off.fecha).slice(0, 10) <= hoy_() ? String(off.fecha).slice(0, 10) : ''; // sin señal: vale la oferta del día en que se cobró
  const items = d.items.map((i, ix) => {
    if (!i || typeof i !== 'object') throw new Error('Un artículo del ticket no es válido');
    const p = i.productoId ? pm[i.productoId] : null;
    if (i.productoId && !p) throw new Error('Un producto del ticket ya no existe');
    if (!esNum_(i.cantidad)) throw new Error('Cantidad no válida');
    const cant = r3_(i.cantidad);
    if (!(cant > 0)) throw new Error('Cantidad no válida');
    // Existencia por opción: la línea dice qué tono / talla / presentación es
    const vk = p && varsDe_(p) ? varKey_(p, i.variante || i.descripcion) : '';
    if (p && varsDe_(p) && !vk && p.tipo === 'producto') throw new Error('Elige ' + opsDe_(p).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + p.nombre + '»');
    if (!(i.precio === undefined || i.precio === '' || i.precio === null) && !esNum_(i.precio)) throw new Error('Precio no válido');
    let precio = (i.precio === undefined || i.precio === '' || i.precio === null) ? (p ? precioHoy_(p, vk, OFV, diaOf) : 0) : r2_(i.precio);
    if (p && u.rol !== 'admin' && precioLigado(p)) { const acordado = r2_(Number(agLig.monto) || 0), pvL = precioVar_(p, vk); if (Math.abs(precio - acordado) > 0.004 && Math.abs(precio - pvL) > 0.004) precio = acordado > 0 ? acordado : pvL; }
    else if (p && u.rol !== 'admin') { // solo el administrador cambia precios (en un pedido en línea vale el precio del pedido)
      const delPedido = preciosPedido[p.id];
      const esp = tienePrecioVar_(p, vk) ? 0 : precioCant_(p, sumaP[p.id]), pv = precioHoy_(p, vk, OFV, diaOf), pn = precioVar_(p, vk);
      const porMeses = mesesIdx[ix] && susDeProducto_(p).length ? r2_(pv * mesesIdx[ix]) : 0;
      // El precio normal también se acepta con la oferta puesta: una app que todavía no la tiene cobró lo que mostró en pantalla
      if (Math.abs(precio - pv) > 0.004 && Math.abs(precio - pn) > 0.004 && !(acordados[p.id] || []).some(x => Math.abs(precio - x) < 0.005) && !(porMeses && Math.abs(precio - r2_(pn * mesesIdx[ix])) < 0.005) && !(delPedido !== undefined && Math.abs(precio - delPedido) < 0.005) && !(esp && Math.abs(precio - esp) < 0.005) && !(porMeses && Math.abs(precio - porMeses) < 0.005)) precio = delPedido !== undefined ? delPedido : porMeses || pv;
    }
    if (precio < 0) throw new Error('Precio no válido');
    const desc = p ? p.nombre + (i.variante ? ' · ' + txt_(i.variante, 60) : '') : txt_(i.descripcion, 80);
    if (!desc) throw new Error('Escribe la descripción del artículo');
    if (!p && !(i.costo === undefined || i.costo === '' || i.costo === null) && !(Number(i.costo) >= 0)) throw new Error('El costo de «' + desc + '» no es válido');
    const costoP = p ? (ed && ed.costos && ed.costos[p.id] !== undefined ? ed.costos[p.id] : tieneReceta_(p) ? costoReceta_(p, pm) : p.costo) : 0; // al editar, lo ya vendido conserva su costo; un plato cuesta lo que valen hoy sus piezas
    return { p: p, vk: vk, productoId: p ? p.id : '', descripcion: vk && i.variante === undefined && p ? p.nombre + ' · ' + vk.split(', ').map(x => x.split(': ')[1]).join(' · ') : desc, cantidad: cant, precio: precio, costo: p ? costoP : costosPedido[desc] !== undefined ? r4_(costosPedido[desc].length > 1 ? costosPedido[desc].shift() : costosPedido[desc][0]) : r4_(Math.max(0, Number(i.costo) || 0)), serie: txt_(i.serie, 60), garantia: p && p.garantia ? Number(p.garantia) : (parseInt(i.garantia, 10) || 0) };
  });
  if (!items.length) throw new Error('El ticket está vacío');
  // Recibo (1.9.117): ingreso sin productos, sin ISV ni costo. 'disp' = queda disponible para pagar una factura del mismo cliente
  const esRec = d.recibo === 'si' || d.recibo === 'disp' ? d.recibo : '';
  if (esRec) {
    if (ed) throw new Error('Los recibos no se editan: anúlalo y hazlo de nuevo');
    if (items.length !== 1 || items[0].p) throw new Error('Un recibo lleva solo el valor y el concepto');
    if (d.plazo || d.pedidoId || d.ordenId || d.agendaId || d.consultaId || d.cotizacionId || d.cuentaId || (Array.isArray(d.sus) && d.sus.length) || (Array.isArray(d.usarRecibos) && d.usarRecibos.length)) throw new Error('Un recibo lleva solo el valor y el concepto');
    if (esRec === 'disp' && !(d.clienteId && rows_('Clientes').some(c => c.id === d.clienteId))) throw new Error('Para dejar el recibo disponible para una factura, elige el cliente');
    items[0].costo = 0;
  }
  // Existencias
  const pedido = {}, pedidoK = {};
  items.forEach(i => { if (i.p && i.p.tipo === 'producto') { pedido[i.productoId] = r3_((pedido[i.productoId] || 0) + i.cantidad); const k = i.productoId + (i.vk ? SEPV + i.vk : ''); pedidoK[k] = r3_((pedidoK[k] || 0) + i.cantidad); } });
  // Sin señal no se frena: la venta ya se hizo en el mostrador (la existencia puede quedar en negativo y se avisa)
  if (cfg.venderSinStock !== 'si' && !off) {
    Object.keys(pedido).forEach(id => { const p = pm[id], hay = r3_(p.stock + (ed && !ed.listo ? devTot[id] || 0 : 0)); if (hay < pedido[id]) throw new Error('No hay suficiente «' + p.nombre + '» (quedan ' + hay + ')'); });
    Object.keys(pedidoK).forEach(k => { const [id, vk] = k.split(SEPV); if (!vk) return; const p = pm[id], V = varsDe_(p), x = V && V[vk]; if (!x) return;
      const hay = r3_((Number(x.s) || 0) + (ed && !ed.listo ? dev[k] || 0 : 0)); if (hay < pedidoK[k]) throw new Error('No hay suficiente «' + p.nombre + ' (' + vk + ')» (quedan ' + hay + ')'); });
  }
  // Reserva: lo apartado para otros pedidos confirmados no se vende. Solo el administrador puede venderlo igual (la app manda en rsvOk los productos que aceptó, o 1 = todo;
  // una app de antes de la 1.9.146 no manda rsv y al administrador no se le frena). Lo que ya es de este pedido o de esta venta siempre pasa.
  const rsvOk = u.rol !== 'admin' ? [] : !d.rsv || d.rsvOk === 1 ? null : Array.isArray(d.rsvOk) ? d.rsvOk.map(String) : []; // null = todo
  if (cfg.venderSinStock !== 'si' && !off && !cta && rsvOk) {
    const lig = pedLigado_(d), R = reservado_(lig ? lig.id : '', pm);
    if (Object.keys(R).length) {
      const mio = lig ? pedSuma_(pedLleva_(lig, pm)) : {};
      Object.keys(Object.assign({}, pedido, pedidoK)).forEach(k => {
        const [id, vk] = k.split(SEPV), p = pm[id]; if ((!R[k] && !R[id]) || rsvOk.indexOf(id) >= 0) return;
        const V = vk ? varsDe_(p) : null, suma = ed && !ed.listo ? (vk ? dev[k] : devTot[id]) || 0 : 0;
        const base = r3_((V && V[vk] ? Number(V[vk].s) || 0 : Number(p.stock) || 0) + suma), propio = Math.max(mio[k] || 0, (vk ? dev[k] : devTot[id]) || 0);
        const hay = Math.max(0, r3_(base - (R[k] || 0)), Math.min(propio, base)), lleva = vk ? pedidoK[k] : pedido[id];
        if (hay < lleva) throw new Error('Reservado: ' + noAlcanza_(p.nombre + (vk ? ' (' + vk + ')' : ''), hay, R[k] || 0) + (u.rol === 'admin' ? '.' : '. Solo el administrador puede venderlo.'));
      });
    }
  }
  const metodo = METODOS.indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  // Facturación SAR (solo si el negocio la activó en Ajustes)
  const sar = cfg.sarActivo === 'si' && !esRec, fd = d.fiscal || {}; // un recibo no es factura: no gasta número SAR
  if (sar) {
    const est = estadoSAR_(cfg);
    if (est.estado === 'incompleto') throw new Error('Faltan los datos de facturación SAR. Complétalos en Ajustes › Facturación SAR.');
    if (est.estado === 'vencido') throw new Error('La fecha límite de emisión del CAI ya pasó (' + cfg.sarLimite + '). Pide un CAI nuevo al SAR y actualízalo en Ajustes › Facturación SAR.');
    if (est.estado === 'agotado') throw new Error('Se terminaron los números de factura autorizados. Pide un rango nuevo al SAR y actualízalo en Ajustes › Facturación SAR.');
  }
  const exo = sar && !!fd.exonerado;
  if (exo && !txt_(fd.oce) && !txt_(fd.cre) && !txt_(fd.sag)) throw new Error('Para una venta exonerada escribe el número de la orden de compra exenta, de la constancia de exonerado o del registro SAG');
  // Las líneas se redondean primero: así el detalle siempre suma el subtotal
  const subtotal = r2_(items.reduce((a, i) => a + r2_(i.cantidad * i.precio), 0));
  const descuento = r2_(Math.min(Math.max(0, Number(d.descuento) || 0), subtotal));
  if (u.rol !== 'admin' && subtotal > 0 && descuento > subtotal * 0.5 + 0.004) throw new Error('El descuento máximo es del 50 % (' + money_(r2_(subtotal * 0.5), cfg) + '). Un descuento mayor lo da el administrador.');
  const factor = subtotal ? (subtotal - descuento) / subtotal : 1;
  const F = { exento: 0, exonerado: 0, g15: 0, g18: 0, i15: 0, i18: 0 }, B = { 15: 0, 18: 0 };
  items.forEach(i => {
    const base = r2_(i.cantidad * i.precio) * factor, t = esRec ? 0 : tasaLinea_(i.p, cfg);
    const neto = incl && t ? base / (1 + t) : base, imp = incl ? base - neto : base * t;
    if (!t) F.exento += neto;
    else if (exo) F.exonerado += neto;
    else if (Math.abs(t - 0.18) < 0.001) { F.g18 += neto; F.i18 += imp; B[18] += base; }
    else { F.g15 += neto; F.i15 += imp; B[15] += base; }
  });
  // Cada parte se redondea y el total es la suma de las partes (en la factura todo cuadra al centavo)
  ['exento', 'exonerado', 'g15', 'g18'].forEach(k => { F[k] = r2_(F[k]); });
  if (incl) { F.i15 = r2_(r2_(B[15]) - F.g15); F.i18 = r2_(r2_(B[18]) - F.g18); } else { F.i15 = r2_(F.i15); F.i18 = r2_(F.i18); }
  const isv = r2_(F.i15 + F.i18);
  const total = r2_(F.exento + F.exonerado + F.g15 + F.g18 + F.i15 + F.i18);
  const costo = r2_(items.reduce((a, i) => a + i.cantidad * (i.costo || 0), 0));
  let recibido = 0, cambio = 0, saldo = 0;
  const clienteId = d.clienteId && rows_('Clientes').some(c => c.id === d.clienteId) ? d.clienteId : '';
  // Venta pagada a alguien que no está guardado como cliente: solo se anota su nombre (al crédito se exige cliente registrado, más abajo)
  const clienteNombre = clienteId ? '' : txt_(d.clienteNombre, 60);
  // Anticipo ya pagado (orden de trabajo, cita o encargo): se descuenta de lo que falta por pagar, no del total de la venta
  let antTot = anticipoDe_(d.ordenId || d.agendaId || d.pedidoId || d.cotizacionId);
  if (d.ordenId && !d.agendaId && !d.pedidoId) antTot = r2_(antTot + antCitaOrden_(rows_('Ordenes').find(x => x.id === d.ordenId))); // carwash: lo que pagó al apartar en la tienda
  // Recibos del cliente usados como pago (1.9.117): se suman al anticipo, que la Caja ya descuenta de la venta
  const usoRec = [];
  if (!esRec && Array.isArray(d.usarRecibos) && d.usarRecibos.length) {
    if (off) throw new Error('Para usar un recibo necesitas internet');
    if (!clienteId) throw new Error('Elige el cliente para usar sus recibos');
    const vm = porId_(rows_('Ventas'));
    let tope = r2_(total - Math.min(antTot, total));
    d.usarRecibos.forEach(x => {
      const rc = x && vm[x.id], m = r2_(x && x.monto);
      if (!rc || !rc.recibo || rc.anulada || rc.corregida) throw new Error('Un recibo ya no existe o se anuló. Vuelve a abrir el cobro.');
      if (rc.clienteId !== clienteId) throw new Error('El recibo ' + rc.numero + ' es de otro cliente');
      if (rc.recibo !== 'disp' || Number(rc.saldo) > 0.004) throw new Error('El recibo ' + rc.numero + ' no está disponible para facturas');
      if (usoRec.some(y => y.id === rc.id)) throw new Error('El recibo ' + rc.numero + ' está repetido');
      const disp = r2_(rc.total - (Number(rc.usado) || 0));
      if (!(m > 0) || m > disp + 0.004) throw new Error('Del recibo ' + rc.numero + ' solo hay ' + money_(disp, cfg) + ' disponible');
      if (m > tope + 0.004) throw new Error('Los recibos suman más que el total de la venta');
      tope = r2_(tope - m); usoRec.push({ id: rc.id, n: rc.numero, m: m });
    });
    antTot = r2_(antTot + usoRec.reduce((a, y) => a + y.m, 0));
  }
  if (antTot > total + 0.004) throw new Error('El anticipo ya pagado (' + money_(antTot, cfg) + ') es mayor que el total (' + money_(total, cfg) + '). Revisa el total: si vas a devolver la diferencia, regístrala como gasto «Devolución de anticipo».');
  const anticipo = r2_(Math.min(antTot, total));
  const porPagar = r2_(total - anticipo);
  let plan = null;
  if (metodo === 'Crédito') {
    if (!clienteId) throw new Error('Para vender al crédito selecciona un cliente registrado');
    recibido = r2_(Math.min(Math.max(0, Number(d.recibido) || 0), porPagar));
    saldo = r2_(porPagar - recibido);
    // Venta a plazos: el saldo lleva también los intereses (interés fijo mensual sobre el precio completo)
    if (d.plazo && typeof d.plazo === 'object') {
      if (ed || off) throw new Error(ed ? 'Las ventas a plazos no se editan: anúlala y vuelve a hacerla' : 'Las ventas a plazos necesitan internet');
      plan = plazoPlan_(d.plazo, total, porPagar, recibido, cfg);
      saldo = r2_(saldo + plan.interes);
    }
    const cli = rows_('Clientes').find(c => c.id === clienteId);
    // Al corregir una venta, su saldo anterior deja de contar y los abonos que ya tenía se descuentan
    const debe = (saldosClientes_()[clienteId] || 0) - (ed && !ed.listo && ed.cliente === clienteId ? ed.saldoAnt : 0), nuevoSaldo = saldo - (ed ? ed.pagado : 0);
    if (!off && !(ed && ed.listo) && cli.limite > 0 && nuevoSaldo > 0.004 && debe + nuevoSaldo > cli.limite + 0.004) throw new Error('Supera el límite de crédito de ' + cli.nombre + ' (' + money_(cli.limite, cfg) + '). Ya debe ' + money_(debe, cfg) + '.');
  } else if (metodo === 'Efectivo') {
    recibido = d.recibido === undefined || d.recibido === '' || d.recibido === null ? porPagar : r2_(d.recibido);
    if (recibido + 0.004 < porPagar) throw new Error('El efectivo recibido es menor que lo que falta por pagar');
    cambio = r2_(recibido - porPagar);
  } else {
    recibido = porPagar;
  }
  // Todo lo que puede fallar se revisa antes de escribir: RTN y suscripciones (perfiles ocupados, cuentas)
  const cliF = sar && clienteId ? rows_('Clientes').find(c => c.id === clienteId) : null;
  const rtnC = sar ? String(fd.rtn !== undefined && fd.rtn !== null ? fd.rtn : (cliF && cliF.rtn) || '').replace(/\D/g, '') : '';
  if (rtnC && rtnC.length !== 14) throw new Error('El RTN del cliente debe tener 14 números');
  const planSus = susPlan_(d, items, clienteId);
  // Solo validar (editarVenta_ revisa todo antes de tocar la venta original)
  if (interno.soloValidar) return { total: total, saldo: saldo, recibido: recibido, metodo: metodo, clienteId: clienteId };
  // Número de factura: se toma al final, cuando ya pasaron todas las validaciones (no deja huecos)
  let factura = '', fiscal = '';
  if (sar) {
    const cli = cliF;
    const n = Number(cfg.seqF) || Number(cfg.sarDesde);
    factura = numFactura_(cfg, n);
    guardarConfig_({ seqF: String(n + 1) });
    fiscal = JSON.stringify(Object.assign({ cai: cfg.sarCai, desde: numFactura_(cfg, Number(cfg.sarDesde)), hasta: numFactura_(cfg, Number(cfg.sarHasta)), limite: cfg.sarLimite,
      razon: cfg.sarRazon || cfg.nombre, rtnE: cfg.sarRtn, dir: cfg.sarDireccion, nombre: txt_(fd.nombre || (cli && cli.nombre) || '', 100) || 'Consumidor Final', rtn: rtnC,
      oce: exo ? txt_(fd.oce, 40) : '', cre: exo ? txt_(fd.cre, 40) : '', sag: exo ? txt_(fd.sag, 40) : '', letras: letras_(total) }, F));
  }
  const fecha = ahora_(), fOff = off && !factura ? fechaOff_(off.fecha) : ''; // con factura SAR: la fecha del envío (no se emite atrasada)
  if (plan) plan.num = siguiente_('PL'); // número de contrato: solo cuando ya pasó todo
  const venta = {
    // Una venta corregida conserva su número interno, su fecha y quién la vendió. Si lleva factura SAR nueva (o su mes ya
    // se cerró en Contabilidad), queda con la fecha de hoy: una factura no se emite con fecha atrasada.
    id: newId_('Ventas'), numero: ed ? ed.numero : siguiente_('V'), fecha: ed && !factura && !mesCerrado_(ed.fecha) ? ed.fecha : fOff || fecha, clienteId: clienteId, clienteNombre: clienteNombre, usuarioId: ed ? ed.usuarioId : u.id,
    subtotal: subtotal, descuento: descuento, isv: isv, total: total, costo: costo, metodo: metodo,
    recibido: recibido, cambio: cambio, saldo: saldo, pedidoId: d.pedidoId || '', cotizacionId: txt_(d.cotizacionId, 24), anulada: false, nota: txt_(d.nota, 200),
    factura: factura, fiscal: fiscal, servicio: ['mesa', 'llevar', 'domicilio'].indexOf(d.servicio) >= 0 && (d.servicio !== 'mesa' || d.mesa || d.cocina) ? d.servicio : '', mesa: txt_(d.mesa, 20), cocina: txt_(d.cocina, 200), anticipo: anticipo,
    mesero: ed ? ed.mesero || '' : cta ? cta.meseroId || '' : '', clave: clave,
    interes: plan ? plan.interes : 0, plazo: plan ? JSON.stringify(plan) : '',
    recibo: esRec, usado: 0, pagoRec: usoRec.length ? JSON.stringify(usoRec) : ''
  };
  if (cta) { const ll = cta.tipo === 'llevar' || cta.tipo === 'domicilio'; venta.servicio = ll ? cta.tipo : 'mesa'; venta.mesa = ll ? '' : txt_(cta.mesa, 20); }
  // Sección (giro) de cada línea: queda guardada para que los reportes por sección no cambien si después mueves el producto
  const activos = girosActivos_(cfg), gl = items.map(i => giroLinea_(i, pm, activos)), mg = {};
  items.forEach((i, k) => { if (gl[k]) mg[gl[k]] = (mg[gl[k]] || 0) + i.cantidad * i.precio; });
  const gDom = Object.keys(mg).reduce((a, b) => !a || mg[b] > mg[a] ? b : a, '') || activos[0];
  const detalle = items.map((i, k) => ({
    id: newId_('VentaDetalle') + k, ventaId: venta.id, productoId: i.productoId, descripcion: i.descripcion,
    cantidad: i.cantidad, precio: r2_(i.precio), costo: r4_(i.costo || 0), total: r2_(i.cantidad * i.precio), serie: i.serie || '', garantia: i.garantia || '', giro: gl[k] || gDom
  }));
  if (tiendasAct_(cfg).length > 1) venta.sucursal = ed && ed.tienda ? ed.tienda : tiendaReq_(u, d) || (girosActivos_(cfg).length > 1 ? gDom : 'P'); // con sucursales, el dueño en «Todos» vende en la principal
  appendRows_('Ventas', [venta]);
  appendRows_('VentaDetalle', detalle);
  usoRec.forEach(y => { const rc = rows_('Ventas').find(x => x.id === y.id); upsert_('Ventas', { id: y.id, usado: r2_((Number(rc.usado) || 0) + y.m) }); });
  const cambios = {};
  Object.keys(pedidoK).forEach(k => { cambios[k] = -pedidoK[k]; });
  // Platos con receta: salen sus piezas (no frenan la venta: si faltan, la existencia queda en negativo y se ve en el inventario)
  items.forEach(i => { const rc = i.p ? recetaDe_(i.p) : null; if (rc) rc.forEach(x => { if (pm[x.id] && pm[x.id].tipo === 'producto') cambios[x.id] = r3_((cambios[x.id] || 0) - i.cantidad * x.n); }); });
  moverStock_(cambios, 'venta', venta.id, u, ed ? 'Edición ' + venta.numero : venta.numero + (off ? ' (sin señal)' : ''), fecha);
  if (d.pedidoId) upsert_('Pedidos', { id: d.pedidoId, estado: 'entregado', ventaId: venta.id, actualizado: ahora_() });
  const nuevasSus = susRegistrar_(u, planSus, venta);
  cerrarLigados_(d, venta);
  if (!ed) cwVentaPatio_(u, d, venta, detalle, cfg);
  const mesaQueda = cta ? mesaCobrada_(cta, d, venta) : 0;
  if (kc) { try { CacheService.getScriptCache().put(kc, venta.id, 21600); } catch (e) {} } // la venta quedó completa: un reintento la devuelve
  if (MULTI_NEGOCIO && NEG && !ed) { try { mSet_('Licencias', NEG.lic, usoLic_(1)); } catch (e) {} }
  const prodsF = rows_('Productos'), movidos = Object.keys(cambios).map(k => k.split(SEPV)[0]);
  // Sin señal: lo que quedó en negativo (otro teléfono también lo vendió sin señal) → «Se vendió de más»
  const demas = off ? prodsF.filter(p => p.tipo === 'producto' && Number(p.stock) < 0 && movidos.indexOf(p.id) >= 0).map(p => ({ id: p.id, nombre: p.nombre, stock: p.stock })) : [];
  return { venta: venta, detalle: detalle, productos: prodsF, saldoCliente: clienteId ? (saldosClientes_()[clienteId] || 0) : 0, sar: sar ? estadoSAR_() : null, accesos: nuevasSus.length ? susAccesos_(nuevasSus) : [], mesaQueda: mesaQueda, demas: demas };
}

// Venta hecha sin señal: conserva la hora en que se hizo si es creíble (no futura, de los últimos 8 días,
// después del último cierre de caja y con su mes sin cerrar en Contabilidad). Si no, queda con la hora del envío.
function fechaOff_(f) {
  f = String(f || '').slice(0, 16);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(f)) return '';
  const now = ahora_();
  if (f > now || f.slice(0, 10) < fechaMas_(now, -8)) return '';
  if (mesCerrado_(f)) return '';
  const uc = rows_('Cierres').reduce((a, c) => String(c.hasta || '') > a ? String(c.hasta) : a, '');
  if (uc && f <= uc.slice(0, 16)) return '';
  return f;
}

// ¿El mes de esta fecha ya se cerró en Contabilidad? (si el módulo está activo)
function mesCerrado_(fecha) { try { if (!contabOn_()) return false; const c = contabCfg_().cerrado; return !!c && String(fecha || '').slice(0, 7) <= c; } catch (e) { return false; } }
// Anular o editar algo de hace más de 90 días que movió efectivo descuadraría la caja abierta (esa ventana es la que lee la caja)
function noMuyViejo_(x, efectivo, que) {
  if (efectivo && (idMs_(x.id) || 0) && idMs_(x.id) < ventanaMs_()) throw new Error((que || 'Este movimiento') + ' es de hace más de ' + DIAS_VENTANA + ' días y movió efectivo: ya no se puede anular ni cambiar desde aquí. Registra la devolución o el ajuste con fecha de hoy.');
}

function rango_(d) {
  const desde = d.desde ? (d.desde.length === 10 ? d.desde + 'T00:00' : d.desde) : '';
  const hasta = d.hasta ? (d.hasta.length === 10 ? d.hasta + 'T23:59' : d.hasta) : '';
  return { desde: desde, hasta: hasta };
}

function ventas_(u, d) {
  req_(u, ['admin','cajero']);
  const r = rango_(d);
  let v = rows_('Ventas').filter(x => (!r.desde || x.fecha >= r.desde) && (!r.hasta || x.fecha <= r.hasta));
  if (d.clienteId) v = v.filter(x => x.clienteId === d.clienteId);
  if (u.rol === 'cajero' && !d.clienteId) v = v.filter(x => x.usuarioId === u.id || x.fecha.slice(0, 10) === hoy_());
  const ids = {};
  v.forEach(x => { x.detalle = []; ids[x.id] = x; });
  rows_('VentaDetalle').forEach(det => { if (ids[det.ventaId]) ids[det.ventaId].detalle.push(det); });
  const t = tiendaReq_(u, d);
  if (t) { const act = tiendasAct_(), tv = tiendasVentas_(v, [].concat.apply([], v.map(x => x.detalle)), act); v = v.filter(x => tv[x.id] === t); }
  // Ventas editadas: la versión anterior va dentro de la corregida y no se lista aparte
  v.forEach(x => { if (x.corrige && ids[x.corrige]) x.anterior = Object.assign({}, ids[x.corrige], { anterior: undefined }); });
  v = v.filter(x => !x.corregida);
  const act = v.filter(x => !x.anulada), actN = ventasNetas_(act);
  const lista = desc_(v, 'fecha');
  return { lista: lista.slice(0, 500), n: v.length, recortada: lista.length > 500,
    resumen: { total: r2_(actN.reduce((a, x) => a + x.total, 0)), n: actN.length, anuladas: v.length - act.length,
      credito: r2_(act.filter(x => x.metodo === 'Crédito').reduce((a, x) => a + x.saldo, 0)) } };
}

// Sucursales: se trabaja en el local del documento (quien tiene local solo toca los de su local)
function anularVenta_(u, d) { return conDocLocal_(u, rows_('Ventas').find(x => x.id === d.id), 'Esta venta', () => anularVentaEn_(u, d)); }
function anularVentaEn_(u, d) {
  req_(u, ['admin']);
  const v = rows_('Ventas').find(x => x.id === d.id);
  if (!v) throw new Error('La venta no existe');
  if (v.anulada) throw new Error('La venta ya está anulada');
  if (v.recibo && Number(v.usado) > 0.004) { const f = rows_('Ventas').find(x => !x.anulada && parseJ_(x.pagoRec, []).some(y => y.id === v.id)); throw new Error('Este recibo ya se usó en la factura ' + (f ? f.numero : '') + '. Anula primero esa factura.'); }
  if (rows_('Abonos').some(a => !a.anulado && parseJ_(a.aplicado, []).some(x => x.id === v.id))) throw new Error('Esta venta tiene abonos. Anula primero los abonos del cliente.');
  noMuyViejo_(v, v.metodo === 'Efectivo' || (v.metodo === 'Crédito' && Number(v.recibido) > 0), 'Esta venta');
  moverStock_(salidoDe_(v), 'anulación', v.id, u, 'Anulación ' + v.numero);
  upsert_('Ventas', { id: v.id, anulada: true, saldo: 0, anulacion: marca_(), nota: (v.nota ? v.nota + ' · ' : '') + 'Anulada por ' + u.nombre + ' ' + ahora_().replace('T', ' ') + (d.motivo ? ': ' + txt_(d.motivo, 120) : '') });
  if (v.pedidoId) { const pe = rows_('Pedidos').find(x => x.id === v.pedidoId && x.ventaId === v.id); const rl = pe ? reciboDe_(pe) : null; // liberado: no vuelve a apartado
    if (pe) upsert_('Pedidos', rl && rl.liberado ? { id: pe.id, ventaId: '', actualizado: ahora_() } : { id: pe.id, estado: 'listo', ventaId: '', actualizado: ahora_() }); }
  try { susDeshacer_(rows_('Suscripciones').filter(x => x.ventaId === d.id), 'Venta anulada'); } catch (e) {}
  // Recibos que pagaron esta venta: lo usado vuelve a quedar disponible
  parseJ_(v.pagoRec, []).forEach(y => { const rc = rows_('Ventas').find(x => x.id === y.id); if (rc) upsert_('Ventas', { id: rc.id, usado: r2_(Math.max(0, (Number(rc.usado) || 0) - (Number(y.m) || 0))) }); });
  // La orden o cita que se cobró con esta venta vuelve a quedar por cobrar (con su anticipo)
  rows_('Ordenes').filter(o => o.ventaId === v.id).forEach(o => upsert_('Ordenes', { id: o.id, estado: 'listo', ventaId: '', actualizado: ahora_() }));
  rows_('Agenda').filter(a => a.ventaId === v.id).forEach(a => upsert_('Agenda', { id: a.id, estado: 'pendiente', ventaId: '', actualizado: ahora_() }));
  return { productos: rows_('Productos') };
}

// Recibos de un cliente que se pueden usar para pagar una factura: marcados «disponible», pagados y con saldo por usar
function recibosCliente_(u, d) {
  req_(u, ['admin','cajero']);
  const l = rows_('Ventas').filter(v => d.clienteId && v.clienteId === d.clienteId && v.recibo === 'disp' && !v.anulada && !v.corregida && !(Number(v.saldo) > 0.004) && r2_(v.total - (Number(v.usado) || 0)) > 0.004)
    .sort((a, b) => String(a.fecha) < String(b.fecha) ? -1 : 1);
  const ids = {}; l.forEach(v => { ids[v.id] = 1; });
  const det = {}; rows_('VentaDetalle').forEach(x => { if (ids[x.ventaId] && !det[x.ventaId]) det[x.ventaId] = x.descripcion; });
  return l.map(v => ({ id: v.id, numero: v.numero, fecha: v.fecha, concepto: det[v.id] || 'Recibo', total: v.total, usado: Number(v.usado) || 0, disp: r2_(v.total - (Number(v.usado) || 0)) }));
}
// Marcar o desmarcar «Queda disponible para una factura» (solo mientras no se haya usado nada)
function reciboDisp_(u, d) {
  req_(u, ['admin','cajero']);
  const v = rows_('Ventas').find(x => x.id === d.id);
  if (!v || !v.recibo) throw new Error('Ese documento no es un recibo');
  if (v.anulada) throw new Error('El recibo está anulado');
  if (Number(v.usado) > 0.004) throw new Error('Este recibo ya se usó en una factura: no se puede cambiar');
  if (d.disp && !v.clienteId) throw new Error('Para dejar el recibo disponible para una factura, el recibo debe tener cliente');
  upsert_('Ventas', { id: v.id, recibo: d.disp ? 'disp' : 'si' });
  return rows_('Ventas').find(x => x.id === d.id);
}

/* ===================== EDITAR UNA VENTA =====================
 * Corrige cantidades, precios, productos, cliente, forma de pago o descuento de una venta ya hecha.
 * Por dentro: la original queda anulada (con su motivo) y se registra la versión corregida con el MISMO número,
 * la misma fecha y el mismo vendedor. Así todo cuadra solo:
 *  - Inventario: vuelve lo de la original y sale lo de la corregida (solo se mueve la diferencia).
 *  - Caja: la diferencia en efectivo entra o sale de la caja abierta, aunque la venta sea de un día ya cerrado.
 *  - Crédito: los abonos que ya tenía pasan a la versión corregida.
 *  - Facturación SAR: la factura anterior queda anulada y la corregida lleva el número que sigue (así lo pide el SAR).
 * Todo se valida ANTES de tocar la original, para que nunca quede una venta anulada sin su reemplazo. */
// Sucursales: se trabaja en el local del documento (quien tiene local solo toca los de su local)
function editarVenta_(u, d) { return conDocLocal_(u, rows_('Ventas').find(x => x.id === d.id), 'Esta venta', () => editarVentaEn_(u, d)); }
function editarVentaEn_(u, d) {
  req_(u, ['admin']);
  const v = rows_('Ventas').find(x => x.id === d.id);
  if (!v) throw new Error('La venta no existe');
  if (v.corregida) throw new Error('Esta venta ya se editó. Abre la versión corregida para cambiarla otra vez.');
  if (v.recibo) throw new Error('Los recibos no se editan: anúlalo y hazlo de nuevo');
  if (v.anulada) throw new Error('No se puede editar una venta anulada');
  if (v.plazo) throw new Error('Esta venta es a plazos: para cambiarla, anúlala y vuelve a hacerla.');
  if (Number(v.anticipo) > 0) throw new Error('Esta venta se cobró con un anticipo (orden, cita, encargo o pedido). Para cambiarla, anúlala y vuelve a cobrarla desde ahí.');
  noMuyViejo_(v, v.metodo === 'Efectivo' || (v.metodo === 'Crédito' && Number(v.recibido) > 0), 'Esta venta');
  const motivo = txt_(d.motivo, 120);
  if (!motivo) throw new Error('Escribe por qué cambias la venta');
  const det = rows_('VentaDetalle').filter(x => x.ventaId === v.id);
  // Abonos que el cliente ya hizo a esta venta: pasan a la corregida
  const abonos = rows_('Abonos').filter(a => !a.anulado && parseJ_(a.aplicado, []).some(x => x.id === v.id));
  const pagado = r2_(abonos.reduce((t, a) => t + parseJ_(a.aplicado, []).filter(x => x.id === v.id).reduce((s, x) => s + Number(x.monto || 0), 0), 0));
  const cfg = config_();
  if (pagado > 0 && d.clienteId !== v.clienteId) throw new Error('Esta venta ya tiene abonos del cliente (' + money_(pagado, cfg) + '): no se puede cambiar de cliente.');
  if (pagado > 0 && d.metodo !== 'Crédito') throw new Error('Esta venta ya tiene abonos (' + money_(pagado, cfg) + '): debe seguir al crédito.');
  const devuelto = salidoDe_(v), costos = {};
  det.forEach(i => { if (i.productoId && costos[i.productoId] === undefined) costos[i.productoId] = Number(i.costo) || 0; });
  // Una suscripción nueva necesita sus datos de acceso: eso se cobra como venta nueva, no editando
  const pmE = porId_(rows_('Productos')), yaEstaban = new Set(det.map(i => i.productoId).filter(Boolean));
  const susNueva = (d.items || []).map(i => i && pmE[i.productoId]).find(p => p && !yaEstaban.has(p.id) && susDeProducto_(p).length);
  if (susNueva) throw new Error('«' + susNueva.nombre + '» es una suscripción: para venderla usa Vender (ahí eliges la cuenta y el perfil).');
  const ed = { de: v.id, devuelto: devuelto, costos: costos, saldoAnt: v.saldo, pagado: pagado, cliente: v.clienteId, fecha: v.fecha, numero: v.numero, usuarioId: v.usuarioId, mesero: v.mesero || '', listo: false, tienda: v.sucursal || '' };
  // Datos fiscales de la factura anterior (si el cliente no cambió, se conservan)
  const fzA = parseJ_(v.fiscal, null), fd = d.fiscal || (fzA && d.clienteId === v.clienteId ? { rtn: fzA.rtn, nombre: fzA.nombre, exonerado: !!(fzA.oce || fzA.cre || fzA.sag), oce: fzA.oce, cre: fzA.cre, sag: fzA.sag } : undefined);
  const nd = { items: d.items, clienteId: d.clienteId, clienteNombre: d.clienteNombre === undefined ? v.clienteNombre : d.clienteNombre, metodo: d.metodo, descuento: d.descuento, recibido: d.recibido, nota: d.nota === undefined ? v.nota : d.nota, pedidoId: v.pedidoId,
    fiscal: fd, servicio: v.servicio, mesa: v.mesa, cocina: v.cocina, rsv: d.rsv, rsvOk: d.rsvOk };
  // 1) Validar todo (existencias, límite de crédito, abonos) sin escribir nada
  const pre = venta_(u, nd, { ed: ed, soloValidar: true });
  if (pre.saldo - pagado < -0.004) throw new Error('El nuevo total es menor que lo que el cliente ya abonó (' + money_(pagado, cfg) + '). Anula primero ese abono o deja un total mayor.');
  // 2) La original queda anulada: vuelve su inventario
  const subs = (() => { try { return rows_('Suscripciones').filter(x => x.ventaId === v.id); } catch (e) { return []; } })();
  moverStock_(devuelto, 'anulación', v.id, u, 'Edición ' + v.numero + ' (antes)');
  upsert_('Ventas', { id: v.id, anulada: true, saldo: 0, anulacion: marca_(), nota: (v.nota ? v.nota + ' · ' : '') + 'Editada por ' + u.nombre + ' ' + ahora_().replace('T', ' ') + ': ' + motivo });
  if (v.pedidoId) { const pe = rows_('Pedidos').find(x => x.id === v.pedidoId && x.ventaId === v.id); const rl = pe ? reciboDe_(pe) : null; // liberado: no vuelve a apartado
    if (pe) upsert_('Pedidos', rl && rl.liberado ? { id: pe.id, ventaId: '', actualizado: ahora_() } : { id: pe.id, estado: 'listo', ventaId: '', actualizado: ahora_() }); }
  // 3) La versión corregida
  ed.listo = true;
  const r = venta_(u, nd, { ed: ed });
  const nv = r.venta;
  upsert_('Ventas', { id: v.id, corregida: nv.id });
  abonos.forEach(a => { upsert_('Abonos', { id: a.id, aplicado: JSON.stringify(parseJ_(a.aplicado, []).map(x => x.id === v.id ? Object.assign({}, x, { id: nv.id, numero: nv.numero }) : x)) }); });
  const edicion = { antes: { total: v.total, metodo: v.metodo, cliente: v.clienteId, factura: v.factura, items: det.map(i => ({ d: i.descripcion, c: i.cantidad, p: i.precio })) }, motivo: motivo, por: u.nombre, fecha: ahora_(), veces: (parseJ_(v.edicion, {}).veces || 0) + 1 };
  upsert_('Ventas', { id: nv.id, saldo: r2_(Math.max(0, nv.saldo - pagado)), corrige: v.id, edicion: JSON.stringify(edicion) });
  // Lo que estaba ligado a la venta original (consulta, orden de trabajo, cita) pasa a la versión corregida:
  // así no vuelve a salir «por cobrar» ni queda apuntando a una venta anulada
  ['Consultas', 'Ordenes', 'Agenda'].forEach(t => { try { rows_(t).filter(x => x.ventaId === v.id).forEach(x => upsert_(t, t === 'Consultas' ? { id: x.id, ventaId: nv.id, total: nv.total, actualizado: ahora_() } : { id: x.id, ventaId: nv.id, actualizado: ahora_() })); } catch (e) {} });
  // Suscripciones (streaming): siguen con la venta si su producto sigue en ella; si se quitó, se cancelan
  const sigue = new Set(r.detalle.map(x => x.productoId).filter(Boolean));
  subs.forEach(x => { if (x.estado !== 'cancelada' && x.estado !== 'renovada' && sigue.has(x.productoId)) upsert_('Suscripciones', { id: x.id, ventaId: nv.id }); });
  susDeshacer_(subs.filter(x => !sigue.has(x.productoId)), 'Se quitó al editar la venta ' + v.numero);
  const vf = rows_('Ventas').find(x => x.id === nv.id);
  return { venta: vf, detalle: r.detalle, anterior: v.id, productos: rows_('Productos'), saldoCliente: vf.clienteId ? (saldosClientes_()[vf.clienteId] || 0) : 0, sar: r.sar };
}

/* Un solo registro por toque: si la respuesta se perdió por mala señal y el usuario vuelve a tocar, se devuelve lo que ya se
 * guardó en vez de registrarlo otra vez (igual que las ventas). La app manda d.clave; sin clave todo sigue como antes. */
function unaVez_(pref, d, fn) {
  const clave = txt_(d && d.clave, 60), kc = clave && NEG ? 'VK_' + NEG.id + '_' + pref + '_' + clave : '';
  if (!kc) return fn();
  let ya = null; try { ya = CacheService.getScriptCache().get(kc); } catch (e) {}
  if (ya) {
    const r = parseJ_(ya, null);
    if (r && typeof r === 'object') { if (r.__prod) { delete r.__prod; r.productos = rows_('Productos'); } r.repetida = true; return r; }
    throw new Error('Esto ya se había registrado hace un momento: no se guardó dos veces. Cierra y revisa.');
  }
  const r = fn();
  try { const c = Object.assign({}, r); if (c.productos) { delete c.productos; c.__prod = 1; } const j = JSON.stringify(c); CacheService.getScriptCache().put(kc, j.length < 60000 ? j : '1', 21600); } catch (e) {}
  return r;
}

/* ===================== CUENTAS POR COBRAR (abonos) ===================== */

/* ===================== VENTAS A PLAZOS (1.9.115) =====================
 * Venta al crédito con prima, interés fijo mensual sobre el precio completo (ISV incluido en el precio; los intereses no llevan ISV)
 * y cuotas mensuales iguales: cada cuota = capital (saldo ÷ meses) + interés (precio × tasa). El plan, los datos del producto y la
 * mora vigente quedan guardados en la venta (columna plazo, JSON) para el contrato. */
const PLZ_PROD = ['marca', 'anio', 'color', 'serie', 'motor', 'placa', 'otros'];
function mesSumado_(f, k) { // misma fecha k meses después (si el mes es más corto, el último día)
  const a = Number(f.slice(0, 4)), m = Number(f.slice(5, 7)) - 1 + k, d = Number(f.slice(8, 10)), y = a + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
  const ult = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
  return y + '-' + String(mm + 1).padStart(2, '0') + '-' + String(Math.min(d, ult)).padStart(2, '0');
}
function plazoPlan_(p, total, porPagar, prima, cfg) {
  if (!modOn_('plazos')) throw new Error('Activa «Ventas a plazos» en Ajustes › Funciones');
  const tasa = r2_(p.tasa), meses = parseInt(p.meses, 10);
  if (!(tasa >= 0 && tasa <= 20)) throw new Error('El interés mensual debe estar entre 0 % y 20 %');
  if (!(meses >= 1 && meses <= 60)) throw new Error('El plazo debe ser de 1 a 60 meses');
  const fin = r2_(porPagar - prima);
  if (!(fin > 0.004)) throw new Error('La prima cubre todo el precio: no queda nada para pagar a plazos');
  const primer = String(p.primer || '');
  if (!FECHA_RE.test(primer) || primer < hoy_()) throw new Error('Elige la fecha del primer pago (hoy o después)');
  const im = r2_(total * tasa / 100), interes = r2_(im * meses), cuotas = [];
  let ac = 0, ai = 0;
  for (let k = 0; k < meses; k++) {
    const ult = k === meses - 1, c = ult ? r2_(fin - ac) : r2_(fin / meses), i = ult ? r2_(interes - ai) : im;
    ac = r2_(ac + c); ai = r2_(ai + i);
    cuotas.push({ n: k + 1, f: mesSumado_(primer, k), c: c, i: i });
  }
  const pr = p.prod && typeof p.prod === 'object' ? p.prod : {}, prod = {};
  PLZ_PROD.forEach(k => { prod[k] = txt_(pr[k], k === 'otros' ? 200 : 60); });
  const campos = String(cfg.plzCampos || '').split(',');
  if (campos.indexOf('serie') >= 0 && !prod.serie) throw new Error('Escribe el N.º de serie o chasis en «Datos del producto»');
  if (campos.indexOf('motor') >= 0 && !prod.motor) throw new Error('Escribe el N.º de motor en «Datos del producto»');
  const mora = cfg.plzMora === 'si' ? { tipo: cfg.plzMoraTipo === 'pct' ? 'pct' : 'fijo', monto: Math.max(0, r2_(cfg.plzMoraMonto)), gracia: Math.max(0, Math.min(60, parseInt(cfg.plzMoraGracia, 10) || 0)) } : null;
  return { tasa: tasa, meses: meses, primer: primer, base: total, prima: prima, fin: fin, im: im, interes: interes, cuota: r2_(cuotas[0].c + cuotas[0].i), cuotas: cuotas, prod: prod, mora: mora, conCapital: cfg.plzCapital === 'si' };
}

// Estado de las cuotas: lo pagado a cuotas = (saldo financiado + intereses) − saldo (la mora se cobra y paga en el mismo abono)
function diasEntre_(a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5); }
// Cuotas vigentes: las del contrato menos el capital abonado por adelantado y el interés que por eso ya no se cobra (plazo.caps).
// Las del contrato (plazo.cuotas) nunca se tocan. La app hace el mismo cálculo en plzCuotas().
function plazoCuotas_(pl) {
  const m = {}; (pl.caps || []).forEach(x => (x.q || []).forEach(q => { const y = m[q.n] = m[q.n] || { c: 0, i: 0 }; y.c = r2_(y.c + q.c); y.i = r2_(y.i + q.i); }));
  return pl.cuotas.map(q => ({ n: q.n, f: q.f, c0: r2_(q.c), i0: r2_(q.i), c: r2_(q.c - (m[q.n] ? m[q.n].c : 0)), i: r2_(q.i - (m[q.n] ? m[q.n].i : 0)) }));
}
function plazoEstado_(v) {
  const pl = parseJ_(v.plazo, null); if (!pl || !Array.isArray(pl.cuotas)) return { morasPend: [], cs: [] };
  const hoy = hoy_(), cs = plazoCuotas_(pl), cobradas = {}; (pl.moras || []).forEach(m => { cobradas[m.n] = 1; });
  let ac = r2_(cs.reduce((t, q) => t + q.c + q.i, 0) - (Number(v.saldo) || 0));
  const morasPend = [];
  cs.forEach(q => {
    const tot = r2_(q.c + q.i), pag = Math.min(tot, Math.max(0, ac)); ac = r2_(ac - pag); q.debe = r2_(tot - pag);
    if (tot - pag > 0.004 && q.f < hoy && pl.mora && !cobradas[q.n]) { const dias = diasEntre_(q.f, hoy); if (dias > (Number(pl.mora.gracia) || 0)) morasPend.push({ n: q.n, dias: dias, monto: pl.mora.tipo === 'pct' ? r2_(tot * (Number(pl.mora.monto) || 0) / 100) : r2_(pl.mora.monto) }); }
  });
  return { morasPend: morasPend, cs: cs };
}
// Cartera de ventas a plazos: ventas con plan y los pagos que se les aplicaron (el estado de cada cuota lo arma la app)
function carteraPlazos_(u, d) {
  req_(u, ['admin','cajero']);
  const cm = porId_(rows_('Clientes'));
  const ventas = rows_('Ventas').filter(v => v.plazo && !v.anulada && !v.corregida && enLocal_(v)).map(v => ({ id: v.id, numero: v.numero, fecha: v.fecha, clienteId: v.clienteId, cliente: cm[v.clienteId] ? cm[v.clienteId].nombre : v.clienteNombre || '', telefono: cm[v.clienteId] ? cm[v.clienteId].telefono || '' : '', total: v.total, recibido: v.recibido, metodoPrima: v.metodo, saldo: v.saldo, plazo: v.plazo }));
  const ids = {}; ventas.forEach(v => { ids[v.id] = 1; });
  const abonos = rows_('Abonos').filter(a => !a.anulado && parseJ_(a.aplicado, []).some(x => ids[x.id])).map(a => ({ id: a.id, fecha: a.fecha, metodo: a.metodo, monto: a.monto, aplicado: a.aplicado }));
  return { ventas: ventas, abonos: abonos };
}

function abono_(u, d) {
  req_(u, ['admin','cajero']);
  const cli = rows_('Clientes').find(c => c.id === d.clienteId);
  if (!cli) throw new Error('Selecciona un cliente');
  const monto = r2_(d.monto);
  if (!(monto > 0)) throw new Error('El monto debe ser mayor a cero');
  let pend = rows_('Ventas').filter(v => v.clienteId === cli.id && !v.anulada && v.saldo > 0.004).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  // Ventas a plazos (1.9.116): el abono puede ir primero a una venta elegida y cobrar la mora de cuotas atrasadas
  const primero = d.mora && d.mora.ventaId ? d.mora.ventaId : d.ventaId;
  if (primero && pend.some(v => v.id === primero)) pend = pend.filter(v => v.id === primero).concat(pend.filter(v => v.id !== primero));
  let moraV = null, moraTot = 0, moraQ = [];
  if (d.mora && d.mora.ventaId) {
    moraV = pend.find(v => v.id === d.mora.ventaId && v.plazo);
    if (!moraV) throw new Error('Esa venta a plazos ya no tiene saldo');
    const pedidas = (Array.isArray(d.mora.cuotas) ? d.mora.cuotas : []).map(Number);
    (plazoEstado_(moraV).morasPend || []).filter(x => pedidas.indexOf(x.n) >= 0).forEach(x => { moraTot = r2_(moraTot + x.monto); moraQ.push({ n: x.n, monto: x.monto, f: hoy_() }); });
    if (!(moraTot > 0)) throw new Error('Esas cuotas no tienen mora pendiente');
    if (monto < moraTot - 0.004) throw new Error('El abono debe cubrir al menos la mora (' + money_(moraTot, config_()) + ')');
    moraV.saldo = r2_(moraV.saldo + moraTot);
  }
  const deuda = r2_(pend.reduce((a, v) => a + v.saldo, 0));
  if (monto > deuda + 0.004) throw new Error('El abono es mayor que el saldo (' + money_(deuda, config_()) + ')');
  let resta = monto;
  const aplicado = [];
  pend.forEach(v => {
    if (resta <= 0.004 && v !== moraV) return;
    const x = r2_(Math.min(resta, v.saldo));
    const upd = { id: v.id, saldo: r2_(v.saldo - x) };
    if (v === moraV) { const pl = parseJ_(v.plazo, {}); pl.moras = (pl.moras || []).concat(moraQ); upd.plazo = JSON.stringify(pl); }
    upsert_('Ventas', upd);
    aplicado.push(v === moraV ? { id: v.id, numero: v.numero, monto: x, mora: moraTot } : { id: v.id, numero: v.numero, monto: x });
    resta = r2_(resta - x);
  });
  const metodo = ['Efectivo','Tarjeta','Transferencia'].indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const a = upsert_('Abonos', { fecha: ahora_(), clienteId: cli.id, monto: monto, metodo: metodo, aplicado: JSON.stringify(aplicado), usuarioId: u.id, nota: txt_(d.nota, 200), anulado: false, sucursal: tiendaReq_(u, d) || (tiendasAct_().length > 1 ? tiendasAct_()[0] : '') });
  if (moraV) { const pl = parseJ_(rows_('Ventas').find(v => v.id === moraV.id).plazo, {}); (pl.moras || []).forEach(m => { if (!m.ab && moraQ.some(q => q.n === m.n)) m.ab = a.id; }); upsert_('Ventas', { id: moraV.id, plazo: JSON.stringify(pl) }); }
  return { abono: a, saldo: saldosClientes_()[cli.id] || 0 };
}

/* Recibo aplicado a facturas pendientes (1.9.158): el usuario elige una o varias y cuánto va a cada una.
 * Se guarda como un abono (baja la deuda y entra a Caja); no es una venta nueva, porque la factura ya contó cuando se hizo. */
function reciboFacturas_(u, d) {
  req_(u, ['admin','cajero']);
  const cfg = config_(), cli = rows_('Clientes').find(c => c.id === d.clienteId);
  if (!cli) throw new Error('Selecciona un cliente');
  const vm = porId_(rows_('Ventas').filter(v => v.clienteId === cli.id && !v.anulada && !v.corregida)), vistas = {};
  const partes = (Array.isArray(d.partes) ? d.partes : []).slice(0, 100).map(x => ({ v: vm[x && x.id], monto: r2_(x && x.monto) }));
  if (!partes.length) throw new Error('Elige al menos una factura');
  partes.forEach(x => {
    if (!x.v || !(x.v.saldo > 0.004)) throw new Error('Una de las facturas ya no tiene saldo. Vuelve a abrir el recibo.');
    if (vistas[x.v.id]) throw new Error('La factura ' + x.v.numero + ' está dos veces'); vistas[x.v.id] = 1;
    if (!(x.monto > 0)) throw new Error('Escribe cuánto va a la factura ' + x.v.numero);
    if (x.monto > x.v.saldo + 0.004) throw new Error('La factura ' + x.v.numero + ' solo debe ' + money_(x.v.saldo, cfg));
  });
  const monto = r2_(partes.reduce((t, x) => t + x.monto, 0));
  if (Math.abs(monto - r2_(d.monto)) > 0.004) throw new Error('Lo aplicado a las facturas no suma el valor del recibo');
  const aplicado = partes.map(x => ({ id: x.v.id, numero: x.v.numero, fac: x.v.factura || '', monto: x.monto, rec: 1, queda: r2_(x.v.saldo - x.monto) }));
  aplicado.forEach(x => upsert_('Ventas', { id: x.id, saldo: x.queda }));
  const metodo = ['Efectivo','Tarjeta','Transferencia'].indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const a = upsert_('Abonos', { fecha: ahora_(), clienteId: cli.id, monto: monto, metodo: metodo, aplicado: JSON.stringify(aplicado), usuarioId: u.id, nota: txt_(d.nota, 200), anulado: false, sucursal: tiendaReq_(u, d) || (tiendasAct_().length > 1 ? tiendasAct_()[0] : '') });
  return { abono: a, saldo: saldosClientes_()[cli.id] || 0 };
}

/* Abono a capital de una venta a plazos (1.9.157): cancela capital desde la última cuota hacia atrás.
 * La cuota cuyo capital queda cubierto se salda sin interés; la que queda a medias paga interés en proporción al capital que le falta.
 * Solo con el cliente al día. La próxima cuota no se toca: se paga completa en su fecha. */
function abonoCapital_(u, d) {
  req_(u, ['admin','cajero']);
  const cfg = config_();
  if (cfg.plzCapital !== 'si') throw new Error('Activa «Abono a capital» en Ajustes › Ventas a plazos');
  const v = rows_('Ventas').find(x => x.id === d.ventaId && x.clienteId === d.clienteId && x.plazo && !x.anulada && !x.corregida);
  if (!v || !(v.saldo > 0.004)) throw new Error('Esa venta a plazos ya no tiene saldo');
  const monto = r2_(d.monto);
  if (!(monto > 0)) throw new Error('El monto debe ser mayor a cero');
  const hoy = hoy_(), cs = plazoEstado_(v).cs, deben = cs.filter(q => q.debe > 0.004);
  if (deben.some(q => q.f < hoy)) throw new Error('El cliente tiene cuotas atrasadas: primero cobra lo vencido');
  const cola = deben.slice(1).filter(q => q.c > 0.004), max = r2_(cola.reduce((t, q) => t + q.c, 0));
  if (!(max > 0)) throw new Error('Solo queda la próxima cuota: cóbrala en «Pagar cuotas»');
  if (monto > max + 0.004) throw new Error('Lo máximo que se puede abonar a capital es ' + money_(max, cfg) + ' (la próxima cuota se paga completa en su fecha)');
  let resta = monto, perd = 0;
  const qs = [];
  for (let k = cola.length - 1; k >= 0 && resta > 0.004; k--) {
    const q = cola[k], c = r2_(Math.min(resta, q.c)), rc = r2_(q.c - c), ri = rc <= 0.004 ? 0 : Math.min(q.i, r2_(q.i0 * rc / q.c0)), i = r2_(q.i - ri);
    qs.push({ n: q.n, c: c, i: i, rc: rc, ri: ri }); resta = r2_(resta - c); perd = r2_(perd + i);
  }
  const metodo = ['Efectivo','Tarjeta','Transferencia'].indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const a = upsert_('Abonos', { fecha: ahora_(), clienteId: v.clienteId, monto: monto, metodo: metodo, aplicado: JSON.stringify([{ id: v.id, numero: v.numero, monto: monto, capital: 1, perd: perd, qs: qs }]), usuarioId: u.id, nota: txt_(d.nota, 200), anulado: false, sucursal: tiendaReq_(u, d) || (tiendasAct_().length > 1 ? tiendasAct_()[0] : '') });
  const pl = parseJ_(v.plazo, {});
  pl.caps = (pl.caps || []).concat([{ ab: a.id, f: hoy, q: qs.map(q => ({ n: q.n, c: q.c, i: q.i })) }]);
  upsert_('Ventas', { id: v.id, saldo: r2_(v.saldo - monto - perd), plazo: JSON.stringify(pl) });
  return { abono: a, saldo: saldosClientes_()[v.clienteId] || 0 };
}

// Sucursales: se trabaja en el local del documento (quien tiene local solo toca los de su local)
function anularAbono_(u, d) { return conDocLocal_(u, rows_('Abonos').find(x => x.id === d.id), 'Este abono', () => anularAbonoEn_(u, d)); }
function anularAbonoEn_(u, d) {
  req_(u, ['admin']);
  const a = rows_('Abonos').find(x => x.id === d.id);
  if (!a) throw new Error('El abono no existe');
  if (a.anulado) throw new Error('El abono ya está anulado');
  if (a.ref) { const lig = rows_('Ordenes').find(x => x.id === a.ref) || rows_('Agenda').find(x => x.id === a.ref) || rows_('Pedidos').find(x => x.id === a.ref); const vl = lig && lig.ventaId ? rows_('Ventas').find(x => x.id === lig.ventaId && !x.anulada) : null;
    if (vl) throw new Error('Este anticipo ya se aplicó en la venta ' + vl.numero + '. Anula primero esa venta.'); }
  noMuyViejo_(a, a.metodo === 'Efectivo', 'Este abono');
  const vm = porId_(rows_('Ventas'));
  // Los abonos a capital se anulan del más nuevo al más viejo: cada uno siguió desde donde quedó el anterior
  parseJ_(a.aplicado, []).filter(x => x.capital).forEach(x => { const cp = vm[x.id] ? parseJ_(vm[x.id].plazo, {}).caps || [] : []; if (cp.length && cp[cp.length - 1].ab !== a.id && cp.some(y => y.ab === a.id)) throw new Error('Hay un abono a capital más reciente en esta venta. Anula primero ese.'); });
  parseJ_(a.aplicado, []).forEach(x => { const v = vm[x.id]; if (!v || v.anulada) return;
    const upd = { id: v.id, saldo: r2_(v.saldo + x.monto - (Number(x.mora) || 0) + (Number(x.perd) || 0)) };
    if (x.capital) { const pl = parseJ_(v.plazo, {}); pl.caps = (pl.caps || []).filter(m => m.ab !== a.id); upd.plazo = JSON.stringify(pl); }
    if (x.mora && v.plazo) { const pl = parseJ_(v.plazo, {}); pl.moras = (pl.moras || []).filter(m => m.ab !== a.id); upd.plazo = JSON.stringify(pl); }
    upsert_('Ventas', upd); });
  upsert_('Abonos', { id: a.id, anulado: true, anulacion: marca_(), nota: (a.nota ? a.nota + ' · ' : '') + 'Anulado por ' + u.nombre + ' ' + ahora_().replace('T', ' ') });
  return { saldo: saldosClientes_()[a.clienteId] || 0 };
}

function cuentaCliente_(u, d) {
  req_(u, ['admin','cajero']);
  const cli = rows_('Clientes').find(c => c.id === d.id);
  if (!cli) throw new Error('El cliente no existe');
  const ventas = desc_(rows_('Ventas').filter(v => v.clienteId === cli.id && !v.corregida), 'fecha'); // de una venta editada solo se ve la versión corregida
  const ids = {};
  ventas.forEach(v => { v.detalle = []; ids[v.id] = v; });
  rows_('VentaDetalle').forEach(x => { if (ids[x.ventaId]) ids[x.ventaId].detalle.push(x); });
  const abonos = desc_(rows_('Abonos').filter(a => a.clienteId === cli.id), 'fecha');
  const act = ventas.filter(v => !v.anulada);
  return { ventas: ventas.slice(0, 200), abonos: abonos.slice(0, 200), saldo: saldosClientes_()[cli.id] || 0,
    totalComprado: r2_(act.reduce((a, v) => a + vNeta_(v), 0)), compras: act.length, ultima: act.length ? act[0].fecha : '' };
}

/* ===================== COMPRAS Y PROVEEDORES ===================== */

function compra_(u, d) {
  req_(u, ['admin','bodega']);
  const prods = rows_('Productos'), pm = porId_(prods);
  // Para crear productos dentro de la compra sin repetir nombres ni códigos
  const nombres = {}, codigos = {};
  prodsGiro_().forEach(p => { nombres[String(p.nombre).trim().toLowerCase()] = p; if (p.codigo) codigos[String(p.codigo).toLowerCase()] = p; });
  const vacio = x => x === undefined || x === null || String(x).trim() === '';
  const items = (d.items || []).map(i => {
    const precio = vacio(i.precio) ? null : r2_(i.precio);
    let margen = vacio(i.margen) || !isFinite(Number(i.margen)) ? null : r2_(i.margen);
    if (margen !== null && !(margen >= 0 && margen <= 10000)) margen = null;
    let p;
    if (i.nuevo) {
      const n = i.nuevo, nombre = txt_(n.nombre, 80), clave = nombre.toLowerCase(), codigo = txt_(n.codigo, 40);
      if (!nombre) throw new Error('Escribe el nombre del producto nuevo');
      if (nombres[clave]) throw new Error(nombres[clave]._nuevo ? '«' + nombre + '» está dos veces en la compra' : 'Ya existe un producto llamado «' + nombres[clave].nombre + '». Búscalo en la lista para agregarlo.');
      if (codigo && codigos[codigo.toLowerCase()]) throw new Error('El código ' + codigo + ' ya es de «' + codigos[codigo.toLowerCase()].nombre + '»');
      if (!(precio > 0)) throw new Error('Ponle el precio de venta a «' + nombre + '»');
      const tasa = ['', '0', '15', '18'].indexOf(String(n.tasaIsv === undefined ? '' : n.tasaIsv)) >= 0 ? String(n.tasaIsv === undefined ? '' : n.tasaIsv) : '';
      const actC = girosActivos_(), gN = tiendaReq_(u, d) || String(n.giro || ''); // en una tienda que no es la principal, el producto queda en esa tienda
      p = { _nuevo: true, nombre: nombre, codigo: codigo, categoria: txt_(n.categoria, 40) || 'General', unidad: txt_(n.unidad, 20) || 'unidad', tasaIsv: tasa, tipo: 'producto', stock: 0, costo: 0, giro: actC.indexOf(gN) > 0 ? gN : '', sucursal: LOC_VER || '' }; // creado en una sucursal: solo de ella
      if (!p.codigo) p.codigo = codigoAuto_(p.giro || giroDeProd_(p, actC), codigos); // sin código → prefijo del giro + número
      nombres[clave] = p; codigos[p.codigo.toLowerCase()] = p;
    } else {
      p = pm[i.productoId];
      if (!p) throw new Error('Un producto de la compra ya no existe');
      if (p.tipo !== 'producto') throw new Error('«' + p.nombre + '» no controla existencias');
    }
    if (!esNum_(i.cantidad) || !(r3_(i.cantidad) > 0)) throw new Error('Cantidad no válida en «' + p.nombre + '»');
    if (!esNum_(i.costo) || Number(i.costo) < 0) throw new Error('Costo no válido en «' + p.nombre + '»');
    if (!vacio(i.precio) && (!esNum_(i.precio) || precio < 0)) throw new Error('Precio no válido en «' + p.nombre + '»');
    const cant = r3_(i.cantidad), costo = r4_(i.costo);
    const vk = !p._nuevo && varsDe_(p) ? varKey_(p, i.variante) : '';
    if (!p._nuevo && varsDe_(p) && !vk) throw new Error('Elige ' + opsDe_(p).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + p.nombre + '» en la compra');
    const paq = parseInt(i.paquete, 10) > 1 ? Math.min(100000, parseInt(i.paquete, 10)) : 0; // compra por paquete: la app ya manda la cantidad en unidades y el costo por unidad
    return { p: p, vk: vk, cantidad: cant, costo: costo, precio: precio, margen: margen, paquete: paq };
  });
  if (!items.length) throw new Error('Agrega al menos un producto');
  const prov = d.proveedorId ? rows_('Proveedores').find(x => x.id === d.proveedorId) : null;
  const metodo = METODOS.indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  if (metodo === 'Crédito' && !prov) throw new Error('Para comprar al crédito selecciona un proveedor');
  const total = r2_(items.reduce((a, i) => a + r2_(i.cantidad * i.costo), 0));
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || '')) && d.fecha <= hoy_() ? (d.fecha === hoy_() ? ahora_() : d.fecha + 'T12:00') : ahora_();
  if (mesCerrado_(fecha)) throw new Error('Ese mes ya está cerrado en Contabilidad: registra la compra con fecha del mes abierto.');
  // Compra para un evento o proyecto: no entra al inventario, cada línea queda como gasto del proyecto
  const pj = d.proyectoId ? proyectoValido_(d.proyectoId, true) : null;
  if (pj && items.some(i => i.p._nuevo)) throw new Error('En una compra para un evento usa productos que ya existen (o anótalo como gasto del evento)');
  // Ya validado todo: se crean los productos nuevos (sin existencias; las suma la compra)
  const cats = {};
  prods.forEach(p => { if (p.categoria) cats[String(p.categoria).toLowerCase()] = p.categoria; });
  const nuevos = [];
  items.forEach(i => {
    if (!i.p._nuevo) return;
    const x = i.p, cat = cats[x.categoria.toLowerCase()] || x.categoria;
    cats[cat.toLowerCase()] = cat;
    const g = upsert_('Productos', { codigo: x.codigo, nombre: x.nombre, categoria: cat, tipo: 'producto', unidad: x.unidad, precio: i.precio, costo: 0, margen: i.margen === null ? 0 : i.margen,
      stock: 0, stockMin: 0, tasaIsv: x.tasaIsv, icono: '', foto: '', fotoFecha: '', descripcion: '', tienda: true, activo: true, creado: ahora_(), giro: x.giro || '', sucursal: x.sucursal || '' });
    i.p = g; nuevos.push(g.id);
  });
  const c = {
    id: newId_('Compras'), numero: siguiente_('C'), fecha: fecha, proveedorId: prov ? prov.id : '', factura: txt_(d.factura, 40),
    total: total, saldo: metodo === 'Crédito' ? total : 0, metodo: metodo, usuarioId: u.id, anulada: false, nota: txt_(d.nota, 200), proyectoId: pj ? pj.id : ''
  };
  if (tiendasAct_().length > 1) c.sucursal = tiendaReq_(u, d) || tiendasAct_()[0];
  appendRows_('Compras', [c]);
  items.forEach(i => { if (i.paquete && !pj && Number(i.p.paquete) !== i.paquete) upsert_('Productos', { id: i.p.id, paquete: i.paquete }); }); // la próxima compra ya sugiere ese tamaño
  appendRows_('CompraDetalle', items.map((i, k) => ({ id: newId_('CompraDetalle') + k, compraId: c.id, productoId: i.p.id, descripcion: i.p.nombre + (i.vk ? ' (' + i.vk + ')' : '') + (i.paquete ? ' · ' + fmtPaq_(i.cantidad, i.paquete) : ''),
    cantidad: i.cantidad, costo: i.costo, total: r2_(i.cantidad * i.costo),
    precioAnt: i.precio !== null && i.precio > 0 && Math.abs(i.precio - (i.p.precio || 0)) > 0.004 ? (nuevos.indexOf(i.p.id) >= 0 ? 0 : i.p.precio) : '',
    precio: i.precio !== null && i.precio > 0 && Math.abs(i.precio - (i.p.precio || 0)) > 0.004 ? i.precio : '' })));
  if (pj) {
    appendRows_('ProyectoGastos', items.map((i, k) => ({ id: newId_('ProyectoGastos') + k, proyectoId: pj.id, dia: fecha.slice(0, 10), categoria: 'Compras del evento',
      descripcion: txt_(i.p.nombre + (i.vk ? ' (' + i.vk + ')' : '') + (prov ? ' · ' + prov.nombre : ''), 120), cantidad: i.cantidad, costoUnit: i.costo, monto: r2_(i.cantidad * i.costo),
      productoId: '', caja: false, usuarioId: u.id, anulado: false, creado: ahora_(), compraId: c.id, sucursal: c.sucursal || '' })));
    tocarProyecto_(pj.id);
    return { compra: c, productos: rows_('Productos'), proveedores: proveedoresConSaldo_(), nuevos: nuevos };
  }
  // Costo promedio ponderado y nuevo precio de venta (si se indicó)
  const agr = {};
  items.forEach(i => { const x = agr[i.p.id] || (agr[i.p.id] = { p: i.p, cant: 0, valor: 0, precio: null, margen: null }); x.cant += i.cantidad; x.valor += i.cantidad * i.costo; if (i.precio !== null) x.precio = i.precio; if (i.margen !== null) x.margen = i.margen; });
  const cambios = {}, pmA = porId_(rows_('Productos')), piezas = {}, costosMov = {};
  // Lo que se compra entero y tiene despiece: entran sus piezas (con su parte del costo), no el producto entero
  items.forEach(i => { const dp = despieceDe_(i.p); if (!dp || i.vk) return; i.despiezado = true;
    const rp = repartoDespiece_(dp, i.cantidad, i.cantidad * i.costo);
    Object.keys(rp).forEach(id => { if (!pmA[id]) return; const x = piezas[id] || (piezas[id] = { cant: 0, valor: 0 }); x.cant = r3_(x.cant + rp[id].cant); x.valor += rp[id].cant * rp[id].costo; }); });
  Object.keys(agr).forEach(id => {
    const x = agr[id], st = Math.max(0, x.p.stock), entero = items.some(i => i.p.id === id && i.despiezado);
    const nuevoCosto = entero ? r4_(x.valor / x.cant) : st + x.cant > 0 ? r4_((st * x.p.costo + x.valor) / (st + x.cant)) : x.p.costo; // el entero guarda su último costo de compra
    const upd = { id: id, costo: nuevoCosto };
    if (x.precio !== null && x.precio > 0) upd.precio = x.precio;
    if (x.margen !== null) upd.margen = x.margen;
    upsert_('Productos', upd);
  });
  Object.keys(piezas).forEach(id => { const p = pmA[id], x = piezas[id], st = Math.max(0, Number(p.stock) || 0), c0 = Number(p.costo) || 0;
    const nc = st + x.cant > 0 ? r4_((st * c0 + x.valor) / (st + x.cant)) : c0;
    upsert_('Productos', { id: id, costo: nc }); costosMov[id] = r4_(x.valor / x.cant);
    cambios[id] = r3_((cambios[id] || 0) + x.cant); });
  items.forEach(i => { if (i.despiezado) return; const k = i.p.id + (i.vk ? SEPV + i.vk : ''); cambios[k] = r3_((cambios[k] || 0) + i.cantidad); });
  moverStock_(cambios, 'compra', c.id, u, c.numero + (c.factura ? ' · Fact. ' + c.factura : ''), fecha, costosMov);
  if (Object.keys(piezas).length || Object.keys(agr).length) refrescarRecetas_(Object.keys(piezas).concat(Object.keys(agr)));
  return { compra: c, productos: rows_('Productos'), proveedores: proveedoresConSaldo_(), nuevos: nuevos };
}

function proveedoresConSaldo_() { const sp = saldosProveedores_(); return rows_('Proveedores').map(p => { p.saldo = sp[p.id] || 0; return p; }); }
function clientesConSaldo_() { const sc = saldosClientes_(); return rows_('Clientes').map(c => { c.saldo = sc[c.id] || 0; return c; }); }

function compras_(u, d) {
  req_(u, ['admin','bodega']);
  const r = rango_(d);
  let l = rows_('Compras').filter(x => (!r.desde || x.fecha >= r.desde) && (!r.hasta || x.fecha <= r.hasta));
  if (d.proveedorId) l = l.filter(x => x.proveedorId === d.proveedorId);
  const t = tiendaReq_(u, d); if (t) { const act = tiendasAct_(); l = l.filter(x => tiendaDoc_(x, act) === t); }
  const ids = {};
  l.forEach(x => { x.detalle = []; ids[x.id] = x; });
  rows_('CompraDetalle').forEach(x => { if (ids[x.compraId]) ids[x.compraId].detalle.push(x); });
  const act = l.filter(x => !x.anulada);
  if (SUC_REQ && /^S/.test(t) && !d.proveedorId) // sucursal: cada envío aceptado de la principal es una compra al crédito a la «Principal» (su saldo va en la cuenta con la principal)
    rows_('Traslados').filter(x => x.destino === t && (x.estado === 'aceptado' || x.estado === 'parcial')).forEach(x => {
      const f = x.recibidoEl || x.fecha; if ((r.desde && f < r.desde) || (r.hasta && f > r.hasta)) return;
      l.push({ id: x.id, numero: x.numero, fecha: f, proveedorId: '', proveedor: nomLocal_('P'), factura: '', total: x.total, saldo: 0, metodo: 'Crédito', anulada: false, nota: x.notaRecibe || x.nota || '', envio: true, sucursal: t,
        detalle: parseJ_(x.items, []).filter(i => i.recibido > 0).map(i => ({ productoId: i.productoId, descripcion: i.nombre + (i.variante ? ' · ' + i.variante : ''), cantidad: i.recibido, costo: i.precio, total: r2_(i.recibido * i.precio) })) });
    });
  const lista = desc_(l, 'fecha'), env = l.filter(x => x.envio);
  return { lista: lista.slice(0, 300), n: l.length, recortada: lista.length > 300,
    resumen: { total: r2_(act.concat(env).reduce((a, x) => a + x.total, 0)), n: act.length + env.length, pendiente: r2_(act.reduce((a, x) => a + x.saldo, 0)) } };
}

// Sucursales: se trabaja en el local del documento (quien tiene local solo toca los de su local)
function anularCompra_(u, d) { return conDocLocal_(u, rows_('Compras').find(x => x.id === d.id), 'Esta compra', () => anularCompraEn_(u, d)); }
function anularCompraEn_(u, d) {
  req_(u, ['admin']);
  const c = rows_('Compras').find(x => x.id === d.id);
  if (!c) throw new Error('La compra no existe');
  if (c.anulada) throw new Error('La compra ya está anulada');
  if (rows_('Pagos').some(p => !p.anulado && parseJ_(p.aplicado, []).some(x => x.id === c.id))) throw new Error('Esta compra tiene pagos. Anula primero los pagos al proveedor.');
  // Factura de compras en línea: si ningún pedido se entregó ni se liberó, los pedidos vuelven a «por pedir» y se anula el gasto de envío
  const pedF = rows_('Pedidos').filter(x => { const r = reciboDe_(x); return r && r.compraId === c.id; });
  const usado = pedF.find(x => x.ventaId || reciboDe_(x).liberado);
  if (usado) throw new Error('El pedido ' + usado.numero + ' de esta factura ya se ' + (reciboDe_(usado).liberado ? 'liberó' : 'entregó') + ': la compra ya no se puede anular.');
  if (c.proyectoId) { // compra para un evento: no movió inventario; se anulan sus gastos en el evento
    rows_('ProyectoGastos').filter(g => g.compraId === c.id && !g.anulado).forEach(g => upsert_('ProyectoGastos', { id: g.id, anulado: true, anulacion: marca_() }));
    if (rows_('Proyectos').some(x => x.id === c.proyectoId)) tocarProyecto_(c.proyectoId);
    upsert_('Compras', { id: c.id, anulada: true, saldo: 0, anulacion: marca_(), nota: (c.nota ? c.nota + ' · ' : '') + 'Anulada por ' + u.nombre + ' ' + ahora_().replace('T', ' ') });
    return { productos: rows_('Productos'), proveedores: proveedoresConSaldo_() };
  }
  const det = rows_('CompraDetalle').filter(x => x.compraId === c.id), pm = porId_(rows_('Productos')), cambios = {}, agr = {};
  det.forEach(i => {
    const x = agr[i.productoId] || (agr[i.productoId] = { cant: 0, valor: 0, precioAnt: null, precio: null });
    x.cant += i.cantidad; x.valor += i.cantidad * i.costo;
    if (i.precio > 0) { x.precio = i.precio; if (x.precioAnt === null) x.precioAnt = i.precioAnt; }
  });
  // Se devuelve lo que entró con la compra (por producto y opción); las compras viejas, por su detalle
  const entro = movDe_(c.id, 'compra', (idMs_(c.id) || 0) - 60000);
  // Piezas de un despiece: entraron con su propio costo (está en el movimiento); se quitan de su costo promedio
  rowsDesde_('Inventario', (idMs_(c.id) || 0) - 60000).forEach(m => { if (m.refId !== c.id || m.tipo !== 'compra' || det.some(i => i.productoId === m.productoId)) return;
    const x = agr[m.productoId] || (agr[m.productoId] = { cant: 0, valor: 0, precioAnt: null, precio: null }); x.cant += Number(m.cantidad) || 0; x.valor += (Number(m.cantidad) || 0) * (Number(m.costo) || 0); });
  if (Object.keys(entro).length) Object.keys(entro).forEach(k => { cambios[k] = entro[k]; });
  else det.forEach(i => { cambios[i.productoId] = r3_((cambios[i.productoId] || 0) - i.cantidad); });
  const tot = totPorId_(cambios);
  const falta = Object.keys(tot).filter(id => pm[id] && pm[id].stock + tot[id] < -0.0005);
  if (falta.length) throw new Error('No se puede anular: ya se vendió parte de «' + pm[falta[0]].nombre + '». Haz un ajuste de inventario si es necesario.');
  Object.keys(agr).forEach(id => {
    const p = pm[id], x = agr[id]; if (!p) return;
    const upd = { id: id }, resto = p.stock - x.cant;
    if (resto > 0.0005) { const c0 = (p.stock * p.costo - x.valor) / resto; if (isFinite(c0) && c0 >= 0) upd.costo = r4_(c0); }
    if (x.precio > 0 && x.precioAnt > 0 && Math.abs(p.precio - x.precio) < 0.005) upd.precio = x.precioAnt; // nadie lo cambió después
    if (Object.keys(upd).length > 1) upsert_('Productos', upd);
  });
  moverStock_(cambios, 'anulación', c.id, u, 'Anulación ' + c.numero);
  refrescarRecetas_(Object.keys(agr));
  const gIds = {};
  pedF.forEach(x => { const r = reciboDe_(x); if (r.gastoId) gIds[r.gastoId] = 1; upsert_('Pedidos', { id: x.id, recibo: '', estado: ['listo', 'confirmado'].indexOf(x.estado) >= 0 ? 'confirmado' : x.estado, actualizado: ahora_(), nota: ((x.nota ? x.nota + ' · ' : '') + 'Factura anulada (' + c.numero + ')').slice(-1000) }); });
  rows_('Gastos').filter(g => gIds[g.id] && !g.anulado).forEach(g => upsert_('Gastos', { id: g.id, anulado: true, anulacion: marca_(), nota: (g.nota ? g.nota + ' · ' : '') + 'Anulado con la compra ' + c.numero }));
  upsert_('Compras', { id: c.id, anulada: true, saldo: 0, anulacion: marca_(), nota: (c.nota ? c.nota + ' · ' : '') + 'Anulada por ' + u.nombre + ' ' + ahora_().replace('T', ' ') });
  return { productos: rows_('Productos'), proveedores: proveedoresConSaldo_() };
}

function pago_(u, d) {
  req_(u, ['admin']);
  const pr = rows_('Proveedores').find(x => x.id === d.proveedorId);
  if (!pr) throw new Error('Selecciona un proveedor');
  const monto = r2_(d.monto);
  if (!(monto > 0)) throw new Error('El monto debe ser mayor a cero');
  const pend = rows_('Compras').filter(c => c.proveedorId === pr.id && !c.anulada && c.saldo > 0.004).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  const deuda = r2_(pend.reduce((a, c) => a + c.saldo, 0));
  if (monto > deuda + 0.004) throw new Error('El pago es mayor que el saldo (' + money_(deuda, config_()) + ')');
  let resta = monto;
  const aplicado = [];
  pend.forEach(c => {
    if (resta <= 0.004) return;
    const x = r2_(Math.min(resta, c.saldo));
    upsert_('Compras', { id: c.id, saldo: r2_(c.saldo - x) });
    aplicado.push({ id: c.id, numero: c.numero, monto: x });
    resta = r2_(resta - x);
  });
  const metodo = ['Efectivo','Tarjeta','Transferencia'].indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const p = upsert_('Pagos', { fecha: ahora_(), proveedorId: pr.id, monto: monto, metodo: metodo, aplicado: JSON.stringify(aplicado), usuarioId: u.id, nota: txt_(d.nota, 200), anulado: false, sucursal: tiendaReq_(u, d) || (tiendasAct_().length > 1 ? tiendasAct_()[0] : '') });
  return { pago: p, proveedores: proveedoresConSaldo_() };
}

// Sucursales: se trabaja en el local del documento (quien tiene local solo toca los de su local)
function anularPago_(u, d) { return conDocLocal_(u, rows_('Pagos').find(x => x.id === d.id), 'Este pago', () => anularPagoEn_(u, d)); }
function anularPagoEn_(u, d) {
  req_(u, ['admin']);
  const p = rows_('Pagos').find(x => x.id === d.id);
  if (!p) throw new Error('El pago no existe');
  if (p.anulado) throw new Error('El pago ya está anulado');
  const cm = porId_(rows_('Compras'));
  parseJ_(p.aplicado, []).forEach(x => { const c = cm[x.id]; if (c && !c.anulada) upsert_('Compras', { id: c.id, saldo: r2_(c.saldo + x.monto) }); });
  upsert_('Pagos', { id: p.id, anulado: true, anulacion: marca_(), nota: (p.nota ? p.nota + ' · ' : '') + 'Anulado por ' + u.nombre + ' ' + ahora_().replace('T', ' ') });
  return { proveedores: proveedoresConSaldo_() };
}

function cuentaProveedor_(u, d) {
  req_(u, ['admin','bodega']);
  const pr = rows_('Proveedores').find(x => x.id === d.id);
  if (!pr) throw new Error('El proveedor no existe');
  return { compras: compras_(u, { proveedorId: pr.id }).lista, pagos: desc_(rows_('Pagos').filter(p => p.proveedorId === pr.id), 'fecha').slice(0, 200),
    saldo: saldosProveedores_()[pr.id] || 0 };
}

/* ===================== GASTOS ===================== */

// Categorías, detalles y proveedores ya usados, ordenados por frecuencia (para sugerirlos)
function catalogoGastos_() {
  const m = {};
  rows_('Gastos').filter(g => !g.anulado).forEach(g => {
    const c = String(g.categoria || '').trim();
    if (!c) return;
    const x = m[c] || (m[c] = { usos: 0, ultimo: '', det: {}, prov: {}, montos: {}, fdet: {} });
    x.usos++;
    if (g.fechaGasto > x.ultimo) x.ultimo = g.fechaGasto;
    const dd = String(g.detalle || '').trim();
    if (dd) {
      x.det[dd] = (x.det[dd] || 0) + 1;
      if (!x.fdet[dd] || g.fechaGasto >= x.fdet[dd]) { x.fdet[dd] = g.fechaGasto; x.montos[dd] = g.monto; }
    }
    const p = String(g.proveedor || '').trim();
    if (p) x.prov[p] = (x.prov[p] || 0) + 1;
  });
  const orden = o => Object.keys(o).sort((a, b) => o[b] - o[a] || a.localeCompare(b));
  return Object.keys(m).map(k => ({ categoria: k, usos: m[k].usos, ultimo: m[k].ultimo,
    detalles: orden(m[k].det), proveedores: orden(m[k].prov), montos: m[k].montos }))
    .sort((a, b) => b.usos - a.usos || a.categoria.localeCompare(b.categoria));
}

function gastos_(u, d) {
  req_(u, ['admin','cajero']);
  const desde = String(d.desde || '').slice(0, 10), hasta = String(d.hasta || '').slice(0, 10);
  let l = rows_('Gastos').filter(g => (!desde || g.fechaGasto >= desde) && (!hasta || g.fechaGasto <= hasta));
  if (u.rol === 'cajero') l = l.filter(g => g.usuarioId === u.id);
  const t = tiendaReq_(u, d); if (t) { const act = tiendasAct_(); l = l.filter(g => tiendaDoc_(g, act) === t); }
  return desc_(l.map(g => { g._k = g.fechaGasto + g.creado; return g; }), '_k');
}

function guardarGasto_(u, d) {
  req_(u, ['admin','cajero']);
  const r = Object.assign({}, d.registro || {});
  const prev = r.id ? rows_('Gastos').find(g => g.id === r.id) : null;
  if (r.id && !prev) throw new Error('El gasto ya no existe');
  if (prev && prev.anulado) throw new Error('No se puede modificar un gasto anulado');
  if (prev && u.rol !== 'admin' && prev.usuarioId !== u.id) throw new Error('Solo puedes modificar los gastos que registraste');
  ['categoria','detalle','proveedor','nota','metodo'].forEach(k => { r[k] = txt_(r[k], 120); });
  if (!esNum_(r.monto)) throw new Error('Escribe el monto del gasto');
  if (!r.categoria) throw new Error('Selecciona o escribe una categoría');
  if (!r.detalle) throw new Error('Escribe el detalle del gasto');
  r.monto = r2_(r.monto);
  if (!(r.monto > 0)) throw new Error('El monto debe ser mayor a cero');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.fechaGasto || ''))) r.fechaGasto = hoy_();
  if (r.fechaGasto > hoy_()) throw new Error('La fecha del gasto no puede ser futura');
  const cambiaG = prev && (Math.abs(prev.monto - r.monto) > 0.004 || prev.metodo !== r.metodo || prev.categoria.toLowerCase() !== r.categoria.toLowerCase() || prev.fechaGasto !== r.fechaGasto);
  if ((!prev && mesCerrado_(r.fechaGasto)) || (cambiaG && (mesCerrado_(prev.fechaGasto) || mesCerrado_(r.fechaGasto))))
    throw new Error('Ese mes ya está cerrado en Contabilidad: el gasto no se puede registrar ni cambiar en él. Usa una fecha del mes abierto (o anúlalo).');
  const cats = catalogoGastos_();
  const cat = cats.find(c => c.categoria.toLowerCase() === r.categoria.toLowerCase());
  if (cat) {
    r.categoria = cat.categoria;
    const det = cat.detalles.find(x => x.toLowerCase() === r.detalle.toLowerCase());
    if (det) r.detalle = det;
  }
  const prov = [].concat.apply([], cats.map(c => c.proveedores)).find(x => r.proveedor && x.toLowerCase() === r.proveedor.toLowerCase());
  if (prov) r.proveedor = prov;
  r.metodo = ['Efectivo','Tarjeta','Transferencia'].indexOf(r.metodo) >= 0 ? r.metodo : 'Efectivo';
  // Sección del gasto (solo si la tienda tiene varias): vacío = gasto general, que el reporte reparte entre las secciones
  if (r.giro === undefined) delete r.giro; else r.giro = girosActivos_().indexOf(String(r.giro)) >= 0 ? String(r.giro) : (prev && giroValido_(prev.giro) === String(r.giro) ? prev.giro : '');
  if (prev && (prev.metodo === 'Efectivo' || r.metodo === 'Efectivo') && (Math.abs(prev.monto - r.monto) > 0.004 || prev.metodo !== r.metodo) && idMs_(prev.id) <= ventanaCaja_(cajaPorTienda_() ? tiendaDoc_(prev, tiendasAct_()) : '').desdeMs) // con una caja por tienda: el cierre de SU tienda
    throw new Error('Este gasto ya entró en un cierre de caja. Para cambiar el monto o la forma de pago, anúlalo y regístralo de nuevo.');
  if (!prev) { r.usuarioId = u.id; r.creado = ahora_(); r.anulado = false; }
  else { delete r.usuarioId; delete r.creado; delete r.anulado; }
  if (!prev) { const act = tiendasAct_(); delete r.tienda; if (act.length > 1) r.sucursal = tiendaReq_(u, d) || (r.giro && act.indexOf(r.giro) >= 0 ? r.giro : act[0]); } else { delete r.tienda; delete r.sucursal; } // de qué caja sale
  const g = upsert_('Gastos', r);
  return { gasto: g, cats: catalogoGastos_() };
}

// Sucursales: se trabaja en el local del documento (quien tiene local solo toca los de su local)
function anularGasto_(u, d) { return conDocLocal_(u, rows_('Gastos').find(x => x.id === d.id), 'Este gasto', () => anularGastoEn_(u, d)); }
function anularGastoEn_(u, d) {
  req_(u, ['admin']);
  const g = rows_('Gastos').find(x => x.id === d.id);
  if (!g) throw new Error('El gasto no existe');
  if (g.anulado) throw new Error('El gasto ya está anulado');
  upsert_('Gastos', { id: g.id, anulado: true, anulacion: marca_(), nota: (g.nota ? g.nota + ' · ' : '') + 'Anulado por ' + u.nombre + ' ' + ahora_().replace('T', ' ') });
  return { cats: catalogoGastos_() };
}

/* ===================== PEDIDOS EN LÍNEA (sistema) ===================== */

/* ---- Reserva de inventario (1.9.146) ----
 * Un pedido Confirmado o Listo que todavía no se cobra tiene sus productos reservados: siguen en la existencia, pero no están disponibles
 * para otro pedido, para la tienda en línea ni para Vender. No se guarda en ningún lado: se calcula de los pedidos, así que se libera sola al
 * entregar, cancelar o eliminar. No aplica en restaurante (esos pedidos pasan a Mesas) ni en la existencia de una sucursal (los pedidos son de la principal). */
const RSV_ACC = ['bootstrap', 'pendientes', 'estadoPedido', 'editarPedido', 'editarRamo', 'eliminarPedido', 'pedidoNegocio', 'venta', 'editarVenta', 'anularVenta'];
function reservan_(menos) {
  if (LOC_STOCK || modOn_('mesas')) return [];
  return rows_('Pedidos').filter(p => (p.estado === 'confirmado' || p.estado === 'listo') && !p.ventaId && p.id !== menos);
}
// Lo que lleva un pedido y sale del inventario: [[producto, opción, cantidad]]
function pedLleva_(p, pm) {
  const l = [];
  (Array.isArray(p.items) ? p.items : parseJ_(p.items, [])).forEach(i => { const x = i && i.productoId ? pm[i.productoId] : null, n = r3_(Number(i && i.cantidad) || 0);
    if (x && x.tipo === 'producto' && n > 0) l.push([x.id, varsDe_(x) ? varKey_(x, i.nombre) : '', n]); });
  return l;
}
// Suma por producto y por opción: { id: n, id␁opción: n }
function pedSuma_(l) { const o = {}; l.forEach(x => { o[x[0]] = r3_((o[x[0]] || 0) + x[2]); if (x[1]) { const k = x[0] + SEPV + x[1]; o[k] = r3_((o[k] || 0) + x[2]); } }); return o; }
function reservado_(menos, pm) { const l = reservan_(menos); if (!l.length) return {}; pm = pm || porId_(rows_('Productos')); return pedSuma_([].concat.apply([], l.map(p => pedLleva_(p, pm)))); }
// Lo que la app necesita para mostrar la reserva (el nombre del cliente solo para quien ve los pedidos)
function reservas_(u) {
  const l = reservan_(''); if (!l.length) return [];
  const pm = porId_(rows_('Productos')), ver = u.rol === 'admin' || u.rol === 'cajero';
  return l.map(p => ({ id: p.id, n: p.numero, c: ver ? p.nombre : '', e: p.estado, f: p.fecha, i: pedLleva_(p, pm) })).filter(x => x.i.length);
}
// Disponible de un producto (vk = opción): existencia menos lo reservado
function dispo_(p, vk, R) {
  const V = vk ? varsDe_(p) : null, t = r3_((Number(p.stock) || 0) - (R[p.id] || 0));
  return Math.max(0, V && V[vk] ? Math.min(t, r3_((Number(V[vk].s) || 0) - (R[p.id + SEPV + vk] || 0))) : t);
}
// Mensaje para el negocio cuando no alcanza (a los clientes de la tienda no se les habla de reservas)
function noAlcanza_(nom, hay, res) {
  hay = Math.floor(hay);
  if (!(res > 0)) return hay > 0 ? 'Solo quedan ' + hay + ' de «' + nom + '»' : '«' + nom + '» está agotado';
  return hay > 0 ? 'Solo quedan ' + hay + ' disponibles de «' + nom + '»: ' + res + (res === 1 ? ' está reservada' : ' están reservadas') + ' para pedidos confirmados'
    : 'Lo que queda de «' + nom + '» está reservado para pedidos confirmados';
}

function pedidos_(u, d) {
  req_(u, ['admin','cajero']);
  const lim = diasAtras_(45) + 'T00:00';
  let l = rows_('Pedidos').filter(p => ['nuevo','confirmado','listo','cotizar','cotizado'].indexOf(p.estado) >= 0 || p.fecha >= lim);
  const t = tiendaReq_(u, d); if (t && SUC_REQ) { if (t !== 'P') l = []; } else if (t) { const act = girosActivos_(), pm = porId_(rows_('Productos')); l = l.filter(p => girosPedido_(p, pm, act).indexOf(t) >= 0); } // con sucursales, los pedidos en línea son de la principal
  const pagos = {}; rows_('Abonos').forEach(a => { if (a.ref && !a.anulado) pagos[a.ref] = r2_((pagos[a.ref] || 0) + (Number(a.monto) || 0)); });
  const enMesas = {}; if (modOn_('mesas')) { cuentasMesaActivas_().forEach(c => { if (c.pedidoId) enMesas[c.pedidoId] = c.id; }); rows_('Comandas').forEach(k => { if (k.pedidoId && !enMesas[k.pedidoId]) enMesas[k.pedidoId] = k.cuentaId; }); }
  const enPatio = {}; rows_('Ordenes').forEach(o => { if (o.citaId && ['recibido', 'proceso', 'listo'].indexOf(o.estado) >= 0) enPatio[o.citaId] = o.numero; });
  return desc_(l, 'fecha').map(p => { p.items = parseJ_(p.items, []); p.recibo = parseJ_(p.recibo, null); p.anticipoPagado = p.ventaId ? 0 : (pagos[p.id] || 0); if (enMesas[p.id]) p.cuentaId = enMesas[p.id]; if (p.citaId && enPatio[p.citaId]) p.enPatio = enPatio[p.citaId]; return p; });
}

function pendientes_(u, d) {
  if (u.rol === 'bodega') return { nuevos: 0, mensajes: 0 };
  if (config_().sysChats !== hoy_()) { try { lock_(() => limpiarChats_()); } catch (e) {} }
  if (config_().sysApartados !== hoy_()) { try { lock_(() => recordarApartados_()); } catch (e) {} }
  let n = rows_('Pedidos').filter(p => p.estado === 'nuevo' || p.estado === 'cotizar');
  const t = tiendaReq_(u, d); if (t && SUC_REQ) { if (t !== 'P') n = []; } else if (t) { const act = girosActivos_(), pm = porId_(rows_('Productos')); n = n.filter(p => girosPedido_(p, pm, act).indexOf(t) >= 0); }
  let sop = 0; try { if (MULTI_NEGOCIO && NEG) sop = mRows_('Soporte').filter(c => c.negocioId === NEG.id && Number(c.sinLeerCli) > 0).length; } catch (e) {}
  const out = { nuevos: n.length, ultimo: n.length ? n.map(p => p.fecha).sort().pop() : '', mensajes: rows_('Chats').filter(c => c.sinLeer > 0).length, soporte: sop };
  try { out.avisos = avisosDia_(); } catch (e) {}
  return out;
}
// Avisos del día para las notificaciones del teléfono (la app los muestra una sola vez por día)
function avisosDia_() {
  const h = hoy_(), a = {};
  if (modOn_('suscripciones')) { const l = rows_('Suscripciones').filter(s => s.estado !== 'cancelada' && s.estado !== 'renovada'); a.susHoy = l.filter(s => s.vence === h).length; a.susVenc = l.filter(s => s.vence < h && s.vence >= diasAtras_(3)).length; }
  if (modOn_('agenda') || modOn_('encargos')) {
    const l = rows_('Agenda').filter(x => x.estado === 'pendiente' && x.dia === h), ahora = ahora_().slice(11, 16);
    const prox = x => x.hora && x.hora >= ahora && (msDeLocal_(h + 'T' + x.hora) - Date.now()) <= 3600000;
    if (modOn_('agenda')) { const c = l.filter(x => x.tipo === 'cita'); a.citasHoy = c.length; a.citasProx = c.filter(prox).map(x => ({ hora: x.hora, cliente: x.cliente, detalle: x.detalle })); }
    if (modOn_('encargos')) { const e = l.filter(x => x.tipo === 'encargo'); a.encHoy = e.length; a.encProx = e.filter(prox).map(x => ({ hora: x.hora, cliente: x.cliente, detalle: x.detalle })); }
  }
  if (modOn_('caducidad')) { const c = caducan_(); a.cadVenc = c.vencidos; a.cadProx = c.n - c.vencidos; }
  if (modOn_('ordenes')) a.ordAtras = rows_('Ordenes').filter(o => ['recibido', 'proceso'].indexOf(o.estado) >= 0 && o.promesa && o.promesa < h).length;
  if (modOn_('mascotas')) a.vacHoy = vetResumen_().hoy;
  if (modOn_('cotizaciones')) { const c = cotResumen_(); a.cotHoy = c.hoy; a.cotAtras = c.atrasados; }
  if (girosActivos_().indexOf('compras') >= 0) a.apVenc = apartadosResumen_().vencidos;
  return a;
}

function estadoPedido_(u, d) {
  req_(u, ['admin','cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('El pedido no existe');
  if (EST_PEDIDO.indexOf(d.estado) < 0 || d.estado === 'entregado') throw new Error('Estado no válido');
  if (p.estado === 'entregado' || p.estado === 'cancelado') throw new Error('Este pedido ya está ' + p.estado);
  // Floristería: un ramo sin precio solo se rechaza; con precio enviado, la tienda puede anotar que el cliente aceptó (WhatsApp o llamada)
  if (p.estado === 'cotizar' && d.estado !== 'cancelado') throw new Error('Primero ponle precio al ramo');
  if (p.estado === 'cotizado' && ['nuevo', 'cancelado'].indexOf(d.estado) < 0) throw new Error('Primero marca que el cliente aceptó el precio');
  const rb = reciboDe_(p);
  if (rb && d.estado === 'cancelado') throw new Error('Ya registraste la factura de este pedido. Si el cliente no lo quiere, cuando llegue toca «Liberar» para pasarlo a tu existencia.');
  if (rb && !rb.llego && d.estado === 'listo') throw new Error('Toca «Ya llegó» cuando tengas el pedido: así queda apartado con su plazo.');
  // Al confirmar se reserva: tiene que alcanzar con lo que no está reservado para otros (los ramos no: las flores se compran al armarlo)
  if (['confirmado', 'listo'].indexOf(d.estado) >= 0 && ['confirmado', 'listo'].indexOf(p.estado) < 0 && !p.cotiza && !modOn_('mesas')) {
    const cf = config_();
    if (cf.venderSinStock !== 'si' && cf.tiendaSinStock !== 'si') {
      const pm = porId_(rows_('Productos')), R = reservado_(p.id, pm), S = pedSuma_(pedLleva_(p, pm));
      Object.keys(S).forEach(k => { const x = pm[k.split(SEPV)[0]], vk = k.split(SEPV)[1] || '', hay = dispo_(x, vk, R);
        if (hay < S[k]) throw new Error('No alcanza para confirmar: el pedido lleva ' + S[k] + ' de «' + x.nombre + (vk ? ' (' + vk + ')' : '') + '». ' + noAlcanza_(x.nombre, hay, R[k] || 0) + '.'); });
    }
  }
  const pagado = anticipoDe_(p.id);
  if (d.estado === 'cancelado' && pagado > 0) throw new Error('Este pedido tiene un anticipo pagado de ' + money_(pagado, config_()) + '. Devuélvelo y anúlalo (en la cuenta del cliente) antes de cancelar.');
  const upd = { id: p.id, estado: d.estado, actualizado: ahora_() };
  if (d.estado === 'cancelado' && d.motivo) upd.nota = (p.nota ? p.nota + ' · ' : '') + 'Cancelado: ' + txt_(d.motivo, 120);
  if (p.estado === 'cotizado' && d.estado === 'nuevo') upd.nota = ((p.nota ? p.nota + ' · ' : '') + 'Precio aceptado por el cliente (lo anotó la tienda)').slice(-1000);
  // Carwash: al confirmar un pedido que trae día y hora, la cita entra sola a la Agenda
  if (d.estado === 'confirmado' && p.cita && !p.citaId && modOn_('agenda')) {
    const items = parseJ_(p.items, []);
    const det = [items.map(i => i.nombre).join(', ').slice(0, 120), p.vehiculo ? p.vehiculo + (p.placa ? ' · ' + p.placa : '') : ''].filter(Boolean).join(' · ');
    const a = upsert_('Agenda', { tipo: 'cita', clienteId: p.clienteId || '', cliente: p.nombre, telefono: p.telefono, dia: p.cita, hora: p.hora || '',
      detalle: txt_(det || 'Pedido ' + p.numero, 240), productoId: '', monto: p.total, anticipo: anticipoDe_(p.id), atiende: txt_(p.atiende, 80), estado: 'pendiente', ventaId: '',
      nota: 'Apartado desde la tienda en línea · pedido ' + p.numero, usuarioId: u.id, creado: ahora_(), actualizado: ahora_(),
      ...(girosActivos_().indexOf('carwash') >= 0 ? (du => ({ dura: String(du.min), tipoVeh: du.tipo, placa: txt_(p.placa, 20) }))(citaDura_(config_(), items.map(i => i.nombre).join(' · '))) : { dura: p.dura || '' }) });
    upd.citaId = a.id;
  }
  if (modOn_('mesas') && !p.cotiza && EST_RAMO.indexOf(p.estado) < 0) {
    if (d.estado === 'confirmado' && p.estado === 'nuevo') pedidoACocina_(u, p);
    if (d.estado === 'cancelado') cancelarPedidoMesa_(p);
  }
  if (d.estado === 'cancelado' && p.citaId) { const a = rows_('Agenda').find(x => x.id === p.citaId); if (a && a.estado === 'pendiente') upsert_('Agenda', { id: a.id, estado: 'cancelado', actualizado: ahora_() }); }
  const g = upsert_('Pedidos', upd);
  if (['confirmado', 'listo', 'cancelado'].indexOf(d.estado) >= 0) g.avisado = autoPedido_(g, d.estado, { motivo: d.motivo });
  g.items = parseJ_(g.items, []); g.anticipoPagado = pagado;
  return g;
}
/* Restaurante: un pedido de la tienda en línea confirmado pasa a Mesas y a Cocina.
 * Para llevar / a domicilio: una cuenta propia con el nombre del cliente. Comer aquí: se suma a la cuenta de su mesa (se abre si estaba libre). */
function pedidoACocina_(u, p) {
  const items = parseJ_(p.items, []), pm = porId_(rows_('Productos')), hora = ahora_();
  const lineas = items.filter(i => i && i.cantidad > 0).map((i, k) => ({ k: 'P' + Date.now().toString(36) + k, productoId: i.productoId && pm[i.productoId] ? i.productoId : '', descripcion: txt_(i.nombre, 120), variante: '',
    cantidad: r3_(i.cantidad), precio: r2_(i.precio), env: 0, nota: '', quien: p.entrega === 'mesa' ? txt_(p.nombre, 30) : '', por: u.id, hora: hora }));
  let c;
  if (p.entrega === 'mesa') {
    const mesa = String(p.direccion || ''), ya = cuentasMesaActivas_().find(x => x.mesa === mesa && (!x.tipo || x.tipo === 'mesa'));
    if (ya && ya.estado === 'pagada') upsert_('MesaCuentas', { id: ya.id, estado: 'cerrada', cerrada: ahora_(), actualizado: ahora_() });
    const zona = (() => { let n = 0, z = ''; zonasMesa_().some(x => { n += x.n; if (Number(mesa) <= n) { z = x.z; return true; } return false; }); return z; })();
    c = ya && ya.estado !== 'pagada' ? cuentaMesa_(ya) : cuentaMesa_(upsert_('MesaCuentas', { mesa: mesa, zona: zona, tipo: 'mesa', estado: 'abierta', personas: 1, meseroId: u.id, items: '[]', total: 0, nota: '', abierta: ahora_(), actualizado: ahora_(), cerrada: '', ventaIds: '', usuarioId: u.id, cliente: '', telefono: '', pedidoId: '' }));
  } else {
    const tipo = p.entrega === 'domicilio' ? 'domicilio' : 'llevar', base = tipo === 'llevar' ? 'Llevar ' : 'Domicilio ';
    const usados = cuentasMesaActivas_().filter(x => x.tipo === tipo).map(x => parseInt(String(x.mesa).replace(base, ''), 10) || 0); let n = 1; while (usados.indexOf(n) >= 0) n++;
    c = cuentaMesa_(upsert_('MesaCuentas', { mesa: base + n, zona: '', tipo: tipo, cliente: txt_(p.nombre, 60), telefono: txt_(p.telefono, 20), estado: 'abierta', personas: 1, meseroId: u.id, items: '[]', total: 0,
      nota: txt_((tipo === 'domicilio' ? p.direccion : '') + ' · en línea ' + p.numero, 160).replace(/^ · /, ''), abierta: ahora_(), actualizado: ahora_(), cerrada: '', ventaIds: '', usuarioId: u.id, pedidoId: p.id }));
    if (Number(p.envio) > 0) lineas.push({ k: 'P' + Date.now().toString(36) + 'e', productoId: '', descripcion: 'Envío a domicilio', variante: '', cantidad: 1, precio: r2_(p.envio), env: 1, nota: '', quien: '', por: u.id, hora: hora });
  }
  lineas.forEach(l => c.items.push(l));
  const sale = lineas.filter(l => l.productoId || !l.env).map(l => ({ descripcion: l.descripcion, cantidad: l.cantidad, nota: l.nota, quien: l.quien }));
  c.items.forEach(i => { if (lineas.indexOf(i) >= 0) i.env = i.cantidad; });
  guardarCuentaMesa_(c, c.items, c.estado === 'cuenta' ? { estado: 'abierta' } : {});
  if (sale.length) appendRows_('Comandas', [{ id: newId_('Comandas'), cuentaId: c.id, tipo: c.tipo || 'mesa', mesa: c.mesa, zona: c.zona || '', cliente: c.cliente || (p.entrega === 'mesa' ? 'En línea · ' + txt_(p.nombre, 40) : ''), items: JSON.stringify(sale), estado: 'nueva', meseroId: c.meseroId, creada: ahora_(), actualizado: ahora_(), lista: '', usuarioId: u.id, pedidoId: p.id }]);
  return c;
}
function cancelarPedidoMesa_(p) {
  rows_('Comandas').filter(k => k.pedidoId === p.id && ['nueva', 'preparando', 'lista'].indexOf(k.estado) >= 0).forEach(k => upsert_('Comandas', { id: k.id, estado: 'cancelada', actualizado: ahora_() }));
  const c = cuentasMesaActivas_().find(x => x.pedidoId === p.id);
  if (c && !String(c.ventaIds || '')) upsert_('MesaCuentas', { id: c.id, estado: 'cancelada', cerrada: ahora_(), actualizado: ahora_(), nota: (c.nota ? c.nota + ' · ' : '') + 'Pedido en línea cancelado' });
}
// Anticipo de un pedido (compras en línea): entra a caja como abono ligado al pedido y se descuenta solo al cobrarlo
function anticipoPedido_(u, d) {
  req_(u, ['admin','cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('El pedido no existe');
  if (p.ventaId || ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) < 0) throw new Error('Este pedido ya está ' + p.estado);
  const ya = anticipoDe_(p.id), monto = r2_(d.monto), cfg = config_();
  if (!esNum_(d.monto) || !(monto > 0)) throw new Error('Escribe el monto del anticipo');
  if (ya + monto > Number(p.total) + 0.004) throw new Error('Con este anticipo pagaría más que el total del pedido (' + money_(p.total, cfg) + ')');
  anticipoRegistrar_(u, monto, p.clienteId, 'Anticipo pedido ' + p.numero, p.id, d.metodo, d);
  const g = upsert_('Pedidos', { id: p.id, actualizado: ahora_(), nota: ((p.nota ? p.nota + ' · ' : '') + 'Anticipo ' + money_(monto, cfg) + ' recibido ' + ahora_().slice(5, 16).replace('T', ' ')).slice(0, 1000) });
  g.items = parseJ_(g.items, []); g.anticipoPagado = r2_(ya + monto);
  return g;
}

/* ===================== COMPRAS EN LÍNEA: FACTURA, LLEGADA Y APARTADOS (1.9.81) =====================
 * 1) «Registrar factura»: una factura de Shein, Temu… puede traer artículos de varios pedidos. Se registra la compra (proveedor,
 *    número y foto de la factura) y el envío o courier, como gasto aparte o sumado al costo de cada artículo. El pedido queda «En camino».
 * 2) «Ya llegó»: queda apartado a nombre del cliente, con plazo para retirarlo (comprasPlazo días). Lo apartado NO es existencia
 *    del catálogo: no sale en la tienda en línea ni en Vender.
 * 3) Al entregar, la venta registra la salida con el costo real de la factura y cobra el segundo pago (el anticipo se descuenta solo).
 * 4) «Liberar» (no lo reclamó o no lo pagó): pasa a existencia normal con el costo de la factura; el anticipo queda como ingreso o se devuelve.
 * recibo (JSON en Pedidos): { compraId, gastoId, prov, factura, foto, fecha, envio, modo, costos: [costo unitario por línea; null = no es compra],
 *   llego, vence, recordado, liberado: { fecha, motivo, anticipo, monto, ventaId, productos } }
 */
const esCompraLinea_ = i => !!i && i.tipo === 'compra';
function reciboDe_(p) { const r = parseJ_(p && p.recibo, null); return r && r.compraId ? r : null; }
function plazoApartado_(cfg) { return Math.max(1, Math.min(90, parseInt((cfg || config_()).comprasPlazo, 10) || 8)); }
const MESES_TXT_ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function fechaTxt_(ymd) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || '')); return m ? Number(m[3]) + ' de ' + MESES_TXT_[Number(m[2]) - 1] : ''; }
// Lo que falta por pagar de un pedido (total − anticipo pagado)
function saldoPedido_(p) { return r2_(Math.max(0, (Number(p.total) || 0) - anticipoDe_(p.id))); }

function compraFactura_(u, d) {
  req_(u, ['admin']);
  const cfg = config_(), lista = Array.isArray(d.pedidos) ? d.pedidos : [];
  if (!lista.length) throw new Error('Elige al menos un pedido');
  if (lista.length > 30) throw new Error('Son demasiados pedidos para una sola factura');
  const todos = rows_('Pedidos'), vistos = {};
  const sel = lista.map(x => {
    const p = todos.find(y => y.id === (x && x.id));
    if (!p) throw new Error('Un pedido de la factura ya no existe');
    if (vistos[p.id]) throw new Error('El pedido ' + p.numero + ' está dos veces'); vistos[p.id] = 1;
    if (p.ventaId || ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) < 0) throw new Error('El pedido ' + p.numero + ' ya está ' + p.estado);
    if (reciboDe_(p)) throw new Error('El pedido ' + p.numero + ' ya tiene su factura registrada');
    const items = parseJ_(p.items, []);
    if (!items.some(esCompraLinea_)) throw new Error('El pedido ' + p.numero + ' no trae compras en línea');
    const cs = Array.isArray(x.costos) ? x.costos : [];
    if (cs.length !== items.length) throw new Error('El pedido ' + p.numero + ' cambió mientras registrabas la factura. Ábrela de nuevo.');
    const costos = items.map((i, k) => {
      if (!esCompraLinea_(i)) return null;
      if (!esNum_(cs[k]) || Number(cs[k]) < 0) throw new Error('Escribe el costo de «' + i.nombre + '» (' + p.numero + ')');
      return r4_(cs[k]);
    });
    return { p: p, items: items, costos: costos };
  });
  if (!(d.envio === undefined || d.envio === '' || d.envio === null) && !esNum_(d.envio)) throw new Error('El envío no es válido');
  const envio = esNum_(d.envio) ? r2_(d.envio) : 0;
  if (envio < 0) throw new Error('El envío no puede ser negativo');
  const modo = d.modo === 'costo' ? 'costo' : 'gasto';
  const metodo = METODOS.indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const provN = txt_(d.proveedor, 60) || String(cfg.comprasTiendas || '').split(',')[0].trim() || 'Compras en línea';
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || '')) && d.fecha <= hoy_() ? (d.fecha === hoy_() ? ahora_() : d.fecha + 'T12:00') : ahora_();
  if (mesCerrado_(fecha)) throw new Error('Ese mes ya está cerrado en Contabilidad: registra la factura con fecha del mes abierto.');
  const lineas = [];
  sel.forEach(s => s.items.forEach((i, k) => { if (s.costos[k] !== null) lineas.push({ s: s, k: k, i: i, cant: r3_(Number(i.cantidad) || 0) }); }));
  // Envío sumado al costo: se reparte según el valor de cada artículo (por unidades si todo vale cero)
  if (modo === 'costo' && envio > 0) {
    const valor = lineas.reduce((a, l) => a + l.cant * l.s.costos[l.k], 0), uds = lineas.reduce((a, l) => a + l.cant, 0);
    lineas.forEach(l => { if (!(l.cant > 0)) return; const parte = valor > 0 ? envio * l.cant * l.s.costos[l.k] / valor : envio * l.cant / uds; l.s.costos[l.k] = r4_(l.s.costos[l.k] + parte / l.cant); });
  }
  const total = r2_(lineas.reduce((a, l) => a + r2_(l.cant * l.s.costos[l.k]), 0));
  if (!(total > 0)) throw new Error('Escribe el costo de los artículos de la factura');
  // Proveedor (Shein, Temu…): si no existe se crea
  let prov = rows_('Proveedores').find(x => String(x.nombre).trim().toLowerCase() === provN.toLowerCase());
  if (!prov) prov = upsert_('Proveedores', { nombre: provN, telefono: '', contacto: '', rtn: '', direccion: '', notas: 'Compras en línea', activo: true, creado: ahora_() });
  const nums = sel.map(s => s.p.numero).join(', ');
  const act = girosActivos_(), tienda = act.length > 1 ? (tiendaReq_(u, d) || (act.indexOf('compras') >= 0 ? 'compras' : act[0])) : '';
  const c = { id: newId_('Compras'), numero: siguiente_('C'), fecha: fecha, proveedorId: prov.id, factura: txt_(d.factura, 40), total: total, saldo: metodo === 'Crédito' ? total : 0,
    metodo: metodo, usuarioId: u.id, anulada: false, nota: txt_('Compras en línea · ' + nums + (modo === 'costo' && envio > 0 ? ' · incluye envío ' + money_(envio, cfg) : ''), 200) };
  if (tienda) c.sucursal = tienda;
  appendRows_('Compras', [c]);
  appendRows_('CompraDetalle', lineas.map((l, n) => ({ id: newId_('CompraDetalle') + n, compraId: c.id, productoId: '', descripcion: txt_(l.s.p.numero + ' · ' + l.i.nombre, 120),
    cantidad: l.cant, costo: l.s.costos[l.k], total: r2_(l.cant * l.s.costos[l.k]), precioAnt: '', precio: '' })));
  // Envío o courier como gasto aparte (sale de la caja si se pagó en efectivo)
  let gasto = null;
  if (modo === 'gasto' && envio > 0) {
    const mg = ['Efectivo', 'Tarjeta', 'Transferencia'].indexOf(d.metodoEnvio) >= 0 ? d.metodoEnvio : metodo === 'Crédito' ? 'Efectivo' : metodo;
    gasto = { id: newId_('Gastos'), fechaGasto: fecha.slice(0, 10), categoria: 'Envíos de compras en línea', detalle: txt_('Envío ' + provN + (c.factura ? ' · Fact. ' + c.factura : ''), 120), proveedor: provN, monto: envio,
      metodo: mg, usuarioId: u.id, nota: txt_('Compra ' + c.numero + ' · ' + nums, 120), anulado: false, creado: ahora_() };
    if (tienda) gasto.sucursal = tienda;
    appendRows_('Gastos', [gasto]);
  }
  const llego = !!d.llego, vence = llego ? diasAtras_(-plazoApartado_(cfg)) : '', foto = txt_(d.foto, 300);
  const out = sel.map(s => {
    const r = { compraId: c.id, gastoId: gasto ? gasto.id : '', prov: provN, factura: c.factura, foto: foto, fecha: fecha, envio: envio, modo: modo, costos: s.costos, llego: llego ? ahora_() : '', vence: vence };
    const g = upsert_('Pedidos', { id: s.p.id, recibo: JSON.stringify(r), estado: llego ? 'listo' : 'confirmado', actualizado: ahora_(),
      nota: ((s.p.nota ? s.p.nota + ' · ' : '') + 'Factura ' + provN + (c.factura ? ' ' + c.factura : '') + ' registrada (' + c.numero + ')' + (llego ? ' · ya llegó' : ' · en camino')).slice(-1000) });
    g.avisado = autoPedido_(g, llego ? 'llego' : 'camino', { vence: vence, saldo: saldoPedido_(g) });
    g.items = parseJ_(g.items, []); g.recibo = r; g.anticipoPagado = anticipoDe_(g.id);
    return g;
  });
  return { compra: c, gasto: gasto, pedidos: out, proveedores: proveedoresConSaldo_() };
}

// Llegó la mercadería: queda apartada para el cliente con su plazo para retirarla
function compraLlego_(u, d) {
  req_(u, ['admin', 'cajero']);
  const ids = (Array.isArray(d.ids) ? d.ids : [d.id]).slice(0, 30), cfg = config_(), vence = diasAtras_(-plazoApartado_(cfg)), todos = rows_('Pedidos');
  const sel = ids.map(id => {
    const p = todos.find(x => x.id === id);
    if (!p) throw new Error('El pedido ya no existe');
    const r = reciboDe_(p);
    if (!r) throw new Error('Primero registra la factura del pedido ' + p.numero);
    if (r.llego) throw new Error('El pedido ' + p.numero + ' ya está marcado como llegado');
    if (p.ventaId || ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) < 0) throw new Error('El pedido ' + p.numero + ' ya está ' + p.estado);
    return { p: p, r: r };
  });
  return sel.map(s => {
    s.r.llego = ahora_(); s.r.vence = vence;
    const g = upsert_('Pedidos', { id: s.p.id, recibo: JSON.stringify(s.r), estado: 'listo', actualizado: ahora_(),
      nota: ((s.p.nota ? s.p.nota + ' · ' : '') + 'Llegó ' + ahora_().slice(5, 16).replace('T', ' ') + ' · apartado hasta el ' + fechaTxt_(vence)).slice(-1000) });
    g.avisado = autoPedido_(g, 'llego', { vence: vence, saldo: saldoPedido_(g) });
    g.items = parseJ_(g.items, []); g.recibo = s.r; g.anticipoPagado = anticipoDe_(g.id);
    return g;
  });
}

// No lo reclamó o no lo pagó: la mercadería pasa a existencia normal y el anticipo queda como ingreso o se devuelve
function liberarApartado_(u, d) {
  req_(u, ['admin']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('El pedido no existe');
  const r = reciboDe_(p);
  if (!r) throw new Error('Este pedido no tiene factura registrada');
  if (r.liberado) throw new Error('Este pedido ya se liberó');
  if (!r.llego) throw new Error('El pedido todavía está en camino: libéralo cuando llegue');
  if (p.ventaId || p.estado !== 'listo') throw new Error('Este pedido ya está ' + p.estado);
  const motivo = d.motivo === 'noPago' ? 'noPago' : 'noReclamo', txtMot = motivo === 'noPago' ? 'no lo pagó' : 'no lo reclamó';
  const items = parseJ_(p.items, []), pr = Array.isArray(d.productos) ? d.productos : [];
  const pagado = anticipoDe_(p.id), anticipo = pagado > 0 ? (d.anticipo === 'devolver' ? 'devolver' : 'ingreso') : '';
  const abonos = rows_('Abonos').filter(a => a.ref === p.id && !a.anulado);
  if (anticipo === 'devolver') abonos.forEach(a => noMuyViejo_(a, a.metodo === 'Efectivo', 'El anticipo de este pedido'));
  // Todo se valida antes de escribir
  const porNombre = {}, codigos = {};
  prodsGiro_().forEach(x => { porNombre[String(x.nombre).trim().toLowerCase()] = x; if (x.codigo) codigos[String(x.codigo).toLowerCase()] = x; });
  const lineas = [];
  items.forEach((i, k) => {
    if (!esCompraLinea_(i) || r.costos[k] === null || r.costos[k] === undefined || !(Number(i.cantidad) > 0)) return;
    const x = pr[k] || {}, base = String(i.nombre || '').replace(/^Compra en línea\s*/i, '').replace(/^\((.*)\)$/, '$1');
    const nombre = txt_(x.nombre, 80) || txt_(base, 80) || 'Artículo ' + p.numero;
    if (!(x.precio === undefined || x.precio === '' || x.precio === null) && !esNum_(x.precio)) throw new Error('Precio no válido en «' + nombre + '»');
    const precio = esNum_(x.precio) ? r2_(x.precio) : r2_(i.precio);
    if (!(precio >= 0)) throw new Error('Precio no válido en «' + nombre + '»');
    const ya = porNombre[nombre.toLowerCase()];
    if (ya && ya.tipo !== 'producto') throw new Error('«' + ya.nombre + '» ya existe y no controla existencias. Ponle otro nombre.');
    if (ya && varsDe_(ya)) throw new Error('«' + ya.nombre + '» ya existe con tallas o tonos. Ponle otro nombre.');
    lineas.push({ nombre: nombre, precio: precio, cant: r3_(i.cantidad), costo: Number(r.costos[k]) || 0 });
  });
  if (!lineas.length) throw new Error('Este pedido no tiene artículos para liberar');
  // Mercadería → existencia normal con el costo de la factura (si ya hay un producto con ese nombre, se suma a él)
  const act = girosActivos_(), giro = act.indexOf('compras') > 0 ? 'compras' : '', agr = {}, nuevos = [];
  lineas.forEach(l => {
    let x = porNombre[l.nombre.toLowerCase()];
    if (!x) {
      const codigo = codigoAuto_(giro || act[0], codigos);
      x = upsert_('Productos', { codigo: codigo, nombre: l.nombre, categoria: 'Compras en línea', tipo: 'producto', unidad: 'unidad', precio: l.precio, costo: 0, margen: 0, stock: 0, stockMin: 0,
        tasaIsv: '', icono: '', foto: '', fotoFecha: '', descripcion: '', tienda: !!d.tienda, activo: true, creado: ahora_(), giro: giro });
      codigos[String(codigo).toLowerCase()] = x; porNombre[l.nombre.toLowerCase()] = x; nuevos.push(x.id);
    }
    const a = agr[x.id] || (agr[x.id] = { p: x, cant: 0, valor: 0, precio: l.precio });
    a.cant = r3_(a.cant + l.cant); a.valor += l.cant * l.costo;
  });
  const cambios = {}, costos = {};
  Object.keys(agr).forEach(id => {
    const a = agr[id], st = Math.max(0, Number(a.p.stock) || 0), unit = a.cant > 0 ? a.valor / a.cant : 0;
    const upd = { id: id, costo: r4_(st + a.cant > 0 ? (st * (Number(a.p.costo) || 0) + a.valor) / (st + a.cant) : unit) };
    if (d.tienda) upd.tienda = true;
    if (nuevos.indexOf(id) < 0 && !(Number(a.p.precio) > 0) && a.precio > 0) upd.precio = a.precio;
    upsert_('Productos', upd);
    cambios[id] = a.cant; costos[id] = r4_(unit);
  });
  moverStock_(cambios, 'apartado', p.id, u, 'Liberado ' + p.numero + ' · ' + txtMot, ahora_(), costos);
  // Anticipo: como ingreso (una venta por el anticipo retenido) o se devuelve (se anulan los anticipos)
  let venta = null;
  if (anticipo === 'ingreso') {
    const cfg = config_(), t = Number(cfg.isv) || 0; // con precios sin ISV, el precio se calcula para que el total sea justo el anticipo
    const precioA = cfg.preciosConISV !== 'no' || !t ? pagado : Math.ceil(pagado / (1 + t) * 100) / 100;
    venta = venta_(u, { pedidoId: p.id, clienteId: p.clienteId || '', metodo: 'Efectivo',
      items: [{ descripcion: 'Anticipo retenido · ' + p.numero + ' (' + txtMot + ')', cantidad: 1, precio: precioA, costo: 0 }], nota: 'Anticipo del pedido ' + p.numero + ' que ' + txtMot }).venta;
  } else if (anticipo === 'devolver') abonos.forEach(a => anularAbono_(u, { id: a.id }));
  r.liberado = { fecha: ahora_(), motivo: motivo, anticipo: anticipo, monto: pagado, ventaId: venta ? venta.id : '', productos: Object.keys(agr) };
  const nota = 'Liberado: ' + txtMot + (anticipo === 'ingreso' ? ' · anticipo ' + money_(pagado, config_()) + ' como ingreso (' + venta.numero + ')' : anticipo === 'devolver' ? ' · anticipo ' + money_(pagado, config_()) + ' devuelto' : '') + ' · ' + lineas.length + (lineas.length === 1 ? ' artículo pasó' : ' artículos pasaron') + ' a existencia';
  const g = upsert_('Pedidos', { id: p.id, recibo: JSON.stringify(r), estado: 'cancelado', actualizado: ahora_(), nota: ((p.nota ? p.nota + ' · ' : '') + nota).slice(-1000) });
  g.items = parseJ_(g.items, []); g.recibo = r; g.anticipoPagado = 0;
  return { pedido: g, productos: rows_('Productos'), nuevos: nuevos, venta: venta };
}

// Pedido de compras en línea que el cliente hizo por WhatsApp, en persona o por llamada: lo anota el negocio y sigue el mismo camino
// (registrar factura → en camino → apartado → entregar o liberar). Funciona con o sin Plus.
function pedidoManual_(u, d) {
  req_(u, ['admin', 'cajero']);
  if (girosActivos_().indexOf('compras') < 0) throw new Error('Esta opción es del giro Compras en línea');
  const cfg = config_();
  let cli = d.clienteId ? rows_('Clientes').find(x => x.id === d.clienteId) : null;
  if (d.clienteId && !cli) throw new Error('El cliente ya no existe');
  const nombre = cli ? txt_(cli.nombre, 60) : txt_(d.nombre, 60), tel = String(cli ? cli.telefono : d.telefono || '').replace(/\D/g, '');
  if (nombre.length < 3) throw new Error('Escribe el nombre del cliente');
  if (tel.length < 8) throw new Error('Escribe el WhatsApp del cliente (8 números)');
  const canal = ['WhatsApp', 'En persona', 'Llamada'].indexOf(d.canal) >= 0 ? d.canal : 'WhatsApp';
  const entrega = d.entrega === 'domicilio' ? 'domicilio' : 'recoger', direccion = entrega === 'domicilio' ? txt_(d.direccion, 200) : '';
  if (entrega === 'domicilio' && direccion.length < 5) throw new Error('Escribe la dirección de entrega');
  const lista = Array.isArray(d.items) ? d.items : [];
  if (!lista.length) throw new Error('Agrega al menos un artículo');
  if (lista.length > 30) throw new Error('Son demasiados artículos para un pedido');
  const items = lista.map((i, n) => {
    const enlace = txt_(i && i.enlace, 400), usd = r2_(Number(i && i.usd) || 0), cant = Math.floor(Number(i && i.cantidad) || 0);
    if (enlace.length < 2) throw new Error('Escribe el código o el enlace del artículo ' + (n + 1));
    if (!(usd > 0) || usd > 5000) throw new Error('Escribe el precio en dólares del artículo ' + (n + 1));
    if (cant < 1 || cant > 50) throw new Error('Cantidad no válida en el artículo ' + (n + 1));
    const manual = !(i.precio === undefined || i.precio === '' || i.precio === null);
    if (manual && (!esNum_(i.precio) || Number(i.precio) < 0)) throw new Error('Precio no válido en el artículo ' + (n + 1));
    if (!manual && !(Number(cfg.comprasCambio) > 0)) throw new Error('Pon el tipo de cambio en Mi tienda en línea › Compras en línea, o escribe el precio en lempiras');
    const precio = manual ? r2_(i.precio) : precioCompra_(usd, cfg), total = r2_(precio * cant);
    const det = [i.talla ? 'Talla: ' + txt_(i.talla, 20) : '', i.color ? 'Color: ' + txt_(i.color, 30) : '', i.nota ? 'Nota: ' + txt_(i.nota, 80) : ''].filter(Boolean).join(', ');
    const fotos = fotosArtValidas_(i.fotos, n);
    const it = { productoId: '', tipo: 'compra', enlace: enlace, usd: usd, nombre: txt_('Compra en línea' + (det ? ' (' + det + ')' : ''), 240), cantidad: cant, precio: precio, total: total };
    if (fotos.length) it.fotos = fotos;
    return it;
  });
  // Vista previa del enlace (foto y nombre que da la página): si la página no la da, queda solo el enlace
  items.slice(0, 5).forEach(it => { const v = vistaPrevia_(it.enlace); if (v) it.prev = v; });
  const subtotal = r2_(items.reduce((a, i) => a + i.total, 0));
  if (!(d.envio === undefined || d.envio === '' || d.envio === null) && (!esNum_(d.envio) || Number(d.envio) < 0)) throw new Error('El envío no es válido');
  const envio = entrega === 'domicilio' && esNum_(d.envio) ? r2_(d.envio) : 0, total = r2_(subtotal + envio);
  const anticipo = Math.ceil(subtotal * Math.max(0, Math.min(100, Number(cfg.comprasAnticipo) || 0)) / 100);
  const pagado = esNum_(d.pagado) ? r2_(d.pagado) : 0;
  if (pagado < 0 || pagado > total + 0.004) throw new Error('El anticipo no puede ser mayor que el total (' + money_(total, cfg) + ')');
  if (!cli) {
    const t8 = tel.slice(-8);
    cli = rows_('Clientes').find(x => tel8_(x.telefono) && tel8_(x.telefono) === t8);
    if (!cli) cli = upsert_('Clientes', { nombre: nombre, telefono: tel.length === 8 || (tel.length === 11 && tel.indexOf('504') === 0) ? t8.slice(0, 4) + '-' + t8.slice(4) : '+' + tel,
      direccion: direccion, notas: 'Registrado al anotar un pedido de compras en línea', activo: true, limite: 0, creado: ahora_() });
  }
  const metodo = ['Efectivo', 'Tarjeta', 'Transferencia'].indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const p = upsert_('Pedidos', { comprobante: '', pagoEstado: '', numero: siguiente_('P'), fecha: ahora_(), nombre: nombre, telefono: tel, clienteId: cli.id, entrega: entrega, direccion: direccion,
    pago: metodo, items: JSON.stringify(items), subtotal: subtotal, envio: envio, total: total, estado: 'confirmado', ventaId: '', anticipo: anticipo, presupuesto: 0, cotiza: '', cita: '', hora: '', vehiculo: '', placa: '', citaId: '',
    origen: canal, chatId: '', recibo: '', actualizado: ahora_(), nota: txt_((d.nota ? txt_(d.nota, 200) + ' · ' : '') + 'Registrado en el negocio por ' + String(u.nombre || '').split(' ')[0] + ' · pidió por ' + canal, 400) });
  if (pagado > 0) anticipoRegistrar_(u, pagado, cli.id, 'Anticipo pedido ' + p.numero, p.id, metodo, d);
  p.items = items; p.recibo = null; p.anticipoPagado = pagado;
  return p;
}

/* Pedido anotado en el negocio con productos del catálogo (1.9.87): lo que el cliente pide por WhatsApp, llamada o en persona
 * se registra desde Pedidos, sin entrar a la tienda en línea (con o sin Plus). Mismos precios y existencias que la tienda (opciones y precio por
 * cantidad incluidos); entra ya «Confirmado» y sigue el mismo camino (Listo → Entregar y cobrar). Lo que pagó entra como anticipo. */
function pedidoNegocio_(u, d) {
  req_(u, ['admin', 'cajero']);
  if (modOn_('mesas')) throw new Error('En un restaurante los pedidos se toman desde Mesas');
  const cfg = config_();
  let cli = d.clienteId ? rows_('Clientes').find(x => x.id === d.clienteId) : null;
  if (d.clienteId && !cli) throw new Error('El cliente ya no existe');
  const nombre = cli ? txt_(cli.nombre, 60) : txt_(d.nombre, 60), tel = String(cli ? cli.telefono : d.telefono || '').replace(/\D/g, '');
  if (nombre.length < 3) throw new Error('Escribe el nombre del cliente');
  if (tel.length < 8) throw new Error('Escribe el WhatsApp del cliente (8 números)');
  const canal = ['WhatsApp', 'En persona', 'Llamada'].indexOf(d.canal) >= 0 ? d.canal : 'WhatsApp';
  const entrega = d.entrega === 'domicilio' ? 'domicilio' : 'recoger', direccion = entrega === 'domicilio' ? txt_(d.direccion, 200) : '';
  if (entrega === 'domicilio' && direccion.length < 5) throw new Error('Escribe la dirección de entrega');
  const lista = Array.isArray(d.items) ? d.items : [];
  if (!lista.length) throw new Error('Agrega al menos un producto');
  if (lista.length > 40) throw new Error('Son demasiados productos para un pedido');
  const pm = porId_(rows_('Productos')), act = girosActivos_(), fija = tiendaAsignada_(u, act);
  const sin = cfg.tiendaSinStock === 'si' || cfg.venderSinStock === 'si';
  const items = [], suma = {}, sumaV = {}, R = reservado_('', pm);
  lista.forEach(i => {
    const p = i && typeof i === 'object' ? pm[i.id] : null, cant = Math.floor(Number(i && i.cantidad) || 0);
    if (!p || !p.activo) throw new Error('Uno de los productos ya no está disponible. Quítalo y vuelve a guardarlo.');
    if (fija && giroDeProd_(p, act) !== fija) throw new Error('«' + p.nombre + '» es de otra tienda');
    if (cant < 1 || cant > 999) throw new Error('Cantidad no válida en «' + p.nombre + '»');
    suma[p.id] = (suma[p.id] || 0) + cant;
    if (p.tipo === 'producto' && !sin && dispo_(p, '', R) < suma[p.id]) throw new Error(noAlcanza_(p.nombre, dispo_(p, '', R), R[p.id]));
    const V = varsDe_(p), vk = V ? varKey_(p, txt_(i.opcion, 160)) : '', op = vk || txt_(i.opcion, 160);
    if (V && !vk) throw new Error('Elige ' + opsDe_(p).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + p.nombre + '»');
    if (vk) { const kk = p.id + SEPV + vk; sumaV[kk] = (sumaV[kk] || 0) + cant; const hay = Math.floor(dispo_(p, vk, R));
      if (p.tipo === 'producto' && !sin && hay < sumaV[kk]) throw new Error(noAlcanza_(p.nombre + ' (' + vk + ')', hay, R[kk])); }
    const nom = op ? txt_(p.nombre + ' (' + op + ')', 240) : p.nombre, pu = precioVar_(p, vk);
    const ya = items.find(x => x.productoId === p.id && x.nombre === nom);
    if (ya) { ya.cantidad += cant; ya.total = r2_(ya.cantidad * ya.precio); }
    else items.push({ productoId: p.id, nombre: nom, cantidad: cant, precio: pu, total: r2_(cant * pu), _vk: vk });
  });
  ponerPrecios_(items, pm, suma, ofertas_()); // oferta y precio especial por cantidad, igual que en la tienda
  const subtotal = r2_(items.reduce((a, i) => a + i.total, 0));
  const conEnvio = !(d.envio === undefined || d.envio === '' || d.envio === null);
  if (conEnvio && (!esNum_(d.envio) || Number(d.envio) < 0)) throw new Error('El envío no es válido');
  const envio = entrega === 'domicilio' ? r2_(conEnvio ? d.envio : Number(cfg.tiendaEnvio) || 0) : 0, total = r2_(subtotal + envio);
  const pagado = esNum_(d.pagado) ? r2_(d.pagado) : 0;
  if (pagado < 0 || pagado > total + 0.004) throw new Error('Lo que pagó no puede ser mayor que el total (' + money_(total, cfg) + ')');
  if (!cli) {
    const t8 = tel.slice(-8);
    cli = rows_('Clientes').find(x => tel8_(x.telefono) && tel8_(x.telefono) === t8);
    if (!cli) cli = upsert_('Clientes', { nombre: nombre, telefono: tel.length === 8 || (tel.length === 11 && tel.indexOf('504') === 0) ? t8.slice(0, 4) + '-' + t8.slice(4) : '+' + tel,
      direccion: direccion, notas: 'Registrado al anotar un pedido en el negocio', activo: true, limite: 0, creado: ahora_() });
  }
  const metodo = ['Efectivo', 'Tarjeta', 'Transferencia'].indexOf(d.metodo) >= 0 ? d.metodo : 'Efectivo';
  const p = upsert_('Pedidos', { comprobante: '', pagoEstado: '', numero: siguiente_('P'), fecha: ahora_(), nombre: nombre, telefono: tel, clienteId: cli.id, entrega: entrega, direccion: direccion,
    pago: metodo, items: JSON.stringify(items), subtotal: subtotal, envio: envio, total: total, estado: 'confirmado', ventaId: '', anticipo: 0, presupuesto: 0, cotiza: '', cita: '', hora: '', vehiculo: '', placa: '', citaId: '',
    origen: canal, chatId: '', recibo: '', actualizado: ahora_(), nota: txt_((d.nota ? txt_(d.nota, 200) + ' · ' : '') + 'Registrado en el negocio por ' + String(u.nombre || '').split(' ')[0] + ' · pidió por ' + canal, 400) });
  if (pagado > 0) anticipoRegistrar_(u, pagado, cli.id, 'Anticipo pedido ' + p.numero, p.id, metodo, d);
  p.items = items; p.recibo = null; p.anticipoPagado = pagado;
  return p;
}

// Una vez al día: recordatorio en el chat de la tienda a quien tiene un apartado que vence mañana
function recordarApartados_() {
  const cfg = config_(); if (cfg.sysApartados === hoy_()) return 0;
  guardarConfig_({ sysApartados: hoy_() });
  const man = diasAtras_(-1); let n = 0;
  rows_('Pedidos').forEach(p => {
    if (p.estado !== 'listo' || p.ventaId) return;
    const r = reciboDe_(p); if (!r || !r.llego || r.liberado || r.recordado || r.vence !== man) return;
    if (autoPedido_(p, 'apartado', { vence: r.vence, saldo: saldoPedido_(p) })) { r.recordado = ahora_(); upsert_('Pedidos', { id: p.id, recibo: JSON.stringify(r) }); n++; }
  });
  return n;
}
// Resumen para Inicio y avisos del teléfono
function apartadosResumen_() {
  const h = hoy_(), o = { camino: 0, apartados: 0, vencidos: 0, valor: 0 };
  rows_('Pedidos').forEach(p => {
    if (p.ventaId || ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) < 0) return;
    const r = reciboDe_(p); if (!r || r.liberado) return;
    if (!r.llego) { o.camino++; return; }
    o.apartados++; if (r.vence && r.vence < h) o.vencidos++;
    parseJ_(p.items, []).forEach((i, k) => { if (r.costos[k] !== null && r.costos[k] !== undefined) o.valor += (Number(i.cantidad) || 0) * (Number(r.costos[k]) || 0); });
  });
  o.valor = r2_(o.valor);
  return o;
}

// Precio por cantidad en un pedido ya hecho: al cambiar lo que lleva, pasa del precio normal al especial o regresa.
// No toca el precio propio de una opción ni un precio distinto al de hoy (el que se acordó al pedir).
function repreciarPedido_(items, pm) {
  const suma = {};
  items.forEach(i => { if (i.productoId) suma[i.productoId] = (suma[i.productoId] || 0) + i.cantidad; });
  items.forEach(i => {
    const p = i.productoId ? pm[i.productoId] : null; if (!p || !(Number(p.precioEsp) > 0) || !(Number(p.minEsp) > 1)) return;
    if (tienePrecioVar_(p, varsDe_(p) ? varKey_(p, i.nombre) : '')) return;
    const nor = Number(p.precio) || 0, esp = r2_(p.precioEsp), of = Number(i.ofp) || 0; // ofp: la oferta con la que se pidió se respeta aunque ya haya terminado
    if (Math.abs(i.precio - nor) > 0.004 && Math.abs(i.precio - esp) > 0.004 && !(of && Math.abs(i.precio - of) < 0.005)) return;
    const c = precioCant_(p, suma[p.id]), mejor = of && !(c && c < of) ? of : c;
    if (mejor) { i.precio = mejor; i.normal = nor; } else { i.precio = nor; delete i.normal; }
    i.total = r2_(i.cantidad * i.precio);
  });
}
const descuentoCant_ = items => r2_(items.reduce((a, i) => a + (Number(i.normal) > i.precio ? (i.normal - i.precio) * i.cantidad : 0), 0));
// Corregir un pedido en línea antes de cobrarlo: cambiar cantidades o quitar productos (se agotó, error de precio…)
/* ---- Compras en línea: fotos del artículo (hasta 2) y vista previa del enlace ---- */
function fotosArtValidas_(lista, n) {
  const fs = (Array.isArray(lista) ? lista : []).map(f => String(f || '').trim()).filter(Boolean);
  if (fs.length > 2) throw new Error('Son máximo 2 fotos por artículo');
  fs.forEach(f => { if (!fotoPropia_(f)) throw new Error('Una foto del artículo ' + (n + 1) + ' no es válida. Súbela de nuevo.'); });
  return fs;
}
// Lee la foto y el nombre que la página del artículo da para compartir (lo mismo que muestra WhatsApp); el servidor solo consulta tiendas conocidas
function vistaPrevia_(url) {
  url = String(url || '').trim();
  if (!/^https:\/\/[^\s]+$/i.test(url) || typeof UrlFetchApp === 'undefined') return null;
  try {
    const r = UrlFetchApp.fetch('vistaprevia:' + url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return null;
    const o = JSON.parse(r.getContentText() || '{}');
    if (!o || !o.titulo) return null;
    return { titulo: txt_(o.titulo, 140), img: /^https:\/\/[^\s"'<>]+$/.test(String(o.img || '')) ? String(o.img).slice(0, 600) : '', sitio: txt_(o.sitio, 40) };
  } catch (e) { return null; }
}
function pedidoCompraAbierto_(p, ix) {
  if (!p) throw new Error('Este pedido ya no existe');
  const items = parseJ_(p.items, []), it = items[Math.floor(Number(ix))];
  if (!it || it.tipo !== 'compra') throw new Error('El pedido cambió. Ábrelo de nuevo.');
  return { items: items, it: it };
}
// Agrega, cambia o quita las fotos de un artículo de un pedido ya anotado (mientras no se haya entregado)
function fotosArticulo_(u, d) {
  req_(u, ['admin','cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  const { items, it } = pedidoCompraAbierto_(p, d.linea);
  if (['entregado', 'cancelado'].indexOf(p.estado) >= 0) throw new Error('Este pedido ya está ' + p.estado);
  const antes = [].concat(it.fotos || [], it.foto ? [it.foto] : []);
  const nuevas = (Array.isArray(d.fotos) ? d.fotos : []).map(f => String(f || '').trim()).filter(Boolean);
  if (nuevas.length > 2) throw new Error('Son máximo 2 fotos por artículo');
  nuevas.forEach(f => { if (antes.indexOf(f) < 0 && !fotoPropia_(f)) throw new Error('La foto no es válida. Súbela de nuevo.'); });
  antes.forEach(f => { if (nuevas.indexOf(f) < 0) borrarFoto_(f); });
  delete it.foto; if (nuevas.length) it.fotos = nuevas; else delete it.fotos;
  upsert_('Pedidos', { id: p.id, items: JSON.stringify(items), actualizado: ahora_() });
  return { id: p.id, items: items };
}
// Vista previa de un enlace: para el formulario (solo devuelve) o para guardarla en un pedido que no la tenía
function vistaEnlace_(u, d) {
  req_(u, ['admin','cajero']);
  if (girosActivos_().indexOf('compras') < 0) throw new Error('Esta opción es del giro Compras en línea');
  if (!d.id) return { prev: vistaPrevia_(d.url) };
  const p = rows_('Pedidos').find(x => x.id === d.id);
  const { items, it } = pedidoCompraAbierto_(p, d.linea);
  if (it.prev) return { prev: it.prev };
  const v = vistaPrevia_(it.enlace);
  it.prev = v || { no: 1 }; // sin vista previa: no se vuelve a intentar
  upsert_('Pedidos', { id: p.id, items: JSON.stringify(items) });
  return { prev: it.prev };
}
function editarPedido_(u, d) {
  req_(u, ['admin','cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('El pedido no existe');
  if (p.ventaId || ['nuevo','confirmado','listo'].indexOf(p.estado) < 0) throw new Error('Este pedido ya está ' + (p.estado === 'entregado' ? 'cobrado' : p.estado) + ' y no se puede editar');
  if (reciboDe_(p)) throw new Error('Ya registraste la factura de este pedido: no se puede cambiar lo que lleva. Si algo no llegó, anula la compra y vuelve a registrarla.');
  const antes = parseJ_(p.items, []), cambios = Array.isArray(d.cantidades) ? d.cantidades : [];
  if (cambios.length !== antes.length) throw new Error('El pedido cambió mientras lo editabas. Ábrelo de nuevo.');
  const cfg = config_(), pm = porId_(rows_('Productos')), sin = cfg.tiendaSinStock === 'si' || cfg.venderSinStock === 'si';
  const items = [], lineas = [], suma = {}, sumaV = {}, quitadas = [], R = reservado_(p.id, pm); // lo reservado para otros pedidos
  antes.forEach((it, i) => {
    const n = Math.floor(Number(cambios[i]) || 0);
    if (n < 0 || n > 999) throw new Error('Cantidad no válida en «' + it.nombre + '»');
    if (n !== it.cantidad) lineas.push('• ' + it.nombre + ': ' + (n ? it.cantidad + ' → ' + n : 'quitado'));
    if (!n) { quitadas.push(it); return; }
    const pr = it.productoId ? pm[it.productoId] : null;
    if (pr) {
      suma[pr.id] = (suma[pr.id] || 0) + n;
      if (n > it.cantidad && pr.tipo === 'producto' && !sin && dispo_(pr, '', R) < suma[pr.id]) throw new Error(noAlcanza_(pr.nombre, dispo_(pr, '', R), R[pr.id]));
      // Existencia por opción (tono, talla…), igual que al pedir: la opción viene en el nombre «Producto (Talla: L, Color: Blanco)»
      const V = varsDe_(pr), vk = V ? varKey_(pr, it.nombre) : '';
      if (vk) { const kk = pr.id + SEPV + vk; sumaV[kk] = (sumaV[kk] || 0) + n; const hay = Math.floor(dispo_(pr, vk, R));
        if (n > it.cantidad && pr.tipo === 'producto' && !sin && hay < sumaV[kk]) throw new Error(noAlcanza_(pr.nombre + ' (' + vk + ')', hay, R[kk])); }
    }
    items.push(Object.assign({}, it, { cantidad: n, total: r2_(n * it.precio) }));
  });
  if (!lineas.length) throw new Error('No cambiaste nada');
  if (!items.length) throw new Error('Si quitas todo, mejor cancela el pedido');
  quitadas.forEach(it => { if (it.foto) borrarFoto_(it.foto); (it.fotos || []).forEach(borrarFoto_); });
  repreciarPedido_(items, pm);
  const subtotal = r2_(items.reduce((a, i) => a + i.total, 0));
  const pct = Math.max(0, Math.min(100, Number(cfg.comprasAnticipo) || 0));
  const anticipo = Math.ceil(items.filter(i => i.tipo === 'compra').reduce((a, i) => a + i.total, 0) * pct / 100);
  const motivo = txt_(d.motivo, 80);
  const nota = ((p.nota ? p.nota + ' · ' : '') + 'Editado ' + ahora_().replace('T', ' ').slice(5, 16) + ' por ' + String(u.nombre || '').split(' ')[0] + (motivo ? ' (' + motivo + ')' : '') + ': ' + lineas.map(x => x.slice(2)).join('; ')).slice(-1000);
  const pagadoP = anticipoDe_(p.id);
  if (pagadoP > r2_(subtotal + (Number(p.envio) || 0)) + 0.004) throw new Error('El cliente ya pagó ' + money_(pagadoP, cfg) + ' de anticipo: el nuevo total no puede ser menor.');
  const g = upsert_('Pedidos', { id: p.id, items: JSON.stringify(items), subtotal: subtotal, total: r2_(subtotal + (Number(p.envio) || 0)), anticipo: anticipo, nota: nota, actualizado: ahora_() });
  g.items = parseJ_(g.items, []); g.anticipoPagado = pagadoP;
  g.cambios = lineas;
  return g;
}

/* ===================== CAJA ===================== */

// La caja abierta empieza donde terminó el último cierre (o hoy a las 00:00)
function ventanaCaja_(t) {
  // Con una caja por tienda, cuenta el último cierre de ESA tienda (o uno general hecho antes de separar las cajas)
  const cierres = desc_(rows_('Cierres'), 'hasta').filter(c => !t || !c.sucursal || c.sucursal === t), u = cierres[0];
  const desde = u ? u.hasta : hoy_() + 'T00:00';
  const desdeMs = u ? (Number(u.marca) || msDeLocal_(u.hasta) + (String(u.hasta).length > 16 ? 999 : 59999)) : msDeLocal_(hoy_() + 'T00:00') - 1;
  return { desde: desde, desdeMs: desdeMs, hastaMs: Infinity, cierres: cierres };
}

// Efectivo de la ventana: cada movimiento cuenta en el momento exacto en que se registró (va en su id).
// Si se anula algo que ya entró en un cierre anterior, la devolución se refleja en la caja abierta.
function cajaCalc_(w, tienda) {
  const en = t => t > w.desdeMs && t <= w.hastaMs;
  const k = { ventas: 0, cobros: 0, gastos: 0, pagos: 0, compras: 0, tarjeta: 0, transferencia: 0, credito: 0, nVentas: 0, proyectos: 0, anulaciones: 0 };
  // Solo se leen los movimientos desde el último cierre (y, por si una anulación toca algo anterior, hasta 90 días atrás)
  const vent = Math.min(w.desdeMs, ventanaMs_()), todas = name => rowsDesde_(name, vent);
  // Con tienda: solo los movimientos de esa tienda (su caja)
  const act = tienda ? tiendasAct_() : null, tv = tienda ? tiendasVentas_(todas('Ventas'), todas('VentaDetalle'), act) : null;
  const rows_ = name => !tienda ? todas(name) : todas(name).filter(x => (name === 'Ventas' ? tv[x.id] : tiendaDoc_(x, act)) === tienda);
  // signo: +1 entra efectivo, -1 sale. Devuelve true si el movimiento se cuenta normalmente.
  const mira = (x, anulado, efectivo, aplicar) => {
    const t = idMs_(x.id), ta = Number(x.anulacion) || 0;
    if (en(t)) { if (!anulado || ta > w.hastaMs) aplicar(1); return; }
    if (t <= w.desdeMs && anulado && en(ta) && efectivo) { aplicar(-1); k.anulaciones += 1; }
  };
  rows_('Ventas').forEach(v => mira(v, v.anulada, v.metodo === 'Efectivo' || (v.metodo === 'Crédito' && v.recibido > 0), s => {
    if (s > 0) k.nVentas++;
    const ant = Number(v.anticipo) || 0; // el anticipo ya entró a caja como abono cuando se recibió
    if (v.metodo === 'Efectivo') k.ventas += s * (v.total - ant);
    else if (v.metodo === 'Crédito') { k.ventas += s * v.recibido; if (s > 0) k.credito += v.total - ant - v.recibido; }
    else if (v.metodo === 'Tarjeta') k.tarjeta += v.total - ant;
    else if (v.metodo === 'Transferencia') k.transferencia += v.total - ant;
  }));
  rows_('Abonos').forEach(a => mira(a, a.anulado, a.metodo === 'Efectivo', s => { if (a.metodo === 'Efectivo') k.cobros += s * a.monto; else if (a.metodo === 'Tarjeta') k.tarjeta += a.monto; else k.transferencia += a.monto; }));
  rows_('Gastos').forEach(g => { if (g.metodo === 'Efectivo') mira(g, g.anulado, true, s => { k.gastos += s * g.monto; }); });
  rows_('Pagos').forEach(p => { if (p.metodo === 'Efectivo') mira(p, p.anulado, true, s => { k.pagos += s * p.monto; }); });
  rows_('Compras').forEach(c => { if (c.metodo === 'Efectivo') mira(c, c.anulada, true, s => { k.compras += s * c.total; }); });
  // Gastos de proyectos pagados con el efectivo de la caja (cuentan como gasto en efectivo)
  rows_('ProyectoGastos').forEach(g => { if (g.caja) mira(g, g.anulado, true, s => { k.gastos += s * g.monto; k.proyectos += s * g.monto; }); }); // su tienda: la anotada o la principal
  // Sucursales: el abono en efectivo de una sucursal sale de su caja al registrarse (si se rechaza, regresa) y entra a la de la principal al confirmarse
  if (SUC_REQ) todas('AbonosSuc').forEach(a => {
    if (a.metodo !== 'Efectivo') return;
    if (!tienda || a.sucursal === tienda) mira(a, a.estado === 'rechazado', true, s => { k.pagos += s * a.monto; });
    if ((!tienda || tienda === 'P') && a.estado === 'confirmado' && en(Number(a.confMs) || 0)) k.cobros += a.monto;
  });
  Object.keys(k).forEach(x => { k[x] = r2_(k[x]); });
  return k;
}

// Una sola caja justo después de haber usado una caja por tienda: cada tienda cuenta desde SU último cierre, así lo que
// una tienda vendió antes del cierre de otra no se pierde ni se cuenta dos veces. Devuelve null si no hace falta.
function cajaMixta_(hastaMs) {
  const act = tiendasAct_(); if (act.length < 2) return null;
  const ci = rows_('Cierres'), gen = desc_(ci.filter(c => !c.sucursal), 'hasta')[0];
  if (!ci.some(c => c.sucursal && (!gen || c.hasta > gen.hasta))) return null;
  const k = {}; let desde = '';
  act.forEach(g => { const w = ventanaCaja_(g); if (hastaMs) w.hastaMs = hastaMs; const kk = cajaCalc_(w, g); Object.keys(kk).forEach(x => { k[x] = r2_((k[x] || 0) + kk[x]); }); if (!desde || w.desde < desde) desde = w.desde; });
  return { k: k, desde: desde };
}
// Tienda cuya caja se ve o se cierra: con una caja por tienda siempre hay una (la principal si se eligió «todas»)
function tiendaCaja_(u, d) {
  if (!cajaPorTienda_()) return '';
  const act = tiendasAct_(), t = tiendaReq_(u, d), c = String((d && d.caja) || '');
  return t || (act.indexOf(c) >= 0 ? c : act[0]);
}
/* ---- Apertura de caja (función en prueba «apertura», Panel › Funciones en prueba) ----
 * Al empezar el turno se abre la caja con el efectivo contado. Se guarda en Config.sysAperturaCaja = { '<tienda o _>': { f, u, n, h, m, nota } }
 * (m: marca en ms). Vale mientras sea posterior al último cierre de esa caja; ese monto es el fondo inicial de la caja y del cierre.
 * No frena las ventas (decisión de Vic, 7 dic 2026): sin abrir solo sale el aviso en Caja y en Inicio. */
const aperturaOn_ = () => !!(MULTI_NEGOCIO && NEG && betaDe_(NEG.lic).indexOf('apertura') >= 0);
function aperturaDe_(t, w) {
  if (!aperturaOn_()) return null;
  const a = (parseJ_(config_().sysAperturaCaja, {}) || {})[t || '_'];
  return a && Number(a.m) > (w || ventanaCaja_(t)).desdeMs ? a : null;
}
// Fondo inicial de una caja: el de la apertura si la caja está abierta; si no, el fijo de Ajustes
function fondoDe_(t, w) { const a = aperturaDe_(t, w); return a ? Number(a.f) || 0 : (Number(config_().fondoCaja) || 0); }
function abrirCaja_(u, d) {
  req_(u, ['admin','cajero']); noVer_();
  if (!aperturaOn_()) throw new Error('Esta función todavía no está disponible para tu negocio');
  const t = tiendaCaja_(u, d), w = ventanaCaja_(t);
  if (aperturaDe_(t, w)) throw new Error('Esta caja ya está abierta. Para empezar otro turno haz primero el cierre.');
  if (!esNum_(d.fondo) || !(Number(d.fondo) >= 0)) throw new Error('Escribe con cuánto efectivo abres la caja');
  const marca = Number(marca_()), todas = parseJ_(config_().sysAperturaCaja, {}) || {};
  todas[t || '_'] = { f: r2_(d.fondo), u: u.id, n: txt_(u.nombre, 60), h: ahora_(), m: marca, nota: txt_(d.nota, 120) };
  guardarConfig_({ sysAperturaCaja: JSON.stringify(todas) });
  return caja_(u, Object.assign({}, d, { caja: t }));
}
function caja_(u, d) {
  req_(u, ['admin','cajero']);
  const t = tiendaCaja_(u, d), w = ventanaCaja_(t), cierres = w.cierres, mx = t ? null : cajaMixta_();
  const desde = mx ? mx.desde : w.desde, k = mx ? mx.k : cajaCalc_(w, t);
  const us = porId_(rows_('Usuarios'));
  const ap = aperturaDe_(t, w);
  const r = { desde: desde, ahora: ahora_(), fondo: ap ? Number(ap.f) || 0 : (Number(config_().fondoCaja) || 0), k: k, ventasHoy: ventasDelDia_(hoy_(), t || tiendaReq_(u, d)), tienda: t,
    cierres: cierres.slice(0, 30).map(c => { c.usuario = us[c.usuarioId] ? us[c.usuarioId].nombre : ''; return c; }) };
  // El administrador en «todas las tiendas» ve cuánto debe haber en cada caja
  if (t && !tiendaReq_(u, d)) r.cajas = tiendasAct_().map(g => { const wg = ventanaCaja_(g), kk = cajaCalc_(wg, g); return { id: g, esperado: r2_(fondoDe_(g, wg) + kk.ventas + kk.cobros - kk.gastos - kk.pagos - kk.compras), desde: wg.desde }; });
  if (aperturaOn_()) { r.aperturaOn = true; r.fondoCfg = Number(config_().fondoCaja) || 0; r.apertura = ap ? { f: Number(ap.f) || 0, n: ap.n, h: ap.h, nota: ap.nota || '' } : null; }
  return r;
}

// Ventas de un día con cliente, artículos y si vinieron de un pedido en línea (para Caja)
function ventasDelDia_(dia, tienda) {
  const cm = porId_(rows_('Clientes')), us = porId_(rows_('Usuarios')), pm = porId_(rows_('Pedidos'));
  const vent = msDeLocal_(dia + 'T00:00') - 60000;
  let v = rowsDesde_('Ventas', vent).filter(x => String(x.fecha).slice(0, 10) === dia && !x.corregida);
  if (tienda) { const tv = tiendasVentas_(v, rowsDesde_('VentaDetalle', vent), tiendasAct_()); v = v.filter(x => tv[x.id] === tienda); }
  const ids = {};
  v.forEach(x => { x.detalle = []; ids[x.id] = x; });
  rowsDesde_('VentaDetalle', vent).forEach(x => { if (ids[x.ventaId]) ids[x.ventaId].detalle.push({ descripcion: x.descripcion, cantidad: x.cantidad, total: x.total, productoId: x.productoId }); });
  return desc_(v, 'fecha').map(x => ({ id: x.id, numero: x.numero, factura: x.factura, fecha: x.fecha, total: x.total, metodo: x.metodo, saldo: x.saldo, anulada: x.anulada,
    cliente: x.clienteId && cm[x.clienteId] ? cm[x.clienteId].nombre : x.clienteNombre || 'Consumidor final', usuario: us[x.usuarioId] ? us[x.usuarioId].nombre : '',
    pedido: x.pedidoId && pm[x.pedidoId] ? pm[x.pedidoId].numero : (x.pedidoId ? 'en línea' : ''), detalle: x.detalle }));
}

function cerrarCaja_(u, d) {
  req_(u, ['admin','cajero']);
  const marca = Number(marca_());
  const t = tiendaCaja_(u, d), w = ventanaCaja_(t);
  if (marca - w.desdeMs < 3000) throw new Error('Espera unos segundos antes de hacer otro cierre');
  w.hastaMs = marca;
  const mx = t ? null : cajaMixta_(marca), k = mx ? mx.k : cajaCalc_(w, t);
  if (mx) w.desde = mx.desde;
  if (!esNum_(d.contado) || !(Number(d.contado) >= 0)) throw new Error('Escribe cuánto efectivo contaste');
  if (d.fondo !== undefined && d.fondo !== '' && (!esNum_(d.fondo) || Number(d.fondo) < 0)) throw new Error('El fondo de caja no es válido');
  const fondo = d.fondo === undefined || d.fondo === '' ? fondoDe_(t, w) : r2_(d.fondo);
  const contado = r2_(d.contado);
  const esperado = r2_(fondo + k.ventas + k.cobros - k.gastos - k.pagos - k.compras);
  // Tarjetas, transferencias y otros: lo que dice el sistema (s) y lo que el cajero dice que recibió (r; null = no lo revisó)
  const med = {};
  ['tarjeta', 'transferencia'].forEach(m => {
    const v = d[m], vacio = v === undefined || v === null || String(v).trim() === '';
    if (!vacio && (!esNum_(v) || Number(v) < 0)) throw new Error('El monto recibido en ' + (m === 'tarjeta' ? 'tarjeta' : 'transferencias') + ' no es válido');
    if (!vacio || k[m]) med[m] = { s: k[m], r: vacio ? null : r2_(v) };
  });
  const otros = (Array.isArray(d.otros) ? d.otros : []).slice(0, 10).map(o => ({ d: txt_(o && o.d, 60) || 'Otro', m: r2_(o && o.m) })).filter(o => o.m > 0);
  if (otros.length) med.otros = otros;
  const hasta = ahora_() + ':59';
  const c = upsert_('Cierres', { desde: w.desde, hasta: hasta < w.desde ? w.desde : hasta, usuarioId: u.id, fondo: fondo, ventas: k.ventas, cobros: k.cobros,
    gastos: r2_(k.gastos + k.compras), pagos: k.pagos, esperado: esperado, contado: contado, diferencia: r2_(contado - esperado), nota: txt_(d.nota, 200), marca: String(marca), sucursal: t,
    medios: Object.keys(med).length ? JSON.stringify(med) : '' });
  return { cierre: c, caja: caja_(u, Object.assign({}, d, { caja: t })) };
}

/* ===================== INICIO ===================== */

function inicio_(u, d) {
  const h = hoy_(), mes = h.slice(0, 7), out = { rol: u.rol }, vent = ventanaMs_();
  // Modo tienda: todo lo de Inicio es de la tienda elegida (ventas, caja, pedidos, por cobrar, existencias, compras)
  const t = tiendaReq_(u, d), act = t ? tiendasAct_() : null;
  const tv = t ? tiendasVentas_(rowsDesde_('Ventas', vent), rowsDesde_('VentaDetalle', vent), act) : null;
  const deT = (x, hoja) => !t || (hoja === 'Ventas' ? tv[x.id] : tiendaDoc_(x, act)) === t;
  if (t) out.tienda = t;
  if (u.rol !== 'bodega' && susActivas_()) { try { out.sus = susResumen_(); } catch (e) {} }
  try {
    if (modOn_('caducidad')) out.caducan = caducan_();
    if (modOn_('recompra') && u.rol !== 'bodega') { const rc = recompra_(u, {}); out.recompra = { n: rc.lista.length, pendientes: rc.lista.filter(x => !x.avisado).length }; }
    if (modOn_('ordenes')) out.ordenes = ordenResumen_();
    if (modOn_('agenda')) out.agenda = agendaResumen_('cita');
    if (modOn_('encargos')) out.encargos = agendaResumen_('encargo');
    if (modOn_('mascotas') && u.rol !== 'bodega') out.vet = vetResumen_();
    if (modOn_('cotizaciones') && u.rol !== 'bodega') out.cot = cotResumen_();
    if (modOn_('mesas') && (u.rol === 'admin' || u.rol === 'cajero')) out.mesas = mesasResumen_();
    if (girosActivos_().indexOf('compras') >= 0 && (u.rol === 'admin' || u.rol === 'cajero')) out.apartados = apartadosResumen_();
  } catch (e) {}
  if (u.rol === 'admin' && !t) {
    try {
      const lp = licencia_();
      if (lp.estado === 'prueba') {
        out.pasos = pasos_();
        if (MULTI_NEGOCIO && NEG && NEG.lic) pasosGuardar_(NEG.lic, out.pasos);
        if (lp.diasRestantes <= 2) out.prueba = resumenPrueba_(); // lo que ya registró, para el aviso de fin de prueba
      }
    } catch (e) {}
  }
  if (u.rol === 'admin' || u.rol === 'cajero') {
    const ventas = ventasNetas_(rowsDesde_('Ventas', vent).filter(v => !v.anulada && deT(v, 'Ventas')));
    const vh = ventas.filter(v => v.fecha.slice(0, 10) === h && (u.rol === 'admin' || v.usuarioId === u.id));
    out.hoy = { ventas: r2_(vh.reduce((a, v) => a + v.total, 0)), n: vh.length };
    // Ventas de hoy separadas: al contado (efectivo, tarjeta, transferencia) y al crédito (con lo que dieron de abono inicial)
    const vcr = vh.filter(v => v.metodo === 'Crédito'), vco = vh.filter(v => v.metodo !== 'Crédito');
    out.hoy.contado = { total: r2_(vco.reduce((a, v) => a + v.total, 0)), n: vco.length };
    out.hoy.credito = { total: r2_(vcr.reduce((a, v) => a + v.total, 0)), n: vcr.length, abono: r2_(vcr.reduce((a, v) => a + (Number(v.recibido) || 0), 0)) };
    if (u.rol === 'admin') out.hoy.ganancia = r2_(vh.reduce((a, v) => a + v.total - v.isv - v.costo, 0));
    const spark = [];
    for (let i = 6; i >= 0; i--) { const f = diasAtras_(i); spark.push(r2_(ventas.filter(v => v.fecha.slice(0, 10) === f && (u.rol === 'admin' || v.usuarioId === u.id)).reduce((a, v) => a + v.total, 0))); }
    out.spark = spark;
    const cm = porId_(rows_('Clientes'));
    out.ultimas = desc_(rowsDesde_('Ventas', vent).filter(v => !v.corregida && deT(v, 'Ventas') && (u.rol === 'admin' || v.usuarioId === u.id)), 'fecha').slice(0, 5)
      .map(v => ({ id: v.id, numero: v.numero, fecha: v.fecha, total: v.total, metodo: v.metodo, anulada: v.anulada, cliente: v.clienteId && cm[v.clienteId] ? cm[v.clienteId].nombre : v.clienteNombre || 'Consumidor final' }));
    const pmI = t ? porId_(rows_('Productos')) : null, pedT = p => !t || (SUC_REQ ? t === 'P' : girosPedido_(p, pmI, act).indexOf(t) >= 0); // con sucursales, los pedidos en línea son de la principal
    const ped = rows_('Pedidos').filter(p => p.estado === 'nuevo' && pedT(p));
    out.pedidos = { nuevos: ped.length, total: r2_(ped.reduce((a, p) => a + p.total, 0)), activos: rows_('Pedidos').filter(p => ['confirmado','listo'].indexOf(p.estado) >= 0 && pedT(p)).length };
    if (!t) {
      const sc = saldosClientes_();
      out.porCobrar = { total: r2_(Object.keys(sc).reduce((a, k) => a + sc[k], 0)), clientes: Object.keys(sc).length };
    } else { // lo que deben las ventas al crédito de esta tienda
      const vsT = rows_('Ventas').filter(v => !v.anulada && v.saldo > 0.004 && v.clienteId), tvT = tiendasVentas_(vsT, null, act), cs = {};
      vsT.forEach(v => { if (tvT[v.id] === t) cs[v.clienteId] = (cs[v.clienteId] || 0) + v.saldo; });
      out.porCobrar = { total: r2_(Object.keys(cs).reduce((a, k) => a + cs[k], 0)), clientes: Object.keys(cs).length };
    }
    // Con una caja por tienda: la de la tienda elegida, o la suma de todas las cajas en «todas las tiendas»
    const cajasI = cajaPorTienda_() ? (t ? [t] : tiendasAct_()) : [''];
    out.caja = r2_(cajasI.reduce((tot, tc) => { const k = tc ? cajaCalc_(ventanaCaja_(tc), tc) : ((cajaMixta_() || {}).k || cajaCalc_(ventanaCaja_(''), '')); return tot + fondoDe_(tc) + k.ventas + k.cobros - k.gastos - k.pagos - k.compras; }, 0));
    // Apertura de caja (en prueba): aviso en Inicio si la caja todavía no se abrió
    if (aperturaOn_() && u.rol !== 'bodega') out.cajaSinAbrir = cajasI.filter(tc => !aperturaDe_(tc)).length;
  }
  if (u.rol === 'admin') {
    const ventasMes = ventasNetas_(rowsDesde_('Ventas', vent).filter(v => !v.anulada && v.fecha.slice(0, 7) === mes && deT(v, 'Ventas')));
    const gastosMes = rowsDesde_('Gastos', vent).filter(g => !g.anulado && g.fechaGasto.slice(0, 7) === mes && deT(g));
    const vs = ventasMes.reduce((a, v) => a + v.total, 0), gb = ventasMes.reduce((a, v) => a + v.total - v.isv - v.costo, 0), gs = gastosMes.reduce((a, g) => a + g.monto, 0);
    out.mes = { ventas: r2_(vs), ganancia: r2_(gb - gs), gastos: r2_(gs), n: ventasMes.length };
    const sp = encargado_(u) && !SUC_REQ ? {} : saldosProveedores_();
    out.porPagar = { total: r2_(Object.keys(sp).reduce((a, k) => a + sp[k], 0)), proveedores: Object.keys(sp).length };
    if (SUC_REQ && /^S/.test(t)) { const dp = cuentaSuc_(t).saldo; if (dp > 0.004) { out.porPagar.total = r2_(out.porPagar.total + dp); out.porPagar.proveedores++; out.porPagar.principal = dp; } } // la sucursal también le debe a la principal
    if (!t) out.aviso = resumenMeses_().find(m => !m.enCurso && m.pendiente > 0.009) || null;
  }
  if (u.rol === 'admin' || u.rol === 'bodega') {
    const prods = rows_('Productos').filter(p => p.activo && p.tipo === 'producto' && (!t || SUC_REQ || giroDeProd_(p, act) === t)); // con sucursales, la existencia ya es la del local
    const bajos = prods.filter(p => p.stock <= p.stockMin);
    out.stock = { bajos: bajos.length, agotados: prods.filter(p => p.stock <= 0).length, lista: bajos.sort((a, b) => a.stock - b.stock).slice(0, 6).map(p => ({ id: p.id, nombre: p.nombre, stock: p.stock, stockMin: p.stockMin, icono: p.icono, foto: p.foto })),
      valor: r2_(prods.reduce((a, p) => a + Math.max(0, p.stock) * p.costo, 0)), productos: prods.length };
    const cm = rowsDesde_('Compras', vent).filter(c => !c.anulada && c.fecha.slice(0, 7) === mes && deT(c));
    out.comprasMes = { total: r2_(cm.reduce((a, c) => a + c.total, 0)), n: cm.length };
    const pj = rows_('Proyectos').filter(p => p.estado === 'curso');
    if (pj.length) {
      const dt = datosProyectos_(), cfg = config_();
      out.proyectosN = pj.length;
      out.proyectos = desc_(pj, 'actualizado').slice(0, 3).map(p => { const c = calcProyecto_(p, dt.G[p.id] || [], dt.P[p.id] || [], cfg); return { id: p.id, nombre: p.nombre, semaforo: c.semaforo, pct: c.pct, costo: c.costo, unidades: c.unidades }; });
    }
  }
  if (SUC_REQ && u.rol !== 'bodega') { try { out.suc = sucInicio_(u); } catch (e) {} } // sucursales: cuenta entre locales y envíos
  if (u.rol === 'bodega') {
    const pm = porId_(rows_('Productos'));
    out.movimientos = desc_(rowsDesde_('Inventario', vent), 'fecha').slice(0, 8)
      .map(m => ({ fecha: m.fecha, tipo: m.tipo, cantidad: m.cantidad, nombre: pm[m.productoId] ? pm[m.productoId].nombre : '—', nota: m.nota }));
  }
  return out;
}

/* ===================== PRIMEROS PASOS (1.9.82) =====================
 * La lista de Inicio de los negocios en prueba se marca sola con lo que el negocio ya hizo.
 * Compartir la tienda y abrir «¿Cómo me fue hoy?» no dejan rastro en las hojas: la app los anota con pasoMarca. */
function enPrueba_() { return licencia_().estado === 'prueba'; }
function pasos_() {
  const cfg = config_(), pedT = rows_('Pedidos').some(p => !String(p.origen || '').trim()); // los anotados en el negocio (WhatsApp, en persona) llevan origen
  return {
    negocio: !!String(cfg.logo || '').trim(),
    producto: rows_('Productos').some(p => p.activo && !/^EJ\d/.test(String(p.codigo || ''))), // los de ejemplo llevan código EJ001…
    ver: cfg.sysPasoVer === 'si' || pedT, // abrió su tienda para verla como sus clientes
    venta: rows_('Ventas').some(v => !v.anulada),
    cliente: rows_('Clientes').some(c => c.activo),
    compartir: cfg.sysPasoCompartir === 'si' || pedT,
    pedido: pedT,
    caja: rows_('Cierres').length > 0,
    cuenta: cfg.sysPasoCuenta === 'si'
  };
}
// Los pasos se guardan en Licencias para el Panel (lista de clientes y embudo de cada publicidad): claves hechas separadas por coma
const PASOS_K = ['negocio', 'producto', 'ver', 'venta', 'cliente', 'compartir', 'pedido', 'caja', 'cuenta'];
function pasosGuardar_(l, p) {
  if (!l || !l.id || !p) return;
  const v = PASOS_K.filter(k => p[k]).join(',') || 'ninguno';
  if (String(l.pasos || '') !== v) { mSet_('Licencias', l, { pasos: v }); l.pasos = v; }
}
function pasosDe_(l) {
  const s = String(l && l.pasos || '').trim(); if (!s) return null;
  const o = {}; PASOS_K.forEach(k => { o[k] = false; }); s.split(',').forEach(k => { if (own_(o, k)) o[k] = true; });
  return o;
}
// Lo que el negocio ya registró en la prueba (conteos, sin datos): ventas, productos propios y clientes
function resumenPrueba_() {
  return { ventas: rows_('Ventas').filter(v => !v.anulada).length, productos: rows_('Productos').filter(p => p.activo && !/^EJ\d/.test(String(p.codigo || ''))).length, clientes: rows_('Clientes').filter(c => c.activo).length };
}
// Aviso al celular a las 7 a. m. cuando faltan 2 días y 1 día para que termine la prueba (lo llama el resumen del día)
function recordatorioPrueba_(l) {
  const lic = licNegocio_(l);
  if (lic.estado !== 'prueba' || esColab_(l) || lic.diasRestantes > 2 || lic.diasRestantes < 1) return null;
  const r = resumenPrueba_(), pl = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios), hay = [];
  if (r.ventas) hay.push(pl(r.ventas, 'venta', 'ventas'));
  if (r.productos) hay.push(pl(r.productos, 'producto', 'productos'));
  if (r.clientes) hay.push(pl(r.clientes, 'cliente', 'clientes'));
  const ya = hay.length ? 'Ya llevas ' + (hay.length > 1 ? hay.slice(0, -1).join(', ') + ' y ' + hay[hay.length - 1] : hay[0]) + '. ' : '';
  return lic.diasRestantes <= 1
    ? { titulo: '⏰ Mañana termina tu prueba', cuerpo: ya + 'Activa tu licencia hoy y sigues con todo lo que registraste.' }
    : { titulo: '⏳ Tu prueba termina en 2 días', cuerpo: ya + 'Activa tu licencia y no pierdes nada de lo que registraste.' };
}
function pasoMarca_(u, d) {
  req_(u, ['admin']);
  const k = { compartir: 'sysPasoCompartir', cuenta: 'sysPasoCuenta', ver: 'sysPasoVer' }[String(d && d.k || '')];
  if (!k) throw new Error('Paso no válido');
  if (config_()[k] !== 'si') guardarConfig_({ [k]: 'si' });
  return true;
}

/* ===================== REPORTES ===================== */

function reporte_(u, d) {
  req_(u, ['admin']);
  const r = rango_({ desde: d.desde || hoy_(), hasta: d.hasta || hoy_() });
  const enLoc = x => !SUC_REQ || !LOC || (x.sucursal || 'P') === LOC; // con sucursales: solo lo del local elegido (en «Todos», todo)
  const ventas = ventasNetas_(rows_('Ventas').filter(v => !v.anulada && v.fecha >= r.desde && v.fecha <= r.hasta && enLoc(v)));
  const ids = new Set(ventas.map(v => v.id));
  const det = rows_('VentaDetalle').filter(x => ids.has(x.ventaId));
  // Factor de cada venta: lo que de verdad entró sin ISV, repartido entre sus líneas
  const lineas = {}; det.forEach(x => { lineas[x.ventaId] = (lineas[x.ventaId] || 0) + x.total; });
  const fac = {}; ventas.forEach(v => { fac[v.id] = lineas[v.id] > 0 ? (v.total - v.isv) / lineas[v.id] : 1; });
  const pm = porId_(rows_('Productos')), us = porId_(rows_('Usuarios'));
  // Secciones (giros): con un giro filtra todo el reporte a esa sección; con varios, arma además el comparativo
  const activos = girosActivos_(), giro = giroValido_(d.giro);
  const sec = seccionesDe_(ventas, det, activos, pm);
  const w = v => giro ? (sec.peso[v.id][giro] || 0) : 1;
  // El ISV de cada venta se reparte entre secciones según la tasa de cada línea (un exento no carga ISV), no según lo vendido
  const cfgR = config_(), inclR = cfgR.preciosConISV !== 'no', porV = {}, isvW = {};
  det.forEach(x => { (porV[x.ventaId] = porV[x.ventaId] || []).push(x); });
  ventas.forEach(v => {
    const m = {}; let tot = 0;
    (porV[v.id] || []).forEach(x => { const t = tasaLinea_(pm[x.productoId] || null, cfgR), b = Math.max(0, Number(x.total) || 0), imp = t ? (inclR ? b - b / (1 + t) : b * t) : 0, g = sec.lin[x.id]; m[g] = (m[g] || 0) + imp; tot += imp; });
    const o = {}; if (tot > 0) Object.keys(m).forEach(g => { if (m[g] > 0) o[g] = m[g] / tot; });
    isvW[v.id] = tot > 0 ? o : sec.peso[v.id];
  });
  const wi = v => giro ? (isvW[v.id][giro] || 0) : 1;
  const vs = giro ? ventas.filter(v => w(v) > 0) : ventas;
  const ds = giro ? det.filter(x => sec.lin[x.id] === giro) : det;
  const k = { ventas: 0, n: vs.length, ticket: 0, isv: 0, descuentos: 0, costo: 0, bruta: 0, gastos: 0, neta: 0, margen: 0,
    credito: 0, cobros: 0, compras: 0, pagos: 0, anuladas: 0, clientesNuevos: 0, articulos: 0 };
  const porDia = {}, gastosDia = {}, porMetodo = {}, porCat = {}, top = {}, porUsuario = {}, porHora = {}, porMesero = {};
  vs.forEach(v => {
    const p = w(v);
    k.ventas += v.total * p; k.isv += v.isv * wi(v); k.descuentos += v.descuento * p;
    if (!giro) k.costo += v.costo;
    if (v.metodo === 'Crédito') k.credito += (v.total - (Number(v.anticipo) || 0) - v.recibido) * p; // el anticipo ya estaba pagado
    const dia = v.fecha.slice(0, 10);
    porDia[dia] = (porDia[dia] || 0) + v.total * p;
    porMetodo[v.metodo] = (porMetodo[v.metodo] || 0) + v.total * p;
    const hr = v.fecha.slice(11, 13);
    porHora[hr] = (porHora[hr] || 0) + 1;
    const x = porUsuario[v.usuarioId] || (porUsuario[v.usuarioId] = { nombre: us[v.usuarioId] ? us[v.usuarioId].nombre : '—', ventas: 0, n: 0 });
    x.ventas += v.total * p; x.n++;
    if (v.mesero) { const y = porMesero[v.mesero] || (porMesero[v.mesero] = { nombre: us[v.mesero] ? us[v.mesero].nombre : '—', ventas: 0, n: 0 }); y.ventas += v.total * p; y.n++; }
  });
  ds.forEach(i => {
    k.articulos += i.cantidad;
    if (giro) k.costo += i.cantidad * i.costo;
    const p = pm[i.productoId];
    const cat = p ? p.categoria : 'Otros';
    const neto = i.total * (fac[i.ventaId] !== undefined ? fac[i.ventaId] : 1);
    porCat[cat] = (porCat[cat] || 0) + neto;
    const key = i.productoId || ('*' + i.descripcion);
    const t = top[key] || (top[key] = { nombre: i.descripcion, cantidad: 0, total: 0, ganancia: 0 });
    t.cantidad += i.cantidad; t.total += i.total; t.ganancia += neto - i.cantidad * i.costo;
  });
  // Comparativo por sección: ventas, costo, gastos propios y su parte de los gastos generales
  const gastos = rows_('Gastos').filter(g => !g.anulado && g.fechaGasto >= r.desde.slice(0, 10) && g.fechaGasto <= r.hasta.slice(0, 10) && enLoc(g));
  const secs = {};
  const sx = g => secs[g] || (secs[g] = { id: g, nombre: GIROS[g] ? GIROS[g].n : g, activa: activos.indexOf(g) >= 0, ventas: 0, isv: 0, costo: 0, n: 0, articulos: 0, propios: 0, top: {} });
  activos.forEach(sx);
  ventas.forEach(v => { const pw = sec.peso[v.id], iw = isvW[v.id]; Object.keys(pw).forEach(g => { const s = sx(g); s.ventas += v.total * pw[g]; s.n++; }); Object.keys(iw).forEach(g => { sx(g).isv += v.isv * iw[g]; }); });
  det.forEach(i => {
    const s = sx(sec.lin[i.id]), key = i.productoId || ('*' + i.descripcion);
    s.costo += i.cantidad * i.costo; s.articulos += i.cantidad;
    (s.top[key] = s.top[key] || { nombre: i.descripcion, total: 0 }).total += i.total;
  });
  let general = 0;
  gastos.forEach(g => { const gg = giroValido_(g.giro); if (gg) sx(gg).propios += g.monto; else general += g.monto; });
  const lista = Object.keys(secs), netas = {};
  lista.forEach(g => { netas[g] = secs[g].ventas - secs[g].isv; });
  const parte = repartoGeneral_(netas, lista), totV = lista.reduce((a, g) => a + secs[g].ventas, 0);
  const gastosCat = {};
  gastos.forEach(g => {
    const gg = giroValido_(g.giro), m = !giro ? g.monto : gg === giro ? g.monto : !gg ? g.monto * (parte[giro] || 0) : 0;
    if (!m) return;
    k.gastos += m;
    gastosDia[g.fechaGasto] = (gastosDia[g.fechaGasto] || 0) + m;
    const c = giro && !gg ? 'Parte de gastos generales' : g.categoria;
    gastosCat[c] = (gastosCat[c] || 0) + m;
  });
  // Cobros, compras y pagos: con una sección elegida, solo los registrados en esa tienda
  const deG = x => (!giro || tiendaDoc_(x, activos) === giro) && enLoc(x), enR = f => f >= r.desde && f <= r.hasta;
  rows_('Abonos').forEach(a => { if (!a.anulado && enR(a.fecha) && deG(a)) k.cobros += a.monto; });
  rows_('Compras').forEach(c => { if (!c.anulada && !c.proyectoId && !esSaldoIniC_(c) && enR(c.fecha) && deG(c)) k.compras += c.total; }); // las compras de un evento van a su evento
  rows_('Pagos').forEach(p => { if (!p.anulado && enR(p.fecha) && deG(p)) k.pagos += p.monto; });
  const anul = rows_('Ventas').filter(v => v.anulada && !v.corregida && enR(v.fecha) && enLoc(v)); // las editadas no cuentan como anuladas
  k.anuladas = giro ? (() => { const tv = tiendasVentas_(anul, null, activos); return anul.filter(v => tv[v.id] === giro).length; })() : anul.length;
  if (!giro) k.clientesNuevos = rows_('Clientes').filter(c => enR(c.creado)).length;
  k.ticket = vs.length ? k.ventas / vs.length : 0;
  k.bruta = k.ventas - k.isv - k.costo;
  k.neta = k.bruta - k.gastos;
  k.margen = (k.ventas - k.isv) > 0 ? k.neta / (k.ventas - k.isv) * 100 : 0;
  if (giro) { const s = secs[giro] || sx(giro); k.propios = s.propios; k.general = general * (parte[giro] || 0); k.parteGeneral = (parte[giro] || 0) * 100; k.pct = totV > 0 ? s.ventas / totV * 100 : 0; }
  Object.keys(k).forEach(x => { k[x] = r2_(k[x]); });
  const listaO = o => Object.keys(o).map(c => ({ nombre: c, total: r2_(o[c]) })).sort((a, b) => b.total - a.total);
  const res = {
    kpi: k, porDia: porDia, gastosDia: gastosDia, porMetodo: listaO(porMetodo), porCategoria: listaO(porCat), gastosCategoria: listaO(gastosCat),
    top: Object.keys(top).map(x => { const t = top[x]; t.total = r2_(t.total); t.ganancia = r2_(t.ganancia); t.cantidad = r3_(t.cantidad); return t; }).sort((a, b) => b.total - a.total).slice(0, 15),
    usuarios: Object.keys(porUsuario).map(x => { const o = porUsuario[x]; o.ventas = r2_(o.ventas); return o; }).sort((a, b) => b.ventas - a.ventas),
    meseros: Object.keys(porMesero).map(x => { const o = porMesero[x]; o.ventas = r2_(o.ventas); return o; }).sort((a, b) => b.ventas - a.ventas),
    porHora: porHora, giro: giro
  };
  // Restaurante: de lo comprado, cuánto salió en los platos y cuánto queda en piezas para mañana
  const ins = insumos_(vs, pm);
  if (ins) { ins.compras = k.compras; res.insumos = ins; }
  if ((activos.length > 1 && lista.length > 1) || giro) { // con un solo giro activo no hay secciones (aunque haya ventas de un giro de antes)
    res.gastosGenerales = r2_(general);
    res.secciones = lista.filter(g => secs[g].activa || secs[g].n || secs[g].propios).map(g => {
      const s = secs[g], gen = general * parte[g], bruta = s.ventas - s.isv - s.costo, neta = bruta - s.propios - gen, t = Object.keys(s.top).map(x => s.top[x]).sort((a, b) => b.total - a.total)[0];
      return { id: g, nombre: s.nombre, activa: s.activa, ventas: r2_(s.ventas), isv: r2_(s.isv), costo: r2_(s.costo), bruta: r2_(bruta), propios: r2_(s.propios), general: r2_(gen),
        neta: r2_(neta), margen: r2_(s.ventas - s.isv > 0 ? neta / (s.ventas - s.isv) * 100 : 0), n: s.n, articulos: r3_(s.articulos), ticket: r2_(s.n ? s.ventas / s.n : 0),
        pct: r2_(totV > 0 ? s.ventas / totV * 100 : 0), parte: r2_(parte[g] * 100), top: t ? t.nombre : '' };
    });
  }
  // Encargado: solo su tienda, sin cuánto vende el resto del negocio
  if (tiendaAsignada_(u, activos)) { if (res.secciones) res.secciones = res.secciones.filter(x => x.id === giro).map(x => { delete x.pct; return x; }); if (res.kpi) delete res.kpi.pct; }
  return res;
}

// Resumen por mes: ventas, ISV, costo, gastos, ganancia y cuánto de ella ya tiene destino
function resumenMeses_(fresco) {
  const cs = CacheService.getScriptCache(), key = 'RM_' + (NEG ? NEG.id : '');
  if (!fresco && !EN_LOCK) { try { const c = cs.get(key); if (c) return JSON.parse(c); } catch (e) {} }
  const r = resumenMesesCalc_();
  try { const j = JSON.stringify(r); if (j.length < 95000) cs.put(key, j, 600); } catch (e) {}
  return r;
}
function resumenMesesCalc_() {
  const m = {};
  const mes = k => m[k] || (m[k] = { mes: k, ventas: 0, isv: 0, costo: 0, gastos: 0, n: 0, nGastos: 0, asignado: 0, cuentas: 0, pagos: 0 });
  ventasNetas_(rows_('Ventas')).forEach(v => { if (v.anulada || !v.fecha) return; const x = mes(v.fecha.slice(0, 7)); x.ventas += v.total; x.isv += v.isv; x.costo += v.costo; x.n++; });
  rows_('Gastos').forEach(g => { if (g.anulado || !g.fechaGasto) return; const x = mes(g.fechaGasto.slice(0, 7)); x.gastos += g.monto; x.nGastos++; });
  rows_('Distribuciones').forEach(d => { if (d.anulado) return; const x = mes(d.mes); x.asignado += d.monto; if (d.tipo === 'pago') x.pagos += d.monto; else x.cuentas += d.monto; });
  const actual = hoy_().slice(0, 7);
  return Object.keys(m).sort().reverse().map(k => {
    const x = m[k];
    ['ventas','isv','costo','gastos','asignado','cuentas','pagos'].forEach(f => { x[f] = r2_(x[f]); });
    x.utilidad = r2_(x.ventas - x.isv - x.costo - x.gastos);
    x.pendiente = r2_(Math.max(0, x.utilidad - x.asignado));
    x.enCurso = k >= actual;
    return x;
  });
}

function historial_(u) {
  req_(u, ['admin']);
  const dist = rows_('Distribuciones');
  const activos = dist.filter(d => !d.anulado);
  const uso = t => { const n = {}; activos.filter(d => d.tipo === t).forEach(d => { n[d.destino] = (n[d.destino] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a]); };
  const total = t => { const n = {}; activos.filter(d => d.tipo === t).forEach(d => { n[d.destino] = r2_((n[d.destino] || 0) + d.monto); }); return Object.keys(n).map(k => ({ destino: k, total: n[k] })).sort((a, b) => b.total - a.total); };
  return {
    meses: resumenMeses_(true),
    distribuciones: desc_(dist, 'creado'),
    cuentas: total('cuenta'), pagos: total('pago'),
    destinos: { cuenta: uso('cuenta'), pago: uso('pago') }
  };
}

function guardarDistribucion_(u, d) {
  req_(u, ['admin']);
  const r = Object.assign({}, d.registro || {});
  delete r.id;
  r.mes = String(r.mes || '');
  if (!/^\d{4}-\d{2}$/.test(r.mes)) throw new Error('Mes no válido');
  if (r.mes >= hoy_().slice(0, 7)) throw new Error('Solo se puede decidir la ganancia de meses ya cerrados');
  r.tipo = r.tipo === 'pago' ? 'pago' : 'cuenta';
  ['destino','detalle','nota'].forEach(k => { r[k] = txt_(r[k], 120); });
  if (!r.destino) throw new Error(r.tipo === 'pago' ? 'Indica qué se va a pagar' : 'Indica a qué cuenta va el dinero');
  r.monto = r2_(r.monto);
  if (!(r.monto > 0)) throw new Error('El monto debe ser mayor a cero');
  const m = resumenMeses_().find(x => x.mes === r.mes);
  if (!m || m.utilidad <= 0) throw new Error('Ese mes no dejó ganancia para asignar');
  if (r.monto > m.pendiente + 0.001) throw new Error('El monto supera la ganancia disponible de ese mes (' + m.pendiente.toFixed(2) + ')');
  const igual = rows_('Distribuciones').find(x => !x.anulado && x.tipo === r.tipo && x.destino.toLowerCase() === r.destino.toLowerCase());
  if (igual) r.destino = igual.destino;
  r.usuarioId = u.id; r.creado = ahora_(); r.anulado = false;
  upsert_('Distribuciones', r);
  return historial_(u);
}

function anularDistribucion_(u, d) {
  req_(u, ['admin']);
  const x = rows_('Distribuciones').find(z => z.id === d.id);
  if (!x) throw new Error('El registro no existe');
  if (x.anulado) throw new Error('Ya estaba anulado');
  upsert_('Distribuciones', { id: x.id, anulado: true, nota: (x.nota ? x.nota + ' · ' : '') + 'Anulado por ' + u.nombre + ' ' + ahora_().replace('T', ' ') });
  return historial_(u);
}

// Todos los movimientos de dinero del mes, día por día
function diario_(u, d) {
  req_(u, ['admin']);
  const mes = /^\d{4}-\d{2}$/.test(String(d.mes || '')) ? d.mes : hoy_().slice(0, 7);
  const us = porId_(rows_('Usuarios')), cm = porId_(rows_('Clientes')), pv = porId_(rows_('Proveedores'));
  const det = {};
  const lf = SUC_REQ && /^(P|S\d+)$/.test(String(d.local || d.tienda || '')) ? String(d.local || d.tienda) : '', enL = x => !lf || (x.sucursal || 'P') === lf; // con sucursales: el diario de un local
  const ventas = rows_('Ventas').filter(v => v.fecha.slice(0, 7) === mes && enL(v));
  ventas.forEach(v => { det[v.id] = []; });
  rows_('VentaDetalle').forEach(x => { if (det[x.ventaId]) det[x.ventaId].push(x.descripcion + (x.cantidad !== 1 ? ' ×' + x.cantidad : '')); });
  const mov = ventas.map(v => ({ id: v.id, fecha: v.fecha, tipo: 'venta', numero: v.numero, concepto: (det[v.id].join(', ') || 'Venta') + (v.corregida ? ' (antes de editarla)' : v.corrige ? ' (editada)' : ''), categoria: 'Venta',
    tercero: v.clienteId && cm[v.clienteId] ? cm[v.clienteId].nombre : v.clienteNombre || 'Consumidor final', metodo: v.metodo, usuario: us[v.usuarioId] ? us[v.usuarioId].nombre : '',
    monto: v.total, cobrado: v.metodo === 'Crédito' ? v.recibido : r2_(v.total - (Number(v.anticipo) || 0)), anulado: v.anulada })); // el anticipo ya entró antes como cobro
  // Ventas editadas: lo que se cobró AL EDITARLA (p. ej. estaba al crédito y se cambió a pagada días después) cuenta el día
  // en que entró el dinero, no el día de la venta. Antes ese cobro salía con la fecha vieja y no sumaba a lo recibido de hoy.
  const vTodas = rows_('Ventas'), vPorId = porId_(vTodas), cobV = x => x.metodo === 'Crédito' ? (Number(x.recibido) || 0) : r2_(x.total - (Number(x.anticipo) || 0));
  vTodas.filter(v => v.corrige && !v.anulada && !v.corregida && enL(v)).forEach(v => {
    const cadena = [v]; let x = v, tope = 0; while (x.corrige && vPorId[x.corrige] && tope++ < 30) { x = vPorId[x.corrige]; cadena.unshift(x); }
    const partes = [{ f: v.fecha, m: cobV(cadena[0]) }];
    for (let k = 1; k < cadena.length; k++) {
      let dif = r2_(cobV(cadena[k]) - cobV(cadena[k - 1])); const fe = String(parseJ_(cadena[k].edicion, {}).fecha || v.fecha);
      if (dif > 0.004) partes.push({ f: fe, m: dif });
      else for (let j = partes.length - 1; j >= 0 && dif < -0.004; j--) { const q = Math.min(partes[j].m, -dif); partes[j].m = r2_(partes[j].m - q); dif = r2_(dif + q); }
    }
    const fila = mov.find(m => m.id === v.id); if (fila) fila.cobrado = partes[0].m;
    partes.slice(1).forEach((q, k) => { if (q.m > 0.004 && q.f.slice(0, 7) === mes) mov.push({ id: v.id + '-ed' + k, fecha: q.f, tipo: 'cobro', numero: v.numero, concepto: 'Cobro al editar la venta ' + v.numero, categoria: 'Cobro', deVenta: true,
      tercero: v.clienteId && cm[v.clienteId] ? cm[v.clienteId].nombre : v.clienteNombre || 'Consumidor final', metodo: v.metodo === 'Crédito' ? 'Efectivo' : v.metodo, usuario: parseJ_(v.edicion, {}).por || '', monto: q.m, cobrado: q.m, anulado: false }); });
  });
  rows_('Abonos').filter(a => a.fecha.slice(0, 7) === mes && enL(a)).forEach(a => mov.push({ id: a.id, fecha: a.fecha, tipo: 'cobro', numero: '', concepto: parseJ_(a.aplicado, []).some(x => x.capital) ? 'Abono a capital' : parseJ_(a.aplicado, []).some(x => x.rec) ? 'Recibo a facturas' : 'Abono a cuenta', categoria: 'Cobro',
    tercero: cm[a.clienteId] ? cm[a.clienteId].nombre : 'Cliente', metodo: a.metodo, usuario: us[a.usuarioId] ? us[a.usuarioId].nombre : '', monto: a.monto, cobrado: a.monto, anulado: a.anulado }));
  rows_('Gastos').filter(g => g.fechaGasto.slice(0, 7) === mes && enL(g)).forEach(g => mov.push({ id: g.id,
    fecha: g.fechaGasto + 'T' + (String(g.creado).slice(0, 10) === g.fechaGasto ? String(g.creado).slice(11, 16) : '00:00'),
    tipo: 'gasto', numero: '', concepto: g.detalle, categoria: g.categoria, tercero: g.proveedor, metodo: g.metodo, usuario: us[g.usuarioId] ? us[g.usuarioId].nombre : '',
    monto: g.monto, cobrado: g.monto, anulado: g.anulado }));
  const pj = porId_(rows_('Proyectos'));
  rows_('ProyectoGastos').filter(g => g.caja && String(g.dia).slice(0, 7) === mes && (!lf || lf === 'P')).forEach(g => mov.push({ id: g.id,
    fecha: g.dia + 'T' + (String(g.creado).slice(0, 10) === g.dia ? String(g.creado).slice(11, 16) : '00:00'),
    tipo: 'gasto', numero: '', concepto: g.descripcion + (pj[g.proyectoId] ? ' · proyecto ' + pj[g.proyectoId].nombre : ''), categoria: 'Proyecto · ' + g.categoria, tercero: '', metodo: 'Efectivo',
    usuario: us[g.usuarioId] ? us[g.usuarioId].nombre : '', monto: g.monto, cobrado: g.monto, anulado: g.anulado, proyecto: true }));
  rows_('Compras').filter(c => c.fecha.slice(0, 7) === mes && enL(c)).forEach(c => mov.push({ id: c.id, fecha: c.fecha, tipo: 'compra', numero: c.numero, concepto: 'Compra de mercadería' + (c.factura ? ' · Fact. ' + c.factura : ''),
    categoria: 'Compra', tercero: pv[c.proveedorId] ? pv[c.proveedorId].nombre : '', metodo: c.metodo, usuario: us[c.usuarioId] ? us[c.usuarioId].nombre : '', monto: c.total, cobrado: c.metodo === 'Crédito' ? 0 : c.total, anulado: c.anulada }));
  rows_('Pagos').filter(p => p.fecha.slice(0, 7) === mes && enL(p)).forEach(p => mov.push({ id: p.id, fecha: p.fecha, tipo: 'pago', numero: '', concepto: 'Pago a proveedor', categoria: 'Pago',
    tercero: pv[p.proveedorId] ? pv[p.proveedorId].nombre : '', metodo: p.metodo, usuario: us[p.usuarioId] ? us[p.usuarioId].nombre : '', monto: p.monto, cobrado: p.monto, anulado: p.anulado }));
  mov.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  const resumen = resumenMeses_(true).find(x => x.mes === mes) || { mes: mes, ventas: 0, isv: 0, costo: 0, gastos: 0, n: 0, utilidad: 0, pendiente: 0, asignado: 0, enCurso: mes >= hoy_().slice(0, 7) };
  return { mes: mes, movimientos: mov, resumen: resumen };
}

function inventario_(u, d) {
  req_(u, ['admin','bodega']);
  const prods = rows_('Productos').filter(p => p.tipo === 'producto');
  const desde = diasAtras_(30) + 'T00:00';
  const vend = {};
  const vids = new Set(rows_('Ventas').filter(v => !v.anulada && v.fecha >= desde && enLocal_(v)).map(v => v.id)); // con sucursales: lo vendido en el local elegido
  rows_('VentaDetalle').forEach(x => { if (vids.has(x.ventaId) && x.productoId) vend[x.productoId] = r3_((vend[x.productoId] || 0) + x.cantidad); });
  const pm = porId_(prods), us = porId_(rows_('Usuarios')), activos = girosActivos_();
  const gp = {}; prods.forEach(p => { gp[p.id] = giroDeProd_(p, activos); });
  const suc = esSuc_(), locs = suc && !LOC ? sucursalesCfg_().map(x => x.id) : null;
  const exs = locs ? locs.filter(l => l !== 'P').reduce((o, l) => { o[l] = existSuc_(l); return o; }, {}) : null;
  const porLocal = p => { const o = { P: p.stock }; Object.keys(exs).forEach(l => { o[l] = exs[l][p.id] ? Number(exs[l][p.id].stock) || 0 : 0; }); return o; };
  const out = {
    productos: prods.filter(p => { const f = tiendaAsignada_(u, activos); return !f || gp[p.id] === f; }).map(p => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria, stock: p.stock, stockMin: p.stockMin, costo: p.costo, precio: p.precio, activo: p.activo,
      icono: p.icono, foto: p.foto, valorCosto: r2_(Math.max(0, p.stock) * p.costo), valorVenta: r2_(Math.max(0, p.stock) * p.precio), vendidos30: vend[p.id] || 0, giro: gp[p.id] })),
    movimientos: desc_(rows_('Inventario'), 'fecha').filter(m => !giroValido_(d.giro) || gp[m.productoId] === d.giro).filter(m => !suc || !LOC || (m.sucursal || 'P') === LOC).slice(0, 150)
      .map(m => ({ fecha: m.fecha, tipo: m.tipo, cantidad: m.cantidad, stock: m.stock, nombre: pm[m.productoId] ? pm[m.productoId].nombre : '—', nota: m.nota, usuario: us[m.usuarioId] ? us[m.usuarioId].nombre : '', sucursal: suc ? m.sucursal || 'P' : undefined }))
  };
  if (locs) {
    const cam = {}; rows_('Traslados').filter(t => t.estado === 'camino').forEach(t => parseJ_(t.items, []).forEach(x => { cam[x.productoId] = r3_((cam[x.productoId] || 0) + (Number(x.cantidad) || 0)); }));
    out.productos.forEach(p => { p.porLocal = porLocal(pm[p.id]); p.enCamino = cam[p.id] || 0; });
  }
  return out;
}

function antiguedad_(lista, campoTercero, campoFecha) {
  const h = new Date(hoy_() + 'T12:00:00').getTime(), m = {};
  lista.forEach(x => {
    const dias = Math.max(0, Math.floor((h - new Date(x[campoFecha].slice(0, 10) + 'T12:00:00').getTime()) / 86400000));
    const o = m[x[campoTercero]] || (m[x[campoTercero]] = { id: x[campoTercero], total: 0, a30: 0, a60: 0, a90: 0, mas: 0, docs: 0, antigua: '' });
    o.total += x.saldo; o.docs++;
    if (dias <= 30) o.a30 += x.saldo; else if (dias <= 60) o.a60 += x.saldo; else if (dias <= 90) o.a90 += x.saldo; else o.mas += x.saldo;
    if (!o.antigua || x[campoFecha] < o.antigua) o.antigua = x[campoFecha];
  });
  return Object.keys(m).map(k => { const o = m[k]; ['total','a30','a60','a90','mas'].forEach(f => { o[f] = r2_(o[f]); }); return o; }).sort((a, b) => b.total - a.total);
}

function cuentas_(u, d) {
  req_(u, ['admin']);
  const cm = porId_(rows_('Clientes')), pv = porId_(rows_('Proveedores'));
  let vs = rows_('Ventas').filter(v => !v.anulada && v.saldo > 0.004 && v.clienteId && (!LOC_CLI || cm[v.clienteId])), cs = rows_('Compras').filter(c => !c.anulada && c.saldo > 0.004 && c.proveedorId);
  // Por sección: el saldo de cada factura se reparte según lo que tiene de cada sección
  const giro = giroValido_(d.giro);
  if (giro) {
    const activos = girosActivos_(), pm = porId_(rows_('Productos'));
    const parte = (docs, hoja, campo) => { const ids = new Set(docs.map(x => x.id)), sp = seccionesDe_(docs, rows_(hoja).filter(x => ids.has(x[campo])), activos, pm, campo);
      return docs.map(x => { x.saldo = x.saldo * (sp.peso[x.id][giro] || 0); return x; }).filter(x => x.saldo > 0.004); };
    vs = parte(vs, 'VentaDetalle', 'ventaId'); cs = parte(cs, 'CompraDetalle', 'compraId');
  }
  const cxc = antiguedad_(vs, 'clienteId', 'fecha')
    .map(o => { const c = cm[o.id] || {}; o.nombre = c.nombre || 'Cliente'; o.telefono = c.telefono || ''; return o; });
  const cxp = antiguedad_(cs, 'proveedorId', 'fecha')
    .map(o => { const p = pv[o.id] || {}; o.nombre = p.nombre || 'Proveedor'; o.telefono = p.telefono || ''; return o; });
  return { cobrar: cxc, pagar: cxp, giro: giro };
}

/* ===================== FACTURACIÓN SAR (autoimpresor) =====================
 * Opcional: se enciende en Ajustes › Facturación SAR. Mientras esté apagada, las ventas
 * salen como comprobante (no fiscal), igual que siempre.
 * Encendida: cada venta toma el siguiente número del rango autorizado (000-001-01-00000001),
 * guarda el CAI, el rango, la fecha límite, el cliente (nombre y RTN) y el desglose del ISV.
 */
function pad3_(x) { return String(x || '').replace(/\D/g, '').padStart(3, '0').slice(-3); }
function numFactura_(cfg, n) { return pad3_(cfg.sarEst) + '-' + pad3_(cfg.sarPunto) + '-01-' + String(n).padStart(8, '0'); }

function estadoSAR_(cfg) {
  cfg = cfg || config_();
  const o = { activo: cfg.sarActivo === 'si' };
  const desde = Number(cfg.sarDesde), hasta = Number(cfg.sarHasta);
  if (!cfg.sarCai || !/^\d{14}$/.test(cfg.sarRtn) || !(desde >= 1) || !(hasta >= desde) || !/^\d{4}-\d{2}-\d{2}$/.test(cfg.sarLimite)) return Object.assign(o, { estado: 'incompleto' });
  const sig = Number(cfg.seqF) || desde;
  const dias = Math.round((new Date(cfg.sarLimite + 'T12:00:00') - new Date(hoy_() + 'T12:00:00')) / 86400000);
  Object.assign(o, { siguiente: sig <= hasta ? numFactura_(cfg, sig) : '', quedan: Math.max(0, hasta - sig + 1), usados: Math.max(0, sig - desde), total: hasta - desde + 1,
    dias: dias, limite: cfg.sarLimite, cai: cfg.sarCai, desde: numFactura_(cfg, desde), hasta: numFactura_(cfg, hasta) });
  o.estado = dias < 0 ? 'vencido' : o.quedan <= 0 ? 'agotado' : (dias <= 15 || o.quedan <= 50) ? 'aviso' : 'ok';
  return o;
}

function guardarSAR_(u, d) {
  req_(u, ['admin']);
  const cfg = config_(), r = d.registro || {};
  if (!r.activo) {
    guardarConfig_({ sarActivo: 'no' });
    const c = config_();
    return { config: sinInternos_(Object.assign({}, c)), sar: estadoSAR_(c) };
  }
  const o = {
    sarRazon: txt_(r.razon, 100) || cfg.nombre, sarRtn: String(r.rtn || '').replace(/\D/g, ''), sarDireccion: txt_(r.direccion, 160),
    sarCai: String(r.cai || '').toUpperCase().replace(/[^0-9A-Z-]/g, ''), sarEst: pad3_(r.est), sarPunto: pad3_(r.punto), sarLimite: String(r.limite || '').slice(0, 10)
  };
  const desde = parseInt(String(r.desde || '').replace(/\D/g, ''), 10), hasta = parseInt(String(r.hasta || '').replace(/\D/g, ''), 10);
  if (!/^\d{14}$/.test(o.sarRtn)) throw new Error('El RTN del negocio debe tener 14 números');
  if (!o.sarDireccion) throw new Error('Escribe la dirección del punto de emisión');
  if (!/^[0-9A-F]{6}(-[0-9A-F]{6}){4}-[0-9A-F]{2}$/.test(o.sarCai)) throw new Error('Revisa el CAI: son 37 caracteres con este formato XXXXXX-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX');
  if (!(desde >= 1 && hasta >= desde && hasta <= 99999999)) throw new Error('Revisa el rango autorizado: el número final debe ser mayor o igual que el inicial');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.sarLimite)) throw new Error('Escribe la fecha límite de emisión');
  if (o.sarLimite < hoy_()) throw new Error('La fecha límite de emisión ya pasó: pide un CAI nuevo al SAR');
  o.sarDesde = String(desde); o.sarHasta = String(hasta);
  // Siguiente número: si cambió la autorización empieza en el inicio del rango
  const cambio = o.sarCai !== cfg.sarCai || o.sarDesde !== cfg.sarDesde || o.sarHasta !== cfg.sarHasta || o.sarEst !== pad3_(cfg.sarEst) || o.sarPunto !== pad3_(cfg.sarPunto);
  let sig = cambio ? desde : (Number(cfg.seqF) || desde);
  if (r.ultimo !== undefined && r.ultimo !== null && String(r.ultimo).trim() !== '') {
    const ul = parseInt(String(r.ultimo).replace(/\D/g, '').slice(-8), 10);
    if (!(ul >= desde - 1 && ul <= hasta)) throw new Error('El último número usado debe estar dentro del rango autorizado');
    sig = ul + 1;
  }
  // Nunca se repite un número ya emitido con este CAI
  const emitidas = rows_('Ventas').filter(v => v.factura && parseJ_(v.fiscal, {}).cai === o.sarCai).map(v => Number(String(v.factura).slice(-8)));
  const max = emitidas.length ? Math.max.apply(null, emitidas) : 0;
  if (sig <= max) throw new Error('Ya se emitió la factura ' + numFactura_(o, max) + ' con este CAI: el siguiente número tiene que ser mayor');
  o.seqF = String(sig);
  o.sarActivo = 'si';
  guardarConfig_(o);
  const c = config_();
  return { config: sinInternos_(Object.assign({}, c)), sar: estadoSAR_(c) };
}

// Libro de ventas del mes (para la declaración del ISV)
function libroSAR_(u, d) {
  req_(u, ['admin']);
  const mes = /^\d{4}-\d{2}$/.test(String(d.mes || '')) ? d.mes : hoy_().slice(0, 7);
  const filas = rows_('Ventas').filter(v => v.factura && String(v.fecha).slice(0, 7) === mes).map(v => {
    const f = parseJ_(v.fiscal, {});
    return { id: v.id, factura: v.factura, fecha: v.fecha, nombre: f.nombre || 'Consumidor Final', rtn: f.rtn || '', exento: f.exento || 0, exonerado: f.exonerado || 0,
      g15: f.g15 || 0, i15: f.i15 || 0, g18: f.g18 || 0, i18: f.i18 || 0, total: v.total, anulada: v.anulada, cai: f.cai || '' };
  }).sort((a, b) => a.factura < b.factura ? -1 : a.factura > b.factura ? 1 : 0);
  const tot = { exento: 0, exonerado: 0, g15: 0, i15: 0, g18: 0, i18: 0, total: 0 };
  filas.filter(x => !x.anulada).forEach(x => Object.keys(tot).forEach(k => { tot[k] += x[k]; }));
  Object.keys(tot).forEach(k => { tot[k] = r2_(tot[k]); });
  return { mes: mes, filas: filas, tot: tot, emitidas: filas.filter(x => !x.anulada).length, anuladas: filas.filter(x => x.anulada).length,
    primera: filas.length ? filas[0].factura : '', ultima: filas.length ? filas[filas.length - 1].factura : '', sar: estadoSAR_() };
}

// Total en letras para la factura: «UN MIL DOSCIENTOS TREINTA Y CINCO LEMPIRAS CON 50/100»
function letras_(x) {
  const cents = Math.round((Number(x) || 0) * 100), ent = Math.floor(cents / 100), cen = cents % 100;
  const U = ['CERO','UN','DOS','TRES','CUATRO','CINCO','SEIS','SIETE','OCHO','NUEVE','DIEZ','ONCE','DOCE','TRECE','CATORCE','QUINCE','DIECISÉIS','DIECISIETE','DIECIOCHO','DIECINUEVE',
    'VEINTE','VEINTIÚN','VEINTIDÓS','VEINTITRÉS','VEINTICUATRO','VEINTICINCO','VEINTISÉIS','VEINTISIETE','VEINTIOCHO','VEINTINUEVE'];
  const D = ['','','','TREINTA','CUARENTA','CINCUENTA','SESENTA','SETENTA','OCHENTA','NOVENTA'];
  const C = ['','CIENTO','DOSCIENTOS','TRESCIENTOS','CUATROCIENTOS','QUINIENTOS','SEISCIENTOS','SETECIENTOS','OCHOCIENTOS','NOVECIENTOS'];
  const m100 = n => n < 30 ? U[n] : D[Math.floor(n / 10)] + (n % 10 ? ' Y ' + U[n % 10] : '');
  const m1000 = n => n === 100 ? 'CIEN' : n > 100 ? C[Math.floor(n / 100)] + (n % 100 ? ' ' + m100(n % 100) : '') : m100(n);
  let s = '';
  if (!ent) s = 'CERO';
  else {
    const mill = Math.floor(ent / 1e6), mil = Math.floor(ent / 1000) % 1000, r = ent % 1000;
    if (mill) s += mill === 1 ? 'UN MILLÓN' : m1000(mill) + ' MILLONES';
    if (mil) s += (s ? ' ' : '') + (mil === 1 ? 'UN MIL' : m1000(mil) + ' MIL');
    if (r) s += (s ? ' ' : '') + m1000(r);
    if (mill && !mil && !r) s += ' DE';
  }
  return s + (ent === 1 ? ' LEMPIRA' : ' LEMPIRAS') + ' CON ' + String(cen).padStart(2, '0') + '/100';
}

// Agrega a las hojas existentes las columnas nuevas de esta versión (una vez por versión)
function asegurarEncabezados_() {
  const ss = ss_();
  Object.keys(SCHEMA).forEach(n => {
    const sh = ss.getSheetByName(n); if (!sh) { sh_(n); return; }
    anchoHoja_(sh, SCHEMA[n].length);
    const h = SCHEMA[n], ancho = Math.max(1, sh.getLastColumn());
    const actual = sh.getRange(1, 1, 1, Math.max(ancho, h.length)).getValues()[0];
    if (h.some((k, i) => actual[i] !== k)) {
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#d10f6f').setFontColor('#ffffff');
      h.forEach((k, i) => { if (i >= ancho && TEXTO.has(k)) sh.getRange(2, i + 1, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@'); });
    }
  });
  guardarConfig_({ sysVer: ESQUEMA });
}

/* ===================== PROYECTOS =====================
 * Un proyecto junta todo lo que se gasta para producir algo (materiales, mano de obra,
 * alimentación, transporte…) y los productos finales que salen de él. Con eso calcula
 * el costo por unidad, el precio sugerido y cuánto se gana.
 */
const VERDE_PROY = 30;   // % de ganancia sobre el costo desde el que un proyecto se ve en verde
const EST_PROY = ['curso', 'terminado', 'cancelado'];

function sugerido_(x) {
  if (!(x > 0)) return 0;
  return x >= 10 ? Math.ceil(x - 1e-9) : Math.ceil(x * 2 - 1e-9) / 2;
}
function tasaProy_(cfg) { return cfg.preciosConISV !== 'no' ? (Number(cfg.isv) || 0) : 0; }

// Calcula costos, precio sugerido y ganancia de un proyecto
function calcProyecto_(p, gastos, prods, cfg) {
  const g = gastos.filter(x => !x.anulado);
  const tasa = tasaProy_(cfg);
  const costo = r2_(g.reduce((a, x) => a + x.monto, 0));
  const unidades = r3_(prods.reduce((a, x) => a + x.cantidad, 0));
  const base = prods.reduce((a, x) => a + x.cantidad * (x.peso > 0 ? x.peso : 1), 0);
  const margen = Number(p.margen) >= 0 ? Number(p.margen) : VERDE_PROY;
  let ingreso = 0, conPrecio = 0;
  const productos = prods.map(x => {
    const peso = x.peso > 0 ? x.peso : 1;
    const asignado = base > 0 ? costo * x.cantidad * peso / base : 0;
    const cu = x.cantidad > 0 ? asignado / x.cantidad : 0;
    if (x.precio > 0) { ingreso += x.precio * x.cantidad; conPrecio++; }
    return Object.assign({}, x, { peso: peso, costoAsignado: r2_(asignado), costoUnit: r4_(cu), sugerido: sugerido_(cu * (1 + margen / 100) * (1 + tasa)),
      ganUnit: x.precio > 0 ? r2_(x.precio / (1 + tasa) - cu) : null });
  });
  const conTodo = prods.length > 0 && conPrecio === prods.length && costo > 0;
  const neto = ingreso / (1 + tasa);
  const ganancia = conTodo ? r2_(neto - costo) : null;
  const pct = conTodo ? r2_(ganancia / costo * 100) : null;
  let semaforo = 'gris';
  if (pct !== null) semaforo = ganancia < 0 ? 'rojo' : pct >= VERDE_PROY ? 'verde' : 'amarillo';
  const precioProm = conTodo && unidades > 0 ? neto / unidades : 0;
  const cats = {};
  g.forEach(x => { const c = x.categoria || 'Otros'; const y = cats[c] || (cats[c] = { categoria: c, monto: 0, n: 0 }); y.monto += x.monto; y.n++; });
  return {
    costo: costo, unidades: unidades, nProductos: prods.length, nGastos: g.length, margen: margen, tasa: tasa,
    costoUnit: prods.length === 1 && unidades > 0 ? productos[0].costoUnit : null,
    sugerido: prods.length === 1 ? productos[0].sugerido : null,
    ingreso: r2_(ingreso), ingresoNeto: r2_(neto), ganancia: ganancia, pct: pct,
    margenVenta: conTodo && neto > 0 ? r2_(ganancia / neto * 100) : null, semaforo: semaforo,
    equilibrio: precioProm > 0 ? Math.ceil(costo / precioProm - 1e-9) : null,
    presupuestoPct: p.presupuesto > 0 ? r2_(costo / p.presupuesto * 100) : null,
    porCategoria: Object.keys(cats).map(k => ({ categoria: k, monto: r2_(cats[k].monto), n: cats[k].n, pct: costo > 0 ? r2_(cats[k].monto / costo * 100) : 0 }))
      .sort((a, b) => b.monto - a.monto),
    productos: productos
  };
}

function datosProyectos_() {
  const G = {}, P = {};
  rows_('ProyectoGastos').forEach(x => { (G[x.proyectoId] || (G[x.proyectoId] = [])).push(x); });
  rows_('ProyectoProductos').forEach(x => { (P[x.proyectoId] || (P[x.proyectoId] = [])).push(x); });
  return { G: G, P: P };
}

function proyectos_(u, d) {
  req_(u, modOn_('cotizaciones') ? ['admin','bodega','cajero'] : ['admin','bodega']);
  const cfg = config_(), dt = datosProyectos_();
  const l = desc_(rows_('Proyectos'), 'actualizado').map(p => {
    const c = calcProyecto_(p, dt.G[p.id] || [], dt.P[p.id] || [], cfg);
    delete c.porCategoria;
    c.productos = c.productos.map(x => ({ nombre: x.nombre, cantidad: x.cantidad, unidad: x.unidad }));
    return Object.assign(p, { r: c });
  });
  return l;
}

function proyecto_(u, d) {
  req_(u, modOn_('cotizaciones') ? ['admin','bodega','cajero'] : ['admin','bodega']);
  const p = rows_('Proyectos').find(x => x.id === d.id);
  if (!p) throw new Error('El proyecto ya no existe');
  const us = porId_(rows_('Usuarios'));
  const gastos = rows_('ProyectoGastos').filter(x => x.proyectoId === p.id);
  const prods = rows_('ProyectoProductos').filter(x => x.proyectoId === p.id);
  p.r = calcProyecto_(p, gastos, prods, config_());
  p.gastos = desc_(gastos.map(g => { g._k = g.dia + g.creado; g.usuario = us[g.usuarioId] ? us[g.usuarioId].nombre : ''; return g; }), '_k');
  if (p.cotizacionId && modOn_('cotizaciones')) { const q = rows_('Cotizaciones').find(x => x.id === p.cotizacionId); if (q) { cotLlena_(q); p.cot = { id: q.id, numero: q.numero, total: q.total, cobrado: q.cobrado, saldo: q.saldo, pagos: q.pagos, contratoEl: q.contratoEl, contratoPor: q.contratoPor, actaEl: q.actaEl, actaPor: q.actaPor, telefono: q.telefono, clienteId: q.clienteId, subtotal: q.subtotal, descuento: q.descuento, isv: r2_((Number(q.total) || 0) - ((Number(q.subtotal) || 0) - (Number(q.descuento) || 0))) }; } }
  return p;
}

function proyectoValido_(id, editable) {
  const p = rows_('Proyectos').find(x => x.id === id);
  if (!p) throw new Error('El proyecto ya no existe');
  if (editable && p.estado === 'cancelado') throw new Error('El proyecto está cancelado. Reábrelo para hacer cambios.');
  return p;
}
function tocarProyecto_(id) { upsert_('Proyectos', { id: id, actualizado: ahora_() }); }

function guardarProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const r = d.registro || {};
  const prev = r.id ? proyectoValido_(r.id) : null;
  const rec = {
    nombre: txt_(r.nombre, 80), cliente: txt_(r.cliente, 80), descripcion: txt_(r.descripcion, 300), nota: txt_(r.nota, 300),
    margen: r.margen === '' || r.margen === undefined || r.margen === null ? VERDE_PROY : r2_(r.margen),
    presupuesto: r2_(r.presupuesto) > 0 ? r2_(r.presupuesto) : 0,
    inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(r.inicio || '')) ? r.inicio : (prev ? prev.inicio : hoy_()),
    actualizado: ahora_()
  };
  if (!rec.nombre) throw new Error('Escribe el nombre del proyecto');
  if (!(rec.margen >= 0 && rec.margen <= 1000)) throw new Error('El % de ganancia deseado no es válido');
  if (prev) rec.id = prev.id;
  else Object.assign(rec, { estado: 'curso', fin: '', usuarioId: u.id, creado: ahora_() });
  // Al crear, se puede indicar de una vez el producto final (se valida antes de escribir: si no, quedaba un proyecto sin producto)
  const conProd = !prev && r.producto && txt_(r.producto.nombre, 80);
  if (conProd && !(r3_(r.producto.cantidad) > 0)) throw new Error('Escribe la cantidad que vas a producir');
  const p = upsert_('Proyectos', rec);
  if (conProd) {
    const cant = r3_(r.producto.cantidad);
    upsert_('ProyectoProductos', { proyectoId: p.id, nombre: txt_(r.producto.nombre, 80), cantidad: cant, unidad: txt_(r.producto.unidad, 20) || 'unidad',
      peso: 1, precio: r2_(r.producto.precio) > 0 ? r2_(r.producto.precio) : 0, productoId: '', inventario: '', creado: ahora_() });
  }
  return proyecto_(u, { id: p.id });
}

function estadoProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const p = proyectoValido_(d.id);
  if (EST_PROY.indexOf(d.estado) < 0) throw new Error('Estado no válido');
  upsert_('Proyectos', { id: p.id, estado: d.estado, fin: d.estado === 'curso' ? '' : hoy_(), actualizado: ahora_() });
  return proyecto_(u, { id: p.id });
}

function duplicarProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const p = proyectoValido_(d.id);
  const n = upsert_('Proyectos', { nombre: txt_(d.nombre, 80) || (p.nombre + ' (otra vez)').slice(0, 80), cliente: p.cliente, descripcion: p.descripcion, nota: '',
    margen: p.margen, presupuesto: p.presupuesto, inicio: hoy_(), estado: 'curso', fin: '', usuarioId: u.id, creado: ahora_(), actualizado: ahora_() });
  rows_('ProyectoProductos').filter(x => x.proyectoId === p.id).forEach(x => {
    upsert_('ProyectoProductos', { proyectoId: n.id, nombre: x.nombre, cantidad: x.cantidad, unidad: x.unidad, peso: x.peso, precio: x.precio, productoId: '', inventario: '', creado: ahora_() });
  });
  let omitidos = 0;
  if (d.gastos) {
    const copia = rows_('ProyectoGastos').filter(x => x.proyectoId === p.id && !x.anulado).filter(x => { if (x.productoId) { omitidos++; return false; } return true; });
    appendRows_('ProyectoGastos', copia.map((x, i) => ({ id: newId_('ProyectoGastos') + i, proyectoId: n.id, dia: hoy_(), categoria: x.categoria, descripcion: x.descripcion,
      cantidad: x.cantidad, costoUnit: x.costoUnit, monto: x.monto, productoId: '', caja: false, usuarioId: u.id, anulado: false, creado: ahora_() })));
  }
  const r = proyecto_(u, { id: n.id });
  r.omitidos = omitidos;
  return r;
}

const CAT_PROY = ['Materiales','Mano de obra','Alimentación','Transporte','Servicios','Alquiler','Empaque','Herramientas','Publicidad','Otros'];

function gastoProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const r = d.registro || {};
  const p = proyectoValido_(r.proyectoId, true);
  const prev = r.id ? rows_('ProyectoGastos').find(x => x.id === r.id && x.proyectoId === p.id) : null;
  if (r.id && !prev) throw new Error('El gasto ya no existe');
  if (prev && prev.anulado) throw new Error('No se puede modificar un gasto anulado');
  if (prev && prev.productoId) throw new Error('El material tomado del inventario no se puede modificar. Anúlalo y regístralo de nuevo.');
  if (prev && prev.compraId) throw new Error('Este gasto viene de una compra. Para cambiarlo, anula la compra y regístrala de nuevo.');
  if (prev && u.rol !== 'admin' && prev.usuarioId !== u.id) throw new Error('Solo el administrador o quien lo registró puede modificarlo');
  let cat = txt_(r.categoria, 40) || 'Otros';
  const ci = CAT_PROY.find(c => c.toLowerCase() === cat.toLowerCase()); if (ci) cat = ci;
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(r.dia || '')) ? r.dia : hoy_();
  if (dia > hoy_()) throw new Error('La fecha no puede ser futura');
  const cajaP = !!r.caja && u.rol !== 'bodega';
  if (!prev ? (cajaP && mesCerrado_(dia)) : ((prev.caja || cajaP) && (mesCerrado_(prev.dia) || mesCerrado_(dia)) && (Math.abs(prev.monto - r2_(r.monto > 0 ? r.monto : r3_(r.cantidad) * r4_(r.costoUnit))) > 0.004 || !!prev.caja !== cajaP || prev.dia !== dia)))
    throw new Error('Ese mes ya está cerrado en Contabilidad: usa una fecha del mes abierto.');
  const rec = { proyectoId: p.id, dia: dia, categoria: cat, descripcion: txt_(r.descripcion, 120), caja: !!r.caja && u.rol !== 'bodega' };
  let mover = null;
  if (!prev && r.productoId) {
    // Material tomado del inventario: sale de las existencias al costo promedio
    const pr = rows_('Productos').find(x => x.id === r.productoId);
    if (!pr) throw new Error('Ese producto ya no existe');
    if (pr.tipo !== 'producto') throw new Error('«' + pr.nombre + '» no controla existencias');
    const cant = r3_(r.cantidad);
    if (!(cant > 0)) throw new Error('Escribe la cantidad que usaste');
    if (cant > pr.stock && config_().venderSinStock !== 'si') throw new Error('Solo hay ' + pr.stock + ' de «' + pr.nombre + '» en inventario');
    const cu = pr.costo > 0 ? pr.costo : r4_(r.costoUnit);
    if (!(cu > 0)) throw new Error('«' + pr.nombre + '» no tiene costo registrado: escribe cuánto te costó cada uno');
    Object.assign(rec, { productoId: pr.id, cantidad: cant, costoUnit: cu, monto: r2_(cant * cu), descripcion: rec.descripcion || pr.nombre, caja: false });
    mover = { pid: pr.id, cant: cant };
  } else {
    const cant = r3_(r.cantidad) > 0 ? r3_(r.cantidad) : 1, cu = r4_(r.costoUnit);
    rec.cantidad = cant;
    rec.costoUnit = cu > 0 ? cu : r4_(r2_(r.monto) / cant);
    rec.monto = cu > 0 ? r2_(cant * cu) : r2_(r.monto);
    rec.productoId = '';
  }
  if (!rec.descripcion) throw new Error('Escribe qué fue el gasto');
  if (!(rec.monto > 0)) throw new Error('El monto debe ser mayor a cero');
  if (prev && (prev.caja || rec.caja) && (Math.abs(prev.monto - rec.monto) > 0.004 || !!prev.caja !== rec.caja) && idMs_(prev.id) <= ventanaCaja_(cajaPorTienda_() ? tiendaDoc_(prev, tiendasAct_()) : '').desdeMs) // la caja de la tienda donde se pagó
    throw new Error('Este gasto ya entró en un cierre de caja. Para cambiar el monto o si se pagó con la caja, anúlalo y regístralo de nuevo.');
  if (prev) rec.id = prev.id;
  else { Object.assign(rec, { usuarioId: u.id, anulado: false, creado: ahora_() }); const act = tiendasAct_(); if (act.length > 1) rec.sucursal = tiendaReq_(u, d) || act[0]; } // de qué caja sale
  const g = upsert_('ProyectoGastos', rec);
  if (mover) moverStock_({ [mover.pid]: -mover.cant }, 'proyecto', g.id, u, p.nombre);
  tocarProyecto_(p.id);
  const out = proyecto_(u, { id: p.id });
  if (mover) out.catalogo = rows_('Productos');
  return out;
}

function anularGastoProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const g = rows_('ProyectoGastos').find(x => x.id === d.id);
  if (!g) throw new Error('El gasto no existe');
  if (g.anulado) throw new Error('El gasto ya está anulado');
  if (u.rol !== 'admin' && g.usuarioId !== u.id) throw new Error('Solo el administrador o quien lo registró puede anularlo');
  if (g.compraId) { const cg = rows_('Compras').find(x => x.id === g.compraId); if (cg && !cg.anulada) throw new Error('Este gasto viene de la compra ' + cg.numero + '. Para quitarlo, anula esa compra en Compras.'); }
  const p = proyectoValido_(g.proyectoId);
  upsert_('ProyectoGastos', { id: g.id, anulado: true, anulacion: marca_() });
  let prods = null;
  if (g.productoId) { moverStock_({ [g.productoId]: g.cantidad }, 'proyecto', g.id, u, 'Anulado · ' + p.nombre); prods = rows_('Productos'); }
  tocarProyecto_(p.id);
  const out = proyecto_(u, { id: p.id });
  if (prods) out.catalogo = prods;
  return out;
}

function productoProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const r = d.registro || {};
  const p = proyectoValido_(r.proyectoId, true);
  const prev = r.id ? rows_('ProyectoProductos').find(x => x.id === r.id && x.proyectoId === p.id) : null;
  if (r.id && !prev) throw new Error('El producto ya no existe');
  const rec = { proyectoId: p.id, nombre: txt_(r.nombre, 80), unidad: txt_(r.unidad, 20) || 'unidad',
    peso: r2_(r.peso) > 0 ? r2_(r.peso) : 1, precio: r2_(r.precio) > 0 ? r2_(r.precio) : 0 };
  const cant = r3_(r.cantidad);
  if (!rec.nombre) throw new Error('Escribe el nombre del producto final');
  if (prev && prev.inventario) { if (cant !== prev.cantidad) throw new Error('Este producto ya pasó al inventario: su cantidad no se puede cambiar'); }
  if (!(cant > 0)) throw new Error('Escribe la cantidad producida');
  rec.cantidad = cant;
  if (prev) rec.id = prev.id; else Object.assign(rec, { productoId: '', inventario: '', creado: ahora_() });
  upsert_('ProyectoProductos', rec);
  tocarProyecto_(p.id);
  return proyecto_(u, { id: p.id });
}

function quitarProductoProyecto_(u, d) {
  req_(u, ['admin','bodega']);
  const x = rows_('ProyectoProductos').find(y => y.id === d.id);
  if (!x) throw new Error('El producto ya no existe');
  if (x.inventario) throw new Error('Este producto ya pasó al inventario y no se puede quitar');
  proyectoValido_(x.proyectoId, true);
  deleteRow_('ProyectoProductos', x.id);
  tocarProyecto_(x.proyectoId);
  return proyecto_(u, { id: x.proyectoId });
}

// Pasa los productos finales al inventario: suben las existencias al costo calculado del proyecto
function proyectoAInventario_(u, d) {
  req_(u, ['admin','bodega']);
  const p = proyectoValido_(d.proyectoId, true);
  const det = proyecto_(u, { id: p.id });
  if (!(det.r.costo > 0)) throw new Error('Primero registra los gastos del proyecto');
  const items = Array.isArray(d.items) ? d.items : [];
  if (!items.length) throw new Error('Selecciona al menos un producto');
  // Primero se valida toda la lista (sin repetidos); después se escribe
  const vistos = {}, plan = items.map(it => {
    if (!it || typeof it !== 'object') throw new Error('Selección no válida');
    if (vistos[it.id]) throw new Error('Un producto está repetido en la lista');
    vistos[it.id] = 1;
    const x = det.r.productos.find(y => y.id === it.id);
    if (!x) throw new Error('Un producto del proyecto ya no existe');
    if (x.inventario) throw new Error('«' + x.nombre + '» ya pasó al inventario');
    const prod = it.productoId ? rows_('Productos').find(y => y.id === it.productoId) : null;
    if (it.productoId && !prod) throw new Error('El producto del inventario ya no existe');
    if (prod && prod.tipo !== 'producto') throw new Error('«' + prod.nombre + '» no controla existencias');
    return { it: it, x: x, prod: prod };
  });
  const destinos = plan.filter(z => z.prod).map(z => z.prod.id);
  if (destinos.some((id, i) => destinos.indexOf(id) !== i)) throw new Error('Dos productos del proyecto van al mismo producto del inventario. Pásalos por separado.');
  let n = 0;
  const actP = girosActivos_(), gP = tiendaReq_(u, d); // con varias tiendas, lo producido queda en la tienda donde se trabaja
  plan.forEach(z => {
    const it = z.it, x = z.x;
    const cu = x.costoUnit, precio = r2_(it.precio) > 0 ? r2_(it.precio) : (x.precio > 0 ? x.precio : x.sugerido);
    let prod = z.prod ? rows_('Productos').find(y => y.id === z.prod.id) : null;
    if (prod) {
      const st = Math.max(0, prod.stock);
      const upd = { id: prod.id, costo: r4_((st * prod.costo + x.cantidad * cu) / (st + x.cantidad)) };
      if (it.cambiarPrecio && precio > 0) upd.precio = precio;
      upsert_('Productos', upd);
    } else {
      const gPr = actP.indexOf(String(it.giro || gP)) > 0 ? String(it.giro || gP) : '';
      prod = upsert_('Productos', { codigo: codigoAuto_(gPr || giroDeProd_({ categoria: txt_(it.categoria, 40) || 'Producción' }, actP)), nombre: x.nombre, categoria: txt_(it.categoria, 40) || 'Producción', tipo: 'producto', unidad: x.unidad || 'unidad',
        precio: precio, costo: cu, margen: det.r.margen, stock: 0, stockMin: 0, tasaIsv: '', icono: txt_(it.icono, 4), foto: '', fotoFecha: '', descripcion: '',
        tienda: false, activo: true, creado: ahora_(), giro: gPr });
    }
    moverStock_({ [prod.id]: x.cantidad }, 'producción', p.id, u, p.nombre, undefined, { [prod.id]: cu });
    upsert_('ProyectoProductos', { id: x.id, productoId: prod.id, inventario: hoy_() });
    n++;
  });
  tocarProyecto_(p.id);
  const out = proyecto_(u, { id: p.id });
  out.catalogo = rows_('Productos');
  out.pasados = n;
  return out;
}

/* ===================== TIENDA EN LÍNEA (página pública) ===================== */

function tiendaNeg_(d) {
  if (MULTI_NEGOCIO) {
    const lic = negocioPorId_(String(d.negocio || ''));
    if (!lic) throw new Error('Este enlace de tienda no es válido');
    setNegocio_(lic);
    const L = licencia_(), cbT = cobroDe_(lic);
    if (cbT && cbT.pausado) L.estado = 'bloqueada'; // programa en pausa por un pago: nadie atiende la tienda
    if (L.estado === 'vencida' || L.estado === 'bloqueada') { const c0 = config_(); throw new Error('TIENDA_CERRADA|' + JSON.stringify({ vencida: L.estado, nombre: c0.nombre, telefono: c0.telefono, tema: c0.tema, logo: c0.logo, fuente: c0.tiendaFuente, modo: c0.tiendaModo, contacto: CONTACTO_WA })); }
  } else {
    const L = licencia_();
    if (L.estado === 'vencida') { const c0 = config_(); throw new Error('TIENDA_CERRADA|' + JSON.stringify({ vencida: 'vencida', nombre: c0.nombre, telefono: c0.telefono, tema: c0.tema, logo: c0.logo, fuente: c0.tiendaFuente, modo: c0.tiendaModo, contacto: CONTACTO_WA })); }
  }
  const cfg = config_();
  if (cfg.tienda !== 'si' || !plus_()) throw new Error('TIENDA_CERRADA|' + JSON.stringify({ nombre: cfg.nombre, telefono: cfg.telefono, tema: cfg.tema, logo: cfg.logo, fuente: cfg.tiendaFuente, modo: cfg.tiendaModo }));
  return cfg;
}

function tiendaInfo_(d) {
  const cfg = tiendaNeg_(d);
  const RSV = reservado_(); // lo reservado para pedidos confirmados no se ofrece
  const ver = cfg.tiendaMostrarStock === 'si', sin = cfg.tiendaSinStock === 'si', nuevoDesde = diasAtras_(15);
  // Varias tiendas: la página muestra solo las tiendas encendidas en «Mi tienda en línea» (con una sola, abre directo en ella)
  const todosG = girosActivos_(cfg), activos = girosLinea_(cfg), catOn = activos.some(g => modEnGiro_('catalogo', g, cfg));
  // Tienda por secciones (un bloque por categoría): Beauty & Moda (catálogo), Recargas y Streaming de fábrica, o cualquier giro con el módulo encendido
  const secGiros = activos.filter(g => g === 'catalogo' || modEnGiro_('secciones', g, cfg)), secOn = secGiros.length > 0;
  const OFT = ofertas_(); let hayOf = false;
  const R = {
    negocio: { nid: MULTI_NEGOCIO && NEG ? NEG.id : '', nombre: cfg.nombre, gid: own_(GIROS, cfg.giro) ? cfg.giro : 'otro', giro: (own_(GIROS, cfg.giro) ? GIROS[cfg.giro] : GIROS.otro).n, eslogan: cfg.eslogan, logo: cfg.logo, tema: cfg.tema, telefono: cfg.telefono, direccion: cfg.direccion,
      moneda: cfg.moneda, mensaje: cfg.tiendaMensaje, horario: cfg.tiendaHorario, entrega: cfg.tiendaEntrega, envio: Number(cfg.tiendaEnvio) || 0,
      mesas: modOn_('mesas') ? zonasMesa_(cfg).reduce((a, z) => a + z.n, 0) : 0, tiempo: modOn_('mesas') ? Math.max(0, parseInt(cfg.tiempoPrep, 10) || 0) : 0,
      // Restaurante: zonas y qué mesas están ocupadas (solo los números), para que el cliente toque la suya
      zonasMesa: modOn_('mesas') ? zonasMesa_(cfg) : [], ocupadas: modOn_('mesas') ? cuentasMesaActivas_().filter(c => (!c.tipo || c.tipo === 'mesa') && c.estado !== 'pagada').map(c => String(c.mesa)) : [],
      minimo: Number(cfg.tiendaMinimo) || 0, pagos: String(cfg.tiendaPagos || 'Efectivo').split(',').filter(Boolean), datosPago: cfg.tiendaDatosPago, enlacePago: cfg.tiendaEnlacePago || '', tigo: cfg.tiendaTigo || '',
      sobre: cfg.tiendaSobre, instagram: cfg.tiendaInstagram, facebook: cfg.tiendaFacebook, mapa: cfg.tiendaMapa,
      abre: cfg.tiendaAbre, cierra: cfg.tiendaCierra, dias: cfg.tiendaDias, ramo: activos.indexOf('floristeria') >= 0, personal: activos.indexOf('manualidades') >= 0, ramoPrecios: cfg.ramoPrecios !== 'no', cita: activos.indexOf('carwash') >= 0 ? Object.assign({ cupo: Math.max(1, Math.floor(Number(cfg.citaCupo) || 3)), ocupadas: citasOcupadas_() }, cupoLavInfo_())
        : activos.indexOf('belleza') >= 0 ? { salon: 1, cupo: salonCupo_(cfg), ocupadas: citasOcupadas_(), personal: salonPersonal_(cfg), porPersona: citasPorPersona_(), citas: salonCitas_().map(c => [c.dia, c.ini, c.fin, c.at]) } : null, chat: cfg.tiendaChat !== 'no', fuente: cfg.tiendaFuente || 'elegante', modo: cfg.tiendaModo || 'auto', portada: cfg.tiendaPortada || '',
      dueno: cfg.duenoNombre ? { nombre: cfg.duenoNombre, cargo: cfg.duenoCargo, mensaje: cfg.duenoMensaje, foto: cfg.duenoFoto,
        datos: String(cfg.duenoDatos || '').split('|').map(x => x.trim()).filter(Boolean).slice(0, 3), whatsapp: cfg.duenoWhatsapp } : null,
      giros: activos.map(g => ({ id: g, n: GIROS[g].n })),
      catalogo: catOn, secciones: secOn ? parseJ_(cfg.tiendaSecciones, {}) : {}, ordenCats: secOn ? [].concat.apply([], secGiros.map(g => GIROS[g].cats)) : [], porSecciones: secOn, girosSec: secGiros,
      compras: activos.indexOf('compras') >= 0 && Number(cfg.comprasCambio) > 0 ? { cambio: Number(cfg.comprasCambio) || 0, recargo: Math.max(0, Number(cfg.comprasRecargo) || 0), envio: Math.max(0, Number(cfg.comprasEnvio) || 0),
        anticipo: Math.max(0, Math.min(100, Number(cfg.comprasAnticipo) || 0)), dias: cfg.comprasDias, tiendas: cfg.comprasTiendas } : null },
    productos: rows_('Productos').filter(p => p.activo && p.tienda && !p.sucursal && activos.indexOf(giroDeProd_(p, todosG)) >= 0).map(p => {
      const o = { id: p.id, nombre: p.nombre, categoria: p.categoria, precio: p.precio, icono: p.icono, foto: p.foto, descripcion: p.descripcion, unidad: p.unidad, opciones: p.opciones || '', g: giroDeProd_(p, todosG) };
      if (p.foto2) o.foto2 = p.foto2; if (p.fotosMas) o.fotosMas = p.fotosMas; if (p.sub) o.sub = p.sub; if (p.lema) o.lema = p.lema; if (p.puntos) o.puntos = p.puntos; if (p.codigo && catOn && !/^EJ\d/.test(p.codigo) && !esCodAuto_(p.codigo)) o.codigo = p.codigo; // el comprador solo ve el código que el negocio escribió, no el automático
      // Oferta: «precio» ya va rebajado (también para una página abierta con la versión anterior); «antes» es el precio normal
      const ofx = ofertaDe_(p, OFT), ofB = precioOf_(ofx, Number(p.precio) || 0, false), V = varsDe_(p);
      if (ofB) { o.antes = o.precio; o.precio = ofB; }
      if (p.precioEsp > 0 && p.minEsp > 1 && p.precioEsp < o.precio) { o.precioEsp = p.precioEsp; o.minEsp = p.minEsp; }
      if (V) { o.vars = {}; Object.keys(V).forEach(k => { const x = {}; if (Number(V[k].p) > 0) { x.p = r2_(V[k].p); const q = precioOf_(ofx, x.p, true); if (q) { x.a = x.p; x.p = q; } } if (p.tipo === 'producto' && !sin) x.n = Math.floor(dispo_(p, k, RSV)); o.vars[k] = x; }); }
      if (ofB || (V && Object.keys(o.vars).some(k => o.vars[k].a))) { o.of = { p: Number(ofx.m) > 0 ? Math.round((1 - ofB / p.precio) * 100) : Number(ofx.p), h: ofx.h }; hayOf = true; }
      if (String(p.creado).slice(0, 10) >= nuevoDesde) o.nuevo = true;
      if (p.tipo === 'servicio') { o.serv = 1; if (p.dura) o.dura = duraCita_(p.dura); }
      if (Number(p.rinde) > 0) o.rinde = Number(p.rinde);
      if (p.parte) o.parte = p.parte; if (p.alterno) o.alterno = p.alterno; if (p.marcaRep) o.marcaRep = p.marcaRep;
      if (p.compat) { const cp = parseJ_(p.compat, null); if (cp && Array.isArray(cp.v)) o.compat = cp; }
      if (p.caduca && activos.indexOf('vitaminas') >= 0 && p.caduca >= hoy_()) o.vence = String(p.caduca).slice(0, 7);
      if (p.tipo === 'producto') { const hay = dispo_(p, '', RSV); o.agotado = !sin && hay <= 0; if (ver) o.stock = hay; else if (!sin) o.max = Math.floor(hay); }
      return o;
    }).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nombre.localeCompare(b.nombre)),
    hoy: hoy_()
  };
  if (hayOf) R.negocio.ofertas = { t: ofertasCfg_().t };
  if (disenosOn_()) R.negocio.diseno = cfg.tiendaDiseno || 'clasico';
  // Tiendas Catrachas (directorio público): el negocio lo encendió, tiene Plus (pagado o incluido en la prueba gratis) y ya creó productos propios (o les puso foto a los de ejemplo)
  R.negocio.dir = cfg.dirOn === 'si' && plus_() && rows_('Productos').some(p => p.activo && p.tienda && (!/^EJ\d/.test(String(p.codigo || '')) || p.foto))
    ? { ciudad: cfg.dirCiudad || '', frase: cfg.dirFrase || '' } : null;
  if (d.res && resenasOn_()) R.resenas = resenasPub_(); // solo las pide el generador de Tiendas Catrachas
  // Vic le quitó desde el Panel el enlace «Descubre más tiendas hondureñas» al pie de su tienda (Licencias.catrachas.s)
  if (MULTI_NEGOCIO && NEG && NEG.lic && (parseJ_(NEG.lic.catrachas, {}) || {}).s === 1) R.negocio.sinTC = true;
  // Ahorro de datos (dic-2026): el teléfono del comprador guarda la tienda con su huella («ver»). Si la vuelve a pedir
  // y nada cambió (productos, precios, existencias, ofertas, mesas, citas…), solo se responde «igual»: menos de 1 KB.
  const huellaT = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(Object.assign({}, R, { hoy: '' })), Utilities.Charset.UTF_8)
    .slice(0, 12).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
  if (d.ver && String(d.ver) === huellaT) return { igual: 1, ver: huellaT, hoy: R.hoy };
  R.ver = huellaT;
  return R;
}

// Antes de esperar el candado: el negocio existe, la tienda está abierta y no hay una avalancha de pedidos
/* ---- Comprobante de pago de un pedido en línea ---- */
// Guarda la foto del comprobante (la manda el cliente desde la tienda) y devuelve su dirección
function guardarFoto_(data, nombre, que) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(data || ''));
  if (!m) throw new Error(que + ' debe ser una foto');
  if (m[2].length > 900000) throw new Error(que + ' es muy pesada. Prueba con otra.');
  const f = carpetaFotos_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nombre + '-' + Date.now() + '.jpg'));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return f.getId();
}
const DIAS_FOTOS_RAMO = 7;
// Fotos de referencia de ramos ya entregados o cancelados hace más de 7 días: se borran y queda la fecha
function limpiarFotosRamo_() {
  const lim = diasAtras_(DIAS_FOTOS_RAMO); let n = 0;
  rows_('Pedidos').forEach(p => {
    if (['entregado', 'cancelado'].indexOf(p.estado) < 0 || String(p.actualizado).slice(0, 10) >= lim) return;
    if (/"fotos?"/.test(String(p.items))) { const its = parseJ_(p.items, []); its.forEach(i => { if (i.foto) { borrarFoto_(i.foto); n++; delete i.foto; i.fotoBorrada = 1; } if (i.fotos) { i.fotos.forEach(f => { borrarFoto_(f); n++; }); delete i.fotos; i.fotoBorrada = 1; } }); upsert_('Pedidos', { id: p.id, items: JSON.stringify(its) }); }
    if (String(p.cotiza).indexOf('"fotos"') < 0) return;
    const c = parseJ_(p.cotiza, {}); (c.fotos || []).forEach(id => { borrarFoto_(id); n++; });
    delete c.fotos; c.fotosBorradas = hoy_(); upsert_('Pedidos', { id: p.id, cotiza: JSON.stringify(c) });
  });
  return n;
}
function guardarComprobante_(data, numero) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(data || ''));
  if (!m) throw new Error('El comprobante debe ser una foto o captura');
  if (m[2].length > 900000) throw new Error('La foto del comprobante es muy pesada. Prueba con una captura.');
  const f = carpetaFotos_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'comprobante-' + String(numero || '') + '-' + Date.now() + '.jpg'));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return f.getId();
}
// El cliente manda (o vuelve a mandar) el comprobante de un pedido suyo: se comprueba con su WhatsApp
function pedidoComprobante_(d) {
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p || !tel8_(d.telefono) || tel8_(p.telefono) !== tel8_(d.telefono)) throw new Error('No encontramos ese pedido');
  if (p.estado === 'cancelado' || p.ventaId) throw new Error('Este pedido ya está ' + (p.estado === 'cancelado' ? 'cancelado' : 'cobrado'));
  if (p.pagoEstado === 'ok') throw new Error('El negocio ya confirmó tu pago');
  const c = CacheService.getScriptCache(), k = 'PC_' + (NEG ? NEG.id : '') + p.id, n = Number(c.get(k) || 0);
  if (n >= 5) throw new Error('Ya mandaste varios comprobantes. Escríbele al negocio por WhatsApp.');
  const url = guardarComprobante_(d.foto, p.numero);
  if (p.comprobante && p.comprobante !== url) borrarFoto_(p.comprobante);
  c.put(k, String(n + 1), 21600);
  upsert_('Pedidos', { id: p.id, comprobante: url, pagoEstado: 'revisar', actualizado: ahora_() });
  return { id: p.id, pagoEstado: 'revisar' };
}
const cantTxt_ = n => String(Math.round(Number(n) * 100) / 100);
const RAMO_CATS = ['flores sueltas', 'globos y detalles'];
// El negocio pone el precio del ramo: las flores quedan en 0 (para descontar existencia al cobrar) y una línea «Ramo a tu gusto» lleva el precio
function cotizarRamo_(u, d) {
  req_(u, ['admin','cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p || EST_RAMO.indexOf(p.estado) < 0) throw new Error('Este pedido ya no espera precio');
  const precio = r2_(Number(d.precio) || 0);
  if (!(precio > 0) || precio > 1000000) throw new Error('Escribe el precio del ramo');
  const pc = parseJ_(p.cotiza, {}), its0 = parseJ_(p.items, []);
  const lineas = pc.personal ? [] : its0.filter(i => i.tipo !== 'ramo').map(i => ({ productoId: i.productoId, nombre: i.nombre, cantidad: i.cantidad, precio: 0, total: 0, lista: Number(i.lista !== undefined ? i.lista : i.precio) || 0 }));
  lineas.push({ productoId: '', tipo: 'ramo', nombre: pc.personal ? 'Diseño personalizado · ' + pc.cat + (pc.cant > 1 ? ' (' + pc.cant + ' unidades)' : '') : 'Ramo a tu gusto', cantidad: 1, precio: precio, total: precio });
  const env = Number(p.envio) || 0, cot = Object.assign(parseJ_(p.cotiza, {}), { precio: precio, nota: txt_(d.nota, 300), el: ahora_() });
  const g = upsert_('Pedidos', { id: p.id, items: JSON.stringify(lineas), subtotal: precio, total: r2_(precio + env), estado: 'cotizado', cotiza: JSON.stringify(cot), actualizado: ahora_() });
  g.avisado = autoPedido_(g, 'cotizado');
  g.items = parseJ_(g.items, []); g.anticipoPagado = 0;
  return g;
}
// Floristería: el negocio cambia las flores del ramo (quitar, cambiar cantidad o agregar otras) mientras no esté cobrado
function editarRamo_(u, d) {
  req_(u, ['admin','cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('El pedido no existe');
  if (EST_RAMO.indexOf(p.estado) < 0 && !p.cotiza) throw new Error('Este pedido no es un ramo a tu gusto');
  if (parseJ_(p.cotiza, {}).personal) throw new Error('Un diseño personalizado no tiene flores para editar');
  if (p.ventaId || ['cotizar','cotizado','nuevo','confirmado','listo'].indexOf(p.estado) < 0) throw new Error('Este ramo ya está ' + (p.estado === 'entregado' ? 'cobrado' : p.estado) + ' y no se puede editar');
  const antes = parseJ_(p.items, []), flA = antes.filter(i => i.tipo !== 'ramo'), ramoL = antes.filter(i => i.tipo === 'ramo');
  if (!Array.isArray(d.nombres) || d.nombres.join('|') !== flA.map(i => i.nombre + '×' + i.cantidad).join('|')) throw new Error('El ramo cambió mientras lo editabas. Ábrelo de nuevo.');
  const pm = porId_(rows_('Productos')), conPrecio = !!ramoL.length, nuevas = [], lineas = [];
  const agrega = (pr, op, n, viejo) => {
    if (n < 1) return; if (n > 999) throw new Error('Cantidad no válida en «' + pr.nombre + '»');
    const nom = op ? txt_(pr.nombre + ' (' + op + ')', 240) : pr.nombre, ya = nuevas.find(x => x.productoId === pr.id && x.nombre === nom);
    const lista = viejo ? Number(viejo.lista !== undefined ? viejo.lista : viejo.precio) || 0 : Number(pr.precio) || 0;
    if (ya) { ya.cantidad += n; ya.total = r2_(ya.cantidad * ya.precio); return; }
    nuevas.push(conPrecio ? { productoId: pr.id, nombre: nom, cantidad: n, precio: 0, total: 0, lista: lista } : { productoId: pr.id, nombre: nom, cantidad: n, precio: lista, total: r2_(n * lista) });
  };
  (Array.isArray(d.cantidades) ? d.cantidades : []).slice(0, flA.length).forEach((c, i) => {
    const it = flA[i], n = Math.floor(Number(c) || 0); if (n < 0) throw new Error('Cantidad no válida');
    if (n !== it.cantidad) lineas.push(it.nombre + ': ' + (n ? cantTxt_(it.cantidad) + ' → ' + n : 'quitado'));
    if (!n) return;
    const pr = pm[it.productoId];
    if (pr) agrega(pr, opcionLinea_(it, pm), n, it); else nuevas.push(Object.assign({}, it, { cantidad: n, total: r2_(n * (Number(it.precio) || 0)) }));
  });
  (Array.isArray(d.agregar) ? d.agregar.slice(0, 30) : []).forEach(a => {
    const pr = pm[a.productoId]; if (!pr) throw new Error('Esa flor ya no existe');
    if (RAMO_CATS.indexOf(String(pr.categoria).toLowerCase()) < 0) throw new Error('«' + pr.nombre + '» no es una flor ni un detalle del ramo');
    const n = Math.floor(Number(a.cantidad) || 0), op = txt_(a.opcion, 160);
    if (n > 0) { lineas.push('agregado ' + n + ' ' + pr.nombre + (op ? ' (' + op + ')' : '')); agrega(pr, op, n); }
  });
  if (!lineas.length) throw new Error('No cambiaste nada');
  if (!nuevas.length) throw new Error('El ramo necesita al menos una flor. Si ya no va, elimínalo o recházalo.');
  const items = nuevas.concat(ramoL), subtotal = conPrecio ? r2_(ramoL.reduce((a, i) => a + i.total, 0)) : 0;
  const nota = ((p.nota ? p.nota + ' · ' : '') + 'Flores editadas ' + ahora_().replace('T', ' ').slice(5, 16) + ' por ' + String(u.nombre || '').split(' ')[0] + ': ' + lineas.join('; ')).slice(-1000);
  const upd = { id: p.id, items: JSON.stringify(items), nota: nota, actualizado: ahora_() };
  if (conPrecio) { upd.subtotal = subtotal; upd.total = r2_(subtotal + (Number(p.envio) || 0)); }
  const g = upsert_('Pedidos', upd);
  g.items = parseJ_(g.items, []); g.anticipoPagado = anticipoDe_(p.id); g.cambios = lineas;
  return g;
}
// Eliminar un pedido en línea en cualquier estado (solo el administrador). Si ya se cobró, la venta no se toca.
function eliminarPedido_(u, d) {
  req_(u, ['admin']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('Este pedido ya no existe');
  const pagado = anticipoDe_(p.id), rb = reciboDe_(p);
  if (pagado > 0) throw new Error('Este pedido tiene un anticipo pagado de ' + money_(pagado, config_()) + '. Devuélvelo y anúlalo (en la cuenta del cliente) antes de eliminarlo.');
  if (rb && !rb.liberado && !p.ventaId) throw new Error('Este pedido tiene su factura registrada. Entrégalo o libéralo; o anula primero la compra.');
  if (p.comprobante) borrarFoto_(p.comprobante);
  (parseJ_(p.cotiza, {}).fotos || []).forEach(borrarFoto_);
  parseJ_(p.items, []).forEach(i => { if (i.foto) borrarFoto_(i.foto); (i.fotos || []).forEach(borrarFoto_); });
  if (p.citaId) { const ac = rows_('Agenda').find(x => x.id === p.citaId); if (ac && ac.estado === 'pendiente') upsert_('Agenda', { id: ac.id, estado: 'cancelado', actualizado: ahora_() }); } // su cita deja de ocupar el cupo
  deleteRow_('Pedidos', p.id);
  return { id: p.id, eliminado: true };
}
// El cliente acepta o no el precio desde «Tus pedidos» (se comprueba con su WhatsApp)
function respuestaRamo_(d) {
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p || !tel8_(d.telefono) || tel8_(p.telefono) !== tel8_(d.telefono)) throw new Error('No encontramos ese pedido');
  if (p.estado !== 'cotizado') throw new Error(p.estado === 'cotizar' ? 'La tienda todavía no te manda el precio' : 'Este ramo ya no está esperando tu respuesta');
  const cot = parseJ_(p.cotiza, {});
  if (d.precio !== undefined && r2_(Number(d.precio)) !== r2_(cot.precio)) throw new Error('La tienda cambió el precio. Revísalo de nuevo.');
  const si = !!d.acepta, nota = ((p.nota ? p.nota + ' · ' : '') + (si ? 'Precio aceptado por el cliente' : 'El cliente no aceptó el precio')).slice(-1000);
  upsert_('Pedidos', { id: p.id, estado: si ? 'nuevo' : 'cancelado', nota: nota, actualizado: ahora_() });
  return { id: p.id, estado: si ? 'nuevo' : 'cancelado', total: p.total };
}
// El cliente solo cambia su pedido mientras esté «Recibido» y sin pago de por medio; después lo arregla con la tienda
function bloqueoCliente_(p) {
  if (p.cotiza) return 'Este ramo ya tiene precio. Para cambiarlo, escríbele a la tienda.';
  if (p.ventaId || p.estado !== 'nuevo') return 'Tu pedido ya no se puede cambiar desde aquí. Escríbele a la tienda.';
  if (p.pagoEstado === 'ok' || p.pagoEstado === 'revisar' || anticipoDe_(p.id) > 0) return 'Ya enviaste tu pago. Para cambiar el pedido, escríbele a la tienda.';
  return '';
}
// Huella de los productos del pedido: si cambiaron desde que el cliente los vio, no se guarda sobre algo distinto
const verPedido_ = p => { let h = 7; String(p.items || '').split('').forEach(c => { h = (h * 31 + c.charCodeAt(0)) % 1000000007; }); return String(h); };
// Opción elegida en una línea: el nombre se guardó como «Producto (Talla: M, Color: Negro)»
function opcionLinea_(it, pm) {
  const p = pm[it.productoId], n = String(it.nombre || ''), base = p ? p.nombre + ' (' : '';
  return base && n.indexOf(base) === 0 && n.slice(-1) === ')' ? n.slice(base.length, -1) : '';
}
// El cliente cambia una línea de su pedido (opción y cantidad) o la quita; se comprueba con su WhatsApp, igual que el comprobante
function pedidoClienteEditar_(d) {
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p || !tel8_(d.telefono) || tel8_(p.telefono) !== tel8_(d.telefono)) throw new Error('No encontramos ese pedido');
  const no = bloqueoCliente_(p); if (no) throw new Error(no);
  if (String(d.version || '') !== verPedido_(p)) throw new Error('Tu pedido cambió. Revísalo de nuevo.');
  const c = CacheService.getScriptCache(), k = 'PE_' + (NEG ? NEG.id : '') + p.id, veces = Number(c.get(k) || 0);
  if (veces >= 15) throw new Error('Ya cambiaste varias veces este pedido. Escríbele a la tienda.');
  const cfg = config_(), pm = porId_(rows_('Productos')), sin = cfg.tiendaSinStock === 'si' || cfg.venderSinStock === 'si';
  const antes = parseJ_(p.items, []), ix = Math.floor(Number(d.linea)), it = antes[ix], cant = Math.floor(Number(d.cantidad));
  if (!it || !it.productoId) throw new Error('Tu pedido cambió. Revísalo de nuevo.');
  if (!(cant >= 0) || cant > 999) throw new Error('Cantidad no válida');
  const items = antes.map(x => Object.assign({}, x));
  let detalle;
  if (!cant) {
    if (items.length === 1) throw new Error('Es el único producto del pedido. Si ya no lo quieres, escríbele a la tienda.');
    items.splice(ix, 1); detalle = 'quitó ' + it.nombre; if (it.foto) borrarFoto_(it.foto);
  } else {
    const pr = pm[it.productoId];
    if (!pr || !pr.activo || !pr.tienda) throw new Error('Este producto ya no está en la tienda. Escríbele al negocio.');
    const op = txt_(d.opcion, 160), nom = op ? txt_(pr.nombre + ' (' + op + ')', 240) : pr.nombre;
    const V = varsDe_(pr), vk = V ? varKey_(pr, op) : '';
    if (V && !vk) throw new Error('Elige ' + opsDe_(pr).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + pr.nombre + '»');
    if (nom === it.nombre && cant === it.cantidad) throw new Error('No cambiaste nada');
    if (nom !== it.nombre && opsDe_(pr).length && !op) throw new Error('Elige ' + opsDe_(pr).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + pr.nombre + '»');
    // Otra talla u opción: vale la oferta de hoy o la del día en que pidió, la mejor para el cliente
    const O = ofertas_(), bv = precioVar_(pr, vk), ofN = nom === it.nombre ? Number(it.ofp) || 0 : Math.min(precioHoy_(pr, vk, O), precioHoy_(pr, vk, O, String(p.fecha).slice(0, 10)));
    const nor = nom === it.nombre ? (Number(it.normal) > 0 ? it.normal : it.precio) : bv, precio = ofN > 0 && ofN < nor ? ofN : nor;
    items[ix] = { productoId: pr.id, nombre: nom, cantidad: cant, precio: precio, total: r2_(cant * precio) };
    if (precio < nor) { items[ix].normal = nor; items[ix].ofp = precio; }
    if (it.foto) items[ix].foto = it.foto; // Manualidades: la imagen del cliente sigue con su línea
    const otra = items.findIndex((x, j) => j !== ix && x.productoId === pr.id && x.nombre === nom);
    if (otra >= 0) { items[ix].cantidad += items[otra].cantidad; items[ix].total = r2_(items[ix].cantidad * precio); items.splice(otra, 1); }
    // Existencia: se revisa lo que suma el pedido, como al pedir
    const cuenta = (l, f) => l.reduce((a, x) => a + (f(x) ? x.cantidad : 0), 0), mismo = x => x.productoId === pr.id;
    const ahora = cuenta(items, mismo);
    if (pr.tipo === 'producto' && !sin) {
      const R = reservado_(p.id, pm), libre = Math.floor(dispo_(pr, '', R));
      if (ahora > cuenta(antes, mismo) && libre < ahora) throw new Error(libre > 0 ? 'Solo quedan ' + libre + ' de «' + pr.nombre + '»' : '«' + pr.nombre + '» se agotó');
      if (vk) { const igual = x => mismo(x) && varKey_(pr, x.nombre) === vk, hay = Math.floor(dispo_(pr, vk, R)), va = cuenta(items, igual);
        if (va > cuenta(antes, igual) && hay < va) throw new Error(hay > 0 ? 'Solo quedan ' + hay + ' de «' + pr.nombre + ' (' + vk + ')»' : '«' + pr.nombre + ' (' + vk + ')» se agotó'); }
    }
    detalle = (nom === it.nombre ? '' : it.nombre + ' → ') + nom + ' × ' + cant + (cant !== it.cantidad && nom === it.nombre ? ' (eran ' + it.cantidad + ')' : '');
  }
  repreciarPedido_(items, pm);
  const subtotal = r2_(items.reduce((a, i) => a + i.total, 0));
  const min = Number(cfg.tiendaMinimo) || 0;
  if (min > 0 && subtotal < min) throw new Error('El pedido mínimo es de ' + money_(min, cfg));
  const nota = ((p.nota ? p.nota + ' · ' : '') + 'Cambio del cliente ' + ahora_().replace('T', ' ').slice(5, 16) + ': ' + txt_(detalle.replace(/ · /g, ' '), 200)).slice(-1000);
  c.put(k, String(veces + 1), 21600);
  upsert_('Pedidos', { id: p.id, items: JSON.stringify(items), subtotal: subtotal, total: r2_(subtotal + (Number(p.envio) || 0)), nota: nota, actualizado: ahora_() });
  return { id: p.id, total: r2_(subtotal + (Number(p.envio) || 0)) };
}
// El negocio revisa el comprobante: «ok» anota lo que falta como anticipo (el pedido sale pagado al cobrarlo); «no» le pide otro al cliente
function pedidoPago_(u, d) {
  req_(u, ['admin', 'cajero']);
  const p = rows_('Pedidos').find(x => x.id === d.id);
  if (!p) throw new Error('El pedido no existe');
  if (p.pagoEstado === 'ok' && d.ok) throw new Error('Este pago ya está confirmado');
  if (d.ok) {
    if (p.ventaId || ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) < 0) throw new Error('Este pedido ya está ' + p.estado);
    const falta = r2_(Number(p.total) - anticipoDe_(p.id));
    if (falta > 0.004) anticipoPedido_(u, { id: p.id, monto: falta, metodo: 'Transferencia', tienda: d.tienda });
  }
  const g = upsert_('Pedidos', { id: p.id, pagoEstado: d.ok ? 'ok' : 'no', actualizado: ahora_() });
  g.avisado = autoPedido_(g, d.ok ? 'pagoOk' : 'pagoNo');
  g.items = parseJ_(g.items, []); g.anticipoPagado = anticipoDe_(p.id);
  return g;
}

function pedirLimites_(d) {
  tiendaNeg_(d);
  if (!d.personal && (!Array.isArray(d.items) || !d.items.length)) throw new Error('Tu pedido está vacío');
  const c = CacheService.getScriptCache(), tel = String(d.telefono || '').replace(/\D/g, '');
  if (Number(c.get('PD_' + (NEG ? NEG.id : '') + tel.slice(-8)) || 0) >= 6) throw new Error('Ya hiciste varios pedidos. Si necesitas otro, escríbele al negocio por WhatsApp.');
  if (Number(c.get('PH_' + (NEG ? NEG.id : '')) || 0) >= 150) throw new Error('La tienda está recibiendo muchos pedidos. Intenta de nuevo en unos minutos.');
}

// Carwash: cuántos vehículos ya están apartados para cada día y hora (un carwash con varios lavadores
// puede recibir varios a la misma hora, por eso lo que manda es el cupo que puso el negocio)
// Salón (1.9.139): quiénes atienden (los escribe el salón en Mi tienda en línea; el cliente puede escoger con quién)
function salonPersonal_(cfg) {
  const v = []; String((cfg || config_()).salonPersonal || '').split(/[,\n;]/).map(x => txt_(x, 40)).forEach(x => { if (x && !v.some(y => y.toLowerCase() === x.toLowerCase())) v.push(x); });
  return v.slice(0, 12);
}
const salonCupo_ = cfg => salonPersonal_(cfg).length || Math.max(1, Math.floor(Number(cfg.salonCupo) || 1));
// Citas de cada persona que atiende a cada día y hora: {'2026-12-14 15:00|karla': 1}
function citasPorPersona_() {
  const h = hoy_(), o = {};
  const sumar = (dia, hora, at) => { at = String(at || '').trim().toLowerCase(); if (!dia || !hora || !at || dia < h) return; const k = dia + ' ' + hora + '|' + at; o[k] = (o[k] || 0) + 1; };
  rows_('Pedidos').forEach(p => { if (!p.citaId && ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) >= 0) sumar(p.cita, p.hora, p.atiende); });
  rows_('Agenda').forEach(a => { if (a.tipo === 'cita' && a.estado === 'pendiente' && !a.ventaId) sumar(a.dia, a.hora, a.atiende); });
  return o;
}
// Salón (1.9.140): cada cita ocupa desde su hora hasta que termina (duración de sus servicios)
const hm2m_ = h => { const x = String(h || '').split(':'); return (Number(x[0]) || 0) * 60 + (Number(x[1]) || 0); };
const duraCita_ = v => { const m = Math.floor(Number(v) || 0); return m >= 5 && m <= 480 ? m : 30; };
function salonCitas_() { // [{dia, ini, fin, at}] desde hoy: pedidos sin confirmar y citas pendientes de la Agenda
  const h = hoy_(), l = [];
  const add = (dia, hora, dura, at) => { if (!dia || !/^\d{2}:\d{2}$/.test(String(hora || '')) || dia < h) return; const i = hm2m_(hora); l.push({ dia: dia, ini: i, fin: i + duraCita_(dura), at: String(at || '').trim().toLowerCase() }); };
  rows_('Pedidos').forEach(p => { if (!p.citaId && p.cita && ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) >= 0) add(p.cita, p.hora, p.dura, p.atiende); });
  rows_('Agenda').forEach(a => { if (a.tipo === 'cita' && a.estado === 'pendiente' && !a.ventaId) add(a.dia, a.hora, a.dura, a.atiende); });
  return l;
}
// ¿Cabe una cita de «dura» minutos ese día a esa hora? '' = sí · 'ocupada' = la persona escogida ya tiene cita en ese rato · 'lleno' = no hay cupo
function salonLibre_(citas, dia, hora, dura, at, cupo) {
  const ini = hm2m_(hora), fin = ini + dura, l = citas.filter(c => c.dia === dia && c.ini < fin && c.fin > ini);
  if (at && l.some(c => c.at === at)) return 'ocupada';
  for (let t = ini; t < fin; t += 5) if (l.filter(c => c.ini <= t && c.fin > t).length >= cupo) return 'lleno';
  return '';
}
function citasOcupadas_() {
  const h = hoy_(), o = {};
  const sumar = (dia, hora) => { if (!dia || !hora || dia < h) return; const k = dia + ' ' + hora; o[k] = (o[k] || 0) + 1; };
  rows_('Pedidos').forEach(p => { if (!p.citaId && ['nuevo', 'confirmado', 'listo'].indexOf(p.estado) >= 0) sumar(p.cita, p.hora); });
  rows_('Agenda').forEach(a => { if (a.tipo === 'cita' && a.estado === 'pendiente' && !a.ventaId) sumar(a.dia, a.hora); });
  return o;
}
function pedir_(d) {
  const cfg = tiendaNeg_(d);
  const nombre = txt_(d.nombre, 60), tel = String(d.telefono || '').replace(/\D/g, '');
  // Restaurante: «Comer aquí» desde el QR de la mesa (o escribiendo su número); el WhatsApp es opcional porque está en el local
  const enMesa = d.entrega === 'mesa' && modOn_('mesas');
  if (d.entrega === 'mesa' && !enMesa) throw new Error('Este negocio no recibe pedidos en la mesa');
  const nMesas = enMesa ? zonasMesa_(cfg).reduce((a, z) => a + z.n, 0) : 0, mesaN = enMesa ? String(parseInt(d.mesa, 10) || '') : '';
  if (enMesa && (!mesaN || Number(mesaN) < 1 || Number(mesaN) > nMesas)) throw new Error('Escribe el número de tu mesa (de 1 a ' + nMesas + ')');
  if (nombre.length < (enMesa ? 2 : 3)) throw new Error('Escribe tu nombre');
  if (tel.length < 8 && !(enMesa && !tel)) throw new Error('Escribe tu número de WhatsApp');
  const ent = cfg.tiendaEntrega || 'ambos';
  // Salón (1.9.139): si el pedido trae servicios del salón, el cliente aparta día y hora (y puede escoger con quién)
  // (d.atiende solo lo manda la app 1.9.139 o nueva: una tienda abierta con la versión anterior sigue haciendo pedidos normales)
  const salonCita = d.atiende !== undefined && girosLinea_(cfg).indexOf('belleza') >= 0 && girosLinea_(cfg).indexOf('carwash') < 0 && !enMesa
    && (pmS => (Array.isArray(d.items) ? d.items : []).some(i => { const p = i && typeof i === 'object' ? pmS[i.id] : null; return p && p.tipo === 'servicio'; }))(porId_(rows_('Productos')));
  const lavado = girosLinea_(cfg).indexOf('carwash') >= 0 || salonCita; // carwash: el cliente trae su vehículo; salón: viene a su cita (sin envío ni dirección)
  const entrega = enMesa ? 'mesa' : d.entrega === 'domicilio' && !lavado ? 'domicilio' : 'recoger';
  if (!enMesa && !lavado && ent !== 'ambos' && ent !== entrega) throw new Error(entrega === 'domicilio' ? 'Este negocio no hace entregas a domicilio' : 'Este negocio solo hace entregas a domicilio');
  const direccion = enMesa ? mesaN : lavado ? '' : txt_(d.direccion, 200);
  if (entrega === 'domicilio' && direccion.length < 5) throw new Error('Escribe la dirección de entrega');
  const c = CacheService.getScriptCache(), k = 'PD_' + (NEG ? NEG.id : '') + (tel ? tel.slice(-8) : 'm' + mesaN), n = Number(c.get(k) || 0);
  if (n >= (enMesa ? 15 : 6)) throw new Error(enMesa ? 'Esta mesa ya hizo muchos pedidos. Pídele lo que falte al mesero.' : 'Ya hiciste varios pedidos. Si necesitas otro, escríbele al negocio por WhatsApp.');
  const pm = porId_(rows_('Productos'));
  // «Arma tu ramo»: el cliente pide precio; la existencia y el precio los revisa el negocio al cotizar
  const personal = !!d.personal, ramo = !!d.ramo || personal;
  const linP = girosLinea_(cfg), todosP = girosActivos_(cfg);
  if (d.ramo && linP.indexOf('floristeria') < 0) throw new Error('Esta tienda no arma ramos a tu gusto');
  if (personal && linP.indexOf('manualidades') < 0) throw new Error('Esta tienda no hace diseños personalizados');
  // «Pide tu diseño personalizado» (manualidades): qué quiere, cuántos, fotos de ejemplo; el negocio pone el precio total
  const pers = personal ? { personal: 1, cat: txt_(d.categoria, 40) || 'Otro', desc: txt_(d.descripcion, 500), cant: Math.floor(Number(d.cantidad) || 1) } : null;
  if (pers && pers.desc.length < 5) throw new Error('Describe lo que quieres que te hagamos');
  if (pers && (pers.cant < 1 || pers.cant > 999)) throw new Error('Cantidad no válida');
  const presupuesto = ramo ? r2_(Math.max(0, Number(d.presupuesto) || 0)) : 0;
  if (ramo && !(presupuesto > 0)) throw new Error('Escribe tu presupuesto');
  const sin = ramo || cfg.tiendaSinStock === 'si' || cfg.venderSinStock === 'si';
  const lista = personal ? [] : Array.isArray(d.items) ? d.items.slice(0, 40) : [];
  const items = [], suma = {}, sumaV = {}, R = sin ? {} : reservado_('', pm);
  const conCompras = linP.indexOf('compras') >= 0 && Number(cfg.comprasCambio) > 0;
  let anticipo = 0, fotos = 0;
  lista.forEach(i => {
    // Compras en línea: el cliente pega el enlace del artículo y su precio en dólares; el precio en lempiras se calcula aquí
    if (i && i.id === '_compra') {
      if (!conCompras) throw new Error('Esta tienda no recibe compras por enlace');
      const enlace = txt_(i.enlace, 400), usd = r2_(Number(i.usd) || 0), cant = Math.floor(Number(i.cantidad) || 0);
      if (enlace.length < 4) throw new Error('Escribe el código del artículo o pega el enlace');
      if (!(usd > 0) || usd > 5000) throw new Error('Escribe el precio en dólares que muestra la página');
      if (cant < 1 || cant > 50) throw new Error('Cantidad no válida en una compra por enlace');
      const det = [i.talla ? 'Talla: ' + txt_(i.talla, 20) : '', i.color ? 'Color: ' + txt_(i.color, 30) : '', i.nota ? 'Nota: ' + txt_(i.nota, 80) : ''].filter(Boolean).join(', ');
      const precio = precioCompra_(usd, cfg), total = r2_(precio * cant);
      const fs = (Array.isArray(i.fotos) ? i.fotos : []).filter(f => /^data:image\//.test(String(f))).slice(0, 2).filter(() => fotos < 6 && ++fotos);
      items.push(Object.assign({ productoId: '', tipo: 'compra', enlace: enlace, usd: usd, nombre: txt_('Compra en línea' + (det ? ' (' + det + ')' : ''), 240), cantidad: cant, precio: precio, total: total }, fs.length ? { _fotos: fs } : {}));
      anticipo = r2_(anticipo + total * Math.max(0, Math.min(100, Number(cfg.comprasAnticipo) || 0)) / 100);
      return;
    }
    const p = i && typeof i === 'object' ? pm[i.id] : null, cant = Math.floor(Number(i && i.cantidad) || 0);
    if (!p || !p.activo || !p.tienda || linP.indexOf(giroDeProd_(p, todosP)) < 0) throw new Error('Uno de los productos ya no está disponible. Actualiza la página.');
    if (d.ramo && RAMO_CATS.indexOf(String(p.categoria).toLowerCase()) < 0) throw new Error('«' + p.nombre + '» no se puede elegir para armar un ramo');
    if (cant < 1 || cant > 999) throw new Error('Cantidad no válida en «' + p.nombre + '»');
    suma[p.id] = (suma[p.id] || 0) + cant;
    if (p.tipo === 'producto' && !sin && dispo_(p, '', R) < suma[p.id]) { const q = Math.floor(dispo_(p, '', R)); throw new Error(q > 0 ? 'Solo quedan ' + q + ' de «' + p.nombre + '»' : '«' + p.nombre + '» se agotó'); }
    const op = txt_(i.opcion, 160), nom = op ? txt_(p.nombre + ' (' + op + ')', 240) : p.nombre;
    const V = varsDe_(p), vk = V ? varKey_(p, op) : '';
    if (V && !vk && !d.ramo) throw new Error('Elige ' + opsDe_(p).map(o => o.n.toLowerCase()).join(' y ') + ' de «' + p.nombre + '»');
    if (vk) { const kk = p.id + SEPV + vk; sumaV[kk] = (sumaV[kk] || 0) + cant; const hay = Math.floor(dispo_(p, vk, R));
      if (p.tipo === 'producto' && !sin && hay < sumaV[kk]) throw new Error(hay > 0 ? 'Solo quedan ' + hay + ' de «' + p.nombre + ' (' + vk + ')»' : '«' + p.nombre + ' (' + vk + ')» se agotó'); }
    const pu = precioVar_(p, vk);
    if (giroDeProd_(p, girosActivos_(cfg)) === 'recargas' && !/ID de jugador:\s*\S/i.test(op)) throw new Error('Escribe tu ID de jugador para «' + p.nombre + '»');
    const ya = items.find(x => x.productoId === p.id && x.nombre === nom);
    if (ya) { ya.cantidad += cant; ya.total = r2_(ya.cantidad * ya.precio); }
    else items.push({ productoId: p.id, nombre: nom, cantidad: cant, precio: pu, total: r2_(cant * pu), _vk: vk, _foto: i.foto && fotos < 5 ? (fotos++, i.foto) : '' });
  });
  if (pers) items.push({ productoId: '', tipo: 'diseno', nombre: 'Diseño personalizado · ' + pers.cat, cantidad: pers.cant, precio: 0, total: 0 });
  if (!items.length) throw new Error('Tu pedido está vacío');
  if (!ramo) ponerPrecios_(items, pm, suma, ofertas_()); else items.forEach(i => { delete i._vk; }); // oferta y precio por cantidad (un ramo lo cotiza el negocio)
  const subtotal = r2_(items.reduce((a, i) => a + i.total, 0));
  const min = Number(cfg.tiendaMinimo) || 0;
  if (min > 0 && !ramo && subtotal < min) throw new Error('El pedido mínimo es de ' + money_(min, cfg));
  const envio = entrega === 'domicilio' ? r2_(Number(cfg.tiendaEnvio) || 0) : 0;
  const pagos = String(cfg.tiendaPagos || 'Efectivo').split(',');
  const pago = enMesa ? 'En la mesa' : pagos.indexOf(d.pago) >= 0 ? d.pago : pagos[0];
  let cli = tel ? rows_('Clientes').find(x => tel8_(x.telefono) && tel8_(x.telefono) === tel.slice(-8)) : { id: '' };
  if (!cli) {
    const t8 = tel.slice(-8);
    cli = upsert_('Clientes', { nombre: nombre, telefono: tel.length === 8 || (tel.length === 11 && tel.indexOf('504') === 0) ? t8.slice(0, 4) + '-' + t8.slice(4) : '+' + tel,
      direccion: direccion, notas: 'Se registró en la tienda en línea', activo: true, limite: 0, creado: ahora_() });
  } else if (entrega === 'domicilio' && direccion && !cli.direccion && cli.id) {
    upsert_('Clientes', { id: cli.id, direccion: direccion });
  }
  // Carwash: el cliente aparta día y hora y dice qué vehículo trae
  const conCita = girosLinea_(cfg).indexOf('carwash') >= 0 || salonCita; // solo si el carwash se muestra en la tienda en línea (igual que la pantalla del comprador)
  const cita = conCita && /^\d{4}-\d{2}-\d{2}$/.test(String(d.cita || '')) ? String(d.cita) : '';
  if (conCita && !cita) throw new Error(salonCita ? 'Elige el día de tu cita' : 'Elige el día en que traes tu vehículo');
  if (cita && (cita < hoy_() || cita > diasAtras_(-60))) throw new Error('Elige un día entre hoy y los próximos 60 días');
  const hora = cita && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(d.hora || '')) ? String(d.hora) : '';
  if (cita && !hora) throw new Error(salonCita ? 'Elige la hora de tu cita' : 'Elige la hora a la que traes tu vehículo');
  if (cita && cita === hoy_() && hora <= ahora_().slice(11, 16)) throw new Error('Esa hora ya pasó. Elige otra hora, por favor.');
  const vehiculo = cita && !salonCita ? txt_(d.vehiculo, 80) : '', placa = cita && !salonCita ? txt_(d.placa, 20) : '';
  if (cita && !salonCita && vehiculo.length < 2) throw new Error('Escribe qué vehículo traes');
  // Salón: con quién (opcional, de la lista del salón); cada persona atiende una cita por hora y el total no pasa del cupo
  let atiende = '', dura = '';
  if (salonCita) { const per = salonPersonal_(cfg), q = String(d.atiende || '').trim().toLowerCase();
    if (q) { atiende = per.find(x => x.toLowerCase() === q) || ''; if (!atiende) throw new Error('Elige con quién te atiendes de la lista, por favor.'); }
    // 1.9.140: la cita dura lo que suman sus servicios (30 min cada uno si el salón no puso la duración)
    const min = Math.min(480, items.reduce((a, i) => { const p = i.productoId ? pm[i.productoId] : null; return a + (p && p.tipo === 'servicio' ? duraCita_(p.dura) * (Number(i.cantidad) || 1) : 0); }, 0) || 30);
    dura = String(min);
    if (cfg.tiendaCierra && /^\d{2}:\d{2}$/.test(cfg.tiendaCierra) && hm2m_(hora) + min > hm2m_(cfg.tiendaCierra)) throw new Error('Tu cita terminaría después de que cerramos. Elige una hora más temprano, por favor.');
    const lib = salonLibre_(salonCitas_(), cita, hora, min, q && atiende ? q : '', salonCupo_(cfg));
    if (lib === 'ocupada') throw new Error(atiende + ' ya tiene una cita en ese horario. Elige otra hora o a otra persona, por favor.');
    if (lib === 'lleno') throw new Error('Esa hora ya se llenó. Elige otra, por favor.'); }
  // Varios lavadores pueden atender a la misma hora: el tope lo pone el negocio (citaCupo)
  if (cita && !salonCita) { const cl = cupoLav_(cita), cupo = cl !== null ? cl : Math.max(1, Math.floor(Number(cfg.citaCupo) || 3));
    if (cupo <= 0) throw new Error('Ese día no atendemos. Elige otro, por favor.');
    if ((citasOcupadas_()[cita + ' ' + hora] || 0) >= cupo) throw new Error('Esa hora ya se llenó. Elige otra, por favor.'); }
  const numP = siguiente_('P'), comp = d.comprobante ? guardarComprobante_(d.comprobante, numP) : '';
  // «Arma tu ramo» (2 fotos) y diseño personalizado (3): fotos de referencia; se borran solas 7 días después de entregado o cancelado
  const fotosRef = ramo && Array.isArray(d.fotos) ? d.fotos.slice(0, personal ? 3 : 2).map((f, i) => guardarFoto_(f, (personal ? 'diseno-' : 'ramo-') + numP + '-' + (i + 1), 'La foto de referencia')) : [];
  // Manualidades: la imagen que el cliente sube en un producto («Personalízalo») va en esa línea del pedido
  items.forEach((it, i) => { if (it._foto) it.foto = guardarFoto_(it._foto, 'pers-' + numP + '-' + (i + 1), 'Tu imagen'); delete it._foto;
    if (it._fotos) it.fotos = it._fotos.map((f, k) => guardarFoto_(f, 'art-' + numP + '-' + (i + 1) + '-' + (k + 1), 'La foto del artículo')); delete it._fotos; });
  const cotizaIni = pers ? Object.assign(pers, { fotos: fotosRef }) : fotosRef.length ? { fotos: fotosRef } : null;
  const p = upsert_('Pedidos', { comprobante: comp, pagoEstado: comp ? 'revisar' : '', numero: numP, fecha: ahora_(), nombre: nombre, telefono: tel, clienteId: cli.id, entrega: entrega, direccion: direccion,
    pago: pago, items: JSON.stringify(items), subtotal: ramo ? 0 : subtotal, envio: envio, total: ramo ? 0 : r2_(subtotal + envio), estado: ramo ? 'cotizar' : 'nuevo', ventaId: '', nota: txt_(d.nota, 300), presupuesto: presupuesto, cotiza: cotizaIni ? JSON.stringify(cotizaIni) : '', actualizado: ahora_(), anticipo: Math.ceil(anticipo),
    cita: cita, hora: hora, vehiculo: vehiculo, placa: placa, citaId: '', atiende: atiende, dura: dura });
  c.put(k, String(n + 1), 21600);
  const kh = 'PH_' + (NEG ? NEG.id : ''); c.put(kh, String(Number(c.get(kh) || 0) + 1), 3600);
  // Chat del pedido: el que ya tiene el cliente en este teléfono (si es de su mismo número) o uno nuevo; ahí le llegan los avisos automáticos
  let chatClave = '';
  if (cfg.tiendaChat !== 'no' && !enMesa && tel.length >= 8) {
    try {
      let ch = d.chatClave ? rows_('Chats').find(x => x.clave === String(d.chatClave) && tel8_(x.telefono) === tel.slice(-8)) : null;
      if (ch) upsert_('Pedidos', { id: p.id, chatId: ch.id }); else ch = chatDePedido_(p);
      p.chatId = ch ? ch.id : '';
      chatClave = ch ? ch.clave : '';
      if (ch && !ramo) autoPedido_(p, 'recibido');
      else if (ch && ramo) autoMensaje_(cfg.autoRecibido !== 'no' && cfg.tienda === 'si' ? ch : null, plantilla_('¡Gracias {cliente}! Recibimos tu solicitud {numero}. Te mandamos el precio por aquí.', { cliente: nombre.split(' ')[0], numero: p.numero }));
    } catch (e) { chatClave = ''; }
  }
  return { chatClave: chatClave, id: p.id, numero: p.numero, fecha: p.fecha, total: p.total, subtotal: ramo ? 0 : subtotal, ramo: ramo, personal: personal, presupuesto: presupuesto, envio: envio, descuento: descuentoCant_(items), oferta: items.some(i => i.ofp) ? 1 : 0, items: items, entrega: entrega, pago: pago, anticipo: p.anticipo || 0, diasCompra: anticipo ? cfg.comprasDias : '', cita: cita, hora: hora, atiende: atiende, dura: dura, vehiculo: vehiculo, placa: placa,
    negocio: cfg.nombre, telefonoNegocio: cfg.telefono, datosPago: pago === 'Transferencia' ? cfg.tiendaDatosPago : pago === 'Tigo Money' ? cfg.tiendaTigo : '', enlacePago: pago === 'Tarjeta' ? cfg.tiendaEnlacePago || '' : '' };
}

/* ===================== MENSAJES DIRECTOS (tienda ↔ negocio) =====================
 * El cliente escribe desde la tienda en línea y el negocio responde desde el programa.
 * Cada conversación tiene una clave que solo guarda el teléfono del cliente (nadie más la puede leer).
 * Las conversaciones sin mensajes nuevos en 2 meses se borran solas (una revisión al día).
 */
const DIAS_CHAT = 60;
function venceChat_(ultimo) { return Utilities.formatDate(new Date((msDeLocal_(ultimo) || Date.now()) + DIAS_CHAT * 86400000), TZ, 'yyyy-MM-dd'); }
function mensajesDe_(id) { return rows_('Mensajes').filter(m => m.chatId === id).sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0); }
function chatPublico_(c) {
  return { nombre: c.nombre, producto: c.producto, productoId: c.productoId, vence: venceChat_(c.ultimo),
    mensajes: mensajesDe_(c.id).map(m => { const o = { id: m.id, de: m.de, texto: m.texto, fecha: m.fecha }; if (m.usuarioId === AUTO_ID) o.auto = true; return o; }) };
}
function chatLimites_(d) {
  const cfg = tiendaNeg_(d);
  if (cfg.tiendaChat === 'no') throw new Error('Este negocio no recibe mensajes por aquí. Escríbele por WhatsApp.');
  const c = CacheService.getScriptCache(), nid = NEG ? NEG.id : '', tel = String(d.telefono || d.clave || '').replace(/[^0-9a-z]/gi, '').slice(-12);
  if (Number(c.get('CM_' + nid + tel) || 0) >= 40) throw new Error('Enviaste muchos mensajes seguidos. Espera un rato o escríbele al negocio por WhatsApp.');
  if (Number(c.get('CN_' + nid) || 0) >= 400) throw new Error('El negocio está recibiendo muchos mensajes. Intenta de nuevo en unos minutos.');
}
function chatEnviar_(d) {
  const cfg = tiendaNeg_(d);
  if (cfg.tiendaChat === 'no') throw new Error('Este negocio no recibe mensajes por aquí. Escríbele por WhatsApp.');
  const texto = String(d.texto || '').replace(/[⟦⟧]/g, '').trim().replace(/\n{3,}/g, '\n\n').slice(0, 600);
  if (!texto) throw new Error('Escribe tu mensaje');
  let c = d.clave ? rows_('Chats').find(x => x.clave === String(d.clave)) : null;
  const nuevoChat = !c || !mensajesDe_(c.id).some(m => m.de === 'cliente');
  const f = ahora_(), prod = d.productoId ? rows_('Productos').find(x => x.id === d.productoId && x.activo && x.tienda) : null;
  if (!c) {
    const nombre = txt_(d.nombre, 60); let tel = String(d.telefono || '').replace(/\D/g, '');
    if (nombre.length < 3) throw new Error('Escribe tu nombre');
    if (tel.length < 8) throw new Error('Escribe tu número de WhatsApp');
    if (tel.length === 8) tel = '504' + tel;
    const cli = rows_('Clientes').find(x => tel8_(x.telefono) && tel8_(x.telefono) === tel.slice(-8));
    c = upsert_('Chats', { telefono: tel, nombre: nombre, clienteId: cli ? cli.id : '', clave: Utilities.getUuid().replace(/-/g, ''), productoId: '', producto: '',
      ultimo: f, ultimoTexto: '', deCliente: true, sinLeer: 0, creado: f });
  }
  // Referencia de lo que pregunta (producto o cotización): va al inicio del mensaje entre ⟦ ⟧ y la app la muestra como etiqueta
  let ref = '';
  if (prod && d.ref) ref = '🛍️ ' + prod.nombre + ' · ' + money_(precioHoy_(prod, '', ofertas_()), cfg);
  const ped = d.pedidoId ? rows_('Pedidos').find(x => x.id === d.pedidoId && tel8_(x.telefono) && tel8_(x.telefono) === tel8_(c.telefono)) : null;
  const esDis = ped && parseJ_(ped.cotiza, {}).personal;
  if (ped && d.ref) ref = (esDis ? '✨ Cotización de diseño ' : ped.cotiza || EST_RAMO.indexOf(ped.estado) >= 0 ? '💐 Cotización de ramo ' : '🧾 Pedido ') + ped.numero + (ped.estado === 'cotizar' ? ' · esperando precio' : ' · ' + money_(ped.total, cfg));
  upsert_('Mensajes', { chatId: c.id, de: 'cliente', texto: (ref ? '⟦' + ref + '⟧' : '') + texto, usuarioId: '', fecha: f });
  const upd = { id: c.id, ultimo: f, ultimoTexto: texto.slice(0, 120), deCliente: true, sinLeer: (Number(c.sinLeer) || 0) + 1 };
  if (prod) { upd.productoId = prod.id; upd.producto = prod.nombre; }
  else if (ped) { upd.productoId = ''; upd.producto = (esDis ? 'Diseño ' : ped.cotiza || EST_RAMO.indexOf(ped.estado) >= 0 ? 'Cotización ' : 'Pedido ') + ped.numero; }
  c = upsert_('Chats', upd);
  c = autoRespuesta_(c, cfg, nuevoChat) || c;
  const cs = CacheService.getScriptCache(), nid = NEG ? NEG.id : '', k1 = 'CM_' + nid + String(d.telefono || d.clave || '').replace(/[^0-9a-z]/gi, '').slice(-12), k2 = 'CN_' + nid;
  cs.put(k1, String(Number(cs.get(k1) || 0) + 1), 3600); cs.put(k2, String(Number(cs.get(k2) || 0) + 1), 3600);
  return Object.assign(chatPublico_(c), { clave: c.clave });
}
function chatVer_(d) {
  tiendaNeg_(d);
  const c = d.clave ? rows_('Chats').find(x => x.clave === String(d.clave)) : null;
  return c ? chatPublico_(c) : { borrado: true };
}
function chatAdmin_(c) {
  const o = Object.assign({}, c); delete o.clave; o.vence = venceChat_(c.ultimo); return o;
}
function chats_(u) {
  req_(u, ['admin', 'cajero']);
  if (config_().sysChats !== hoy_()) { try { lock_(() => limpiarChats_()); } catch (e) {} }
  return rows_('Chats').filter(c => c.ultimoTexto || c.deCliente).sort((a, b) => a.ultimo < b.ultimo ? 1 : a.ultimo > b.ultimo ? -1 : 0).map(chatAdmin_);
}
function chat_(u, d) {
  req_(u, ['admin', 'cajero']);
  let c = rows_('Chats').find(x => x.id === d.id);
  if (!c) throw new Error('Esta conversación ya no existe (se borra a los 2 meses)');
  if (c.sinLeer > 0) c = upsert_('Chats', { id: c.id, sinLeer: 0 });
  const us = porId_(rows_('Usuarios')), p = c.productoId ? rows_('Productos').find(x => x.id === c.productoId) : null;
  return { chat: chatAdmin_(c), mensajes: mensajesDe_(c.id).map(m => Object.assign(m, { quien: m.usuarioId && us[m.usuarioId] ? us[m.usuarioId].nombre : '', auto: m.usuarioId === AUTO_ID })),
    producto: p ? { id: p.id, nombre: p.nombre, precio: p.precio, stock: p.tipo === 'producto' ? p.stock : null, icono: p.icono, foto: p.foto, categoria: p.categoria } : null };
}
function chatResponder_(u, d) {
  req_(u, ['admin', 'cajero']);
  const c = rows_('Chats').find(x => x.id === d.id);
  if (!c) throw new Error('Esta conversación ya no existe (se borra a los 2 meses)');
  const texto = String(d.texto || '').trim().slice(0, 600);
  if (!texto) throw new Error('Escribe tu respuesta');
  const f = ahora_();
  upsert_('Mensajes', { chatId: c.id, de: 'negocio', texto: texto, usuarioId: u.id, fecha: f });
  upsert_('Chats', { id: c.id, ultimo: f, ultimoTexto: texto.slice(0, 120), deCliente: false, sinLeer: 0 });
  return chat_(u, d);
}
function chatBorrar_(u, d) {
  req_(u, ['admin']);
  if (!rows_('Chats').some(x => x.id === d.id)) throw new Error('Esta conversación ya no existe');
  reescribir_('Mensajes', rows_('Mensajes').filter(m => m.chatId !== d.id));
  reescribir_('Chats', rows_('Chats').filter(c => c.id !== d.id));
  return true;
}
/* ===================== MENSAJES AUTOMÁTICOS (tienda → comprador) =====================
 * Cuando el negocio cambia un pedido (confirmar, listo, pago, cancelar, precio de un ramo), la tienda le escribe sola
 * al comprador en el chat de la tienda. Cada pedido queda ligado a su conversación (Pedidos.chatId): se crea al pedir,
 * vacía, y no sale en Mensajes hasta que tenga un mensaje. El negocio enciende o apaga cada aviso y edita los textos.
 * Los mensajes automáticos se guardan como del negocio, con usuarioId «auto».
 */
const AUTO_ID = 'auto';
const AUTO_TIPOS = { recibido: ['autoRecibido', 'msjAutoRecibido'], cotizado: ['autoCotizado', 'msjAutoCotizado'], confirmado: ['autoConfirmado', 'msjAutoConfirmado'],
  listo: ['autoListo', 'msjAutoListo'], pagoOk: ['autoPago', 'msjAutoPagoOk'], pagoNo: ['autoPago', 'msjAutoPagoNo'], cancelado: ['autoCancelado', 'msjAutoCancelado'],
  camino: ['autoCamino', 'msjAutoCamino'], llego: ['autoLlego', 'msjAutoLlego'], apartado: ['autoApartado', 'msjAutoApartado'] };
function plantilla_(t, o) { return String(t || '').replace(/\{(\w+)\}/g, (m, k) => o[k] !== undefined ? o[k] : m); }
function autoTexto_(t) { return String(t || '').replace(/[⟦⟧]/g, '').replace(/\s+([.,!?])/g, '$1').replace(/ {2,}/g, ' ').trim().slice(0, 600); }
// Escribe un mensaje del negocio (automático) en una conversación y la pone de primera en la lista
function autoMensaje_(c, texto) {
  texto = autoTexto_(texto); if (!c || !texto) return null;
  const f = ahora_();
  upsert_('Mensajes', { chatId: c.id, de: 'negocio', texto: texto, usuarioId: AUTO_ID, fecha: f });
  return upsert_('Chats', { id: c.id, ultimo: f, ultimoTexto: texto.slice(0, 120), deCliente: c.deCliente && Number(c.sinLeer) > 0, sinLeer: Number(c.sinLeer) || 0 });
}
// Conversación del pedido: la que trae ligada o, si se borró, una nueva con el teléfono del pedido
function chatDePedido_(p) {
  let c = p.chatId ? rows_('Chats').find(x => x.id === p.chatId) : null;
  if (c) return c;
  const tel = String(p.telefono || '').replace(/\D/g, '');
  if (tel.length < 8) return null;
  const f = ahora_();
  c = upsert_('Chats', { telefono: tel.length === 8 ? '504' + tel : tel, nombre: txt_(p.nombre, 60), clienteId: p.clienteId || '', clave: Utilities.getUuid().replace(/-/g, ''), productoId: '', producto: 'Pedido ' + p.numero,
    ultimo: f, ultimoTexto: '', deCliente: false, sinLeer: 0, creado: f });
  upsert_('Pedidos', { id: p.id, chatId: c.id });
  p.chatId = c.id;
  return c;
}
// Avisa al comprador en el chat según lo que pasó con su pedido. Devuelve true si se mandó el mensaje.
function autoPedido_(p, tipo, extra) {
  try {
    const cfg = config_(), t = AUTO_TIPOS[tipo];
    if (!t || !p || cfg.tienda !== 'si' || cfg.tiendaChat === 'no' || cfg[t[0]] === 'no' || p.entrega === 'mesa' || p.origen) return false; // anotado en el negocio: se le avisa por WhatsApp
    const c = chatDePedido_(p); if (!c) return false;
    const listoTxt = p.entrega === 'domicilio' ? 'Va en camino 🛵' : 'Puedes pasar a recogerlo.';
    const o = { cliente: String(p.nombre || '').split(' ')[0], numero: p.numero, total: money_(p.total, cfg), negocio: cfg.nombre || '', entrega: listoTxt,
      motivo: extra && extra.motivo ? ' Motivo: ' + txt_(extra.motivo, 120) + '.' : '',
      vence: extra && extra.vence ? fechaTxt_(extra.vence) : '', saldo: money_(extra && extra.saldo !== undefined ? extra.saldo : p.total, cfg) };
    return !!autoMensaje_(c, plantilla_(cfg[t[1]] || CONFIG_DEF[t[1]], o));
  } catch (e) { return false; }
}
// ¿El negocio está abierto ahora? (con el horario de «Mi tienda en línea»). Si está cerrado, dice cuándo abre.
function abiertoAhora_(cfg) {
  if (!cfg.tiendaAbre || !cfg.tiendaCierra) return null;
  const a = ahora_(), hm = a.slice(11, 16), dia = new Date(Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))).getUTCDay();
  const dias = String(cfg.tiendaDias || '1,2,3,4,5,6').split(',').map(Number);
  const h12 = t => { const h = Number(t.slice(0, 2)), m = t.slice(3, 5); return (h % 12 || 12) + ':' + m + (h < 12 ? ' a. m.' : ' p. m.'); };
  if (dias.indexOf(dia) >= 0 && hm >= cfg.tiendaAbre && hm < cfg.tiendaCierra) return { on: true };
  if (dias.indexOf(dia) >= 0 && hm < cfg.tiendaAbre) return { on: false, abre: 'Abrimos hoy a las ' + h12(cfg.tiendaAbre) };
  const NOM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  for (let i = 1; i <= 7; i++) { const dd = (dia + i) % 7; if (dias.indexOf(dd) >= 0) return { on: false, abre: 'Abrimos ' + (i === 1 ? 'mañana' : 'el ' + NOM[dd]) + ' a las ' + h12(cfg.tiendaAbre) }; }
  return { on: false, abre: 'Pronto abrimos' };
}
// Respuesta sola al mensaje del cliente: fuera de horario (una vez cada 6 horas por conversación) o bienvenida al primer mensaje
function autoRespuesta_(c, cfg, nuevo) {
  try {
    const o = { cliente: String(c.nombre || '').split(' ')[0], negocio: cfg.nombre || '' };
    if (cfg.autoCerrado !== 'no') {
      const ab = abiertoAhora_(cfg);
      if (ab && !ab.on) {
        const cs = CacheService.getScriptCache(), k = 'AC_' + (NEG ? NEG.id : '') + c.id;
        if (cs.get(k)) return null;
        cs.put(k, '1', 21600);
        o.abre = ab.abre;
        return autoMensaje_(c, plantilla_(cfg.msjAutoCerrado || CONFIG_DEF.msjAutoCerrado, o));
      }
    }
    if (nuevo && cfg.autoBienvenida === 'si') return autoMensaje_(c, plantilla_(cfg.msjAutoBienvenida || CONFIG_DEF.msjAutoBienvenida, o));
  } catch (e) {}
  return null;
}
// Borra las conversaciones sin mensajes en los últimos 2 meses (una vez al día)
function limpiarChats_(forzar) {
  const h = hoy_();
  if (!forzar && config_().sysChats === h) return 0;
  guardarConfig_({ sysChats: h });
  try { limpiarFotosRamo_(); } catch (e) {}
  const lim = diasAtras_(DIAS_CHAT), chats = rows_('Chats');
  const viejos = new Set(chats.filter(c => String(c.ultimo).slice(0, 10) < lim).map(c => c.id));
  if (!viejos.size) return 0;
  reescribir_('Mensajes', rows_('Mensajes').filter(m => !viejos.has(m.chatId)));
  reescribir_('Chats', chats.filter(c => !viejos.has(c.id)));
  return viejos.size;
}
// Vuelve a escribir toda la hoja con las filas que quedan (más rápido que borrar fila por fila)
function reescribir_(name, objs) {
  const s = sh_(name), h = SCHEMA[name], n = s.getLastRow();
  if (n > 1) s.getRange(2, 1, n - 1, h.length).clearContent();
  if (objs.length) s.getRange(2, 1, objs.length, h.length).setValues(objs.map(o => h.map(k => cell_(o[k], k))));
  invalidar_(name);
}

function misPedidos_(d) {
  tiendaNeg_(d);
  const t8 = tel8_(d.telefono);
  const ids = Array.isArray(d.ids) ? d.ids.slice(0, 50) : [];
  if (!t8 || !ids.length) return [];
  const l = rows_('Pedidos').filter(p => ids.indexOf(p.id) >= 0 && tel8_(p.telefono) === t8);
  const pm = d.historial || l.some(p => p.estado === 'nuevo') ? porId_(rows_('Productos')) : {};
  const ag = l.some(p => p.citaId) ? porId_(rows_('Agenda')) : {}, resOn = l.some(resenaPuede_) && resenasOn_();
  return l.map(p => { const its = parseJ_(p.items, []), o = { id: p.id, numero: p.numero, fecha: p.fecha, estado: p.estado, total: p.total, entrega: p.entrega, pago: p.pago, pagoEstado: p.pagoEstado || '', items: its.length };
      // Carwash: su cita (día y hora) y, si se liberó un espacio, la invitación a pasar antes
      const ca = p.citaId && ag[p.citaId]; if (ca) o.cita = { dia: ca.dia, hora: ca.hora, horaOrig: ca.horaOrig || '', horaNueva: ca.adelanto === 'invitado' ? ca.horaNueva || '' : '', adelanto: ca.adelanto || '', estado: ca.estado, vehiculo: p.vehiculo || '', placa: p.placa || '', atiende: ca.atiende || '', dura: p.vehiculo ? '' : ca.dura || '' };
      else if (p.cita && p.hora) o.cita = { dia: p.cita, hora: p.hora, estado: 'porConfirmar', atiende: p.atiende || '', vehiculo: p.vehiculo || '', dura: p.dura || '' }; // 1.9.139: apartada, falta que el negocio la confirme
      // Solo un pedido que el cliente todavía puede cambiar lleva sus productos y su versión
      if (EST_RAMO.indexOf(p.estado) >= 0 || p.cotiza) { o.ramo = true; o.presupuesto = Number(p.presupuesto) || 0; o.envio = p.envio; o.cotiza = parseJ_(p.cotiza, null); if (o.cotiza && o.cotiza.personal) { o.personal = true; o.desc = o.cotiza.desc; o.cat = o.cotiza.cat; o.cant = o.cotiza.cant; } o.flores = o.personal ? [] : its.filter(i => i.tipo !== 'ramo').map(i => cantTxt_(i.cantidad) + ' ' + String(i.nombre).replace(/ \(([^()]*)\)$/, (m, x) => ' ' + x.replace(/[^,:]+: /g, ''))); }
      if (!bloqueoCliente_(p)) { o.editable = true; o.version = verPedido_(p); o.lineas = its.map(i => ({ id: i.productoId || '', nombre: i.nombre, opcion: opcionLinea_(i, pm), cantidad: i.cantidad, precio: i.precio, normal: Number(i.normal) || 0, ofp: Number(i.ofp) || 0, total: i.total })); }
      if (resOn && resenaPuede_(p)) { const rs = resenaDe_(p.ventaId, p.id); o.resena = rs && rs.estado !== 'pedida' ? 'ya' : 'si'; }
      // Historial: lo que el cliente pidió en cada pedido
      if (d.historial) { o.subtotal = p.subtotal; o.envio = p.envio; o.detalle = its.map(i => ({ id: i.productoId || '', nombre: i.nombre, opcion: opcionLinea_(i, pm), cantidad: i.cantidad, precio: i.precio, normal: Number(i.normal) || 0, ofp: Number(i.ofp) || 0, total: i.total })); }
      return o; })
    .sort((a, b) => a.fecha < b.fecha ? 1 : -1);
}

/* ===================== INSTALACIÓN ===================== */

function instalar() {
  if (MULTI_NEGOCIO) {
    // En modo multi-negocio solo se preparan las hojas de control; cada negocio se crea al registrarse
    masterSheet_('Licencias'); masterSheet_('Accesos');
    try { carpeta_(); } catch (e) {}
    Logger.log('Listo. Publica la App web; cada negocio se registra solo desde el enlace.');
    return;
  }
  licencia_(); // en la versión de prueba, aquí empieza a contar
  instalarNegocio_({});
  Logger.log('Instalación lista. Usuario: admin · Contraseña: admin123');
}

function instalarNegocio_(op) {
  const ss = ss_();
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(SCHEMA).forEach(n => {
    // Crea las hojas que falten y actualiza encabezados si la versión nueva agregó columnas
    const sh = sh_(n), h = SCHEMA[n];
    const actual = sh.getRange(1, 1, 1, h.length).getValues()[0];
    if (h.some((k, i) => actual[i] !== k)) sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#d10f6f').setFontColor('#ffffff');
  });
  if (rows_('Config').length === 0) guardarConfig_(op.nombre ? { nombre: op.nombre, giro: op.giro || 'otro', telefono: op.telefono || '', tienda: 'si', tiendaDiseno: disenoNuevo_(op.giro), dirOn: 'si', dirCiudad: op.ciudad || '', sinOrdenes: op.sinOrdenes ? 'si' : '' } : {}); // los negocios nuevos empiezan con Tiendas Catrachas encendido (aparecen desde la prueba gratis, al crear productos propios)
  if (rows_('Usuarios').length === 0) {
    const salt = Utilities.getUuid(), a = op.admin || { usuario: 'admin', nombre: 'Administrador', pin: 'admin123' };
    upsert_('Usuarios', { usuario: a.usuario, nombre: a.nombre, rol: 'admin', color: '#d10f6f',
      salt: salt, hash: hash_(a.pin, salt), activo: true, creado: ahora_() });
  }
  ['Hoja 1','Sheet1','Hoja1'].forEach(n => {
    const s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
}

/* ===================== DATOS DE EJEMPLO (solo para el modo prueba) =====================
 * No se usa en tu servidor real: el modo prueba del navegador la llama para llenar
 * un negocio ficticio con historia (ventas, compras, gastos, pedidos…).
 */
function sembrarEjemplo_(adminId, giro) {
  if (giro && giro !== 'variedades') return sembrarGiro_(adminId, giro); // cuenta de muestra: negocio de ejemplo del giro elegido
  let semilla = 20261011;
  const rnd = () => { semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const fechaHace = (dias, hh, mm) => Utilities.formatDate(new Date(Date.now() - dias * 86400000), TZ, 'yyyy-MM-dd') + 'T' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  const reloj = { f: null };
  const origAhora = ahora_;
  ahora_ = () => reloj.f || origAhora();
  RELOJ_ = reloj;
  try {
    const admin = rows_('Usuarios').find(x => x.id === adminId);
    if (MULTI_NEGOCIO && NEG) { mSet_('Licencias', NEG.lic, { plus: 'Sí', estado: 'Activa' }); NEG.lic.plus = 'Sí'; NEG.lic.estado = 'Activa'; CacheService.getScriptCache().remove('L_' + NEG.id); } // el ejemplo no vence
    else PropertiesService.getScriptProperties().setProperty('PLUS', 'activo');
    guardarConfig_({ eslogan: 'Todo lo que buscas, en un solo lugar', direccion: 'Barrio Guamilito, 5 calle, San Pedro Sula', telefono: '9999-0000',
      tienda: 'si', tiendaEnvio: '60', tiendaMinimo: '100', tiendaHorario: 'Lunes a sábado · 8:00 a. m. a 7:00 p. m.',
      tiendaMensaje: '¡Bienvenido! Arma tu pedido y te lo llevamos a tu casa o pasas a recogerlo.',
      tiendaDatosPago: 'BAC Credomatic · Cuenta 7300-1234-5 · a nombre de Sofía Hernández', fondoCaja: '500',
      tiendaSobre: 'Negocio familiar desde 2015. Ropa, belleza y regalos con precios justos y atención de casa.', tiendaInstagram: 'variedadessofia',
      tiendaMapa: 'https://maps.google.com/?q=Barrio+Guamilito+San+Pedro+Sula', tiendaAbre: '08:00', tiendaCierra: '19:00', tiendaDias: '1,2,3,4,5,6',
      duenoNombre: 'Sofía Hernández', duenoCargo: 'Propietaria', duenoMensaje: 'Cada producto lo escojo pensando en mis clientes. Si no encuentras algo, escríbeme y te lo consigo.',
      duenoDatos: '10 años de experiencia | Atención personal | San Pedro Sula' });
    // Equipo
    const wa = MULTI_NEGOCIO ? n => '504' + n : n => n;
    guardarUsuario_(admin, { registro: { usuario: wa(MULTI_NEGOCIO ? '88881111' : 'carla'), nombre: 'Carla Mejía', rol: 'cajero', color: '#1f7cff', activo: true }, clave: MULTI_NEGOCIO ? '1111' : 'carla123' });
    guardarUsuario_(admin, { registro: { usuario: wa(MULTI_NEGOCIO ? '88882222' : 'bruno'), nombre: 'Bruno Paz', rol: 'bodega', color: '#00b56e', activo: true }, clave: MULTI_NEGOCIO ? '2222' : 'bruno123' });
    const cajera = rows_('Usuarios').find(x => x.rol === 'cajero');
    // Productos
    reloj.f = fechaHace(60, 8, 0);
    const extra = [['Peluche osito','Regalos','🧸',350,190,10],['Taza decorada','Regalos','☕',150,70,18],['Cuaderno profesional','Escolar','📓',85,45,40],
      ['Gorra deportiva','Ropa','🧢',220,110,12,'Color: Negro, Azul, Rojo'],['Bocina portátil','Tecnología','🔊',890,560,5],['Envoltura de regalo','Regalos','🎁',40,10,0]];
    GIROS.variedades.ej.concat(extra).forEach((x, i) => {
      upsert_('Productos', { codigo: '750' + String(1000 + i * 37), nombre: x[0], categoria: x[1], icono: x[2], precio: x[3], costo: x[4],
        tipo: x[5] > 0 ? 'producto' : 'servicio', unidad: 'unidad', stock: 0, stockMin: x[5] > 0 ? Math.max(2, Math.round(x[5] / 4)) : 0, tasaIsv: '', foto: FOTOS_MUESTRA[x[0]] || '',
        descripcion: '', opciones: x[6] || '', tienda: true, activo: true, creado: reloj.f });
    });
    const prods = rows_('Productos');
    const ini = {};
    prods.forEach(p => { if (p.tipo === 'producto') { const x = GIROS.variedades.ej.concat(extra).find(e => e[0] === p.nombre); ini[p.id] = x[5] * 3 + 6; } });
    moverStock_(ini, 'inicial', '', admin, 'Existencia inicial', reloj.f);
    // Clientes y proveedores
    const C = [['Ana Martínez','9876-5432','Col. Jardines del Valle, casa 14',3000],['Carlos Reyes','3345-1122','Res. Los Álamos',5000],['María José Paz','9512-7788','',0],
      ['Luis Fernández','8890-2233','Col. Trejo',2000],['Gabriela Pineda','3178-4545','',0],['Jorge Castillo','9990-1010','Barrio Paz Barahona',4000],['Daniela Castro','3221-6677','',0]]
      .map(c => upsert_('Clientes', { nombre: c[0], telefono: c[1], direccion: c[2], limite: c[3], rtn: '', correo: '', notas: '', activo: true, creado: fechaHace(55, 9, 0) }));
    const P = [['Distribuidora El Sol','2550-1000','Mario López'],['Importadora Tecno HN','2557-3300','Karla Díaz'],['Novedades Escolares','2553-8800','Pedro Rivera']]
      .map(p => upsert_('Proveedores', { nombre: p[0], telefono: p[1], contacto: p[2], rtn: '', direccion: 'San Pedro Sula', notas: '', activo: true, creado: fechaHace(58, 9, 0) }));
    const conStock = () => rows_('Productos').filter(p => p.activo && (p.tipo !== 'producto' || p.stock > 2));
    // Historia de 45 días
    for (let dia = 45; dia >= 0; dia--) {
      const n = dia === 0 ? 9 : 5 + Math.floor(rnd() * 7) + (dia % 7 === 1 ? 4 : 0);
      const horas = [];
      for (let j = 0; j < n; j++) horas.push((8 + Math.floor(rnd() * 10)) * 60 + Math.floor(rnd() * 60));
      horas.sort((x, y) => x - y);
      const ya = Number(origAhora().slice(11, 13)) * 60 + Number(origAhora().slice(14, 16));
      for (let j = 0; j < horas.length; j++) {
        if (dia === 0 && horas[j] > ya - 3) continue;
        reloj.f = fechaHace(dia, Math.floor(horas[j] / 60), horas[j] % 60);
        const disp = conStock(), items = [], usados = {};
        const k = 1 + Math.floor(rnd() * 3);
        for (let q = 0; q < k; q++) { const p = pick(disp); if (usados[p.id]) continue; usados[p.id] = 1; items.push({ productoId: p.id, cantidad: p.precio < 120 ? 1 + Math.floor(rnd() * 3) : 1 }); }
        const r = rnd(), cli = rnd() < 0.55 ? pick(C) : null;
        let metodo = r < 0.58 ? 'Efectivo' : r < 0.74 ? 'Tarjeta' : r < 0.9 ? 'Transferencia' : 'Crédito';
        if (metodo === 'Crédito' && (!cli || !cli.limite)) metodo = 'Efectivo';
        try {
          venta_(rnd() < 0.6 ? cajera : admin, { items: items, clienteId: cli ? cli.id : '', metodo: metodo, recibido: metodo === 'Crédito' ? 0 : '', descuento: rnd() < 0.08 ? 20 : 0 });
        } catch (e) { /* sin crédito disponible o sin stock: se omite */ }
      }
      if (dia % 10 === 3) { // compra de mercadería
        reloj.f = fechaHace(dia, 10, 15);
        const prov = pick(P), lista = rows_('Productos').filter(p => p.tipo === 'producto').sort((a, b) => a.stock - b.stock).slice(0, 4);
        compra_(admin, { proveedorId: prov.id, factura: '000-001-01-' + String(1200 + dia), metodo: dia > 20 ? 'Efectivo' : 'Crédito',
          items: lista.map(p => ({ productoId: p.id, cantidad: 6 + Math.floor(rnd() * 10), costo: p.costo })) });
      }
      if (dia % 9 === 4) { // abonos de clientes
        reloj.f = fechaHace(dia, 16, 20);
        const deudores = clientesConSaldo_().filter(c => c.saldo > 0);
        if (deudores.length) { const c = pick(deudores); abono_(admin, { clienteId: c.id, monto: r2_(Math.min(c.saldo, 200 + Math.floor(rnd() * 6) * 100)), metodo: 'Efectivo' }); }
      }
    }
    // Pago a un proveedor
    reloj.f = fechaHace(6, 11, 0);
    const deudas = proveedoresConSaldo_().filter(p => p.saldo > 0);
    if (deudas.length) pago_(admin, { proveedorId: deudas[0].id, monto: r2_(deudas[0].saldo / 2), metodo: 'Transferencia', nota: 'Abono a factura' });
    // Gastos
    const G = [];
    [0, 1, 2].forEach(m => {
      const base = new Date(Date.now() - m * 30 * 86400000);
      const mes = Utilities.formatDate(base, TZ, 'yyyy-MM');
      G.push([mes + '-01', 'Alquiler', 'Alquiler del local', 'Inversiones Romero', 6500, 'Transferencia']);
      G.push([mes + '-05', 'Servicios', 'Energía eléctrica', 'ENEE', 1150 + m * 60, 'Efectivo']);
      G.push([mes + '-06', 'Servicios', 'Internet', 'Tigo', 890, 'Tarjeta']);
      G.push([mes + '-15', 'Planilla', 'Pago quincenal', '', 4500, 'Transferencia']);
      G.push([mes + '-28', 'Planilla', 'Pago quincenal', '', 4500, 'Transferencia']);
      G.push([mes + '-10', 'Publicidad', 'Redes sociales', 'Meta', 600, 'Tarjeta']);
      G.push([mes + '-12', 'Insumos', 'Bolsas y empaques', 'Distribuidora El Sol', 350, 'Efectivo']);
    });
    const inicioHist = fechaHace(45, 0, 0).slice(0, 10);
    G.forEach(g => {
      if (g[0] > hoy_() || g[0] < inicioHist) return;
      reloj.f = g[0] + 'T09:30';
      guardarGasto_(admin, { registro: { fechaGasto: g[0], categoria: g[1], detalle: g[2], proveedor: g[3], monto: g[4], metodo: g[5], nota: '' } });
    });
    reloj.f = null;
    // Cierre de caja de ayer
    reloj.f = fechaHace(1, 19, 5);
    const desde = fechaHace(1, 7, 0), mk = msDeLocal_(reloj.f) + 59999, k = cajaCalc_({ desdeMs: msDeLocal_(desde), hastaMs: mk });
    upsert_('Cierres', { desde: desde, hasta: reloj.f + ':59', usuarioId: cajera.id, fondo: 500, ventas: k.ventas, cobros: k.cobros, gastos: r2_(k.gastos + k.compras), pagos: k.pagos,
      esperado: r2_(500 + k.ventas + k.cobros - k.gastos - k.pagos - k.compras), contado: r2_(500 + k.ventas + k.cobros - k.gastos - k.pagos - k.compras - 20), diferencia: -20, nota: 'Faltaron L 20 de cambio', marca: String(mk) });
    // Pedidos en línea
    const pe = (hace, cli, lista, entrega, estado) => {
      reloj.f = Utilities.formatDate(new Date(Date.now() - hace * 60000), TZ, "yyyy-MM-dd'T'HH:mm");
      const its = lista.map(([nom, cant]) => { const p = rows_('Productos').find(x => x.nombre === nom); return { productoId: p.id, nombre: p.nombre, cantidad: cant, precio: p.precio, total: r2_(p.precio * cant) }; });
      const sub = r2_(its.reduce((a, i) => a + i.total, 0)), env = entrega === 'domicilio' ? 60 : 0;
      return upsert_('Pedidos', { numero: siguiente_('P'), fecha: reloj.f, nombre: cli.nombre, telefono: '504' + cli.telefono.replace(/\D/g, ''), clienteId: cli.id, entrega: entrega,
        direccion: entrega === 'domicilio' ? (cli.direccion || 'Col. Moderna, 3 calle') : '', pago: entrega === 'domicilio' ? 'Efectivo' : 'Transferencia', items: JSON.stringify(its),
        subtotal: sub, envio: env, total: r2_(sub + env), estado: estado, ventaId: '', nota: '', actualizado: reloj.f });
    };
    pe(185, C[4], [['Mochila escolar', 1], ['Cuaderno profesional', 3]], 'recoger', 'listo');
    pe(95, C[2], [['Termo de acero 750 ml', 1], ['Taza decorada', 2]], 'recoger', 'confirmado');
    pe(31, C[3], [['Perfume Brisa 100 ml', 1]], 'recoger', 'nuevo');
    pe(12, C[6], [['Set de maquillaje', 1], ['Peluche osito', 1], ['Envoltura de regalo', 1]], 'domicilio', 'nuevo');
    pe(4, C[0], [['Camiseta básica', 2], ['Audífonos inalámbricos', 1]], 'domicilio', 'nuevo');
    // Mensajes directos desde la tienda
    const hace = m => Utilities.formatDate(new Date(Date.now() - m * 60000), TZ, "yyyy-MM-dd'T'HH:mm");
    const ch = (cli, prod, msgs) => {
      const p = prod ? rows_('Productos').find(x => x.nombre === prod) : null, ult = msgs[msgs.length - 1];
      let sin = 0; for (let i = msgs.length - 1; i >= 0 && msgs[i][1] === 'cliente'; i--) sin++;
      reloj.f = hace(msgs[0][0]);
      const c = upsert_('Chats', { telefono: '504' + cli.telefono.replace(/\D/g, ''), nombre: cli.nombre, clienteId: cli.id, clave: Utilities.getUuid().replace(/-/g, ''),
        productoId: p ? p.id : '', producto: p ? p.nombre : '', ultimo: hace(ult[0]), ultimoTexto: ult[2].slice(0, 120), deCliente: ult[1] === 'cliente', sinLeer: sin, creado: reloj.f });
      msgs.forEach(([m, de, t]) => { reloj.f = hace(m); upsert_('Mensajes', { chatId: c.id, de: de, texto: t, usuarioId: de === 'negocio' ? admin.id : '', fecha: reloj.f }); });
    };
    ch(C[0], 'Camiseta básica', [[18, 'cliente', 'Hola, ¿la camiseta negra talla M la tienen disponible?'], [10, 'negocio', '¡Hola! Sí, me quedan 4 en talla M. ¿Te la aparto?'], [9, 'cliente', 'Sí por favor, paso hoy en la tarde 🙌']]);
    ch(C[5], '', [[52, 'cliente', 'Buenas, ¿hacen envíos a Choloma?'], [50, 'cliente', '¿Cuánto sale el envío?']]);
    ch(C[3], 'Perfume Brisa 100 ml', [[1500, 'cliente', '¿El perfume viene también en 50 ml?'], [1440, 'negocio', 'Por ahora solo en 100 ml, pero la otra semana nos llega el de 50 ml 😊'], [1430, 'cliente', 'Perfecto, muchas gracias']]);
    // Ganancia de hace dos meses ya distribuida
    const meses = resumenMeses_().filter(m => !m.enCurso && m.utilidad > 0);
    if (meses.length > 1) {
      const m2 = meses[meses.length - 1];
      reloj.f = m2.mes + '-28T18:00';
      upsert_('Distribuciones', { mes: m2.mes, tipo: 'cuenta', destino: 'Ahorro', detalle: 'Fondo de emergencia', monto: r2_(m2.utilidad * 0.4), usuarioId: admin.id, nota: '', anulado: false, creado: reloj.f });
      upsert_('Distribuciones', { mes: m2.mes, tipo: 'pago', destino: 'Retiro de la dueña', detalle: '', monto: r2_(m2.utilidad * 0.6), usuarioId: admin.id, nota: '', anulado: false, creado: reloj.f });
    }
    // Proyectos (uno en cada color del semáforo y uno sin precio todavía)
    const proy = (dias, reg, gastos, estado) => {
      reloj.f = fechaHace(dias, 9, 0);
      reg.inicio = reloj.f.slice(0, 10);
      const p = guardarProyecto_(admin, { registro: reg });
      gastos.forEach((g, i) => {
        const dd = Math.max(0, dias - (g[6] || i));
        reloj.f = fechaHace(dd, 10 + (i % 7), 15);
        const prod = g[5] ? rows_('Productos').find(x => x.nombre === g[5]) : null;
        const r = { proyectoId: p.id, dia: reloj.f.slice(0, 10), categoria: g[0], descripcion: g[1], cantidad: g[2], costoUnit: g[3], caja: !!g[4] };
        if (prod && prod.stock >= g[2]) r.productoId = prod.id;
        gastoProyecto_(bodega || admin, { registro: r });
      });
      if (estado) { reloj.f = fechaHace(Math.max(0, dias - gastos.length - 2), 17, 0); estadoProyecto_(admin, { id: p.id, estado: estado }); }
      return p;
    };
    const bodega = rows_('Usuarios').find(x => x.rol === 'bodega');
    // Compras de material para los proyectos
    [[27, 'Taza decorada', 24, 70], [19, 'Camiseta básica', 30, 140]].forEach(c => {
      reloj.f = fechaHace(c[0], 9, 30);
      const pr = rows_('Productos').find(x => x.nombre === c[1]);
      compra_(bodega || admin, { proveedorId: P[0].id, metodo: 'Efectivo', factura: 'F-' + (8800 + c[0]), items: [{ productoId: pr.id, cantidad: c[2], costo: c[3] }] });
    });
    proy(26, { nombre: 'Canastas navideñas', cliente: 'Agrícola del Valle', descripcion: 'Canastas con taza, dulces y tarjeta para los empleados', margen: 35, presupuesto: 6000,
      producto: { nombre: 'Canasta navideña', cantidad: 40, unidad: 'unidad', precio: 220 } }, [
      ['Materiales', 'Canastas de mimbre', 40, 45], ['Materiales', 'Taza decorada', 15, 70, false, 'Taza decorada'], ['Empaque', 'Papel celofán y moños', 1, 520],
      ['Mano de obra', 'Ayudante para armar (2 días)', 2, 400], ['Alimentación', 'Almuerzo del equipo', 1, 300, true], ['Empaque', 'Etiquetas personalizadas', 40, 6],
      ['Transporte', 'Flete de entrega', 1, 450]]);
    proy(40, { nombre: 'Kits escolares Escuela Morazán', cliente: 'Escuela Francisco Morazán', descripcion: 'Precio acordado con la escuela', margen: 30,
      producto: { nombre: 'Kit escolar', cantidad: 60, unidad: 'unidad', precio: 185 } }, [
      ['Materiales', 'Útiles escolares al por mayor', 60, 112], ['Empaque', 'Bolsas con logo', 60, 9], ['Mano de obra', 'Armado de kits', 1, 600],
      ['Transporte', 'Entrega en la escuela', 1, 350], ['Alimentación', 'Refrigerio el día de la entrega', 1, 180]], 'terminado');
    proy(18, { nombre: 'Camisetas Club Deportivo Real', cliente: 'Club Deportivo Real', descripcion: 'Camisetas estampadas con número', margen: 30,
      producto: { nombre: 'Camiseta estampada', cantidad: 25, unidad: 'unidad', precio: 260 } }, [
      ['Materiales', 'Camiseta básica', 25, 140, false, 'Camiseta básica'], ['Servicios', 'Estampado frente y número', 25, 85], ['Publicidad', 'Diseño del escudo', 1, 500],
      ['Transporte', 'Ida al taller de estampado', 1, 150]]);
    const dm = proy(3, { nombre: 'Arreglos Día de la Madre', descripcion: 'Arreglo con peluche y flores para vender en la tienda', margen: 40, presupuesto: 4500,
      producto: { nombre: 'Arreglo con peluche', cantidad: 30, unidad: 'unidad' } }, [
      ['Materiales', 'Peluches pequeños', 30, 60], ['Materiales', 'Flores artificiales', 1, 900], ['Alimentación', 'Café y pan para la tarde de armado', 1, 120]]);
    reloj.f = fechaHace(2, 15, 0);
    productoProyecto_(admin, { registro: { proyectoId: dm.id, nombre: 'Tarjeta con dedicatoria', cantidad: 30, unidad: 'unidad', peso: 0.15 } });
  } finally { ahora_ = origAhora; RELOJ_ = null; }
  return true;
}

/* ===================== CUENTA DE MUESTRA POR GIRO (1.9.100) =====================
 * Negocio de ejemplo del giro elegido, armado en el teléfono de Vic (motor local): nombre propio, los 8 primeros productos
 * de ejemplo del giro con foto, ventas de 45 días, clientes, compras, gastos, cierre de caja, pedidos en línea y un mensaje. */
// Fotos de los productos de ejemplo (Unsplash, guardadas en el sitio): nombre del producto → archivo
const FOTOS_MUESTRA = {"Arroz 1 lb":"muestra/arroz-1-lb.webp","Frijoles rojos 1 lb":"muestra/frijoles-rojos-1-lb.webp","Aceite 750 ml":"muestra/aceite-750-ml.webp","Refresco 2 L":"muestra/refresco-2-l.webp","Lavado y aspirado":"muestra/lavado-y-aspirado.webp","Lavado completo (motor incluido)":"muestra/lavado-completo-motor-incluido.webp","Pulido y encerado":"muestra/pulido-y-encerado.webp","Limpieza de tapicería":"muestra/limpieza-de-tapiceria.webp"};
// giro → [negocio, dueño, eslogan, sobre nosotros]
const MUESTRA_NEG = {
  tienda: ['Pulpería La Bendición', 'Marta Cruz', 'Lo de todos los días, cerca de tu casa', 'Atendemos al barrio desde 2012 con precios justos.'],
  variedades: ['Variedades Sofía', 'Sofía Hernández', 'Todo lo que buscas, en un solo lugar', 'Negocio familiar desde 2015.'],
  ferreteria: ['Ferretería El Constructor', 'Roberto Aguilar', 'Todo para tu obra', 'Materiales y herramientas con asesoría.'],
  comida: ['Comedor Doña Lupe', 'Lupe Ramírez', 'Sazón catracho de verdad', 'Comida casera hecha al momento.'],
  boutique: ['Boutique Valentina', 'Valentina Mejía', 'Moda que te queda', 'Ropa y calzado de temporada.'],
  farmacia: ['Farmacia San Rafael', 'Dr. Andrés Paz', 'Tu salud, cerca de ti', 'Medicamentos y cuidado personal.'],
  vitaminas: ['Vida Natural HN', 'Karla Rivera', 'Energía para tu día', 'Suplementos originales con asesoría.'],
  repuestos: ['Repuestos y Taller El Pistón', 'Mario Fúnez', 'La pieza que tu carro necesita', 'Repuestos para carro y moto con taller propio.'],
  carwash: ['Lavado Express Centro', 'Marvin Reyes', 'Tu carro como nuevo', 'Lavado a mano, detallado y encerado.'],
  tecnologia: ['Cel Center HN', 'Kevin Paz', 'Tecnología a tu alcance', 'Celulares, accesorios y reparaciones.'],
  belleza: ['Salón Bella Luna', 'Luna Castillo', 'Tu mejor versión', 'Belleza, uñas y cuidado de piel.'],
  catalogo: ['Glam by Andrea', 'Andrea Flores', 'Maquillaje y moda por catálogo', 'Pedidos por catálogo con entrega a domicilio.'],
  panaderia: ['Panadería La Espiga', 'Don Julio Martínez', 'Pan fresco todos los días', 'Pan artesanal y repostería por encargo.'],
  servicios: ['Servicios Técnicos Rivera', 'Jorge Rivera', 'Soluciones a domicilio', 'Instalaciones y mantenimiento.'],
  streaming: ['Stream Total HN', 'Daniel Ortiz', 'Tus series favoritas', 'Perfiles y cuentas con renovación mensual.'],
  compras: ['Compras USA Express', 'Gaby Pineda', 'Lo de afuera, sin complicaciones', 'Pedidos de Shein, Temu y Amazon.'],
  recargas: ['Gamer Zone Recargas', 'Luis Mejía', 'Recargas al instante', 'Diamantes, UC y Robux en minutos.'],
  floristeria: ['Floristería Jardín Encantado', 'Rosa Elena Paz', 'Flores para cada momento', 'Arreglos para toda ocasión.'],
  manualidades: ['Detalles Mágicos', 'Fernanda López', 'Regalos hechos con amor', 'Detalles personalizados a mano.'],
  joyeria: ['Joyería Esmeralda', 'Carlos Zelaya', 'Brilla en cada ocasión', 'Oro y plata con garantía.'],
  veterinaria: ['Veterinaria Patitas Felices', 'Dra. Paola Núñez', 'Cuidamos a tu peludito', 'Consultas, vacunas, estética y hospedaje.']
};
function sembrarGiro_(adminId, giro) {
  const g = GIROS[giro]; if (!g) throw new Error('Ese tipo de negocio no existe');
  const M = MUESTRA_NEG[giro] || [g.n, 'Dueño de ejemplo', '', ''];
  let semilla = 20261129;
  const rnd = () => { semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const fechaHace = (dias, hh, mm) => Utilities.formatDate(new Date(Date.now() - dias * 86400000), TZ, 'yyyy-MM-dd') + 'T' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  const reloj = { f: null }, origAhora = ahora_;
  ahora_ = () => reloj.f || origAhora();
  RELOJ_ = reloj;
  try {
    const admin = rows_('Usuarios').find(x => x.id === adminId);
    if (MULTI_NEGOCIO && NEG) { mSet_('Licencias', NEG.lic, { plus: 'Sí', estado: 'Activa' }); NEG.lic.plus = 'Sí'; NEG.lic.estado = 'Activa'; CacheService.getScriptCache().remove('L_' + NEG.id); }
    else PropertiesService.getScriptProperties().setProperty('PLUS', 'activo');
    guardarConfig_({ nombre: M[0], eslogan: M[2], direccion: 'Barrio Guamilito, 5 calle, San Pedro Sula', telefono: '9999-0000', tienda: 'si', tiendaEnvio: '50', tiendaMinimo: '0',
      tiendaHorario: 'Todos los días · 6:00 a. m. a 10:00 p. m.', tiendaMensaje: '¡Bienvenido a ' + M[0] + '! Haz tu pedido aquí y te atendemos de inmediato.',
      tiendaDatosPago: 'BAC Credomatic · Cuenta 7300-1234-5 · a nombre de ' + M[1], fondoCaja: '500', tiendaSobre: M[3], tiendaAbre: '06:00', tiendaCierra: '22:00', tiendaDias: '0,1,2,3,4,5,6', // muestra: abierta siempre que se enseñe
      duenoNombre: M[1], duenoCargo: 'Propietario', duenoMensaje: 'Gracias por preferirnos. Escríbenos por aquí y con gusto te atendemos.', duenoDatos: 'Atención personal | San Pedro Sula', ...(giro === 'belleza' ? { salonPersonal: 'Karla, Sofía, Daniela' } : {}) }); // salón: el cliente puede escoger con quién
    const wa = MULTI_NEGOCIO ? n => '504' + n : n => n;
    guardarUsuario_(admin, { registro: { usuario: wa(MULTI_NEGOCIO ? '88881111' : 'carla'), nombre: 'Carla Mejía', rol: 'cajero', color: '#1f7cff', activo: true }, clave: MULTI_NEGOCIO ? '1111' : 'carla123' });
    const cajera = rows_('Usuarios').find(x => x.rol === 'cajero');
    // Productos: los 8 primeros de ejemplo del giro, con foto; el resto queda guardado pero no se muestra
    reloj.f = fechaHace(60, 8, 0);
    cargarEjemplos_(admin, { giro: giro });
    const quedan = g.ej.slice(0, 8).map(x => x[0]), ini = {};
    rows_('Productos').forEach(p => {
      const f = FOTOS_MUESTRA[p.nombre], fuera = quedan.indexOf(p.nombre) < 0;
      if (f || fuera) upsert_('Productos', Object.assign({ id: p.id }, f ? { foto: f } : {}, fuera ? { activo: false, tienda: false } : {}));
      if (!fuera && p.tipo === 'producto') ini[p.id] = 30;
    });
    if (Object.keys(ini).length) moverStock_(ini, 'inicial', '', admin, 'Existencia inicial', reloj.f);
    const C = [['Ana Martínez','9876-5432','Col. Jardines del Valle',3000],['Carlos Reyes','3345-1122','Res. Los Álamos',5000],['María José Paz','9512-7788','',0],
      ['Luis Fernández','8890-2233','Col. Trejo',2000],['Gabriela Pineda','3178-4545','',0],['Jorge Castillo','9990-1010','Barrio Paz Barahona',4000]]
      .map(c => upsert_('Clientes', { nombre: c[0], telefono: c[1], direccion: c[2], limite: c[3], rtn: '', correo: '', notas: '', activo: true, creado: fechaHace(55, 9, 0) }));
    const prov = upsert_('Proveedores', { nombre: 'Distribuidora El Sol', telefono: '2550-1000', contacto: 'Mario López', rtn: '', direccion: 'San Pedro Sula', notas: '', activo: true, creado: fechaHace(58, 9, 0) });
    const vendibles = () => rows_('Productos').filter(p => p.activo && (p.tipo !== 'producto' || p.stock > 2));
    // Ventas de 45 días
    const ya = Number(origAhora().slice(11, 13)) * 60 + Number(origAhora().slice(14, 16));
    for (let dia = 45; dia >= 0; dia--) {
      const n = dia === 0 ? 8 : 4 + Math.floor(rnd() * 6) + (dia % 7 === 1 ? 3 : 0), horas = [];
      for (let j = 0; j < n; j++) horas.push((7 + Math.floor(rnd() * 10)) * 60 + Math.floor(rnd() * 60));
      horas.sort((x, y) => x - y);
      horas.forEach(hm => {
        if (dia === 0 && hm > ya - 3) return;
        reloj.f = fechaHace(dia, Math.floor(hm / 60), hm % 60);
        const disp = vendibles(); if (!disp.length) return;
        const items = [], usados = {};
        for (let q = 0, k = 1 + Math.floor(rnd() * 2); q < k; q++) { const p = pick(disp); if (usados[p.id]) continue; usados[p.id] = 1;
          const V = varsDe_(p), vk = V ? Object.keys(V)[Math.floor(rnd() * Object.keys(V).length)] : '';
          items.push({ productoId: p.id, cantidad: p.precio < 120 ? 1 + Math.floor(rnd() * 3) : 1, variante: vk, descripcion: p.nombre + (vk ? ' · ' + vk : '') }); }
        const r = rnd(), cli = rnd() < 0.5 ? pick(C) : null;
        let metodo = r < 0.6 ? 'Efectivo' : r < 0.76 ? 'Tarjeta' : r < 0.92 ? 'Transferencia' : 'Crédito';
        if (metodo === 'Crédito' && (!cli || !cli.limite)) metodo = 'Efectivo';
        try { venta_(rnd() < 0.6 ? cajera : admin, { items: items, clienteId: cli ? cli.id : '', metodo: metodo, recibido: metodo === 'Crédito' ? 0 : '' }); } catch (e) { /* sin existencia o sin crédito: se omite */ }
      });
      if (dia % 10 === 3) { // compra de mercadería
        const lista = rows_('Productos').filter(p => p.activo && p.tipo === 'producto' && !varsDe_(p)).sort((a, b) => a.stock - b.stock).slice(0, 3);
        if (lista.length) { reloj.f = fechaHace(dia, 10, 15); try { compra_(admin, { proveedorId: prov.id, factura: '000-001-01-' + String(1200 + dia), metodo: 'Efectivo', items: lista.map(p => ({ productoId: p.id, cantidad: 12, costo: Number(p.costo) || r2_(p.precio * 0.6) })) }); } catch (e) {} }
      }
      if (dia % 9 === 4) { const deud = clientesConSaldo_().filter(c => c.saldo > 0); if (deud.length) { reloj.f = fechaHace(dia, 16, 20); const c = pick(deud); try { abono_(admin, { clienteId: c.id, monto: r2_(Math.min(c.saldo, 300)), metodo: 'Efectivo' }); } catch (e) {} } }
    }
    // Gastos fijos del mes
    const inicio = fechaHace(45, 0, 0).slice(0, 10);
    [0, 1].forEach(m => { const mes = Utilities.formatDate(new Date(Date.now() - m * 30 * 86400000), TZ, 'yyyy-MM');
      [[mes + '-01', 'Alquiler', 'Alquiler del local', 5500, 'Transferencia'], [mes + '-05', 'Servicios', 'Energía eléctrica', 980, 'Efectivo'], [mes + '-06', 'Servicios', 'Internet', 890, 'Tarjeta'], [mes + '-15', 'Planilla', 'Pago quincenal', 4000, 'Transferencia']]
        .forEach(x => { if (x[0] > hoy_() || x[0] < inicio) return; reloj.f = x[0] + 'T09:30'; guardarGasto_(admin, { registro: { fechaGasto: x[0], categoria: x[1], detalle: x[2], proveedor: '', monto: x[3], metodo: x[4], nota: '' } }); }); });
    // Cierre de caja de ayer
    reloj.f = fechaHace(1, 18, 5);
    const desde = fechaHace(1, 7, 0), mk = msDeLocal_(reloj.f) + 59999, k = cajaCalc_({ desdeMs: msDeLocal_(desde), hastaMs: mk }), esp = r2_(500 + k.ventas + k.cobros - k.gastos - k.pagos - k.compras);
    upsert_('Cierres', { desde: desde, hasta: reloj.f + ':59', usuarioId: cajera.id, fondo: 500, ventas: k.ventas, cobros: k.cobros, gastos: r2_(k.gastos + k.compras), pagos: k.pagos, esperado: esp, contado: esp, diferencia: 0, nota: 'Caja cuadrada', marca: String(mk) });
    // Pedidos en línea y un mensaje desde la tienda
    const act = rows_('Productos').filter(p => p.activo);
    [[70, C[4], 'confirmado'], [12, C[0], 'nuevo']].forEach(([min, cli, est], z) => {
      reloj.f = Utilities.formatDate(new Date(Date.now() - min * 60000), TZ, "yyyy-MM-dd'T'HH:mm");
      const its = act.slice(z * 2, z * 2 + 2).map(p => ({ productoId: p.id, nombre: p.nombre, cantidad: 1, precio: p.precio, total: p.precio }));
      const sub = r2_(its.reduce((a, i) => a + i.total, 0));
      upsert_('Pedidos', { numero: siguiente_('P'), fecha: reloj.f, nombre: cli.nombre, telefono: '504' + cli.telefono.replace(/\D/g, ''), clienteId: cli.id, entrega: 'recoger', direccion: '', pago: 'Efectivo',
        items: JSON.stringify(its), subtotal: sub, envio: 0, total: sub, estado: est, ventaId: '', nota: '', actualizado: reloj.f });
    });
    if (act[0]) { reloj.f = Utilities.formatDate(new Date(Date.now() - 25 * 60000), TZ, "yyyy-MM-dd'T'HH:mm");
      const c = upsert_('Chats', { telefono: '504' + C[2].telefono.replace(/\D/g, ''), nombre: C[2].nombre, clienteId: C[2].id, clave: Utilities.getUuid().replace(/-/g, ''), productoId: act[0].id, producto: act[0].nombre, ultimo: reloj.f, ultimoTexto: '¿Lo tienen disponible hoy?', deCliente: true, sinLeer: 1, creado: reloj.f });
      upsert_('Mensajes', { chatId: c.id, de: 'cliente', texto: 'Hola, buenas 👋 ¿' + act[0].nombre + ' lo tienen disponible hoy?', usuarioId: '', fecha: reloj.f }); }
    // Carwash: vehículos en el Patio con sus servicios
    if (giro === 'carwash' && modOn_('ordenes')) {
      const sv = act.filter(p => p.tipo === 'servicio');
      [[45, 'Carlos Mejía', 'Ford Explorer', 'HTR 7710', 'Camioneta', 'proceso', 'Marvin'], [15, 'Ana López', 'Toyota Yaris', 'PDA 1180', 'Sedán', 'recibido', 'Kevin']].forEach(x => {
        reloj.f = Utilities.formatDate(new Date(Date.now() - x[0] * 60000), TZ, "yyyy-MM-dd'T'HH:mm");
        const r = { cliente: x[1], equipo: x[2], placa: x[3], falla: '', lavador: x[6], estado: x[5] };
        if (SCHEMA.Ordenes.indexOf('tipoVeh') >= 0) r.tipoVeh = x[4];
        if (SCHEMA.Ordenes.indexOf('items') >= 0) r.items = sv.slice(0, 2).map(p => ({ productoId: p.id })); else { r.falla = sv[0] ? sv[0].nombre : 'Lavado'; r.presupuesto = sv[0] ? sv[0].precio : 250; }
        if (!r.items) delete r.items; if (!r.falla) r.falla = sv.slice(0, 2).map(p => p.nombre).join(', ');
        try { ordenGuardar_(admin, { registro: r }); } catch (e) {}
      });
    }
  } finally { ahora_ = origAhora; RELOJ_ = null; }
  return true;
}

/* ===================== CARWASH · LAVADORES (1.9.101) =====================
 * Lista de lavadores con su horario (días que trabaja y hora de entrada). El encargado marca la asistencia desde la app.
 * Pago por carro cada semana: el carro cuenta para el lavador principal (Ordenes.lavador) y cada extra (servicio de lavExtra)
 * se le paga a quien lo hizo. Bonos que arma cada negocio (carros en la semana, asistencia completa, puntualidad).
 * Adelantos (salen de la caja como gasto «Planilla») y descuentos se restan del pago. El pago también queda como gasto «Planilla».
 * El cupo de citas de la tienda (vehículos a la misma hora) sale de los lavadores que trabajan ese día (hoy: los que llegaron). */
const lavTarifas_ = t => { const o = {}; String(t || '').split(';').forEach(x => { const k = x.split('='); const n = Number(k[1]); if (txt_(k[0], 60) && n >= 0) o[norm_(k[0])] = { n: txt_(k[0], 60), m: r2_(n) }; }); return o; };
const lavBonos_ = t => { const o = {}; String(t || '').split(';').forEach(x => { const k = x.split('='); if (!k[0]) return; const a = String(k[1] || '').split(':'); if (k[0] === 'carros') o.carros = { min: Math.max(1, parseInt(a[0], 10) || 0), m: r2_(Number(a[1]) || 0) }; else o[k[0]] = { m: r2_(Number(a[0]) || 0) }; }); return o; };
const diaSem_ = dia => { const p = String(dia).split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay(); };
const trabaja_ = (l, dia) => String(l.dias || '1,2,3,4,5,6').split(',').indexOf(String(diaSem_(dia))) >= 0;
function lavTardeMin_() { return Math.max(0, Math.min(120, parseInt(config_().lavTarde, 10) >= 0 ? parseInt(config_().lavTarde, 10) : 10)); }
const esTarde_ = (l, hora) => !!(l.entra && hora && hmMin_(hora) > hmMin_(l.entra) + lavTardeMin_());
// Primer día de la semana que contiene «dia» (la semana cierra el día lavCierre: 0 = domingo → semana de lunes a domingo)
function semanaIni_(dia) { const cierre = Math.max(0, Math.min(6, parseInt(config_().lavCierre, 10) || 0)), w = diaSem_(dia), atras = (w - (cierre + 1) % 7 + 7) % 7; return diaMas_(dia, -atras); }
const lavActivos_ = () => girosActivos_().indexOf('carwash') >= 0 ? rows_('Lavadores').filter(l => l.activo !== false && l.activo !== 'false') : [];
// Cuántos vehículos caben a la misma hora ese día (null = el negocio no usa lavadores: vale citaCupo)
function cupoLav_(dia) {
  const L = lavActivos_(); if (!L.length) return null;
  const tr = L.filter(l => trabaja_(l, dia)), h = hoy_();
  if (dia !== h) return tr.length;
  const asis = {}, hm = ahora_().slice(11, 16); rows_('Asistencia').forEach(a => { if (a.dia === h) asis[a.lavadorId] = a; });
  return tr.filter(l => asis[l.id] || !l.entra || hmMin_(hm) <= hmMin_(l.entra) + lavTardeMin_()).length; // hoy: los que llegaron o todavía pueden llegar
}
function cupoLavInfo_() {
  const L = lavActivos_(); if (!L.length) return {};
  const sem = [0, 1, 2, 3, 4, 5, 6].map(w => L.filter(l => String(l.dias || '1,2,3,4,5,6').split(',').indexOf(String(w)) >= 0).length);
  return { cupoSem: sem, cupoHoy: cupoLav_(hoy_()), hoy: hoy_() };
}
function lavReq_(u) { req_(u, ['admin', 'cajero']); if (girosActivos_().indexOf('carwash') < 0) throw new Error('Los lavadores son del giro Carwash'); }
// Lo de una semana de un lavador: carros, extras, asistencia, bonos, adelantos, descuentos y lo que se le paga
function lavSemana_(l, ini, ctx) {
  const cfg = config_(), fin = diaMas_(ini, 6), h = hoy_(), nom = norm_(l.nombre);
  const pagoT = lavTarifas_(cfg.lavPago), base = r2_(Number(cfg.lavPagoBase) || 0), extraT = lavTarifas_(cfg.lavExtra), bon = lavBonos_(cfg.lavBonos);
  const ords = (ctx && ctx.ords) || rows_('Ordenes'), asisL = (ctx && ctx.asis) || rows_('Asistencia'), movsTodos = ((ctx && ctx.movs) || rows_('LavMovs')).filter(m => m.lavadorId === l.id), movs = movsTodos.filter(m => m.semana === ini && !m.anulado);
  const porTipo = {}; let carros = 0, montoCarros = 0, extras = 0, montoExtras = 0; const detExtras = {};
  ords.forEach(o => {
    if (['listo', 'entregado'].indexOf(o.estado) < 0) return;
    const d = String(o.creado).slice(0, 10); if (d < ini || d > fin) return;
    if (norm_(o.lavador) === nom) { const t = pagoT[norm_(o.tipoVeh || '')], k = t ? t.n : (o.tipoVeh || 'Sin tipo'), m = t ? t.m : base;
      carros++; montoCarros += m; porTipo[k] = porTipo[k] || { n: 0, m: m }; porTipo[k].n++; }
    parseJ_(o.items, []).forEach(x => { const quien = x.lavador || o.lavador, e = extraT[norm_(x.nombre)]; if (!e || norm_(quien) !== nom) return;
      const c = Number(x.cantidad) || 1; extras += c; montoExtras += e.m * c; detExtras[e.n] = detExtras[e.n] || { n: 0, m: e.m }; detExtras[e.n].n += c; });
  });
  let lab = 0, pres = 0, tardes = 0; const asis = {};
  asisL.forEach(a => { if (a.lavadorId === l.id && a.dia >= ini && a.dia <= fin) asis[a.dia] = a; });
  // Cuentan todos los días desde el lunes (inicio) de la semana en que se registró: un día de trabajo sin marcar es falta.
  // Hoy, mientras no pase su hora de entrada más la tolerancia, queda «pendiente» (todavía no es falta).
  const desde = l.creado ? semanaIni_(String(l.creado).slice(0, 10)) : '', diasSem = [], hmA = ahora_().slice(11, 16);
  for (let i = 0; i < 7; i++) { const d = diaMas_(ini, i), a = asis[d], tr = trabaja_(l, d), pend = d === h && !a && tr && (!l.entra || hmMin_(hmA) <= hmMin_(l.entra) + lavTardeMin_());
    const cuenta = d <= h && tr && !(desde && d < desde) && !pend;
    diasSem.push({ dia: d, trabaja: tr, hora: a ? a.hora : '', tarde: a ? esTarde_(l, a.hora) : false, futuro: d > h, antes: !!(desde && d < desde), pend: pend });
    if (cuenta) { lab++; if (a) { pres++; if (esTarde_(l, a.hora)) tardes++; } } else if (a && d <= h) pres++, lab++; } // si vino en su día libre, cuenta como día trabajado
  const bonos = [];
  if (bon.carros && bon.carros.m > 0) bonos.push({ k: 'carros', t: bon.carros.min + ' carros o más', m: carros >= bon.carros.min ? bon.carros.m : 0, si: carros >= bon.carros.min, nota: carros >= bon.carros.min ? carros + ' carros' : 'Lleva ' + carros });
  if (bon.asistencia && bon.asistencia.m > 0) { const si = lab > 0 && pres === lab; bonos.push({ k: 'asistencia', t: 'Asistencia completa', m: si ? bon.asistencia.m : 0, si: si, nota: pres + ' de ' + lab + ' días' }); }
  if (bon.puntual && bon.puntual.m > 0) { const si = lab > 0 && pres === lab && !tardes; bonos.push({ k: 'puntual', t: 'Puntual toda la semana', m: si ? bon.puntual.m : 0, si: si, nota: !lab ? 'Sin días de trabajo aún' : tardes ? 'Llegó tarde ' + tardes + (tardes === 1 ? ' día' : ' días') : pres < lab ? 'Faltó ' + (lab - pres) + (lab - pres === 1 ? ' día' : ' días') : 'Siempre a tiempo' }); }
  const ade = r2_(movs.filter(m => m.tipo === 'adelanto').reduce((t, m) => t + Number(m.monto), 0)), des = r2_(movs.filter(m => m.tipo === 'descuento').reduce((t, m) => t + Number(m.monto), 0));
  const saldoAnt = r2_(movs.filter(m => m.tipo === 'saldo').reduce((t, m) => t + Number(m.monto), 0)); // + se le quedó debiendo · − él quedó debiendo
  const pago = movs.find(m => m.tipo === 'pago') || null, mBonos = r2_(bonos.reduce((t, b) => t + b.m, 0));
  return { lavadorId: l.id, nombre: l.nombre, semana: ini, fin: fin, carros: carros, montoCarros: r2_(montoCarros), porTipo: porTipo, extras: extras, montoExtras: r2_(montoExtras), detExtras: detExtras,
    laborables: lab, presentes: pres, tardes: tardes, bonos: bonos, montoBonos: mBonos, adelantos: ade, descuentos: des,
    saldoAnt: saldoAnt, total: r2_(montoCarros + montoExtras + mBonos + saldoAnt - ade - des), dias: diasSem,
    pagado: pago ? { id: pago.id, monto: pago.monto, fecha: pago.creado, gastoId: pago.gastoId, pasa: r2_(movsTodos.filter(m => m.tipo === 'saldo' && m.origen === pago.id && !m.anulado).reduce((t, m) => t + Number(m.monto), 0)) } : null,
    movs: movs.filter(m => m.tipo === 'adelanto' || m.tipo === 'descuento').map(m => ({ id: m.id, tipo: m.tipo, monto: m.monto, detalle: m.detalle, creado: m.creado })) };
}
function lavadores_(u, d) {
  lavReq_(u);
  const h = hoy_(), ini = d.semana && /^\d{4}-\d{2}-\d{2}$/.test(d.semana) ? semanaIni_(d.semana) : semanaIni_(h);
  const ctx = { ords: rows_('Ordenes'), asis: rows_('Asistencia'), movs: rows_('LavMovs') }, asisHoy = {};
  ctx.asis.forEach(a => { if (a.dia === h) asisHoy[a.lavadorId] = a; });
  const L = rows_('Lavadores').filter(l => l.activo !== false && l.activo !== 'false').sort((a, b) => String(a.entra || '99') + a.nombre < String(b.entra || '99') + b.nombre ? -1 : 1);
  return { hoy: h, semana: ini, cupoHoy: cupoLav_(h), lavadores: L.map(l => { const a = asisHoy[l.id], sem = lavSemana_(l, ini, ctx);
    const carrosHoy = ctx.ords.filter(o => ['listo', 'entregado'].indexOf(o.estado) >= 0 && String(o.creado).slice(0, 10) === h && norm_(o.lavador) === norm_(l.nombre)).length;
    return Object.assign({}, l, { trabajaHoy: trabaja_(l, h), llego: a ? a.hora : '', asisId: a ? a.id : '', tarde: a ? esTarde_(l, a.hora) : false, carrosHoy: carrosHoy, semana: sem }); }),
    inactivos: rows_('Lavadores').filter(l => l.activo === false || l.activo === 'false').map(l => ({ id: l.id, nombre: l.nombre })) };
}
function lavadorGuardar_(u, d) {
  lavReq_(u);
  const r = Object.assign({}, d.registro || {}), prev = r.id ? rows_('Lavadores').find(x => x.id === r.id) : null;
  if (r.id && !prev) throw new Error('El lavador ya no existe');
  if (r.nombre !== undefined) { r.nombre = txt_(r.nombre, 60); if (!r.nombre) throw new Error('Escribe el nombre del lavador'); }
  if (!prev && !r.nombre) throw new Error('Escribe el nombre del lavador');
  if (r.nombre && rows_('Lavadores').some(x => x.id !== r.id && x.activo !== false && norm_(x.nombre) === norm_(r.nombre))) throw new Error('Ya hay un lavador con ese nombre');
  if (r.telefono !== undefined) r.telefono = txt_(r.telefono, 20);
  if (r.dias !== undefined) r.dias = String(r.dias).split(',').filter(x => /^[0-6]$/.test(x)).filter((x, i, a) => a.indexOf(x) === i).sort().join(',');
  if (r.entra !== undefined) { r.entra = String(r.entra || '').slice(0, 5); if (r.entra && !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.entra)) throw new Error('Hora de entrada no válida'); }
  if (r.nota !== undefined) r.nota = txt_(r.nota, 200);
  if (r.activo !== undefined) r.activo = !!r.activo;
  if (!prev) { r.activo = r.activo === undefined ? true : r.activo; if (r.dias === undefined) r.dias = '0,1,2,3,4,5,6'; if (r.entra === undefined) r.entra = '07:00'; r.creado = ahora_(); }
  r.actualizado = ahora_();
  return upsert_('Lavadores', r);
}
function lavAsistencia_(u, d) {
  lavReq_(u);
  const l = rows_('Lavadores').find(x => x.id === d.lavadorId); if (!l) throw new Error('El lavador ya no existe');
  const hh = hoy_(), dia = d.dia && /^\d{4}-\d{2}-\d{2}$/.test(d.dia) ? d.dia : hh, h = dia;
  if (dia > hh) throw new Error('No se puede marcar un día que todavía no llega');
  if (dia < diaMas_(hh, -45)) throw new Error('Ese día ya es muy viejo para cambiarlo');
  if (rows_('LavMovs').some(m => m.lavadorId === l.id && m.semana === semanaIni_(dia) && m.tipo === 'pago' && !m.anulado)) throw new Error('Esa semana ya se le pagó a ' + l.nombre + ': no se puede cambiar su asistencia');
  const ya = rows_('Asistencia').find(a => a.lavadorId === l.id && a.dia === dia);
  if (d.quitar) { if (ya) deleteRow_('Asistencia', ya.id); return { ok: true, cupoHoy: cupoLav_(hh) }; }
  let hora = d.hora ? String(d.hora).slice(0, 5) : dia === hh ? ahora_().slice(11, 16) : (l.entra || '07:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new Error('Hora no válida');
  if (dia === hh && hora > ahora_().slice(11, 16)) hora = ahora_().slice(11, 16);
  if (ya) { if (!d.hora) return { asistencia: ya, tarde: esTarde_(l, ya.hora), cupoHoy: cupoLav_(hh) }; const a2 = upsert_('Asistencia', { id: ya.id, hora: hora }); return { asistencia: a2, tarde: esTarde_(l, hora), cupoHoy: cupoLav_(hh) }; }
  const a = upsert_('Asistencia', { lavadorId: l.id, dia: dia, hora: hora, usuarioId: u.id, creado: ahora_() });
  return { asistencia: a, tarde: esTarde_(l, hora), cupoHoy: cupoLav_(hh) };
}
function lavMov_(u, d) {
  lavReq_(u);
  const l = rows_('Lavadores').find(x => x.id === d.lavadorId); if (!l) throw new Error('El lavador ya no existe');
  const tipo = d.tipo === 'descuento' ? 'descuento' : d.tipo === 'adelanto' ? 'adelanto' : '';
  if (!tipo) throw new Error('Movimiento no válido');
  if (!esNum_(d.monto) || !(r2_(d.monto) > 0)) throw new Error('Escribe el monto');
  const monto = r2_(d.monto), ini = semanaIni_(hoy_());
  if (rows_('LavMovs').some(m => m.lavadorId === l.id && m.semana === ini && m.tipo === 'pago' && !m.anulado)) throw new Error('La semana de ' + l.nombre + ' ya se pagó: anota esto la próxima semana');
  const detalle = txt_(d.detalle, 120) || (tipo === 'adelanto' ? 'Adelanto' : 'Descuento');
  let gastoId = '';
  if (tipo === 'adelanto') gastoId = guardarGasto_(u, { registro: { fechaGasto: hoy_(), categoria: 'Planilla', detalle: 'Adelanto a ' + l.nombre, proveedor: '', monto: monto, metodo: d.metodo || 'Efectivo', nota: detalle } }).gasto.id;
  return upsert_('LavMovs', { lavadorId: l.id, tipo: tipo, monto: monto, detalle: detalle, semana: ini, gastoId: gastoId, usuarioId: u.id, anulado: false, creado: ahora_() });
}
function lavMovAnular_(u, d) {
  req_(u, ['admin']);
  const m = rows_('LavMovs').find(x => x.id === d.id); if (!m || m.anulado) throw new Error('El movimiento ya no existe');
  if (m.tipo === 'saldo') throw new Error('El saldo se quita anulando el pago de la semana anterior');
  if (m.tipo !== 'pago' && rows_('LavMovs').some(x => x.lavadorId === m.lavadorId && x.semana === m.semana && x.tipo === 'pago' && !x.anulado)) throw new Error('Esa semana ya se pagó: anula primero el pago');
  if (m.tipo === 'pago') {
    const sig = diaMas_(m.semana, 7);
    if (rows_('LavMovs').some(x => x.lavadorId === m.lavadorId && x.semana === sig && x.tipo === 'pago' && !x.anulado)) throw new Error('La semana siguiente ya se pagó: anula primero ese pago');
    rows_('LavMovs').filter(x => x.tipo === 'saldo' && x.origen === m.id && !x.anulado).forEach(x => upsert_('LavMovs', { id: x.id, anulado: true }));
  }
  if (m.gastoId) { const g = rows_('Gastos').find(x => x.id === m.gastoId); if (g && !g.anulado) anularGasto_(u, { id: g.id }); }
  return upsert_('LavMovs', { id: m.id, anulado: true });
}
function lavSemanaAcc_(u, d) {
  lavReq_(u);
  const l = rows_('Lavadores').find(x => x.id === d.lavadorId); if (!l) throw new Error('El lavador ya no existe');
  return lavSemana_(l, semanaIni_(d.semana && /^\d{4}-\d{2}-\d{2}$/.test(d.semana) ? d.semana : hoy_()));
}
function lavPagar_(u, d) {
  lavReq_(u);
  const l = rows_('Lavadores').find(x => x.id === d.lavadorId); if (!l) throw new Error('El lavador ya no existe');
  const ini = semanaIni_(d.semana && /^\d{4}-\d{2}-\d{2}$/.test(d.semana) ? d.semana : hoy_());
  if (ini > hoy_()) throw new Error('Esa semana todavía no empieza');
  const s = lavSemana_(l, ini);
  if (s.pagado) throw new Error('Esa semana ya se le pagó a ' + l.nombre);
  if (d.total !== undefined && Math.abs(r2_(d.total) - s.total) > 0.004) throw new Error('El pago cambió mientras lo veías (ahora es ' + money_(s.total, config_()) + '). Revísalo de nuevo.');
  // Lo que se le paga: por defecto todo; puede ser menos (el resto se le queda debiendo y pasa a la semana siguiente)
  const max = Math.max(0, s.total), monto = d.monto === undefined || d.monto === '' ? max : r2_(d.monto);
  if (!(monto >= 0)) throw new Error('Monto no válido');
  if (monto > max + 0.004) throw new Error('No puedes pagarle más de ' + money_(max, config_()) + ' esta semana. Si es un adelanto de la próxima, anótalo la próxima semana.');
  let gastoId = '';
  if (monto > 0) gastoId = guardarGasto_(u, { registro: { fechaGasto: hoy_(), categoria: 'Planilla', detalle: 'Pago semanal a ' + l.nombre, proveedor: '', monto: monto, metodo: d.metodo || 'Efectivo',
    nota: 'Semana ' + ini + ' al ' + s.fin + ' · ' + s.carros + ' carros' + (s.extras ? ' · ' + s.extras + ' extras' : '') } }).gasto.id;
  const p = upsert_('LavMovs', { lavadorId: l.id, tipo: 'pago', monto: monto, detalle: monto > 0 ? 'Pago semanal' : 'Semana cerrada sin pago', semana: ini, gastoId: gastoId, usuarioId: u.id, anulado: false, creado: ahora_(), origen: '' });
  const pasa = r2_(s.total - monto); // + se le quedó debiendo · − él quedó debiendo (adelantos de más)
  if (Math.abs(pasa) > 0.004) upsert_('LavMovs', { lavadorId: l.id, tipo: 'saldo', monto: pasa, detalle: (pasa > 0 ? 'Se le quedó debiendo' : 'Quedó debiendo') + ' de la semana del ' + ini, semana: diaMas_(ini, 7), gastoId: '', usuarioId: u.id, anulado: false, creado: ahora_(), origen: p.id });
  return lavSemana_(l, ini);
}

/* ===================== VARIOS GIROS EN UNA TIENDA =====================
 * El giro principal está en Config (giro). Los giros extra los activa Vic desde el Panel Molina
 * (columna «giros» de Licencias, separados por coma). Cada giro sale como un módulo en la tienda en línea.
 * Durante la prueba gratis solo se permite un giro. */
function girosExtra_() {
  const raw = MULTI_NEGOCIO ? (NEG && NEG.lic ? NEG.lic.giros : '') : PropertiesService.getScriptProperties().getProperty('GIROS_EXTRA');
  return String(raw || '').split(',').map(x => x.trim()).filter(x => x && own_(GIROS, x));
}
function girosActivos_(cfg) {
  cfg = cfg || config_();
  const p = own_(GIROS, cfg.giro) ? cfg.giro : 'otro', l = [p];
  girosExtra_().forEach(g => { if (l.indexOf(g) < 0) l.push(g); });
  return l;
}
/* ===== Códigos automáticos por giro (1.9.74) =====
 * Un producto nuevo sin código recibe el prefijo de su giro (sección) y el siguiente número: FAR-0001, FAR-0002…
 * Si trae su propio código (escrito o escaneado) se respeta. Los de ejemplo (EJ…) no cambian. */
const PREFIJO_GIRO = { tienda: 'TDA', variedades: 'VAR', ferreteria: 'FER', comida: 'RES', boutique: 'BOU', farmacia: 'FAR', vitaminas: 'VIT', repuestos: 'REP',
  carwash: 'LAV', joyeria: 'JOY', floristeria: 'FLO', manualidades: 'MAN', tecnologia: 'TEC', belleza: 'BEL', catalogo: 'CAT', panaderia: 'PAN',
  servicios: 'SER', streaming: 'STR', compras: 'CPL', recargas: 'REC', veterinaria: 'VET', otro: 'PRD' };
// ¿Es un código de los que pone el programa (letras de un giro + número)? En la tienda en línea no se le muestra al comprador
function esCodAuto_(c) { const m = /^([A-Z]{3})-\d{4,}$/i.exec(String(c || '')); return !!m && Object.keys(PREFIJO_GIRO).some(g => PREFIJO_GIRO[g] === m[1].toUpperCase()); }
// cods: { 'far-0001': … } con los códigos ya usados en minúscula; si no se pasa, se leen los productos
function codigoAuto_(giro, cods) {
  if (!cods) { cods = {}; rows_('Productos').forEach(p => { if (p.codigo) cods[String(p.codigo).toLowerCase()] = 1; }); }
  const pf = PREFIJO_GIRO[giro] || 'PRD', re = new RegExp('^' + pf + '-(\\d+)$', 'i');
  let mx = 0; Object.keys(cods).forEach(k => { const m = re.exec(k); if (m) mx = Math.max(mx, Number(m[1])); });
  let c; do { mx++; c = pf + '-' + String(mx).padStart(4, '0'); } while (cods[c.toLowerCase()]);
  return c;
}
// A qué giro pertenece un producto: el que tenga anotado; si no, el giro activo que tenga su categoría; si no, el principal
function giroDeProd_(p, activos) {
  if (p.giro && activos.indexOf(p.giro) >= 0) return p.giro;
  const c = norm_(p.categoria); // igual que en la app: sin tildes ni mayúsculas
  if (c) for (let i = 0; i < activos.length; i++) { if (GIROS[activos[i]].cats.some(x => norm_(x) === c)) return activos[i]; }
  return activos[0];
}
/* ===== Reportes por sección (giro) =====
 * Cada línea vendida va a una sección: la que quedó guardada al vender o, en ventas anteriores, la de su producto.
 * Una compra desde enlace va a «Compras en línea». Una línea sin producto (envío, artículo escrito a mano) va a la
 * sección que más vendió en esa misma venta. Así cada venta se reparte entre sus secciones sin perder un centavo. */
function giroLinea_(i, pm, activos) {
  if (i.giro && own_(GIROS, i.giro)) return i.giro;
  const p = i.productoId ? pm[i.productoId] : null;
  if (p) return giroDeProd_(p, activos);
  if (/^compra en l[ií]nea/i.test(String(i.descripcion || '')) && activos.indexOf('compras') >= 0) return 'compras';
  return '';
}
// lin: sección de cada línea (por id) · peso: qué parte de cada documento es de cada sección (0 a 1)
function seccionesDe_(docs, det, activos, pm, campo) {
  campo = campo || 'ventaId';
  const lin = {}, porD = {}, peso = {};
  det.forEach(x => { (porD[x[campo]] = porD[x[campo]] || []).push(x); lin[x.id] = giroLinea_(x, pm, activos); });
  docs.forEach(v => {
    const ls = porD[v.id] || [], m = {};
    ls.forEach(x => { if (lin[x.id]) m[lin[x.id]] = (m[lin[x.id]] || 0) + Math.max(0, Number(x.total) || 0); });
    const gs = Object.keys(m), dom = gs.length ? gs.reduce((a, b) => m[b] > m[a] ? b : a) : activos[0];
    ls.forEach(x => { if (!lin[x.id]) { lin[x.id] = dom; m[dom] = (m[dom] || 0) + Math.max(0, Number(x.total) || 0); } });
    const tot = Object.keys(m).reduce((a, g) => a + m[g], 0), w = {};
    if (tot > 0) Object.keys(m).forEach(g => { if (m[g] > 0) w[g] = m[g] / tot; }); else w[dom] = 1;
    peso[v.id] = w;
  });
  return { lin: lin, peso: peso };
}
const giroValido_ = g => (g && own_(GIROS, String(g)) ? String(g) : '');
/* ===== Sucursales (función en prueba «sucursales») =====
 * Un negocio de un solo giro puede tener sucursales: cada local trabaja como una «tienda» del modo tienda
 * (usuario asignado, su caja, sus ventas). Los locales son 'P' (principal) y 'S1', 'S2'… (Config.sucursales). */
function sucOn_(cfg) {
  if (!MULTI_NEGOCIO || !NEG || !NEG.lic) return false;
  try { if (betaDe_(NEG.lic).indexOf('sucursales') < 0) return false; } catch (e) { return false; }
  return girosActivos_(cfg).length === 1;
}
// Locales activos: la principal primero y después las sucursales activas
function sucursalesCfg_(cfg) {
  cfg = cfg || config_();
  const l = parseJ_(cfg.sucursales, []);
  return [{ id: 'P', nombre: String(cfg.nomPrincipal || '') || 'Principal', activa: true }]
    .concat((Array.isArray(l) ? l : []).filter(x => x && /^S\d+$/.test(x.id) && x.activa !== false).map(x => ({ id: x.id, nombre: String(x.nombre || x.id), activa: true, cargaCerrada: !!x.cargaCerrada })));
}
// ¿El negocio trabaja por sucursales? (la función encendida y al menos una sucursal activa)
function esSuc_(cfg) { cfg = cfg || config_(); return sucOn_(cfg) && sucursalesCfg_(cfg).length > 1; }
// Tiendas donde se trabaja: los giros (con 2 o más) o los locales (con sucursales); si no, el único giro
function tiendasAct_(cfg) {
  cfg = cfg || config_();
  const g = girosActivos_(cfg);
  if (g.length > 1) return g;
  return esSuc_(cfg) ? sucursalesCfg_(cfg).map(x => x.id) : g;
}
// El dueño pasa un cliente a otro local; sus facturas con saldo se van con él (las cobra el nuevo local)
function clienteLocal_(u, d) {
  req_(u, ['admin']);
  if (!esSuc_()) throw new Error('Las sucursales no están activas');
  if (tiendaAsignada_(u, tiendasAct_())) throw new Error('Esto solo lo puede hacer el dueño del negocio');
  const loc = String(d.local || ''); if (sucursalesCfg_().map(x => x.id).indexOf(loc) < 0) throw new Error('Ese local no existe');
  const c = rows_('Clientes').find(x => x.id === d.id); if (!c) throw new Error('Cliente no encontrado');
  upsert_('Clientes', { id: c.id, sucursal: loc });
  rows_('Ventas').filter(v => v.clienteId === c.id && !v.anulada && v.saldo > 0.004).forEach(v => upsert_('Ventas', { id: v.id, sucursal: loc }));
  return { id: c.id, sucursal: loc };
}
/* ===== Sucursales: envíos y cuenta entre locales =====
 * La principal envía mercadería (sale de su existencia y queda «en camino»); la sucursal la recibe: lo aceptado entra a
 * su existencia y queda debiéndolo a la principal; lo que no acepta regresa a la principal. */
// Corre fn moviendo la existencia de otro local ('' = principal). Junto con conDocLocal_, los únicos lugares que cambian LOC_STOCK dentro de una solicitud
function conLocal_(loc, fn) { const a = LOC_STOCK, v = LOC_VER; LOC_STOCK = /^S/.test(loc) ? loc : ''; LOC_VER = ''; try { return fn(); } finally { LOC_STOCK = a; LOC_VER = v; } }
// Anular o editar un documento (venta, compra, abono, pago, gasto): todo se hace en SU local, no en el que eligió quien lo pide.
// Lo que se devuelve a la app (productos, clientes) se vuelve a leer en el local de quien lo pidió.
function conDocLocal_(u, x, que, fn) {
  if (!SUC_REQ || !x) return fn();
  const loc = /^S\d+$/.test(x.sucursal) ? x.sucursal : 'P', fija = tiendaAsignada_(u, tiendasAct_());
  if (fija && fija !== loc) throw new Error(que + ' es de otro local');
  const a = [LOC, LOC_STOCK, LOC_CLI];
  LOC = loc; LOC_STOCK = /^S/.test(loc) ? loc : ''; LOC_CLI = loc;
  let r; try { r = fn(); } finally { LOC = a[0]; LOC_STOCK = a[1]; LOC_CLI = a[2]; }
  if (r && Array.isArray(r.productos)) r.productos = rows_('Productos');
  if (r && Array.isArray(r.clientes)) r.clientes = rows_('Clientes');
  return r;
}
const esDueno_ = u => u && u.rol === 'admin' && !tiendaAsignada_(u, tiendasAct_());
function sucReq_() { if (!esSuc_()) throw new Error('Las sucursales no están activas en tu negocio'); }
const trasPublico_ = t => Object.assign({}, t, { items: parseJ_(t.items, []), destinoNom: nomLocal_(t.destino) });
function trasladoCrear_(u, d) {
  sucReq_();
  if (!esDueno_(u)) throw new Error('Solo el dueño puede enviar mercadería a una sucursal');
  const dest = String(d.destino || '');
  if (!/^S/.test(dest) || sucursalesCfg_().map(x => x.id).indexOf(dest) < 0) throw new Error('Elige la sucursal');
  const its = Array.isArray(d.items) ? d.items : [];
  if (!its.length) throw new Error('Agrega los productos que vas a enviar');
  const pm = porId_(conLocal_('', () => rows_('Productos'))), cambios = {}, items = [], pide = {}, pideT = {}, R = conLocal_('', () => reservado_('', pm));
  its.forEach(i => {
    const p = pm[i && i.productoId];
    if (!p || !p.activo) throw new Error('Uno de los productos ya no existe');
    if (p.tipo !== 'producto') throw new Error('«' + p.nombre + '» no controla existencias');
    const n = r3_(i.cantidad); if (!(n > 0)) throw new Error('Escribe la cantidad de «' + p.nombre + '»');
    const V = varsDe_(p), vk = V ? varKey_(p, i.variante) : '';
    if (V && !vk) throw new Error('Elige la opción de «' + p.nombre + '»');
    const k = p.id + (vk ? SEPV + vk : ''), hay = dispo_(p, vk, R), res = R[k] || R[p.id] || 0;
    pide[k] = r3_((pide[k] || 0) + n); pideT[p.id] = r3_((pideT[p.id] || 0) + n);
    if (pide[k] > hay + 0.0005 || (vk && res && pideT[p.id] > dispo_(p, '', R) + 0.0005)) throw new Error('No hay suficiente «' + p.nombre + (vk ? ' · ' + vk : '') + '» en la principal (hay ' + hay + (res ? ' disponibles; ' + res + ' reservadas para pedidos' : '') + ')');
    const precio = i.precio !== undefined && i.precio !== '' && esNum_(i.precio) ? Math.max(0, r2_(i.precio)) : r2_(Number(p.costo) || 0);
    cambios[k] = r3_((cambios[k] || 0) - n);
    items.push({ productoId: p.id, variante: vk, nombre: p.nombre, cantidad: n, precio: precio, recibido: 0 });
  });
  const cfg = config_(), num = (Number(cfg.seqE) || 0) + 1; guardarConfig_({ seqE: String(num) });
  const t = upsert_('Traslados', { numero: 'E-' + String(num).padStart(4, '0'), fecha: ahora_(), destino: dest, items: JSON.stringify(items),
    total: r2_(items.reduce((a, x) => a + x.cantidad * x.precio, 0)), estado: 'camino', nota: txt_(d.nota, 200), notaRecibe: '', usuarioId: u.id, recibidoPor: '', recibidoEl: '', anulacion: '', creado: ahora_() });
  conLocal_('', () => moverStock_(cambios, 'envío', t.id, u, t.numero + ' a ' + nomLocal_(dest)));
  return trasPublico_(t);
}
function trasladoRecibir_(u, d) {
  sucReq_();
  const t = rows_('Traslados').find(x => x.id === d.id); if (!t) throw new Error('El envío no existe');
  if (!esDueno_(u) && tiendaAsignada_(u, tiendasAct_()) !== t.destino) throw new Error('Este envío es de otra sucursal');
  if (t.estado !== 'camino') throw new Error(t.estado === 'anulado' ? 'Este envío se anuló' : 'Este envío ya se recibió');
  const items = parseJ_(t.items, []), rec = d.recibido || {}, entra = {}, vuelve = {};
  items.forEach((x, i) => {
    const n = rec[i] === undefined || rec[i] === '' ? x.cantidad : r3_(rec[i]);
    if (!(n >= 0) || n > x.cantidad + 0.0005) throw new Error('Revisa la cantidad recibida de «' + x.nombre + '» (se enviaron ' + x.cantidad + ')');
    x.recibido = n; const k = x.productoId + (x.variante ? SEPV + x.variante : '');
    if (n > 0) entra[k] = r3_((entra[k] || 0) + n);
    if (x.cantidad - n > 0.0005) vuelve[k] = r3_((vuelve[k] || 0) + x.cantidad - n);
  });
  const nota = txt_(d.nota, 200), todo = !Object.keys(vuelve).length;
  const r = upsert_('Traslados', { id: t.id, items: JSON.stringify(items), total: r2_(items.reduce((a, x) => a + x.recibido * x.precio, 0)), estado: todo ? 'aceptado' : 'parcial',
    notaRecibe: nota, recibidoPor: u.id, recibidoEl: ahora_() });
  conLocal_(t.destino, () => moverStock_(entra, 'envío recibido', t.id, u, t.numero + ' de la principal'));
  if (!todo) conLocal_('', () => moverStock_(vuelve, 'envío devuelto', t.id, u, t.numero + ' · no aceptado' + (nota ? ' · ' + nota : '')));
  return trasPublico_(r);
}
function trasladoAnular_(u, d) {
  sucReq_();
  if (!esDueno_(u)) throw new Error('Solo el dueño puede anular un envío');
  const t = rows_('Traslados').find(x => x.id === d.id); if (!t) throw new Error('El envío no existe');
  if (t.estado !== 'camino') throw new Error('Solo se puede anular un envío que todavía no se recibió');
  const motivo = txt_(d.motivo, 200); if (!motivo) throw new Error('Escribe por qué anulas el envío');
  const vuelve = {}; parseJ_(t.items, []).forEach(x => { const k = x.productoId + (x.variante ? SEPV + x.variante : ''); vuelve[k] = r3_((vuelve[k] || 0) + x.cantidad); });
  const r = upsert_('Traslados', { id: t.id, estado: 'anulado', anulacion: ahora_() + ' · ' + motivo });
  conLocal_('', () => moverStock_(vuelve, 'anulación', t.id, u, 'Anulación ' + t.numero + ' · ' + motivo));
  return trasPublico_(r);
}
// Cuenta de una sucursal con la principal: lo aceptado de los envíos menos los abonos confirmados
function cuentaSuc_(suc) {
  const cfgS = (parseJ_(config_().sucursales, []) || []).find(x => x && x.id === suc) || {}, si = r2_(Number(cfgS.saldoIni) || 0); // saldo con el que empezó la cuenta (lo pone el dueño)
  const tr = rows_('Traslados').filter(t => t.destino === suc && (t.estado === 'aceptado' || t.estado === 'parcial'));
  const ab = rows_('AbonosSuc').filter(a => a.sucursal === suc);
  const conf = ab.filter(a => a.estado === 'confirmado'), pend = ab.filter(a => a.estado === 'pendiente');
  const movs = tr.map(t => ({ tipo: 'envío', id: t.id, fecha: t.recibidoEl || t.fecha, numero: t.numero, monto: t.total, estado: t.estado }))
    .concat(ab.map(a => ({ tipo: 'abono', id: a.id, fecha: a.fecha, monto: a.monto, metodo: a.metodo, estado: a.estado, nota: a.nota, motivo: a.motivo, foto: a.foto })))
    .concat(si ? [{ tipo: 'saldo inicial', id: 'SI', fecha: cfgS.saldoIniFecha || '', monto: si, estado: 'aceptado' }] : []);
  return { saldoIni: si, saldo: r2_(si + tr.reduce((s, t) => s + t.total, 0) - conf.reduce((s, a) => s + a.monto, 0)), porConfirmar: r2_(pend.reduce((s, a) => s + a.monto, 0)),
    abonosPend: pend.map(a => Object.assign({}, a)), movimientos: desc_(movs, 'fecha').slice(0, 60) };
}
function cuentasSuc_(u, d) {
  sucReq_();
  const fija = esDueno_(u) ? '' : tiendaAsignada_(u, tiendasAct_());
  if (!esDueno_(u) && !/^S/.test(fija)) throw new Error('Esta cuenta es de las sucursales');
  const us = porId_(rows_('Usuarios'));
  return sucursalesCfg_().filter(x => x.id !== 'P' && (!fija || x.id === fija)).map(x => {
    const c = cuentaSuc_(x.id); c.abonosPend.forEach(a => { a.usuario = us[a.usuarioId] ? us[a.usuarioId].nombre : ''; });
    return Object.assign({ id: x.id, nombre: x.nombre }, c, { traslados: desc_(rows_('Traslados').filter(t => t.destino === x.id), 'fecha').slice(0, 30).map(trasPublico_) });
  });
}
const METODOS_SUC = ['Efectivo', 'Transferencia', 'Tigo Money'];
// Saldo inicial: lo que la sucursal ya le debía a la principal antes de usar el programa (solo el dueño; se puede corregir)
function sucSaldoInicial_(u, d) {
  sucReq_();
  if (!esDueno_(u)) throw new Error('Solo el dueño pone el saldo inicial de una sucursal');
  const suc = String(d.sucursal || ''); if (!sucursalesCfg_().some(x => x.id === suc && x.id !== 'P')) throw new Error('Elige la sucursal');
  const m = Number(d.monto); if (d.monto === '' || d.monto === null || !isFinite(m) || m < 0 || m > 1e9) throw new Error('Escribe un monto válido (0 o más)');
  sucCfgSet_(suc, { saldoIni: r2_(m), saldoIniFecha: ahora_(), saldoIniPor: u.id });
  return cuentaSuc_(suc);
}
// La sucursal abona a la principal: queda por confirmar (en efectivo sale de su caja desde ya)
function abonoSucCrear_(u, d) {
  sucReq_();
  const suc = esDueno_(u) ? '' : tiendaAsignada_(u, tiendasAct_());
  if (!/^S/.test(suc)) throw new Error('El abono lo registra la sucursal');
  req_(u, ['admin', 'cajero']);
  const monto = r2_(d.monto); if (!(monto > 0)) throw new Error('El monto debe ser mayor a cero');
  const metodo = METODOS_SUC.indexOf(d.metodo) >= 0 ? d.metodo : ''; if (!metodo) throw new Error('Elige cómo pagas');
  const c = cuentaSuc_(suc), libre = r2_(c.saldo - c.porConfirmar);
  if (monto > libre + 0.004) throw new Error('El abono no puede ser mayor a lo que debes' + (c.porConfirmar ? ' (menos lo que está por confirmar)' : '') + ': ' + libre.toFixed(2));
  const foto = String(d.foto || ''); if (foto && !/^[\w\-.\/:]{4,300}$/.test(foto)) throw new Error('La foto no es válida');
  return upsert_('AbonosSuc', { fecha: ahora_(), sucursal: suc, monto: monto, metodo: metodo, foto: foto, nota: txt_(d.nota, 200), estado: 'pendiente', motivo: '', usuarioId: u.id,
    confirmadoPor: '', confirmadoEl: '', creado: ahora_(), anulacion: '', confMs: '' });
}
// El dueño confirma (baja la deuda; en efectivo entra a la caja de la principal) o rechaza con motivo (el efectivo regresa a la sucursal)
function abonoSucResolver_(u, d) {
  sucReq_();
  if (!esDueno_(u)) throw new Error('Solo el dueño confirma los abonos de las sucursales');
  const a = rows_('AbonosSuc').find(x => x.id === d.id); if (!a) throw new Error('El abono no existe');
  if (a.estado !== 'pendiente') throw new Error('Este abono ya se resolvió');
  if (d.aceptar) return upsert_('AbonosSuc', { id: a.id, estado: 'confirmado', confirmadoPor: u.id, confirmadoEl: ahora_(), confMs: marca_() });
  const motivo = txt_(d.motivo, 200); if (!motivo) throw new Error('Escribe por qué rechazas el abono');
  return upsert_('AbonosSuc', { id: a.id, estado: 'rechazado', motivo: motivo, confirmadoPor: u.id, confirmadoEl: ahora_(), anulacion: marca_() });
}
/* ===== Sucursales: carga inicial =====
 * La mercadería que la sucursal ya tenía cuando empezó a usar el programa. No sale de la principal ni crea deuda.
 * La hace el dueño o el encargado de esa sucursal hasta que el dueño la cierra (la puede volver a abrir). */
function sucCfgSet_(suc, cambio) {
  const prev = parseJ_(config_().sucursales, []), l = Array.isArray(prev) ? prev : [];
  const x = l.find(o => o && o.id === suc); if (!x) throw new Error('Esa sucursal no existe');
  Object.assign(x, cambio); guardarConfig_({ sucursales: JSON.stringify(l) });
}
function sucCarga_(u, d) {
  sucReq_();
  const suc = String(d.sucursal || ''), loc = sucursalesCfg_().find(x => x.id === suc && x.id !== 'P');
  if (!loc) throw new Error('Elige la sucursal');
  if (!esDueno_(u) && !(u.rol === 'admin' && tiendaAsignada_(u, tiendasAct_()) === suc)) throw new Error('La carga inicial la hace el dueño o el encargado de la sucursal');
  if (loc.cargaCerrada) throw new Error('La carga inicial de ' + loc.nombre + ' ya se cerró. Pídele al dueño que la vuelva a abrir.');
  const its = Array.isArray(d.items) ? d.items.slice(0, 500) : [];
  if (!its.length) throw new Error('Agrega los productos de la carga');
  const prods = conLocal_('', () => rows_('Productos')).filter(p => !p.sucursal || p.sucursal === suc), pm = porId_(prods), pc = {};
  prods.forEach(p => { if (p.codigo) pc[String(p.codigo).trim().toLowerCase()] = p; });
  const faltan = [], cambios = {};
  its.forEach(i => {
    const p = i && i.productoId ? pm[i.productoId] : pc[String((i && i.codigo) || '').trim().toLowerCase()];
    if (!p || !p.activo) { faltan.push(String((i && (i.codigo || i.nombre)) || '?').slice(0, 40)); return; }
    if (p.tipo !== 'producto') throw new Error('«' + p.nombre + '» no controla existencias');
    const n = r3_(i.cantidad); if (!(n > 0)) throw new Error('Escribe la cantidad de «' + p.nombre + '»');
    const V = varsDe_(p), vk = V ? varKey_(p, i.variante) : '';
    if (V && !vk) throw new Error('Elige la opción de «' + p.nombre + '»');
    const k = p.id + (vk ? SEPV + vk : ''); cambios[k] = r3_((cambios[k] || 0) + n);
  });
  if (faltan.length) throw new Error('Estos códigos no están en el catálogo de la principal: ' + faltan.slice(0, 15).join(', ') + (faltan.length > 15 ? '…' : '') + '. La principal debe crearlos primero.');
  conLocal_(suc, () => moverStock_(cambios, 'carga inicial', '', u, 'Carga inicial de ' + loc.nombre));
  return { cargados: Object.keys(cambios).length, productos: rows_('Productos') };
}
// Catálogo de la principal para la carga inicial (sin costos): la sucursal solo ve lo suyo, pero carga desde aquí
function sucCatalogo_(u, d) {
  sucReq_();
  const suc = String(d.sucursal || ''), loc = sucursalesCfg_().find(x => x.id === suc && x.id !== 'P');
  if (!loc) throw new Error('Elige la sucursal');
  if (!esDueno_(u) && !(u.rol === 'admin' && tiendaAsignada_(u, tiendasAct_()) === suc)) throw new Error('La carga inicial la hace el dueño o el encargado de la sucursal');
  const ex = existSuc_(suc);
  return conLocal_('', () => rows_('Productos')).filter(p => p.activo && p.tipo === 'producto' && (!p.sucursal || p.sucursal === suc)).map(p => ({ id: p.id, nombre: p.nombre, codigo: p.codigo, categoria: p.categoria, icono: p.icono, opciones: varsDe_(p) ? Object.keys(varsDe_(p)) : [], tiene: ex[p.id] ? Number(ex[p.id].stock) || 0 : 0 }));
}
function sucCargaCerrar_(u, d) {
  sucReq_();
  if (!esDueno_(u)) throw new Error('Solo el dueño cierra la carga inicial');
  const suc = String(d.sucursal || ''); if (!sucursalesCfg_().some(x => x.id === suc && x.id !== 'P')) throw new Error('Elige la sucursal');
  sucCfgSet_(suc, { cargaCerrada: !d.abrir });
  return sucursalesCfg_();
}
/* ===== Sucursales: desactivar =====
 * Lo que tiene la sucursal regresa a la principal y baja su deuda (al precio del último envío; si nunca se envió, al costo).
 * Lo que falte queda como cliente deudor de la principal a nombre del responsable que escoja el dueño. */
function sucDesactivar_(u, d) {
  sucReq_();
  if (!esDueno_(u)) throw new Error('Solo el dueño desactiva una sucursal');
  const suc = String(d.id || ''), loc = sucursalesCfg_().find(x => x.id === suc && x.id !== 'P');
  if (!loc) throw new Error('Esa sucursal no existe o ya está desactivada');
  if (rows_('Traslados').some(t => t.destino === suc && t.estado === 'camino')) throw new Error('Hay envíos en camino a ' + loc.nombre + ': que los reciba o anúlalos primero');
  if (rows_('AbonosSuc').some(a => a.sucursal === suc && a.estado === 'pendiente')) throw new Error(loc.nombre + ' tiene abonos por confirmar: confírmalos o recházalos primero');
  const nombre = txt_(d.responsable, 80).trim();
  const cli = d.clienteId ? rows_('Clientes').find(c => c.id === d.clienteId) : null;
  // Precio del último envío de cada producto (y opción)
  const precio = {};
  rows_('Traslados').filter(t => t.destino === suc && (t.estado === 'aceptado' || t.estado === 'parcial')).sort((a, b) => String(a.recibidoEl || a.fecha).localeCompare(String(b.recibidoEl || b.fecha)))
    .forEach(t => parseJ_(t.items, []).forEach(x => { precio[x.productoId + (x.variante ? SEPV + x.variante : '')] = Number(x.precio) || 0; precio[x.productoId] = Number(x.precio) || 0; }));
  const pm = porId_(conLocal_('', () => rows_('Productos'))), ex = existSuc_(suc), sale = {}, entra = {};
  let valor = 0, n = 0;
  Object.keys(ex).forEach(id => {
    const p = pm[id], e = ex[id]; if (!p || p.tipo !== 'producto') return;
    const V = varsDe_(p), E = V ? parseJ_(e.variantes, {}) || {} : null;
    const partes = V ? Object.keys(V).map(k => [id + SEPV + k, Number(E[k] && E[k].s) || 0]) : [[id, Number(e.stock) || 0]];
    partes.forEach(([k, q]) => { if (!(q > 0.0005)) return; sale[k] = -q; entra[k] = q; n += q;
      const pr = precio[k] !== undefined ? precio[k] : precio[id] !== undefined ? precio[id] : Number(p.costo) || 0; valor = r2_(valor + q * pr); });
  });
  if (!d.ver && !cli && !nombre && cuentaSuc_(suc).saldo - valor > 0.004) throw new Error('Escribe el nombre del responsable: a su nombre queda lo que falta'); // solo si queda deuda
  if (d.ver) { const dv = cuentaSuc_(suc).saldo; return { valor: valor, unidades: r3_(n), deuda: dv, devuelto: r2_(Math.max(0, Math.min(valor, dv))), saldoCliente: r2_(Math.max(0, dv - valor)) }; } // vista previa: no cambia nada
  if (Object.keys(sale).length) {
    conLocal_(suc, () => moverStock_(sale, 'devolución a la principal', '', u, 'Al desactivar ' + loc.nombre));
    conLocal_('', () => moverStock_(entra, 'devolución de sucursal', '', u, 'Regresa de ' + loc.nombre));
  }
  const deuda = cuentaSuc_(suc).saldo, devol = r2_(Math.max(0, Math.min(valor, deuda))), resto = r2_(Math.max(0, deuda - devol));
  const ab = (monto, metodo, nota) => upsert_('AbonosSuc', { fecha: ahora_(), sucursal: suc, monto: monto, metodo: metodo, foto: '', nota: nota, estado: 'confirmado', motivo: '', usuarioId: u.id,
    confirmadoPor: u.id, confirmadoEl: ahora_(), creado: ahora_(), anulacion: '', confMs: marca_() });
  if (devol > 0.004) ab(devol, 'Devolución de mercadería', 'Al desactivar la sucursal: ' + r3_(n) + ' unidades regresan a la principal');
  let clienteId = '';
  if (resto > 0.004) {
    let c = cli;
    if (!c) { const k = nombre.toLowerCase(); c = rows_('Clientes').find(x => (x.sucursal || 'P') === 'P' && String(x.nombre).trim().toLowerCase() === k) || upsert_('Clientes', { nombre: nombre, telefono: '', activo: true, creado: ahora_(), sucursal: 'P' }); }
    else if ((c.sucursal || 'P') !== 'P') upsert_('Clientes', { id: c.id, sucursal: 'P' });
    const seq = (Number(config_().seqSI) || 0) + 1; guardarConfig_({ seqSI: String(seq) });
    appendRows_('Ventas', [{ id: newId_('Ventas'), numero: 'SI-' + String(seq).padStart(5, '0'), fecha: ahora_(), clienteId: c.id, clienteNombre: c.nombre, usuarioId: u.id,
      subtotal: resto, descuento: 0, isv: 0, total: resto, costo: 0, metodo: 'Crédito', recibido: 0, cambio: 0, saldo: resto, anulada: false, sucursal: 'P',
      nota: txt_('Saldo de ' + loc.nombre + ' al desactivarla', 200), clave: PREF_SALDO_INI + '_SUC_' + suc + '_' + Date.now(), interes: 0, plazo: '', recibo: '', usado: 0, pagoRec: '' }]);
    ab(resto, 'Pasa a cliente', 'Queda como deuda de ' + c.nombre);
    clienteId = c.id;
  }
  rows_('Productos').filter(p => p.sucursal === suc).forEach(p => upsert_('Productos', { id: p.id, sucursal: '' })); // lo que creó la sucursal pasa a la principal
  sucCfgSet_(suc, { activa: false });
  return { valor: valor, unidades: n, devuelto: devol, saldoCliente: resto, clienteId: clienteId, sucursales: sucursalesCfg_() };
}
// Inicio: el dueño ve cuánto le deben las sucursales; la sucursal, cuánto debe y qué envíos tiene por recibir
function sucInicio_(u) {
  const fija = esDueno_(u) ? '' : tiendaAsignada_(u, tiendasAct_());
  const items = t => parseJ_(t.items, []).reduce((a, x) => a + (Number(x.cantidad) || 0), 0);
  if (esDueno_(u)) {
    const locales = sucursalesCfg_().filter(x => x.id !== 'P').map(x => { const c = cuentaSuc_(x.id); return { id: x.id, nombre: x.nombre, saldo: c.saldo, porConfirmar: c.porConfirmar, nPend: c.abonosPend.length }; });
    return { deben: r2_(locales.reduce((a, x) => a + x.saldo, 0)), porConfirmar: r2_(locales.reduce((a, x) => a + x.porConfirmar, 0)), nPend: locales.reduce((a, x) => a + x.nPend, 0),
      enCamino: rows_('Traslados').filter(t => t.estado === 'camino').length, locales: locales };
  }
  if (!/^S/.test(fija)) return null;
  const c = cuentaSuc_(fija);
  return { local: fija, debe: c.saldo, porConfirmar: c.porConfirmar, porRecibir: desc_(rows_('Traslados').filter(t => t.destino === fija && t.estado === 'camino'), 'fecha').map(t => ({ id: t.id, numero: t.numero, fecha: t.fecha, n: items(t), total: t.total })) };
}
// Envíos: el dueño ve todos; la sucursal, solo los suyos
function traslados_(u, d) {
  sucReq_();
  const fija = esDueno_(u) ? '' : tiendaAsignada_(u, tiendasAct_());
  if (!esDueno_(u) && !/^S/.test(fija)) return { lista: [], enCamino: 0 };
  const l = desc_(rows_('Traslados').filter(t => !fija || t.destino === fija), 'fecha');
  return { lista: l.slice(0, 100).map(trasPublico_), enCamino: l.filter(t => t.estado === 'camino').length };
}
const nomLocal_ = (id, cfg) => { const x = sucursalesCfg_(cfg).find(s => s.id === id); return x ? x.nombre : id; };
// El dueño crea, renombra y desactiva sucursales. Un id nunca se reusa ni se borra (los movimientos lo guardan)
function guardarSucursales_(u, d) {
  req_(u, ['admin']);
  if (!sucOn_()) throw new Error('Las sucursales todavía no están disponibles para tu negocio');
  const cfg = config_(), prev = parseJ_(cfg.sucursales, []), viejas = Array.isArray(prev) ? prev.filter(x => x && /^S\d+$/.test(x.id)) : [];
  let n = viejas.reduce((m, x) => Math.max(m, Number(x.id.slice(1)) || 0), 0);
  const lista = Array.isArray(d.lista) ? d.lista : [], out = viejas.map(x => Object.assign({}, x, { activa: x.activa !== false })); // conserva lo demás (carga inicial cerrada)
  lista.forEach(x => {
    const nombre = txt_(x && x.nombre, 40).trim(); if (!nombre) throw new Error('Escribe el nombre de la sucursal');
    const ya = x.id ? out.find(o => o.id === x.id) : null;
    if (ya) {
      if (ya.activa && x.activa === false && (cuentaSuc_(ya.id).saldo > 0.004 || Object.keys(existSuc_(ya.id)).some(k => Number(existSuc_(ya.id)[k].stock) > 0.0005)))
        throw new Error(ya.nombre + ' tiene mercadería o deuda: usa «Desactivar» para que regrese a la principal');
      ya.nombre = nombre; ya.activa = x.activa !== false;
    }
    else out.push({ id: 'S' + (++n), nombre: nombre, activa: x.activa !== false });
  });
  const max = maxSucDe_(NEG && NEG.lic), antes = viejas.filter(x => x.activa !== false).length, ahora = out.filter(x => x.activa).length;
  if (ahora > max && ahora > antes) throw new Error('Tu negocio puede tener ' + max + (max === 1 ? ' sucursal' : ' sucursales') + '. Para tener más, escríbenos a Molina Soluciones Digitales (WhatsApp 3313-0265).');
  const reg = { sucursales: JSON.stringify(out) };
  if (d.nomPrincipal !== undefined) reg.nomPrincipal = txt_(d.nomPrincipal, 40).trim();
  guardarConfig_(reg);
  return sucursalesCfg_();
}
/* ===== Modo tienda (varios giros) =====
 * Con 2 o más giros, cada giro trabaja como una tienda: al entrar se elige la tienda y la app muestra solo lo suyo.
 * Cada venta, gasto, cobro, compra y pago guarda en qué tienda se hizo. Con «una caja por tienda» (Ajustes) cada
 * tienda cuenta y cierra su propio efectivo. Un usuario con tienda asignada solo ve la suya (lo hace cumplir el servidor).
 * En las hojas, la tienda de cada movimiento y la asignada a cada usuario van en la columna «sucursal»
 * (la columna «tienda» de Productos ya se usa para «sale en la tienda en línea»). */
// Tienda con la que trabaja esta solicitud: la asignada al usuario manda; si no, la que eligió en la app ('' = todas)
function tiendaReq_(u, d) {
  const act = tiendasAct_(); if (act.length < 2) return '';
  const fija = tiendaAsignada_(u, act); if (fija) return fija;
  const t = String((d && d.tienda) || ''); return act.indexOf(t) >= 0 ? t : '';
}
// Tienda fija del usuario. El dueño (administrador sin tienda) ve todas; el encargado (administrador con tienda) y los
// demás roles con tienda solo la suya. Si su tienda se apagó, trabaja en la principal (nunca en todas)
function tiendaAsignada_(u, act) {
  if (u && !u.sucursal && u.rol !== 'admin' && act.length > 1 && act[0] === 'P') return 'P'; // con sucursales, quien no es administrador ni tiene local trabaja en la principal
  if (!u || !u.sucursal || act.length < 2) return '';
  return act.indexOf(u.sucursal) >= 0 ? u.sucursal : act[0];
}
// Encargado de tienda: administrador con una tienda asignada. Administra solo esa tienda ('' = no es encargado)
function encargado_(u) { return u && u.rol === 'admin' ? tiendaAsignada_(u, tiendasAct_()) : ''; }
// Lo que solo hace el dueño del negocio (afecta a todo el negocio, a la licencia o a la contabilidad)
const SOLO_DUENO = ['guardarSucursales', 'sucSaldoInicial', 'sucDesactivar', 'sucCargaCerrar', 'clienteLocal', 'borrarDatos', 'limpiezaVer', 'limpiezaOmitir', 'limpiarPrueba', 'eliminarCuenta', 'misDatos', 'respaldo', 'respCorreoPedir', 'respCorreoConfirmar', 'respCorreoApagar', 'activarPlus', 'cambiarGiro', 'cambiarNegocio', 'cargarEjemplos',
  'contratoVer', 'contratoFirmar', 'diario', 'historial', 'guardarDistribucion', 'anularDistribucion', 'guardarSAR', 'libroSAR',
  'contabilidad', 'contabPlan', 'guardarCuenta', 'guardarMapeo', 'guardarAsiento', 'anularAsiento', 'cerrarPeriodo', 'guardarConcil'];
// Lo que la sucursal no hace: es de la principal (proyectos, pedidos y tienda en línea)
const SUC_NO = ['proyectos', 'proyecto', 'guardarProyecto', 'estadoProyecto', 'duplicarProyecto', 'gastoProyecto', 'anularGastoProyecto', 'productoProyecto', 'quitarProductoProyecto', 'proyectoAInventario',
  'pedidos', 'estadoPedido', 'editarPedido', 'eliminarPedido', 'anticipoPedido', 'pedidoManual', 'pedidoNegocio', 'pedidoPago', 'tiendaVisitas', 'tiendaEnlace'];
// Tiendas que salen en la tienda en línea: las activas menos las apagadas (si se apagaron todas, salen todas)
function girosLinea_(cfg) {
  cfg = cfg || config_();
  const act = girosActivos_(cfg); if (act.length < 2) return act;
  const off = String(cfg.tiendaOff || '').split(',').filter(Boolean), l = act.filter(g => off.indexOf(g) < 0);
  return l.length ? l : act;
}
// ¿La función k está encendida en la tienda g? La de su tipo de negocio siempre; las demás según «Funciones por tienda»
function modEnGiro_(k, g, cfg) {
  cfg = cfg || config_();
  if (modFijo_(k, g, cfg)) return true;
  const mt = girosActivos_(cfg).length > 1 ? parseJ_(cfg.modTiendas, {}) || {} : {};
  return Array.isArray(mt[k]) ? mt[k].indexOf(g) >= 0 : cfg[k] === 'si';
}
function cajaPorTienda_() { return tiendasAct_().length > 1 && (esSuc_() || config_().cajaTienda !== 'no'); } // cada sucursal siempre lleva su caja
// Tienda de un movimiento: la que tiene anotada; si no, la de su giro (gastos) o la principal
function tiendaDoc_(x, act) { if (x.sucursal && act.indexOf(x.sucursal) >= 0) return x.sucursal; if (x.giro && act.indexOf(x.giro) >= 0) return x.giro; return act[0]; }
// Tienda de cada venta (por id): la anotada; en ventas anteriores, la sección que más vendió en ella
function tiendasVentas_(ventas, det, act) {
  const sin = ventas.filter(v => !(v.sucursal && act.indexOf(v.sucursal) >= 0)), out = {};
  ventas.forEach(v => { if (v.sucursal && act.indexOf(v.sucursal) >= 0) out[v.id] = v.sucursal; });
  if (sin.length && act[0] === 'P') { sin.forEach(v => { out[v.id] = 'P'; }); return out; } // con sucursales, lo que no tiene local es de la principal
  if (sin.length) {
    const ids = new Set(sin.map(v => v.id)), sp = seccionesDe_(sin, (det || rows_('VentaDetalle')).filter(x => ids.has(x.ventaId)), act, porId_(rows_('Productos')));
    sin.forEach(v => { const w = sp.peso[v.id] || {}, g = Object.keys(w).reduce((a, b) => !a || w[b] > w[a] ? b : a, ''); out[v.id] = act.indexOf(g) >= 0 ? g : act[0]; });
  }
  return out;
}
// Giros que trae un pedido en línea (por sus productos; las compras desde enlace son de «Compras en línea»)
function girosPedido_(p, pm, act) {
  const s = {}; (Array.isArray(p.items) ? p.items : parseJ_(p.items, [])).forEach(i => { const g = i && i.tipo === 'compra' ? 'compras' : i && i.productoId && pm[i.productoId] ? giroDeProd_(pm[i.productoId], act) : act[0]; s[act.indexOf(g) >= 0 ? g : act[0]] = 1; });
  return Object.keys(s);
}
// Resumen de cada tienda para la pantalla «¿A qué tienda entras?»
function tiendas_(u) {
  const act = tiendasAct_(); if (act.length < 2) return { tiendas: [] };
  const suc = esSuc_();
  const h = hoy_(), vent = ventanaMs_(), ventas = rowsDesde_('Ventas', vent).filter(v => !v.anulada && v.fecha.slice(0, 10) === h);
  const tv = tiendasVentas_(ventas, rowsDesde_('VentaDetalle', vent), act), pm = porId_(rows_('Productos')), cfg = config_(), porCaja = cajaPorTienda_();
  const ped = rows_('Pedidos').filter(p => p.estado === 'nuevo');
  const fija = tiendaAsignada_(u, act);
  const lista = act.filter(t => !fija || t === fija).map(t => {
    const vs = ventas.filter(v => tv[v.id] === t && (u.rol === 'admin' || v.usuarioId === u.id));
    const o = suc ? { id: t, nombre: nomLocal_(t, cfg), hoy: r2_(vs.reduce((a, v) => a + v.total, 0)), n: vs.length, pedidos: t === 'P' ? ped.length : 0 }
      : { id: t, nombre: GIROS[t].n, hoy: r2_(vs.reduce((a, v) => a + v.total, 0)), n: vs.length, pedidos: ped.filter(p => girosPedido_(p, pm, act).indexOf(t) >= 0).length,
      productos: rows_('Productos').filter(p => p.activo && giroDeProd_(p, act) === t).length };
    if (porCaja && u.rol !== 'bodega') { const k = cajaCalc_(ventanaCaja_(t), t); o.caja = r2_(fondoDe_(t) + k.ventas + k.cobros - k.gastos - k.pagos - k.compras); }
    return o;
  });
  return { tiendas: lista, asignada: fija, porCaja: porCaja };
}
// Los gastos sin sección (alquiler, luz, planilla…) se reparten según lo que vendió cada sección; sin ventas, por partes iguales
function repartoGeneral_(netas, lista) {
  const t = lista.reduce((a, g) => a + Math.max(0, netas[g] || 0), 0), o = {};
  lista.forEach(g => { o[g] = t > 0 ? Math.max(0, netas[g] || 0) / t : 1 / lista.length; });
  return o;
}
// Precio en lempiras de un artículo pedido desde un enlace (giro Compras en línea)
function precioCompra_(usd, cfg) {
  const t = Number(cfg.comprasCambio) || 0, rec = Math.max(0, Number(cfg.comprasRecargo) || 0), env = Math.max(0, Number(cfg.comprasEnvio) || 0);
  return Math.ceil(usd * t * (1 + rec / 100) + env);
}


/* ===================== CONTABILIDAD (módulo Plus) =====================
 * Negocio VM · Molina Soluciones Digitales
 *
 * Enfoque: "libro mayor virtual". Los asientos de ventas, cobros, compras, pagos y gastos
 * se DERIVAN de las hojas que ya existen (Ventas, Abonos, Compras, Pagos, Gastos,
 * ProyectoGastos) usando el mapeo de cuentas. No se duplica nada, funciona con el
 * historial completo y no toca ninguna función existente de la app.
 * Solo se GUARDAN en hoja los asientos manuales (apertura, ajustes, depreciación,
 * reversiones, partidas de conciliación) y el plan de cuentas.
 */

const CONTAB_TASA_ISV = 0.15;

// El módulo solo existe para los negocios que Vic activa desde el Panel (columna «contab» en Licencias).
// En modo de un solo negocio: propiedad del script CONTAB = 'activo'.
function contabOn_() {
  if (MULTI_NEGOCIO) { if (!NEG) return false; if (esColab_(NEG.lic)) return true; return ['sí','si','activo','activa','true','1','x'].indexOf(String(NEG.lic.contab || '').trim().toLowerCase()) >= 0; }
  return PropertiesService.getScriptProperties().getProperty('CONTAB') === 'activo';
}

// Plan de cuentas base para PYME en Honduras (4 dígitos). El negocio lo puede editar.
const PLAN_BASE = [
  ['1101','Caja general','activo','deudora'], ['1102','Bancos','activo','deudora'], ['1103','Cuentas por cobrar clientes','activo','deudora'],
  ['1104','Inventario de mercadería','activo','deudora'], ['1105','ISV crédito fiscal (pagado en compras)','activo','deudora'], ['1106','Retenciones ISR a favor (1 %)','activo','deudora'],
  ['1107','Producción en proceso (proyectos)','activo','deudora'], ['1201','Mobiliario y equipo','activo','deudora'], ['1202','Depreciación acumulada','activo','acreedora'],
  ['2101','Cuentas por pagar proveedores','pasivo','acreedora'], ['2102','ISV por pagar (cobrado en ventas)','pasivo','acreedora'], ['2103','Retenciones por pagar','pasivo','acreedora'], ['2104','Préstamos por pagar','pasivo','acreedora'],
  ['3101','Capital','capital','acreedora'], ['3102','Utilidades acumuladas','capital','acreedora'], ['3103','Retiros del propietario','capital','deudora'], ['3104','Aportes del propietario (gastos pagados fuera de caja)','capital','acreedora'],
  ['4101','Ventas','ingreso','acreedora'], ['4102','Otros ingresos','ingreso','acreedora'],
  ['5101','Costo de ventas','costo','deudora'], ['5102','Compras de mercadería (inventario periódico)','costo','deudora'],
  ['6101','Sueldos y salarios','gasto','deudora'], ['6102','Alquiler','gasto','deudora'], ['6103','Servicios públicos','gasto','deudora'], ['6104','Transporte y combustible','gasto','deudora'],
  ['6105','Comisiones bancarias','gasto','deudora'], ['6106','Depreciación','gasto','deudora'], ['6107','Publicidad','gasto','deudora'], ['6108','Mantenimiento y reparaciones','gasto','deudora'],
  ['6109','Impuestos y tasas municipales','gasto','deudora'], ['6110','Ajustes y mermas de inventario','gasto','deudora'], ['6199','Otros gastos','gasto','deudora']
];

const MAPEO_BASE = { caja:'1101', banco:'1102', cxc:'1103', inventario:'1104', isvCredito:'1105', retFavor:'1106', cxp:'2101', isvPagar:'2102', retPagar:'2103',
  capital:'3101', utilAcum:'3102', ventas:'4101', otrosIngresos:'4102', costoVentas:'5101', compras:'5102', comisiones:'6105', gastoDefault:'6199',
  produccion:'1107', aportes:'3104', ajusteInv:'6110',
  metodos: { Efectivo:'caja', Tarjeta:'banco', Transferencia:'banco' }, gastos: {} };

function contabCfg_() { const c = config_(); return { inventario: c.contabInventario === 'periodico' ? 'periodico' : 'perpetuo', isvCompras: c.contabIsvCompras !== 'no', cerrado: String(c.contabCerrado || '') }; }

function contabMapeo_() {
  const c = config_(); let m = {};
  try { m = c.contabMapeo ? JSON.parse(c.contabMapeo) : {}; } catch (e) { m = {}; }
  const out = Object.assign({}, MAPEO_BASE, m);
  out.metodos = Object.assign({}, MAPEO_BASE.metodos, m.metodos || {});
  out.gastos = Object.assign({}, m.gastos || {});
  return out;
}

// Plan de cuentas; la primera vez siembra el plan base.
function planCuentas_() {
  let p = rows_('PlanCuentas');
  if (!p.length && !EN_LOCK) return lock_(() => planCuentas_()); // se vuelve a revisar ya dentro del candado
  if (p.length) { // cuentas base nuevas en esta versión (producción, aportes, ajustes): se agregan si faltan
    const hay = new Set(p.map(x => x.codigo)), falta = PLAN_BASE.filter(x => ['1107', '3104', '6110'].indexOf(x[0]) >= 0 && !hay.has(x[0]));
    if (falta.length) { const ahora = ahora_(); appendRows_('PlanCuentas', falta.map(x => ({ id: newId_('PlanCuentas'), codigo: x[0], nombre: x[1], tipo: x[2], naturaleza: x[3], padre: '', activo: true, creado: ahora }))); invalidar_('PlanCuentas'); p = rows_('PlanCuentas'); }
  }
  if (!p.length) {
    const ahora = ahora_();
    appendRows_('PlanCuentas', PLAN_BASE.map(x => ({ id: newId_('PlanCuentas'), codigo: x[0], nombre: x[1], tipo: x[2], naturaleza: x[3], padre: '', activo: true, creado: ahora })));
    invalidar_('PlanCuentas'); p = rows_('PlanCuentas');
  }
  return p.slice().sort((a, b) => String(a.codigo).localeCompare(String(b.codigo)));
}

function reqContab_() { if (!contabOn_()) throw new Error('Contabilidad no está activada para este negocio.'); }
function contabPlan_(u, d) { req_(u, ['admin']); reqContab_(); return { plan: planCuentas_(), mapeo: contabMapeo_(), gastoCats: catalogoGastos_() }; }

function guardarCuenta_(u, d) {
  req_(u, ['admin']); reqContab_();
  const r = d.registro || {};
  const codigo = String(r.codigo || '').replace(/\D/g, '');
  if (!/^\d{4,6}$/.test(codigo)) throw new Error('El código debe tener de 4 a 6 dígitos (ej. 1101).');
  if (!txt_(r.nombre)) throw new Error('Escriba el nombre de la cuenta.');
  const tipo = ['activo','pasivo','capital','ingreso','costo','gasto'].includes(r.tipo) ? r.tipo : ({ 1:'activo', 2:'pasivo', 3:'capital', 4:'ingreso', 5:'costo', 6:'gasto' })[codigo[0]] || 'gasto';
  const nat = r.naturaleza === 'acreedora' ? 'acreedora' : r.naturaleza === 'deudora' ? 'deudora' : (['pasivo','capital','ingreso'].includes(tipo) ? 'acreedora' : 'deudora');
  const plan = planCuentas_();
  const dup = plan.find(x => x.codigo === codigo && x.id !== r.id);
  if (dup) throw new Error('Ya existe la cuenta ' + codigo + ' · ' + dup.nombre);
  // C20: el código de una cuenta en uso (mapeo o asientos) no se cambia: los movimientos quedarían apuntando al viejo
  const antes = r.id ? plan.find(x => x.id === r.id) : null;
  if (antes && antes.codigo !== codigo) {
    const mp = contabMapeo_(), enMapeo = JSON.stringify(mp).indexOf('"' + antes.codigo + '"') >= 0;
    const enAsientos = rows_('Asientos').some(a => String(a.lineas).indexOf('"cuenta":"' + antes.codigo + '"') >= 0);
    if (enMapeo || enAsientos) throw new Error('La cuenta ' + antes.codigo + ' ya se usa' + (enMapeo ? ' en el mapeo' : ' en asientos') + ': no se le puede cambiar el código. Crea una cuenta nueva si la necesitas.');
  }
  const rec = { id: r.id || newId_('PlanCuentas'), codigo: codigo, nombre: txt_(r.nombre), tipo: tipo, naturaleza: nat, padre: '', activo: r.activo !== false, creado: r.id ? undefined : ahora_() };
  if (r.id) delete rec.creado;
  upsert_('PlanCuentas', rec);
  invalidar_('PlanCuentas');
  return { plan: planCuentas_() };
}

function guardarMapeo_(u, d) {
  req_(u, ['admin']); reqContab_();
  const m = d.mapeo || {};
  const codigos = new Set(planCuentas_().map(x => x.codigo));
  Object.keys(m).forEach(k => { if (typeof m[k] === 'string' && m[k] && !codigos.has(m[k])) throw new Error('La cuenta ' + m[k] + ' no existe en el plan.'); });
  Object.keys(m.gastos || {}).forEach(k => { const g = m.gastos[k] || {}; if (g.cuenta && !codigos.has(g.cuenta)) throw new Error('La cuenta ' + g.cuenta + ' no existe.'); });
  const cfg = { contabMapeo: JSON.stringify(m) };
  if (d.inventario) cfg.contabInventario = d.inventario === 'periodico' ? 'periodico' : 'perpetuo';
  if (d.isvCompras !== undefined) cfg.contabIsvCompras = d.isvCompras ? 'si' : 'no';
  guardarConfig_(cfg);
  return { mapeo: contabMapeo_(), config: contabCfg_() };
}

/* ---------- construcción de asientos ---------- */
function lin_(cuenta, debe, haber, detalle) { return { cuenta: String(cuenta), debe: r2_(debe || 0), haber: r2_(haber || 0), detalle: detalle || '' }; }
function partirIsv_(total, conIsv) { if (!conIsv) return { base: r2_(total), isv: 0 }; const base = r2_(total / (1 + CONTAB_TASA_ISV)); return { base: base, isv: r2_(total - base) }; }
function ctaMetodo_(m, metodo) { const k = m.metodos[metodo] || 'caja'; return m[k] || m.caja; }

// Asientos derivados de la operación del negocio, entre dos fechas (YYYY-MM-DD, inclusive).
// Desde esta fecha, anular algo de un mes anterior genera una reversión en el mes de la anulación (lo anterior no cambia)
const CONTAB_REV_DESDE = '2026-10-28';
function asientosDerivados_(desde, hasta) {
  const m = contabMapeo_(), cfg = contabCfg_();
  const cm = porId_(rows_('Clientes')), pv = porId_(rows_('Proveedores'));
  const d0 = desde + 'T00:00', d1 = hasta + 'T23:59';
  const en = f => f >= d0 && f <= d1;
  const out = [];
  const push = (id, fecha, tipo, concepto, ref, lineas, anulado, tercero) => out.push({ id: 'D' + id, fecha: fecha, tipo: tipo, concepto: concepto, ref: ref || '', lineas: lineas, anulado: !!anulado, auto: true, tercero: tercero || '' });
  // Lo anulado en un mes posterior no cambia su mes (que pudo cerrarse o declararse): el original se queda y la reversión
  // entra el día de la anulación. Lo anulado dentro del mismo mes se muestra anulado, como siempre.
  const fechaMs_ = ms => Utilities.formatDate(new Date(ms), TZ, "yyyy-MM-dd'T'HH:mm");
  const emite = (id, fecha, tipo, concepto, ref, L, anulado, tercero, fechaAnul) => {
    const fa = anulado ? (fechaAnul || '') : '';
    if (anulado && fa && fa >= CONTAB_REV_DESDE && fa.slice(0, 7) > String(fecha).slice(0, 7)) {
      if (en(fecha)) push(id, fecha, tipo, concepto, ref, L, false, tercero);
      if (en(fa)) push(id + 'R', fa, tipo, 'Anulación · ' + concepto, ref, L.map(l => lin_(l.cuenta, l.haber, l.debe, l.detalle)), false, tercero);
    } else if (en(fecha)) push(id, fecha, tipo, concepto, ref, L, anulado, tercero);
  };
  const fAnul = x => Number(x.anulacion) > 0 ? fechaMs_(Number(x.anulacion)) : '';

  const vm = porId_(rows_('Ventas'));
  rows_('Ventas').forEach(v => {
    // Una venta editada se revierte en la fecha de su versión corregida (que conserva la fecha, o es de hoy si llevó factura nueva)
    const fa = v.anulada ? (v.corregida && vm[v.corregida] ? vm[v.corregida].fecha : fAnul(v)) : '';
    if (!en(v.fecha) && !(fa && en(fa))) return;
    const neto = r2_(v.total - (v.isv || 0));
    // El anticipo (orden, cita o encargo) ya entró como cobro contra Cuentas por cobrar: aquí se aplica y solo el resto entra a caja o banco
    const ant = r2_(Math.min(Number(v.anticipo) || 0, v.total)), resto = r2_(v.total - ant);
    // Recibos usados como pago (1.9.117): ya entraron como venta el día del recibo; aquí esa parte se rebaja de Ventas
    const antRec = r2_(Math.min(ant, parseJ_(v.pagoRec, []).reduce((a, y) => a + (Number(y.m) || 0), 0))), antOtro = r2_(ant - antRec);
    const cobrado = v.metodo === 'Crédito' ? r2_(Math.min(v.recibido || 0, resto)) : resto;
    const credito = v.metodo === 'Crédito' ? r2_(resto - cobrado) : 0;
    const L = [];
    if (cobrado > 0) L.push(lin_(ctaMetodo_(m, v.metodo === 'Crédito' ? 'Efectivo' : v.metodo), cobrado, 0, v.metodo));
    if (credito > 0) L.push(lin_(m.cxc, credito, 0, cm[v.clienteId] ? cm[v.clienteId].nombre : 'Cliente'));
    const intr = v.metodo === 'Crédito' ? r2_(Number(v.interes) || 0) : 0; // venta a plazos: los intereses también se cobran al cliente
    if (intr > 0) { L.push(lin_(m.cxc, intr, 0, 'Intereses · plazos')); L.push(lin_(m.otrosIngresos, 0, intr, 'Intereses venta a plazos ' + v.numero)); }
    if (antOtro > 0) L.push(lin_(m.cxc, antOtro, 0, 'Anticipo aplicado'));
    if (antRec > 0) L.push(lin_(m.ventas, antRec, 0, 'Recibo ' + parseJ_(v.pagoRec, []).map(y => y.n).join(', ') + ' aplicado'));
    L.push(lin_(m.ventas, 0, neto, 'Venta ' + v.numero));
    if (v.isv > 0) L.push(lin_(m.isvPagar, 0, v.isv, 'ISV 15 %'));
    if (cfg.inventario === 'perpetuo' && v.costo > 0) { L.push(lin_(m.costoVentas, v.costo, 0, 'Costo de lo vendido')); L.push(lin_(m.inventario, 0, v.costo, 'Salida de inventario')); }
    emite(v.id, v.fecha, 'venta', 'Venta ' + v.numero + (v.factura ? ' · Fact. ' + v.factura : ''), v.id, L, v.anulada, cm[v.clienteId] ? cm[v.clienteId].nombre : v.clienteNombre || 'Consumidor final', fa);
  });

  rows_('Abonos').forEach(a => {
    const mora = r2_(parseJ_(a.aplicado, []).reduce((t, x) => t + (Number(x.mora) || 0), 0)); // venta a plazos: la mora no estaba en cuentas por cobrar
    const perd = r2_(parseJ_(a.aplicado, []).reduce((t, x) => t + (Number(x.perd) || 0), 0)); // abono a capital: el interés que ya no se cobra se resta de otros ingresos
    emite(a.id, a.fecha, 'cobro', (a.ref ? 'Anticipo de cliente' : 'Cobro a cliente') + (a.ref ? ' · ' + a.ref : ''), a.id, [lin_(ctaMetodo_(m, a.metodo), a.monto, 0, a.metodo), lin_(m.cxc, 0, r2_(a.monto - mora + perd), cm[a.clienteId] ? cm[a.clienteId].nombre : 'Cliente')].concat(mora > 0 ? [lin_(m.otrosIngresos, 0, mora, 'Mora venta a plazos')] : []).concat(perd > 0 ? [lin_(m.otrosIngresos, perd, 0, 'Interés no cobrado · abono a capital')] : []), a.anulado, cm[a.clienteId] ? cm[a.clienteId].nombre : '', fAnul(a));
  });

  rows_('Compras').forEach(c => {
    const p = partirIsv_(c.total, cfg.isvCompras);
    const L = [lin_(cfg.inventario === 'perpetuo' ? m.inventario : m.compras, p.base, 0, 'Mercadería')];
    if (p.isv > 0) L.push(lin_(m.isvCredito, p.isv, 0, 'ISV pagado'));
    L.push(c.metodo === 'Crédito' ? lin_(m.cxp, 0, c.total, pv[c.proveedorId] ? pv[c.proveedorId].nombre : 'Proveedor') : lin_(ctaMetodo_(m, c.metodo), 0, c.total, c.metodo));
    emite(c.id, c.fecha, 'compra', 'Compra ' + c.numero + (c.factura ? ' · Fact. ' + c.factura : ''), c.id, L, c.anulada, pv[c.proveedorId] ? pv[c.proveedorId].nombre : '', fAnul(c));
  });

  rows_('Pagos').forEach(p => {
    emite(p.id, p.fecha, 'pago', 'Pago a proveedor', p.id, [lin_(m.cxp, p.monto, 0, pv[p.proveedorId] ? pv[p.proveedorId].nombre : 'Proveedor'), lin_(ctaMetodo_(m, p.metodo), 0, p.monto, p.metodo)], p.anulado, pv[p.proveedorId] ? pv[p.proveedorId].nombre : '', fAnul(p));
  });

  const gastoLineas = (categoria, monto, metodo, detalle) => {
    const g = m.gastos[categoria] || {};
    const p = partirIsv_(monto, g.isv === 'si');
    const L = [lin_(g.cuenta || m.gastoDefault, p.base, 0, detalle)];
    if (p.isv > 0) L.push(lin_(m.isvCredito, p.isv, 0, 'ISV pagado'));
    L.push(metodo === 'Crédito' ? lin_(m.cxp, 0, monto, 'Por pagar') : lin_(ctaMetodo_(m, metodo), 0, monto, metodo));
    return L;
  };
  rows_('Gastos').forEach(g => {
    const f = g.fechaGasto + 'T' + (String(g.creado).slice(0, 10) === g.fechaGasto ? String(g.creado).slice(11, 16) : '00:00');
    emite(g.id, f, 'gasto', (g.categoria ? g.categoria + ' · ' : '') + (g.detalle || 'Gasto'), g.id, gastoLineas(g.categoria, g.monto, g.metodo, g.detalle), g.anulado, g.proveedor || '', fAnul(g));
  });
  // Proyectos (producción): lo que se gasta va a «Producción en proceso»; cuando lo producido entra al inventario, pasa a Inventario;
  // al venderse sale como costo de ventas. Material del inventario: de Inventario a Producción. Gastos pagados con la caja salen de Caja;
  // los demás (transferencia, dinero del dueño) se abonan a «Aportes del propietario» (o la cuenta que elija el contador).
  const pj = porId_(rows_('Proyectos')), nomP = g => 'Proyecto ' + (pj[g.proyectoId] ? pj[g.proyectoId].nombre : '') + ' · ' + (g.descripcion || g.categoria);
  rows_('ProyectoGastos').forEach(g => {
    const L = g.productoId ? [lin_(m.produccion, g.monto, 0, 'Material: ' + (g.descripcion || '')), lin_(m.inventario, 0, g.monto, 'Salida de inventario')]
      : [lin_(m.produccion, g.monto, 0, g.descripcion || g.categoria), lin_(g.caja ? m.caja : m.aportes, 0, g.monto, g.caja ? 'Efectivo de la caja' : 'Pagado fuera de la caja')];
    emite(g.id, g.dia + 'T00:00', g.productoId ? 'inventario' : 'gasto', nomP(g), g.id, L, g.anulado, '', fAnul(g));
  });
  if (cfg.inventario === 'perpetuo') {
    const pm = porId_(rows_('Productos'));
    rows_('Inventario').forEach(x => {
      if (x.tipo !== 'producción' && x.tipo !== 'ajuste') return;
      const monto = r2_(Math.abs(Number(x.cantidad) || 0) * (Number(x.costo) || (pm[x.productoId] ? pm[x.productoId].costo : 0))); if (!(monto > 0)) return;
      const nombre = pm[x.productoId] ? pm[x.productoId].nombre : 'Producto', cant = Number(x.cantidad) || 0;
      const L = x.tipo === 'producción' ? [lin_(m.inventario, monto, 0, 'Producción: ' + nombre), lin_(m.produccion, 0, monto, 'Sale de producción en proceso')]
        : cant > 0 ? [lin_(m.inventario, monto, 0, 'Ajuste: entra ' + nombre), lin_(m.ajusteInv, 0, monto, x.nota || 'Ajuste de inventario')]
        : [lin_(m.ajusteInv, monto, 0, x.nota || 'Ajuste de inventario'), lin_(m.inventario, 0, monto, 'Ajuste: sale ' + nombre)];
      emite(x.id, x.fecha, 'inventario', (x.tipo === 'producción' ? 'Producción · ' : 'Ajuste de inventario · ') + nombre + ' (' + cant + ')', x.refId, L, false, '', '');
    });
  }
  return out;
}

function asientosManuales_(desde, hasta) {
  const d0 = desde + 'T00:00', d1 = hasta + 'T23:59';
  return rows_('Asientos').filter(a => a.fecha >= d0 && a.fecha <= d1).map(a => {
    let L = []; try { L = JSON.parse(a.lineas || '[]'); } catch (e) { L = []; }
    return { id: a.id, numero: a.numero, fecha: a.fecha, tipo: a.tipo || 'manual', concepto: a.concepto, ref: a.ref, lineas: L, anulado: !!a.anulado, auto: false, usuarioId: a.usuarioId };
  });
}

function asientos_(desde, hasta, inicio) {
  // Los derivados nunca se toman antes de la fecha de inicio (apertura); los manuales sí (la apertura misma).
  const d0 = inicio && desde < inicio ? inicio : desde;
  const todos = (d0 <= hasta ? asientosDerivados_(d0, hasta) : []).concat(asientosManuales_(desde, hasta));
  todos.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  return todos;
}

// Saldos por cuenta (debe − haber) acumulando todos los asientos vigentes de un rango.
function saldos_(asientos) {
  const s = {};
  asientos.forEach(a => { if (a.anulado) return; a.lineas.forEach(l => { s[l.cuenta] = r2_((s[l.cuenta] || 0) + l.debe - l.haber); }); });
  return s;
}

/* ---------- lectura principal ---------- */
function contabilidad_(u, d) {
  req_(u, ['admin']);
  if (!contabOn_()) throw new Error('Contabilidad no está activada para este negocio.');
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(String(d.hasta || '')) ? d.hasta : hoy_();
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(String(d.desde || '')) ? d.desde : hasta.slice(0, 8) + '01';
  const plan = planCuentas_();
  // Fecha de inicio de la contabilidad = fecha del asiento de apertura. Las operaciones anteriores
  // a esa fecha ya están resumidas en la apertura, así que no se vuelven a derivar.
  const ap = rows_('Asientos').find(a => a.tipo === 'apertura' && !a.anulado);
  const inicio = ap ? String(ap.fecha).slice(0, 10) : '2000-01-01';
  const periodo = asientos_(desde < inicio ? inicio : desde, hasta, inicio);
  const anterior = inicio <= addDiasIso_(desde, -1) ? asientos_(inicio, addDiasIso_(desde, -1), inicio) : [];
  const cxcp = cuentas_(u, {});
  const cfg = contabCfg_();
  return { desde: desde, hasta: hasta, plan: plan, mapeo: contabMapeo_(), config: cfg, asientos: periodo, saldosIniciales: saldos_(anterior),
    cobrar: cxcp.cobrar, pagar: cxcp.pagar, concil: concilDe_(hasta.slice(0, 7)), cerrado: cfg.cerrado, aperturaHecha: !!ap, inicio: inicio };
}
function addDiasIso_(iso, n) { const dt = new Date(iso + 'T12:00:00'); dt.setDate(dt.getDate() + n); return Utilities.formatDate(dt, 'America/Tegucigalpa', 'yyyy-MM-dd'); }

/* ---------- asientos manuales ---------- */
function validarLineas_(lineas) {
  const codigos = new Set(planCuentas_().filter(c => c.activo !== false).map(c => c.codigo));
  const L = (lineas || []).map(l => lin_(l.cuenta, Number(l.debe) || 0, Number(l.haber) || 0, txt_(l.detalle))).filter(l => l.debe > 0 || l.haber > 0);
  if (L.length < 2) throw new Error('Un asiento necesita al menos dos líneas (debe y haber).');
  L.forEach(l => { if (!codigos.has(l.cuenta)) throw new Error('La cuenta ' + l.cuenta + ' no existe o está inactiva.'); if (l.debe > 0 && l.haber > 0) throw new Error('Cada línea lleva debe o haber, no ambos.'); });
  const debe = r2_(L.reduce((s, l) => s + l.debe, 0)), haber = r2_(L.reduce((s, l) => s + l.haber, 0));
  if (Math.abs(debe - haber) > 0.005) throw new Error('El asiento no cuadra: debe L ' + debe.toFixed(2) + ' · haber L ' + haber.toFixed(2));
  return L;
}

function guardarAsiento_(u, d) {
  req_(u, ['admin']);
  if (!contabOn_()) throw new Error('Contabilidad no está activada para este negocio.');
  const r = d.registro || {};
  const fecha = /^\d{4}-\d{2}-\d{2}/.test(String(r.fecha || '')) ? String(r.fecha).slice(0, 10) + 'T' + (String(r.fecha).slice(11, 16) || '12:00') : ahora_();
  const cfg = contabCfg_();
  if (cfg.cerrado && fecha.slice(0, 7) <= cfg.cerrado) throw new Error('El período ' + fecha.slice(0, 7) + ' ya está cerrado. Registre el ajuste en el mes abierto.');
  if (!txt_(r.concepto)) throw new Error('Escriba el concepto del asiento.');
  const tipo = ['manual','apertura','ajuste','concil'].includes(r.tipo) ? r.tipo : 'manual';
  if (tipo === 'apertura' && rows_('Asientos').some(a => a.tipo === 'apertura' && !a.anulado)) throw new Error('Ya existe un asiento de apertura. Anúlelo antes de registrar otro.');
  const L = validarLineas_(r.lineas);
  const rec = { id: newId_('Asientos'), numero: siguiente_('L'), fecha: fecha, tipo: tipo, concepto: txt_(r.concepto), lineas: JSON.stringify(L), ref: txt_(r.ref), usuarioId: u.id, anulado: false, anulacion: '', creado: ahora_() };
  appendRows_('Asientos', [rec]); invalidar_('Asientos');
  return { asiento: rec };
}

// Anular = marcar y crear la reversión (contrapartida), nunca borrar.
function anularAsiento_(u, d) {
  req_(u, ['admin']); reqContab_();
  const a = rows_('Asientos').find(x => x.id === d.id);
  if (!a) throw new Error('Asiento no encontrado.');
  if (a.anulado) throw new Error('Este asiento ya está anulado.');
  const cfg = contabCfg_();
  if (cfg.cerrado && String(a.fecha).slice(0, 7) <= cfg.cerrado) throw new Error('El período está cerrado; registre una reversión en el mes abierto.');
  upsert_('Asientos', { id: a.id, anulado: true, anulacion: ahora_() + ' · ' + (u.nombre || u.usuario) + (d.motivo ? ' · ' + txt_(d.motivo) : '') });
  invalidar_('Asientos');
  return { ok: true };
}

function cerrarPeriodo_(u, d) {
  req_(u, ['admin']); reqContab_();
  const mes = /^\d{4}-\d{2}$/.test(String(d.mes || '')) ? d.mes : '';
  if (!mes) throw new Error('Mes no válido.');
  const cfg = contabCfg_();
  if (d.reabrir) { if (cfg.cerrado !== mes) throw new Error('Solo se puede reabrir el último mes cerrado (' + (cfg.cerrado || 'ninguno') + ').'); guardarConfig_({ contabCerrado: addMes_(mes, -1) }); return { cerrado: addMes_(mes, -1) }; }
  if (cfg.cerrado && mes <= cfg.cerrado) throw new Error('Ese mes ya está cerrado.');
  if (mes >= hoy_().slice(0, 7)) throw new Error('El mes en curso no se puede cerrar todavía.');
  guardarConfig_({ contabCerrado: mes });
  return { cerrado: mes };
}
function addMes_(ym, n) { const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n; const dt = new Date(y, m, 1); return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); }

/* ---------- conciliación bancaria ---------- */
// d = { mes:'2026-10', saldoBanco: 63935, marcados:['Dxxx', ...], nuevos:[{tipo:'comision'|'interes'|'otro', monto, detalle, fecha}], nota }
// Conciliación de un mes: en su hoja (una fila por mes); las de versiones anteriores se leen de Config
function concilDe_(mes) {
  const f = rows_('Conciliacion').find(x => x.mes === mes);
  if (f) return { saldoBanco: Number(f.saldoBanco) || 0, marcados: parseJ_(f.marcados, []), nota: f.nota, actualizado: f.actualizado, listo: f.listo === 'si' };
  let todo = {}; try { todo = JSON.parse(config_().contabConcil || '{}'); } catch (e) { todo = {}; }
  return todo[mes] || null;
}
function guardarConcil_(u, d) {
  req_(u, ['admin']); reqContab_();
  const mes = /^\d{4}-\d{2}$/.test(String(d.mes || '')) ? d.mes : hoy_().slice(0, 7);
  const m = contabMapeo_();
  const creados = [];
  if ((d.nuevos || []).some(n => Number(n.monto)) && mes <= contabCfg_().cerrado) throw new Error(mes + ' está cerrado: no se pueden agregar partidas. Reábrelo o regístralas en el mes abierto.');
  (d.nuevos || []).forEach(n => {
    const monto = r2_(Math.abs(Number(n.monto) || 0)); if (!monto) return;
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(n.fecha || '')) ? n.fecha + 'T12:00' : mes + '-28T12:00';
    const det = txt_(n.detalle) || (n.tipo === 'interes' ? 'Intereses ganados' : n.tipo === 'comision' ? 'Comisión bancaria' : 'Partida bancaria');
    const L = n.tipo === 'interes' ? [lin_(m.banco, monto, 0, det), lin_(m.otrosIngresos, 0, monto, det)] : [lin_(n.tipo === 'comision' ? m.comisiones : m.gastoDefault, monto, 0, det), lin_(m.banco, 0, monto, det)];
    const rec = { id: newId_('Asientos'), numero: siguiente_('L'), fecha: fecha, tipo: 'concil', concepto: 'Conciliación ' + mes + ' · ' + det, lineas: JSON.stringify(L), ref: '', usuarioId: u.id, anulado: false, anulacion: '', creado: ahora_() };
    appendRows_('Asientos', [rec]); creados.push(rec.id);
  });
  if (creados.length) invalidar_('Asientos');
  const prev = concilDe_(mes) || {};
  const marcados = Array.isArray(d.marcados) ? d.marcados.map(x => String(x).slice(0, 40)) : (prev.marcados || []), mj = JSON.stringify(marcados);
  if (mj.length > 45000) throw new Error('Son demasiados movimientos marcados en un mes (' + marcados.length + '). Concilia por semanas o marca solo los que no aparecen en el banco.');
  upsert_('Conciliacion', { id: 'CC' + mes.replace('-', ''), mes: mes, saldoBanco: r2_(Number(d.saldoBanco) || 0), marcados: mj, nota: txt_(d.nota), actualizado: ahora_(), listo: d.listo ? 'si' : '' });
  return { concil: concilDe_(mes), creados: creados };
}

function norm_(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

/* ===================== GASTOS Y PUBLICIDAD (solo Panel) =====================
 * Gastos del negocio de software (publicidad, dominio, herramientas). Cada publicidad tiene fechas;
 * los clientes que se registran dentro de esas fechas se le atribuyen solos (se puede cambiar en la ficha).
 */
function esSi_(v) { return v === true || ['true', 'sí', 'si', '1', 'x'].indexOf(String(v).toLowerCase()) >= 0; }
// Fecha «año-mes-día» de una celda, aunque Google Sheets la haya guardado como fecha con hora («2026-10-25 00:00») o como 25/10/2026
function fecha10_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const t = String(v || '').trim(), ok = (y, mo, d) => Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2) : '';
  let m = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (m) return ok(m[1], m[2], m[3]);
  m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); // día/mes/año (así se escribe en Honduras)
  if (m) return ok(m[3], m[2], m[1]);
  // Número de serie de Sheets (días desde el 30/12/1899), si la celda quedó con formato de número
  if (/^\d{5}(\.\d+)?$/.test(t)) return Utilities.formatDate(new Date(Math.round((Number(t) - 25569) * 86400000)), 'UTC', 'yyyy-MM-dd');
  return '';
}
// Gastos del Panel por clase: publicidad y otro = del negocio; personal = dinero del negocio que Vic usó para él; entrada = dinero que entró y no es pago de licencia
const tipoGP_ = g => { const t = String(g.tipo || '').trim().toLowerCase(); return ['publicidad', 'personal', 'entrada'].indexOf(t) >= 0 ? t : 'otro'; };
const esGastoNeg_ = g => tipoGP_(g) === 'publicidad' || tipoGP_(g) === 'otro';
const esPub_ = g => String(g.tipo || '').trim().toLowerCase() === 'publicidad';
// Vendedores a los que se aplica una publicidad (códigos v-… separados por coma); su costo se reparte entre ellos
const vendsDe_ = g => String(g.vendedor || '').split(',').map(x => x.trim()).filter(Boolean);
function campanas_() {
  // Antes se exigía «2026-10-25» exacto: si Sheets guardaba la fecha con hora, la publicidad no aparecía en ninguna parte
  // Ninguna publicidad se pierde: si no se entiende su fecha de inicio, se usa la del gasto, la de registro o la de hoy
  return mRows_('GastosPanel').filter(g => esPub_(g) && !esSi_(g.anulado))
    .map(g => { const desde = fecha10_(g.desde) || fecha10_(g.fecha) || fecha10_(g.creado) || hoy_(); return Object.assign({}, g, { desde: desde, hasta: String(g.hasta || '').trim() ? (fecha10_(g.hasta) || desde) : '' }); })
    .sort((a, b) => a.desde < b.desde ? 1 : a.desde > b.desde ? -1 : (b._fila || 0) - (a._fila || 0));
}
/* ===== ¿Por dónde llegó cada cliente? =====
 * Al registrarse, la app manda el canal del enlace con el que entró (?src=wa, ?src=facebook, TikTok o Facebook por la app
 * donde se abrió…) y el número al azar del navegador (vid) que usa el contador de visitas. Con ese vid se buscan sus visitas
 * anteriores al registro. Para clientes de antes, el vid se toma la próxima vez que el dueño abre su programa. */
const CANAL_PLAT = { facebook: /facebook|instagram|meta/i, fb: /facebook|instagram|meta/i, meta: /facebook|instagram|meta/i, messenger: /facebook|instagram|meta|messenger/i, msg: /facebook|instagram|meta|messenger/i,
  instagram: /instagram|facebook|meta/i, ig: /instagram|facebook|meta/i, tiktok: /tiktok/i, tt: /tiktok/i, wa: /whatsapp/i, whatsapp: /whatsapp/i, estado: /whatsapp/i, google: /google/i, youtube: /youtube|google/i, yt: /youtube|google/i };
const SIN_CANAL = ['', 'directo', 'mis-paginas', 'otro-sitio'];
/* ---- Vendedores (apoyo en ventas): cada uno tiene su enlace …/?src=v-nombre y se cuenta lo que trajo ---- */
function vendedores_() { const l = parseJ_(PropertiesService.getScriptProperties().getProperty('VENDEDORES'), []); return Array.isArray(l) ? l : []; }
function guardarVendedores_(l) { noVer_(); PropertiesService.getScriptProperties().setProperty('VENDEDORES', JSON.stringify(l)); delete MEMO._valias; }
// Enlaces que tuvo antes un vendedor (Vic se lo cambió): el viejo sigue sirviendo y todo lo que trae cuenta con su código actual
const vendCods_ = v => [v.codigo].concat(Array.isArray(v.antes) ? v.antes : []);
function vendAlias_() {
  if (!MEMO._valias) { const m = {}; vendedores_().forEach(v => (Array.isArray(v.antes) ? v.antes : []).forEach(c => { m[c] = v.codigo; })); MEMO._valias = m; }
  return MEMO._valias;
}
function vendCanal_(c) { c = String(c || ''); if (c.indexOf('v-') !== 0) return c; const m = vendAlias_(); return own_(m, c) ? m[c] : c; }
function panelVendedores_() {
  vendMig1_();
  const vs = vendedores_(); if (!vs.length) return { vendedores: [] };
  let filas = []; try { filas = visitasFilas_(60000); } catch (e) {}
  const dup = licsDuplicadas_(), lics = mRows_('Licencias').filter(l => dup.indexOf(l) < 0 && !esEliminada_(l)), org = origenesLic_(lics), pagos = mRows_('PagosLic');
  const pagoDe = {}; pagos.forEach(p => { pagoDe[p.negocioId] = r2_((pagoDe[p.negocioId] || 0) + (Number(p.monto) || 0)); });
  const camps = campanas_();
  return { campanas: camps.map(c => ({ id: c.id, nombre: c.nombre, plataforma: c.plataforma, desde: c.desde, hasta: c.hasta, monto: Number(c.monto) || 0, vendedores: vendsDe_(c) })),
    vendedores: vs.map(v => {
    const f = filas.filter(x => x.origen === v.codigo), u = {}; f.forEach(x => { u[x.vid || x.fecha] = 1; });
    const negs = lics.filter(l => (org[l.id] || {}).canal === v.codigo).map(l => {
      const ln = licNegocio_(l), e = esColab_(l) ? 'colaborador' : ln.estado === 'completa' ? 'activa' : ln.estado, c = campanaDe_(l, camps, v.codigo);
      return { id: l.id, negocio: l.negocio, giro: l.giro, estado: e, dia: diaPrueba_(l), registro: String(l.registro).slice(0, 10), pagado: pagoDe[l.id] || 0, pub: c ? c.id : '' };
    }).sort((a, b) => a.registro < b.registro ? 1 : -1);
    // Publicidad aplicada a este vendedor: su parte del costo (repartido entre los vendedores ligados) y lo que pagaron los clientes que trajo con ella
    const pubs = camps.filter(c => vendsDe_(c).indexOf(v.codigo) >= 0).map(c => {
      const n = vendsDe_(c).length, ns = negs.filter(x => x.pub === c.id);
      return { id: c.id, nombre: c.nombre, plataforma: c.plataforma, desde: c.desde, hasta: c.hasta, monto: Number(c.monto) || 0, entre: n, parte: r2_((Number(c.monto) || 0) / n),
        registros: ns.length, pagado: r2_(ns.reduce((a, x) => a + x.pagado, 0)), enCurso: !c.hasta || c.hasta >= hoy_() };
    });
    const pagado = r2_(negs.reduce((a, n) => a + n.pagado, 0)), invertido = r2_(pubs.reduce((a, p) => a + p.parte, 0));
    return { codigo: v.codigo, antes: v.antes || [], nombre: v.nombre, whatsapp: v.whatsapp || '', creado: v.creado || '', acceso: vendAccesoPub_(v), perm: vendPerm_(v.perm), contrato: v.contrato ? { el: v.contrato.el, alDia: vendFirmo_(v) } : null, identidad: v.identidad || '', contratoListo: !!vendConf_().cuenta, visitas: f.length, personas: Object.keys(u).length, registros: negs.length,
      compraron: negs.filter(n => n.pagado > 0 || n.estado === 'activa').length, pagado: pagado, negocios: negs,
      publicidad: pubs, invertido: invertido, recuperado: r2_(pubs.reduce((a, p) => a + p.pagado, 0)), neto: r2_(pagado - invertido) };
  }) };
}
// Liga o quita un vendedor de una publicidad ya registrada (la misma publicidad puede ser de varios vendedores)
function panelVendedorLigar_(d) {
  if (!vendedores_().some(v => v.codigo === d.codigo)) throw new Error('Ese vendedor no existe');
  const g = mRows_('GastosPanel').find(x => x.id === d.id && esPub_(x) && !esSi_(x.anulado)); if (!g) throw new Error('Esa publicidad no existe');
  const l = vendsDe_(g).filter(c => c !== d.codigo); if (d.ligar) l.push(d.codigo);
  mSet_('GastosPanel', g, { vendedor: l.join(',') });
  return panelVendedores_();
}
function panelVendedorGuardar_(d) {
  const l = vendedores_(), nombre = txt_(d.nombre, 60), wa = String(d.whatsapp || '').replace(/\D/g, '').slice(0, 15);
  if (!nombre) throw new Error('Escribe el nombre');
  let v = d.codigo ? l.find(x => x.codigo === d.codigo) : null;
  if (v) {
    v.nombre = nombre; v.whatsapp = wa;
    const nuevo = d.enlace === undefined ? v.codigo : vendEnlaceValido_(d.enlace, l, v);
    if (nuevo !== v.codigo) vendCambiarEnlace_(v, nuevo);
  }
  else {
    const p = norm_(nombre).split(' '), base = 'v-' + (slug_(p[0], 10) || 'vendedor'), usados = l.map(x => x.codigo);
    let c = base; if (usados.indexOf(c) >= 0 && p[1]) c = base + '-' + slug_(p[1], 6); // máximo 20 letras: así lo guarda el contador de visitas
    for (let i = 2; usados.indexOf(c) >= 0; i++) c = base + i;
    v = { codigo: c, nombre: nombre, whatsapp: wa, creado: hoy_() }; l.push(v);
  }
  guardarVendedores_(l);
  return v;
}
// Enlace que Vic escribe a mano: «v-» + minúsculas, números o guion (máximo 20 letras: así lo guarda el contador de visitas)
function vendEnlaceValido_(x, l, v) {
  let c = String(x || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
  if (c.indexOf('v-') !== 0) c = 'v-' + c;
  if (!/^v-[a-z0-9][a-z0-9-]{1,17}$/.test(c) || /--|-$/.test(c)) throw new Error('El enlace debe tener de 2 a 18 letras o números después de «v-» (sin espacios ni tildes)');
  if (l.some(x => x !== v && vendCods_(x).indexOf(c) >= 0)) throw new Error('Ese enlace ya es de otro vendedor');
  return c;
}
// Cambia el enlace: el anterior queda en «antes» (sigue contando para él); su historial y su publicidad pasan al código nuevo.
// Los contratos firmados no se tocan (se buscan con vendCods_); sus sesiones abiertas siguen valiendo (vendAuth_).
function vendCambiarEnlace_(v, nuevo) {
  const viejo = v.codigo;
  v.antes = vendCods_(v).filter(c => c !== nuevo); v.codigo = nuevo;
  if (!v.antes.length) delete v.antes;
  mRows_('Seguimiento').filter(x => x.tipo === viejo || x.tipo === 'n' + viejo).forEach(x => mSet_('Seguimiento', x, { tipo: x.tipo === viejo ? nuevo : 'n' + nuevo }));
  mRows_('GastosPanel').filter(g => vendsDe_(g).indexOf(viejo) >= 0).forEach(g => mSet_('GastosPanel', g, { vendedor: vendsDe_(g).map(c => c === viejo ? nuevo : c).join(',') }));
}
function panelVendedorQuitar_(d) { guardarVendedores_(vendedores_().filter(x => x.codigo !== d.codigo)); return true; }
/* ===================== PANEL DEL VENDEDOR (…/?vendedor) =====================
 * Vic le da acceso a un vendedor desde Panel › Tus enlaces › (vendedor) › «Acceso al panel de vendedor»: su WhatsApp, un PIN
 * y qué puede hacer (permisos). El vendedor entra en …/?vendedor y ve solo los negocios que llegaron por su enlace
 * (o todos, si Vic le enciende «Ver todos»). Nunca ve precios, pagos, licencias cobradas ni las ventas o la caja del cliente.
 * Todo lo que hace queda en el historial del negocio con su nombre: Seguimiento.tipo = su código (acciones) o «n» + código (notas).
 * Su sesión vive en la caché como V_<token> = «código|generación»: al quitarle el acceso o cambiarle el PIN, la generación sube
 * y sus sesiones abiertas dejan de valer. */
const VEND_PERMS = ['crear', 'pin', 'estado', 'cargar', 'errores', 'equipo', 'alargar', 'todos'];
const VEND_PERM_DEF = { crear: 1, pin: 1, estado: 1, cargar: 1, errores: 1, equipo: 1, alargar: 0, todos: 0 }; // alargar: apagado hasta que Vic lo encienda
const VEND_SEG = 21600; // 6 horas sin usarlo; se renueva en cada acción
const VEND_ALARGAR_MAX = 7; // días que puede alargar una prueba, una sola vez por negocio
const vPuede_ = (v, p) => !!(v && v.perm && v.perm[p]);
function vReq_(v, p) { if (!vPuede_(v, p)) throw new Error('No tienes permiso para esto. Pídeselo al administrador.'); }
function vendPerm_(x) { const o = {}; VEND_PERMS.forEach(k => { o[k] = x && x[k] !== undefined ? (x[k] ? 1 : 0) : VEND_PERM_DEF[k]; }); return o; }
// Lo que el Panel ve del acceso (nunca el PIN)
function vendAccesoPub_(v) { const a = v.acceso || {}; return { activo: !!a.activo, pin: !!a.hash, desde: a.desde || '', ultimo: a.ultimo || '' }; }
function panelVendedorAcceso_(d) {
  const l = vendedores_(), v = l.find(x => x.codigo === d.codigo); if (!v) throw new Error('Ese vendedor no existe');
  const wa = waNorm_(v.whatsapp), a = Object.assign({ gen: 0 }, v.acceso || {}), pin = String(d.pin || '').trim(), antes = !!a.activo;
  if (d.activo) {
    if (wa.length < 10) throw new Error('Primero ponle su WhatsApp al vendedor (Editar): con ese número entra.');
    if (l.some(x => x !== v && x.acceso && x.acceso.activo && waNorm_(x.whatsapp) === wa)) throw new Error('Otro vendedor ya entra con ese WhatsApp');
    if (pin && !/^\d{4,6}$/.test(pin)) throw new Error('El PIN debe tener de 4 a 6 números');
    if (!pin && !a.hash) throw new Error('Ponle un PIN para que pueda entrar');
  }
  if (pin) { a.salt = Utilities.getUuid(); a.hash = hash_(pin, a.salt); a.gen = (Number(a.gen) || 0) + 1; } // PIN nuevo: se cierran sus sesiones
  if (antes && !d.activo) a.gen = (Number(a.gen) || 0) + 1; // sin acceso: sus sesiones abiertas dejan de valer
  a.activo = !!d.activo; if (a.activo && !a.desde) a.desde = hoy_();
  v.acceso = a; v.perm = vendPerm_(d.perm || v.perm);
  guardarVendedores_(l);
  return { codigo: v.codigo, acceso: vendAccesoPub_(v), perm: v.perm };
}
// Registro de acciones de un vendedor (lo que hizo en todos sus negocios), lo más nuevo primero
function panelVendedorRegistro_(d) {
  const v = vendedores_().find(x => x.codigo === d.codigo); if (!v) throw new Error('Ese vendedor no existe');
  const negs = {}; mRows_('Licencias').forEach(l => { negs[l.id] = l.negocio; });
  return mRows_('Seguimiento').filter(x => x.tipo === v.codigo || x.tipo === 'n' + v.codigo)
    .sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : (b._fila || 0) - (a._fila || 0)).slice(0, 300)
    .map(x => ({ fecha: x.fecha, negocioId: x.negocioId, negocio: negs[x.negocioId] || '', nota: x.nota, tipo: x.tipo === v.codigo ? 'accion' : 'nota' }));
}
function vendLogin_(d, ip) {
  const wa = waNorm_(d.whatsapp), k = 'v' + (ip || wa);
  bloqueado_(k, 'Demasiados intentos.');
  const l = vendedores_(), v = wa.length >= 10 ? l.find(x => x.acceso && x.acceso.activo && x.acceso.hash && waNorm_(x.whatsapp) === wa) : null;
  if (!v || hash_(String(d.pin || ''), v.acceso.salt) !== v.acceso.hash) { const seg = fallo_(k, 5); throw new Error('WhatsApp o PIN incorrectos' + (seg ? '. Espera ' + bloqTexto_(seg) + '.' : '')); }
  acierto_(k);
  const tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('V_' + tok, v.codigo + '|' + (Number(v.acceso.gen) || 0), VEND_SEG);
  v.acceso.ultimo = ahora_().replace('T', ' ').slice(0, 16); guardarVendedores_(l);
  return { token: tok, vendedor: vendYo_(v) };
}
function vendAuth_(t) {
  vendMig1_();
  t = String(t || ''); const c = CacheService.getScriptCache(), x = t ? c.get('V_' + t) : null;
  if (!x) throw new Error('VEND');
  const p = String(x).split('|'), v = vendedores_().find(y => vendCods_(y).indexOf(p[0]) >= 0); // con su código viejo también (Vic le cambió el enlace)
  if (!v || !v.acceso || !v.acceso.activo || String(Number(v.acceso.gen) || 0) !== p[1]) { c.remove('V_' + t); throw new Error('VEND'); }
  c.put('V_' + t, x, VEND_SEG);
  v.perm = vendPerm_(v.perm);
  return v;
}
function vendYo_(v) { return { codigo: v.codigo, nombre: v.nombre, perm: vendPerm_(v.perm), enlace: v.codigo, firmo: vendFirmo_(v) }; }
// Los negocios que puede ver: los que llegaron por su enlace (o todos, con «Ver todos»)
function vendLics_(v) {
  const dup = licsDuplicadas_(), lics = mRows_('Licencias').filter(l => dup.indexOf(l) < 0 && !esEliminada_(l));
  if (vPuede_(v, 'todos')) return lics;
  const org = origenesLic_(lics);
  return lics.filter(l => (org[l.id] || {}).canal === v.codigo);
}
function vendLic_(v, id) { const l = vendLics_(v).find(x => x.id === id); if (!l) throw new Error('Ese negocio no está entre tus clientes'); return l; }
function vendAnotar_(v, l, nota) { mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: v.codigo, fecha: ahora_().replace('T', ' '), nota: 'Vendedor ' + v.nombre + ': ' + nota }); }
const VEND_LLAMAR = /^Nota de .+?: Volver a llamar el (\d{4}-\d{2}-\d{2})/;
function vendEstado_(l) { const ln = licNegocio_(l); return esColab_(l) ? 'colaborador' : ln.estado === 'completa' ? 'activa' : ln.estado; }
function vendResumen_(v) {
  const lics = vendLics_(v), segs = mRows_('Seguimiento'), er = vPuede_(v, 'errores') ? mRows_('ErroresApp') : [];
  const notas = {}; segs.filter(x => x.tipo === 'n' + v.codigo).forEach(x => { const o = notas[x.negocioId]; if (!o || x.fecha >= o.fecha) notas[x.negocioId] = x; });
  const lista = lics.map(l => {
    const e = vendEstado_(l), n = notas[l.id], m = n ? String(n.nota).match(VEND_LLAMAR) : null;
    return { id: l.id, negocio: l.negocio, giro: l.giro, dueno: l.dueno, whatsapp: l.whatsapp, registro: String(l.registro || '').slice(0, 10),
      estado: vPuede_(v, 'estado') ? e : '', dia: vPuede_(v, 'estado') && e === 'prueba' ? diaPrueba_(l) : 0, vence: vPuede_(v, 'estado') && e === 'prueba' ? String(l.vencePrueba || '').slice(0, 10) : '',
      ultima: vPuede_(v, 'estado') ? String(l.ultimaConexion || '').slice(0, 16) : '', errores: er.filter(x => x.negocioId === l.id && x.estado === 'nuevo').length,
      nota: n ? { f: String(n.fecha).slice(0, 16), t: String(n.nota).replace(/^Nota de .+?: /, ''), llamar: m ? m[1] : '' } : null };
  }).sort((a, b) => a.registro < b.registro ? 1 : -1);
  return { yo: vendYo_(v), lista: lista, hoy: hoy_() };
}
function vendFicha_(v, d) {
  const l = vendLic_(v, d.id), f = panelNegocio_({ id: l.id }), e = vendEstado_(l);
  const o = { id: l.id, negocio: l.negocio, giro: l.giro, dueno: l.dueno, whatsapp: l.whatsapp, registro: String(l.registro || '').slice(0, 10) };
  if (vPuede_(v, 'estado')) {
    Object.assign(o, { estado: e, dia: e === 'prueba' ? diaPrueba_(l) : 0, vence: e === 'prueba' ? String(l.vencePrueba || '').slice(0, 10) : '', ultima: String(l.ultimaConexion || '').slice(0, 16), pasos: f.pasos || null });
    o.uso = f.uso ? { propios: f.uso.propios, ejemplos: f.uso.ejemplos, productos: f.uso.productos, clientes: f.uso.clientes, usuarios: f.uso.usuarios, tienda: f.uso.tienda, ventas30: f.uso.ventas30 } : null; // conteos, sin montos
  }
  o.giroId = f.giroId; o.enlace = l.enlace || '';
  if (vPuede_(v, 'errores')) {
    if (f.funciones) { o.funciones = JSON.parse(JSON.stringify(f.funciones)); if (o.funciones.abonos) delete o.funciones.abonos.porCobrar; } // qué usa, sin montos
    o.errores = mRows_('ErroresApp').filter(x => x.negocioId === l.id).sort((a, b) => a.ultimo < b.ultimo ? 1 : -1).slice(0, 15)
      .map(x => ({ donde: x.donde, mensaje: x.mensaje, veces: Number(x.veces) || 0, ultimo: String(x.ultimo || '').slice(0, 16), estado: x.estado }));
  }
  if (vPuede_(v, 'equipo')) o.equipos = f.equipos || [];
  if (vPuede_(v, 'alargar')) o.alargar = e === 'prueba' || e === 'vencida' ? (yaAlargo_(l) ? 'ya' : 'si') : '';
  if (vPuede_(v, 'pin') || vPuede_(v, 'equipo')) {
    try {
      Object.keys(MEMO).forEach(k => { if (k.indexOf('_m_') !== 0 && k.indexOf('_hm_') !== 0) delete MEMO[k]; });
      setNegocio_(l);
      o.usuarios = rows_('Usuarios').filter(u => u.activo).map(u => ({ id: u.id, nombre: u.nombre, rol: u.rol, dueno: String(u.usuario) === String(l.whatsapp) }));
    } catch (x) { o.usuarios = []; }
    NEG = null; delete MEMO._ss;
  }
  o.historial = mRows_('Seguimiento').filter(x => x.negocioId === l.id && (x.tipo === v.codigo || x.tipo === 'n' + v.codigo))
    .sort((a, b) => a.fecha < b.fecha ? 1 : -1).slice(0, 40).map(x => ({ fecha: x.fecha, nota: String(x.nota).replace(/^(Vendedor|Nota de) .+?: /, ''), tipo: x.tipo === v.codigo ? 'accion' : 'nota' }));
  return o;
}
const yaAlargo_ = l => mRows_('Seguimiento').some(x => x.negocioId === l.id && /^v-/.test(String(x.tipo)) && / alargó la prueba /.test(String(x.nota)));
function vendCrear_(v, d) {
  vReq_(v, 'crear');
  const wa = waNorm_(d.whatsapp);
  registrar_({ negocio: d.negocio, nombre: d.nombre, giro: d.giro, whatsapp: d.whatsapp, pin: d.pin, ciudad: d.ciudad, taller: d.taller, origen: { o: v.codigo } });
  delete MEMO._m_Licencias;
  const l = mRows_('Licencias').filter(x => String(x.whatsapp) === wa).sort((a, b) => String(a.registro) < String(b.registro) ? 1 : -1)[0];
  NEG = null; delete MEMO._ss;
  if (!l) throw new Error('No se pudo crear el negocio. Intenta de nuevo.');
  vendAnotar_(v, l, 'creó la prueba de ' + l.negocio);
  return { id: l.id, negocio: l.negocio, whatsapp: l.whatsapp, vence: String(l.vencePrueba || '').slice(0, 10) };
}
// PIN temporal de 6 números para un usuario del negocio; sus sesiones abiertas se cierran (cambia la firma)
function vendPin_(v, d) {
  vReq_(v, 'pin');
  const l = vendLic_(v, d.id);
  setNegocio_(l);
  const u = rows_('Usuarios').find(x => x.id === d.uid && x.activo); if (!u) { NEG = null; throw new Error('Ese usuario ya no existe'); }
  const pin = String(100000 + Math.floor(Math.random() * 900000)), salt = Utilities.getUuid(), h = hash_(pin, salt), wa = waDe_(u);
  upsert_('Usuarios', { id: u.id, salt: salt, hash: h });
  try { sincronizarPin_(wa, h, salt); } catch (e) {}
  if (wa) { try { acierto_(wa); const c = CacheService.getScriptCache(); c.remove('BL_' + wa); } catch (e) {} } // si estaba bloqueado por intentos, ya puede entrar
  NEG = null; delete MEMO._ss;
  vendAnotar_(v, l, 'restableció el PIN de ' + (u.nombre || 'un usuario'));
  return { pin: pin, nombre: u.nombre, whatsapp: wa || l.whatsapp };
}
function vendAlargar_(v, d) {
  vReq_(v, 'alargar');
  const l = vendLic_(v, d.id), dias = Math.max(1, Math.min(VEND_ALARGAR_MAX, Math.round(Number(d.dias) || VEND_ALARGAR_MAX)));
  if (['prueba', 'vencida'].indexOf(vendEstado_(l)) < 0) throw new Error('Solo se alarga la prueba de un negocio en prueba o con la prueba vencida');
  if (yaAlargo_(l)) throw new Error('Ya se le alargó la prueba una vez. Si necesita más días, pídeselo al administrador.');
  panelAccion_({ id: l.id, accion: 'extender', dias: dias, nota: 'por el vendedor ' + v.nombre });
  vendAnotar_(v, l, 'alargó la prueba ' + dias + ' día' + (dias === 1 ? '' : 's'));
  return vendFicha_(v, { id: l.id });
}
function vendCerrarSesiones_(v, d) {
  vReq_(v, 'equipo');
  const l = vendLic_(v, d.id);
  panelCerrarSesiones_({ id: l.id, uid: d.uid, nombre: d.nombre });
  vendAnotar_(v, l, d.uid ? 'liberó los equipos de ' + txt_(d.nombre || 'un usuario', 60) : 'liberó todos los equipos del negocio');
  return true;
}
function vendNota_(v, d) {
  const l = vendLic_(v, d.id), t = txt_(d.texto, 300), f = /^\d{4}-\d{2}-\d{2}$/.test(String(d.llamar || '')) ? String(d.llamar) : '';
  if (!t && !f) throw new Error('Escribe la nota');
  mAppend_('Seguimiento', { id: mId_('S'), negocioId: l.id, tipo: 'n' + v.codigo, fecha: ahora_().replace('T', ' '), nota: 'Nota de ' + v.nombre + ': ' + (f ? 'Volver a llamar el ' + f + (t ? ' · ' : '') : '') + t });
  return vendFicha_(v, { id: l.id });
}
// Cargar productos o cuentas desde Excel: lo mismo que el Panel, solo en sus negocios
function vendCargar_(v, a, d) {
  vReq_(v, 'cargar');
  const l = vendLic_(v, d.negocio);
  const r = a === 'vendImportar' ? panelImportar_(d) : a === 'vendImportarDeudas' ? panelImportarDeudas_(d) : a === 'vendImportarPagar' ? panelImportarPagar_(d) : a === 'vendPagarDeshacer' ? panelPagarDeshacer_(d) : panelDeudasDeshacer_(d);
  // Por partes: se anota una sola vez, en la última parte, con el total (acum = lo de las partes anteriores)
  if (!d.revisar && !d.sinProductos) {
    const n = /Deshacer$/.test(a) ? Number(r && r.borradas) || 0 : (Number(r && r.cargados) || 0) + (Number(d.acum && d.acum.cargados) || 0);
    if (n) vendAnotar_(v, l, /Deshacer$/.test(a) ? 'deshizo una carga de cuentas (' + n + ')' : 'cargó desde Excel ' + n + (a === 'vendImportar' ? ' producto' + (n === 1 ? '' : 's') : a === 'vendImportarPagar' ? ' cuenta' + (n === 1 ? '' : 's') + ' por pagar' : ' cuenta' + (n === 1 ? '' : 's') + ' por cobrar'));
  }
  return r;
}
/* ---- Contrato del vendedor: lo firma con el dedo antes de poder empezar (obligatorio) ----
 * El texto vive en la propiedad VEND_CONTRATO (Vic lo edita en el Panel; si está vacía se usa VEND_CONTRATO_DEF) y la cuenta
 * para depósitos en VEND_CUENTA, para que no quede en el código público. Cada vez que Vic cambia el texto o la cuenta sube
 * VEND_CONTRATO_VER y todos los vendedores deben firmar de nuevo. El contrato firmado se guarda en Contratos
 * (negocioId = código del vendedor) con su firma, fecha, hora y huella SHA-256; en el vendedor queda v.contrato = { id, ver }. */
const VEND_CONTRATO_DEF = `Contrato entre MOLINA SOLUCIONES DIGITALES, representada por José Vicdonio Molina Izaguirre, de San Pedro Sula, Cortés («Molina Soluciones»), y {nombre}, identidad {identidad}, WhatsApp {whatsapp} («el Vendedor»):

PRIMERA · Objeto. Molina Soluciones autoriza al Vendedor a promover el programa «Gestión de Negocio VM» y le da acceso personal al Panel de vendedor para atender a los clientes que lleguen por su enlace ({enlace}) o que él registre. El Vendedor trabaja de forma independiente: este contrato no crea relación laboral ni le permite firmar o asumir obligaciones a nombre de Molina Soluciones.

SEGUNDA · Lo que puede hacer. Presentar el programa, registrar pruebas gratis, capacitar y asesorar a sus clientes en el uso del programa, y usar las funciones del panel que Molina Soluciones le habilite, siempre a petición del cliente. No puede alargar las pruebas gratis, salvo que Molina Soluciones se lo habilite.

TERCERA · Precios y pagos. Los precios, descuentos y condiciones los fija solo Molina Soluciones; el Vendedor no puede ofrecer otros ni prometer funciones que el programa no tiene. Debe explicar a cada cliente que compra una licencia de uso, no la propiedad del programa. Si recibe el pago de una licencia, debe depositarlo completo, sin descuentos, a {cuenta}, a más tardar el siguiente día hábil, y enviar el comprobante por WhatsApp con el nombre del negocio. La licencia se activa cuando Molina Soluciones confirma el depósito. Lo que el Vendedor reciba por su trabajo se acuerda aparte.

CUARTA · Acceso y confidencialidad. Su WhatsApp y PIN son personales; no debe compartirlos y responde por todo lo que se haga con ellos. Cada acción queda registrada con su nombre, fecha y hora. La información de los clientes y del programa es confidencial: no puede copiarla, compartirla ni usarla para otro fin, ni durante ni después del contrato. Solo restablece el PIN de un cliente cuando el dueño lo pide y se lo entrega únicamente a él.

QUINTA · Propiedad del programa. El programa, su código, las marcas «Molina Soluciones Digitales», «Gestión de Negocio VM» y «Tiendas Catrachas», sus logos y su material son propiedad de José Vicdonio Molina Izaguirre. El Vendedor no puede copiarlos, modificarlos, intentar entrar a funciones no habilitadas ni usar las marcas sin autorización escrita.

SEXTA · Terminación. El contrato rige desde su firma por tiempo indefinido. Cualquiera de las partes puede terminarlo avisando a la otra, y Molina Soluciones puede quitar el acceso de inmediato si hay incumplimiento. Al terminar, el Vendedor debe borrar toda la información y el material sobre el programa que tenga. Si incumple, responde por los daños que cause, conforme a las leyes de Honduras.

SÉPTIMA · Cambios y firma. Si Molina Soluciones cambia este contrato, el Vendedor debe firmar la nueva versión para seguir usando el panel. El Vendedor lo firma con el dedo desde su teléfono; con la firma se guardan la fecha, la hora y una huella digital del documento, con el mismo valor que una firma en papel. Para cualquier controversia, las partes se someten a los tribunales de San Pedro Sula.

San Pedro Sula, {fecha}.`;
function vendConf_() {
  const p = PropertiesService.getScriptProperties();
  return { texto: p.getProperty('VEND_CONTRATO') || VEND_CONTRATO_DEF, propio: !!p.getProperty('VEND_CONTRATO'), cuenta: p.getProperty('VEND_CUENTA') || '', ver: Number(p.getProperty('VEND_CONTRATO_VER')) || 1 };
}
const vendFirmo_ = v => { const k = vendConf_(); return !!(v.contrato && v.contrato.id && Number(v.contrato.ver) === k.ver); };
function vendTextoContrato_(v, d) {
  const k = vendConf_(), ident = String(d.identidad || ''), base = 'https://app.molinasoluciones.com/';
  const r = { '{nombre}': d.nombre || v.nombre, '{identidad}': ident || '________', '{whatsapp}': '+504 ' + String(waNorm_(v.whatsapp)).replace(/^504/, '').replace(/^(\d{4})(\d{4})$/, '$1-$2'),
    '{enlace}': base.replace(/^https:\/\//, '') + '?src=' + v.codigo, '{cuenta}': k.cuenta || '[cuenta pendiente]', '{fecha}': fechaLetras_(d.fecha || hoy_()) };
  let t = k.texto; Object.keys(r).forEach(x => { t = t.split(x).join(r[x]); });
  return t;
}
// Documento: encabezado con el sello de Molina, cláusulas y firmas (todo escapado)
function vendContratoHtml_(c, v) {
  const firmado = c.estado === 'firmado';
  const parr = String(c.texto || '').split(/\n\s*\n/).map(x => { const s = x.trim(); if (!s) return ''; const m = /^([A-ZÁÉÍÓÚÑ ]+ · [^.]+\.)\s*/.exec(s); return m ? '<p><b>' + escH_(m[1]) + '</b> ' + escH_(s.slice(m[0].length)) + '</p>' : '<p>' + escH_(s).replace(/\n/g, '<br>') + '</p>'; }).join('');
  const ref = 'Contrato Nº ' + escH_(c.id || 'borrador') + ' · Versión ' + escH_(c.desde || 1) + (c.huella ? ' · Huella ' + escH_(String(c.huella).slice(0, 12)) : '');
  return `<div class="cdoc cdoc-v"><div class="cdoc-h"><div class="cdoc-m"><img src="iconos/molina-sello.png" alt="" width="46" height="46"><div><b>Molina</b><small>SOLUCIONES DIGITALES</small></div></div><div class="cdoc-ref"><small>${ref}</small><small>San Pedro Sula · WhatsApp +504 3313-0265</small><small>molinasoluciones.com</small></div></div>
    <h1>${escH_(c.titulo)}</h1>${parr}
    <div class="cdoc-firmas"><div class="cdoc-f"><div class="cdoc-img"><span style="font-family:cursive;font-size:20px">José Vicdonio Molina Izaguirre</span></div><b>José Vicdonio Molina Izaguirre</b><small>Molina Soluciones Digitales</small></div>
    <div class="cdoc-f ${firmado ? 'ok' : 'pend'}"><div class="cdoc-img">${firmado && c.firma ? `<img src="${escH_(c.firma)}" alt="Firma">` : '<span class="cdoc-pend">Pendiente de firma</span>'}</div><b>${escH_(c.firmadoPor || v.nombre)}</b><small>${c.identidad ? 'Identidad ' + escH_(c.identidad) + ' · ' : ''}El Vendedor</small>${firmado ? `<small>Firmado el ${escH_(fechaLetras_(String(c.firmadoEl).slice(0, 10)))} a las ${escH_(String(c.firmadoEl).slice(11, 16))}</small>` : ''}</div></div>
    ${firmado ? `<small class="cdoc-pie">Firmado electrónicamente desde el Panel de vendedor · Huella digital ${escH_(c.huella)} · Molina Soluciones Digitales · Honduras</small>` : ''}</div>`;
}
const VEND_CON_TIT = 'Contrato de vendedor independiente';
// Lo que ve el vendedor antes de firmar: el texto con sus datos (borrador)
function vendContrato_(v, d) {
  if (!vendConf_().cuenta) throw new Error('El administrador todavía no termina de preparar tu contrato. Avísale y vuelve a entrar en un rato.');
  const ident = vendIdent_(d.identidad, true), nombre = txt_(d.nombre, 80) || v.nombreCompleto || v.nombre;
  const c = { id: '', titulo: VEND_CON_TIT, texto: vendTextoContrato_(v, { nombre, identidad: ident }), estado: 'pendiente', desde: vendConf_().ver, identidad: ident, firmadoPor: nombre };
  return { html: vendContratoHtml_(c, v), nombre: v.nombreCompleto || v.nombre, identidad: v.identidad || '', ver: vendConf_().ver, firmado: vendFirmo_(v) };
}
function vendIdent_(x, opcional) {
  const s = String(x || '').replace(/\D/g, '');
  if (!s && opcional) return '';
  if (s.length !== 13) throw new Error('Escribe tu número de identidad completo (13 números)');
  return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8);
}
function vendFirmar_(v, d) {
  const k = vendConf_(); if (!k.cuenta) throw new Error('El administrador todavía no termina de preparar tu contrato.');
  const nombre = txt_(d.nombre, 80); if (nombre.split(/\s+/).filter(Boolean).length < 2) throw new Error('Escribe tu nombre completo (nombre y apellido)');
  const ident = vendIdent_(d.identidad);
  if (!d.acepto) throw new Error('Marca que leíste y aceptas el contrato');
  const firma = String(d.firma || '');
  if (firma.indexOf('data:image/') !== 0 || firma.length < 200) throw new Error('Dibuja tu firma en el recuadro');
  if (firma.length > 48000) throw new Error('La firma quedó muy grande. Bórrala y fírmala de nuevo con trazos más simples.');
  const el = ahora_().replace('T', ' '), texto = vendTextoContrato_(v, { nombre, identidad: ident, fecha: el.slice(0, 10) }), id = mId_('K');
  const huella = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id + '|' + texto + '|' + firma + '|' + el, Utilities.Charset.UTF_8).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
  // Identidad del vendedor en «hasta» (columna de texto libre en contratos de vendedor); la versión del texto en «desde»
  const c = { id, negocioId: v.codigo, fecha: el.slice(0, 10), titulo: VEND_CON_TIT, texto, monto: 0, desde: String(k.ver), hasta: ident, estado: 'firmado', firma, firmadoEl: el, firmadoPor: nombre, huella, pdfId: '', creado: el };
  mAppend_('Contratos', c);
  const l = vendedores_(), w = l.find(x => x.codigo === v.codigo);
  if (w) { w.contrato = { id, ver: k.ver, el }; w.identidad = ident; w.nombreCompleto = nombre; guardarVendedores_(l); }
  return { ok: true, yo: vendYo_(Object.assign(v, w || {})) };
}
function vendContratoDoc_(c, v) { return vendContratoHtml_(Object.assign({}, c, { identidad: c.hasta }), v); }
// Panel: contrato firmado de un vendedor (el último), y texto/cuenta del contrato
function panelVendedorContrato_(d) {
  const v = vendedores_().find(x => x.codigo === d.codigo); if (!v) throw new Error('Ese vendedor no existe');
  const cods = vendCods_(v), c = mRows_('Contratos').filter(x => cods.indexOf(x.negocioId) >= 0 && x.estado === 'firmado').sort((a, b) => String(a.firmadoEl) < String(b.firmadoEl) ? 1 : -1)[0];
  if (!c) throw new Error(v.nombre + ' todavía no ha firmado el contrato');
  return { html: vendContratoDoc_(c, v), firmadoEl: c.firmadoEl, firmadoPor: c.firmadoPor, huella: c.huella, alDia: vendFirmo_(v) };
}
function panelVendContratoTexto_(d) {
  const k = vendConf_(), p = PropertiesService.getScriptProperties();
  if (d.guardar) {
    noVer_();
    const t = textoLargo_(d.texto, 12000), cu = txt_(d.cuenta, 160);
    if (!cu) throw new Error('Escribe la cuenta donde el vendedor debe depositar');
    if (t.length < 200) throw new Error('El texto del contrato está muy corto');
    if (t.indexOf('{cuenta}') < 0) throw new Error('Deja {cuenta} en el texto: ahí se pone la cuenta para depósitos');
    const cambio = t !== k.texto || cu !== k.cuenta;
    if (t === VEND_CONTRATO_DEF) p.deleteProperty('VEND_CONTRATO'); else p.setProperty('VEND_CONTRATO', t);
    p.setProperty('VEND_CUENTA', cu);
    // El primer guardado (cuando solo se pone la cuenta) no obliga a nadie a firmar otra vez; después sí
    if (cambio && k.cuenta) p.setProperty('VEND_CONTRATO_VER', String(k.ver + 1));
    return Object.assign(vendConf_(), { def: VEND_CONTRATO_DEF });
  }
  return Object.assign(k, { def: VEND_CONTRATO_DEF });
}
// Una sola vez: «Alargar prueba» queda apagado para todos (Vic lo enciende a quien quiera)
function vendMig1_() {
  const p = PropertiesService.getScriptProperties(); if (p.getProperty('VEND_MIG1')) return;
  const l = vendedores_(); l.forEach(v => { v.perm = vendPerm_(v.perm); v.perm.alargar = 0; });
  if (l.length) guardarVendedores_(l); p.setProperty('VEND_MIG1', '1');
}
function rutaVend_(a, v, d) {
  // Sin el contrato firmado (versión vigente) solo puede verlo, firmarlo o salir
  if (['vendContrato', 'vendFirmar', 'vendSalir'].indexOf(a) < 0 && !vendFirmo_(v)) throw new Error('CONTRATO');
  switch (a) {
    case 'vendResumen':        return vendResumen_(v);
    case 'vendFicha':          return vendFicha_(v, d);
    case 'vendCrear':          return vendCrear_(v, d);
    case 'vendPin':            return vendPin_(v, d);
    case 'vendAlargar':        return vendAlargar_(v, d);
    case 'vendCerrarSesiones': return vendCerrarSesiones_(v, d);
    case 'vendNota':           return vendNota_(v, d);
    case 'vendImportar': case 'vendImportarDeudas': case 'vendImportarPagar': case 'vendDeudasDeshacer': case 'vendPagarDeshacer': return vendCargar_(v, a, d);
    case 'vendContrato':       return vendContrato_(v, d);
    case 'vendProdCats':       { vReq_(v, 'cargar'); return prodCats_(vendLic_(v, d.negocio)); }
    case 'vendProductoUno':    { vReq_(v, 'cargar'); const l = vendLic_(v, d.negocio), r = productoUno_(l, d); vendAnotar_(v, l, 'agregó el producto ' + r.nombre); return r; }
    case 'vendFirmar':         return vendFirmar_(v, d);
    case 'vendSalir':          { try { CacheService.getScriptCache().remove('V_' + String(d.vt || '')); } catch (e) {} return true; }
  }
  throw new Error('Acción no válida: ' + a);
}
function origenesLic_(lics) {
  if (!MEMO._orig) { // todas las visitas por vid (una sola lectura por solicitud, sirve para cualquier lista)
    const porVid = {};
    if (lics.some(l => l.vid)) { try { visitasFilas_(60000).forEach(x => { if (x.vid) (porVid[x.vid] = porVid[x.vid] || []).push(x); }); } catch (e) {} }
    MEMO._orig = porVid;
  }
  const out = {};
  lics.forEach(l => {
    const reg = String(l.registro || '').replace('T', ' ').slice(0, 16), vs = (MEMO._orig[l.vid] || []).filter(x => !reg || x.fecha <= reg).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
    const conCanal = vs.filter(x => SIN_CANAL.indexOf(x.origen) < 0), ult = conCanal[conCanal.length - 1];
    const guardado = SIN_CANAL.indexOf(String(l.origen || '')) < 0 ? vendCanal_(l.origen) : '';
    const canal = guardado || (ult ? ult.origen : '') || (vendCanal_(l.origen) || (vs.length ? 'directo' : ''));
    out[l.id] = { canal: canal, visitas: vs.length, primera: vs[0] ? { f: vs[0].fecha, o: vs[0].origen } : null, pagina: (ult || vs[vs.length - 1] || {}).pagina || '' };
  });
  return out;
}
// ¿La publicidad es del canal por donde llegó? (Facebook/Instagram, TikTok, WhatsApp, Google…)
function canalDePub_(plataforma, canal) { const r = own_(CANAL_PLAT, canal) ? CANAL_PLAT[canal] : null; return !!r && r.test(String(plataforma || '')); }
// Publicidad a la que se atribuye un cliente: la que se marcó a mano o, si no, la activa el día que se registró.
// Si se sabe por qué canal llegó, solo cuenta una publicidad de ese canal (llegó por WhatsApp → no es de la de TikTok).
function campanaDe_(l, camps, canal) {
  if (l.llegoPor === 'directo') return null;
  if (l.llegoPor) { const c = camps.find(x => x.id === l.llegoPor); if (c) return c; }
  const dia = fecha10_(l.registro), hoy = hoy_(), act = camps.filter(c => dia >= c.desde && dia <= (c.hasta || hoy));
  // Publicidad ligada a vendedores: solo cuenta a quien llegó por el enlace de uno de ellos (y la de ellos va primero)
  if (/^v-/.test(String(canal || ''))) return act.find(c => vendsDe_(c).indexOf(canal) >= 0) || null;
  const gen = act.filter(c => !vendsDe_(c).length);
  if (canal && SIN_CANAL.indexOf(canal) < 0) return gen.find(c => canalDePub_(c.plataforma, canal)) || null;
  return gen[0] || null;
}
function resumenCampanas_() {
  const camps = campanas_(), lics = mRows_('Licencias').filter(l => String(l.estado).toLowerCase() !== 'duplicada'), pagos = mRows_('PagosLic');
  const pagoDe = {}; pagos.forEach(p => { pagoDe[p.negocioId] = r2_((pagoDe[p.negocioId] || 0) + (Number(p.monto) || 0)); });
  const por = {}, org = origenesLic_(lics); camps.forEach(c => { por[c.id] = []; });
  lics.forEach(l => { const c = campanaDe_(l, camps, (org[l.id] || {}).canal); if (c) por[c.id].push(l); });
  // Conversión y ticket históricos, para estimar la posible recuperación
  const terminadas = lics.filter(l => ['activa', 'vencida', 'bloqueada'].indexOf(licNegocio_(l).estado === 'completa' ? 'activa' : licNegocio_(l).estado) >= 0);
  const pagaron = lics.filter(l => pagoDe[l.id] > 0);
  const idsT = new Set(terminadas.map(l => l.id)), conv = terminadas.length ? Math.min(1, pagaron.filter(l => idsT.has(l.id)).length / terminadas.length) : 0.3;
  const ticket = pagaron.length ? r2_(pagaron.reduce((a, l) => a + pagoDe[l.id], 0) / pagaron.length) : 3000;
  let invertido = 0, recuperado = 0;
  const lista = camps.map(c => {
    const ls = por[c.id], monto = Number(c.monto) || 0;
    const reg = ls.map(l => { const e = licNegocio_(l).estado; return { id: l.id, negocio: l.negocio, estado: esEliminada_(l) ? 'eliminada' : (e === 'completa' ? 'activa' : e), pagado: pagoDe[l.id] || 0 }; });
    const pagado = r2_(reg.reduce((a, x) => a + x.pagado, 0)), enPrueba = reg.filter(x => x.estado === 'prueba' && !(x.pagado > 0)).length;
    // Embudo (1.9.83): cargaron productos propios, vendieron (paso o última venta anotada) y sin datos de uso guardados
    const ps = ls.map(pasosDe_), productos = ps.filter(p => p && p.producto).length, vendieron = ls.filter((l, i) => (ps[i] && ps[i].venta) || !!String(l.ultimaVenta || '').trim()).length;
    invertido += monto; recuperado += pagado;
    return Object.assign({}, c, { monto: monto, registros: reg.length, activaron: reg.filter(x => x.estado === 'activa').length, pagado: pagado,
      recuperacion: monto ? Math.round(pagado * 100 / monto) : 0, costoRegistro: reg.length ? r2_(monto / reg.length) : 0,
      enPrueba: enPrueba, posible: r2_(enPrueba * ticket * conv), clientes: reg, enCurso: !c.hasta || c.hasta >= hoy_(),
      productos: productos, vendieron: vendieron, costoVendio: vendieron ? r2_(monto / vendieron) : 0, sinDatos: ps.filter(p => !p).length });
  });
  return { lista: lista, invertido: r2_(invertido), recuperado: r2_(recuperado), conversion: Math.round(conv * 100), ticket: ticket };
}
// Cuenta del negocio: lo que entró (pagos de licencias y otras entradas) menos lo que salió de ella, más el ajuste con el saldo real
function cuentaNeg_() {
  let aj = {}; try { aj = JSON.parse(PropertiesService.getScriptProperties().getProperty('CUENTA_NEG') || '{}'); } catch (e) {}
  const neg = {}; mRows_('Licencias').forEach(l => { neg[l.id] = l.negocio; });
  const movs = mRows_('PagosLic').filter(p => Number(p.monto) > 0).map(p => ({ id: p.id, f: fecha10_(p.fecha), t: 'pago', n: neg[p.negocioId] || 'Cliente', c: p.concepto || 'Pago', m: r2_(Number(p.monto)), x: p.metodo || '' }))
    .concat(mRows_('GastosPanel').filter(g => !esSi_(g.anulado)).map(g => ({ id: g.id, f: fecha10_(g.fecha), t: tipoGP_(g), n: g.nombre, c: g.cat || '', m: r2_(Number(g.monto) || 0), x: g.nota || '', b: g.origen === 'bolsillo' ? 1 : 0, p: g.plataforma || '' })))
    .sort((a, b) => a.f < b.f ? 1 : a.f > b.f ? -1 : 0);
  const calc = r2_(movs.reduce((a, x) => a + (x.t === 'pago' || x.t === 'entrada' ? x.m : x.b ? 0 : -x.m), 0));
  return { movs: movs, calc: calc, saldo: r2_(calc + (Number(aj.dif) || 0)), ajustado: aj.f || '' };
}
function panelCuentaAjustar_(d) {
  if (d.saldo === '' || d.saldo === undefined || !isFinite(Number(d.saldo))) throw new Error('Escribe cuánto tienes en la cuenta');
  PropertiesService.getScriptProperties().setProperty('CUENTA_NEG', JSON.stringify({ dif: r2_(Number(d.saldo) - cuentaNeg_().calc), f: hoy_() }));
  return panelGastos_();
}
function panelGastos_() {
  const rc = resumenCampanas_(), mes = hoy_().slice(0, 7);
  const otros = mRows_('GastosPanel').filter(g => !esPub_(g) && !esSi_(g.anulado)).sort((a, b) => a.fecha < b.fecha ? 1 : -1)
    .map(g => ({ id: g.id, fecha: fecha10_(g.fecha), tipo: tipoGP_(g), cat: g.cat || '', origen: g.origen || '', nombre: g.nombre, nota: g.nota, moneda: g.moneda, montoOrig: Number(g.montoOrig) || 0, tasa: Number(g.tasa) || 0, monto: Number(g.monto) || 0 }));
  const todos = mRows_('GastosPanel').filter(g => !esSi_(g.anulado) && esGastoNeg_(g));
  const porMes = {}; todos.forEach(g => { const m = fecha10_(g.fecha).slice(0, 7); porMes[m] = r2_((porMes[m] || 0) + (Number(g.monto) || 0)); });
  return { cuenta: cuentaNeg_(), campanas: rc.lista.map(c => ({ origen: c.origen || '', id: c.id, fecha: c.fecha, plataforma: c.plataforma, nombre: c.nombre, desde: c.desde, hasta: c.hasta, nota: c.nota, moneda: c.moneda,
      montoOrig: Number(c.montoOrig) || 0, tasa: Number(c.tasa) || 0, monto: c.monto, registros: c.registros, activaron: c.activaron, pagado: c.pagado, recuperacion: c.recuperacion,
      costoRegistro: c.costoRegistro, enPrueba: c.enPrueba, posible: c.posible, clientes: c.clientes, enCurso: c.enCurso, vendedores: vendsDe_(c),
      productos: c.productos, vendieron: c.vendieron, costoVendio: c.costoVendio, sinDatos: c.sinDatos })),
    vendLista: vendedores_().map(v => ({ codigo: v.codigo, nombre: v.nombre })), otros: otros, invertido: rc.invertido, recuperado: rc.recuperado, conversion: rc.conversion, ticket: rc.ticket, gastosMes: porMes[mes] || 0, porMes: porMes, tasa: tasaDolar_(), version: VERSION };
}
function panelGastoGuardar_(d) {
  const tipo = tipoGP_(d);
  const moneda = d.moneda === 'USD' ? 'USD' : 'HNL';
  const orig = r2_(Number(d.montoOrig) || 0);
  if (!(orig > 0)) throw new Error('Escribe el monto');
  const tasa = moneda === 'USD' ? Number(d.tasa) || tasaDolar_() : 1;
  if (moneda === 'USD' && !(tasa > 0)) throw new Error('Escribe el cambio del dólar');
  const nombre = txt_(d.nombre, 60);
  if (!nombre) throw new Error(tipo === 'publicidad' ? 'Ponle un nombre a la publicidad' : tipo === 'entrada' ? 'Escribe de dónde entró' : 'Escribe en qué fue el gasto');
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || '')) ? d.fecha : hoy_();
  const desde = tipo === 'publicidad' ? (/^\d{4}-\d{2}-\d{2}$/.test(String(d.desde || '')) ? d.desde : fecha) : '';
  const hasta = tipo === 'publicidad' && /^\d{4}-\d{2}-\d{2}$/.test(String(d.hasta || '')) ? d.hasta : '';
  if (hasta && hasta < desde) throw new Error('La fecha final no puede ser antes del inicio');
  const vcod = vendedores_().map(v => v.codigo), vend = tipo === 'publicidad' ? [...new Set([].concat(d.vendedores || []).map(String))].filter(c => vcod.indexOf(c) >= 0).join(',') : '';
  const rec = { id: d.id || mId_('P'), fecha: fecha, tipo: tipo, vendedor: vend, plataforma: tipo === 'publicidad' ? txt_(d.plataforma, 30) || 'Otra' : '', nombre: nombre, desde: desde, hasta: hasta,
    moneda: moneda, montoOrig: orig, tasa: Math.round(tasa * 10000) / 10000, monto: r2_(orig * tasa), nota: txt_(d.nota, 120), anulado: '', creado: ahora_().replace('T', ' '),
    cat: tipo === 'publicidad' ? '' : txt_(d.cat, 30), origen: (tipo === 'publicidad' || tipo === 'otro') && d.origen === 'bolsillo' ? 'bolsillo' : '' };
  const prev = d.id ? mRows_('GastosPanel').find(g => g.id === d.id) : null;
  if (prev) { delete rec.creado; mSet_('GastosPanel', prev, rec); } else mAppend_('GastosPanel', rec);
  return panelGastos_();
}
function panelGastoAnular_(d) {
  const g = mRows_('GastosPanel').find(x => x.id === d.id); if (!g) throw new Error('Ese gasto no existe');
  mSet_('GastosPanel', g, { anulado: 'Sí' });
  // los clientes asignados a mano a esa publicidad vuelven a la asignación automática
  mRows_('Licencias').filter(l => l.llegoPor === g.id).forEach(l => mSet_('Licencias', l, { llegoPor: '' }));
  return panelGastos_();
}
function panelLlego_(d) {
  const l = licDe_(d.id), v = String(d.llegoPor || '');
  if (v && v !== 'directo' && !campanas_().some(c => c.id === v)) throw new Error('Esa publicidad no existe');
  mSet_('Licencias', l, { llegoPor: v });
  CacheService.getScriptCache().remove('L_' + l.id);
  return panelNegocio_({ id: l.id });
}
// Cambio del dólar (lempiras por US$) de un servicio público gratuito; se guarda 6 horas. Si falla, usa el último conocido.
function tasaDolar_(forzar) {
  const c = CacheService.getScriptCache(), pr = PropertiesService.getScriptProperties();
  if (!forzar) { const x = Number(c.get('TASA_USD')); if (x > 0) return x; }
  try {
    if (typeof UrlFetchApp === 'undefined') throw new Error('sin internet');
    const r = JSON.parse(UrlFetchApp.fetch('https://open.er-api.com/v6/latest/USD', { muteHttpExceptions: true }).getContentText());
    const t = Number(r && r.rates && r.rates.HNL);
    if (t > 0) { const v = Math.round(t * 10000) / 10000; c.put('TASA_USD', String(v), 21600); pr.setProperty('TASA_USD', String(v)); return v; }
  } catch (e) {}
  return Number(pr.getProperty('TASA_USD')) || 0;
}
// Ejecútala una vez desde el editor para autorizar la consulta del cambio del dólar
function probarCambioDolar() {
  // Llama directo (sin atrapar errores) para que Google pida el permiso o muestre el motivo exacto
  const r = UrlFetchApp.fetch('https://open.er-api.com/v6/latest/USD', { muteHttpExceptions: true });
  Logger.log('Respuesta ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 160));
  Logger.log('Cambio del dólar hoy: L ' + tasaDolar_(true));
}

/* ===================== CONTADOR DE VISITAS (Panel Molina) =====================
 * Las páginas (catálogo, Negocio VM, Salón VM, Eventos VM) cargan …/negocio/visitas.js, que manda
 * { action:'visita', data:{ p:página, o:origen, d:'cel'|'pc', v:id al azar del navegador, r:sitio de donde vino } }.
 * No guarda nombres, teléfonos, IP ni nada personal. El mismo navegador cuenta una sola vez cada 30 minutos por página.
 */
const VISITA_DIAS = 180; // las visitas más viejas se borran solas
function slug_(x, n) { return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]/g, '').slice(0, n || 30); }
function visita_(d, ip) {
  if (!MULTI_NEGOCIO) return false;
  const pagina = slug_(d.p, 30); if (!pagina) return false;
  if (esCli_(pagina)) return false; // las entradas de clientes solo las anota el servidor al iniciar sesión
  // Tienda en línea de un cliente: la página es «t-» + el código del negocio (debe existir). Lleva sus propios frenos.
  const esT = pagina.indexOf('t-') === 0, pre = esT ? 'VT' : 'VI';
  if (esT && !negocioPorId_(pagina.slice(2).toUpperCase())) return false;
  let vid = String(d.v || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  if (vid.length < 6) vid = ''; // el contador de la página siempre manda uno de 8 o más
  const c = CacheService.getScriptCache(), k = 'VI_' + vid + '_' + pagina;
  if (vid && c.get(k)) return true;
  // Freno por conexión: una sola conexión no puede inflar las visitas de una tienda (ni gastar el cupo de las demás)
  const kIp = ip ? 'VIP_' + ip + '_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH') : '', nIp = kIp ? Number(c.get(kIp) || 0) : 0;
  if (kIp && nIp >= 40) return false; // máximo 40 visitas nuevas por hora desde la misma conexión
  const ahoraV = new Date(), min = pre + 'M_' + Utilities.formatDate(ahoraV, TZ, 'HHmm'), n = Number(c.get(min) || 0);
  if (n >= 150) return false; // freno contra abusos: máximo 150 visitas por minuto
  const dia = pre + 'D_' + Utilities.formatDate(ahoraV, TZ, 'yyyyMMdd'), nd = Number(c.get(dia) || 0);
  if (nd >= 5000) return false; // y 5,000 por día: un abuso no puede llenar la hoja maestra
  const sinV = pre + 'S_' + Utilities.formatDate(ahoraV, TZ, 'HHmm'), ns = Number(c.get(sinV) || 0);
  if (!vid && ns >= 20) return false; // sin número de navegador, máximo 20 por minuto
  const diaT = 'VTN_' + pagina + '_' + Utilities.formatDate(ahoraV, TZ, 'yyyyMMdd'), nt = esT ? Number(c.get(diaT) || 0) : 0;
  if (esT && nt >= 1500) return false; // y cada tienda, máximo 1,500 por día
  c.put(min, String(n + 1), 120); c.put(dia, String(nd + 1), 90000); if (!vid) c.put(sinV, String(ns + 1), 120); if (esT) c.put(diaT, String(nt + 1), 90000);
  if (vid) c.put(k, '1', 1800);
  if (kIp) c.put(kIp, String(nIp + 1), 3700);
  mAppend_('Visitas', { id: mId_('VI'), fecha: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), pagina: pagina, origen: slug_(d.o, 20) || 'directo',
    disp: d.d === 'pc' ? 'pc' : 'cel', vid: vid, ref: String(d.r || '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 60) });
  return true;
}
/* ---- Errores de la app (Panel Molina) ----
 * La app del negocio (y la tienda en línea, el modo prueba y el mismo Panel) manda aquí los fallos del programa:
 * errores de código, no los avisos normales («no hay existencia») ni la falta de internet (eso lo filtra la app).
 * Una fila por error y negocio: si se repite se suma «veces». Si se marcó resuelto y vuelve a pasar en una versión
 * más nueva que la de ese momento, vuelve a «nuevo»; en la misma versión (o más vieja) solo suma.
 * Frenos: 30 por hora por conexión, 400 por día en total y máximo 3,000 filas. Se borran solos los vistos o resueltos
 * que llevan más de 60 días sin repetirse. */
const ERR_DIAS = 60, ERR_MAX = 3000;
const limpiaErr_ = (v, max) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').replace(/^[=+\-@\s]+/, '').trim().slice(0, max);
// ¿Versión a más nueva que b? (1.9.120 > 1.9.99)
function vMayor_(a, b) { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p > q; } return false; }
// Huella del error: el mensaje sin números (ids, cantidades) + la pantalla + la función donde pasó
function huellaErr_(mensaje, donde, lugar) {
  const t = String(mensaje).replace(/\d+/g, '#').toLowerCase() + '|' + String(donde).toLowerCase() + '|' + String(lugar || '').toLowerCase();
  let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return 'E' + h.toString(36).toUpperCase();
}
function errorApp_(d, req, ip) {
  if (!MULTI_NEGOCIO || !d) return false;
  const c = CacheService.getScriptCache(), hora = Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH');
  const kIp = ip ? 'ERI_' + ip + '_' + hora : '', nIp = kIp ? Number(c.get(kIp) || 0) : 0;
  if (kIp && nIp >= 30) return false;
  const kD = 'ERD_' + hora.slice(0, 8), nD = Number(c.get(kD) || 0);
  if (nD >= 400) return false;
  const mensaje = limpiaErr_(d.mensaje, 220); if (!mensaje) return false;
  const donde = limpiaErr_(d.donde, 80) || 'Sin pantalla', ctx = ['app', 'tienda', 'panel', 'prueba'].indexOf(d.contexto) >= 0 ? d.contexto : 'app';
  // ¿De qué negocio? De la sesión del programa (solo para anotarlo, sin validarla a fondo) o de la tienda pública
  let neg = null;
  if (req && req.token) { const v = String(c.get('S_' + req.token) || ''); if (v) { const p = v.split('|'); if (p[3] === 'ver') return false; neg = negocioPorId_(p[0]); } } // Vic viendo la app de un cliente: no se anota
  if (!neg && ctx === 'tienda' && d.tienda) neg = negocioPorId_(String(d.tienda).slice(0, 40));
  const negId = neg ? neg.id : { panel: 'PANEL', prueba: 'PRUEBA' }[ctx] || 'SIN', negNom = neg ? neg.negocio : { panel: 'Panel Molina', prueba: 'Modo prueba (sin registrarse)' }[ctx] || 'Sin sesión';
  const grupo = huellaErr_(mensaje, donde, limpiaErr_(d.lugar, 60)), id = grupo + '|' + negId, ahora = ahora_().replace('T', ' ');
  const version = /^\d+(\.\d+)+$/.test(String(d.version || '')) ? String(d.version) : '';
  const pasos = (Array.isArray(d.pasos) ? d.pasos : []).slice(-8).map(x => limpiaErr_(x, 60)).filter(Boolean).join('\n');
  const datos = { negocio: negNom, contexto: ctx, donde: donde, mensaje: mensaje, detalle: limpiaErr_(d.detalle, 1500), pasos: pasos, equipo: limpiaErr_(d.equipo, 60), ultimo: ahora };
  if (kIp) c.put(kIp, String(nIp + 1), 3700);
  c.put(kD, String(nD + 1), 90000);
  const filas = mRows_('ErroresApp'), x = filas.find(r => r.id === id);
  if (x) {
    const reabre = x.estado === 'resuelto' && version && vMayor_(version, x.verResuelto);
    mSet_('ErroresApp', x, Object.assign(datos, { veces: (Number(x.veces) || 0) + 1, version: version && !vMayor_(x.version, version) ? version : x.version, estado: reabre ? 'nuevo' : x.estado }));
    return true;
  }
  if (filas.length >= ERR_MAX) return false;
  // Si el mismo error ya está resuelto en otros negocios y este negocio tiene una versión igual o más vieja, entra como resuelto
  const res = filas.find(r => r.grupo === grupo && r.estado === 'resuelto');
  const estado = res && version && !vMayor_(version, res.verResuelto) ? 'resuelto' : 'nuevo';
  mAppend_('ErroresApp', Object.assign(datos, { id: id, grupo: grupo, negocioId: negId, version: version, veces: 1, primero: ahora, estado: estado, verResuelto: estado === 'resuelto' ? res.verResuelto : '' }));
  return true;
}
// Para el Dashboard: cuántos errores nuevos (agrupados), a cuántos negocios y cuándo fue el último
function erroresMini_() {
  try {
    const nv = mRows_('ErroresApp').filter(x => x.estado === 'nuevo');
    if (!nv.length) return { nuevos: 0, negocios: 0, ultimo: '' };
    const g = {}, n = {}; nv.forEach(x => { g[x.grupo] = 1; n[x.negocioId] = 1; });
    return { nuevos: Object.keys(g).length, negocios: Object.keys(n).length, ultimo: nv.reduce((a, x) => x.ultimo > a ? x.ultimo : a, '') };
  } catch (e) { return null; }
}
function panelErrores_() {
  const g = {};
  mRows_('ErroresApp').forEach(x => {
    const o = g[x.grupo] || (g[x.grupo] = { grupo: x.grupo, donde: x.donde, mensaje: x.mensaje, contexto: x.contexto, detalle: '', pasos: '', estados: {}, veces: 0, version: '', primero: x.primero, ultimo: '', verResuelto: '', negocios: [] });
    const veces = Number(x.veces) || 0;
    o.veces += veces; o.estados[x.estado] = 1;
    if (x.primero && x.primero < o.primero) o.primero = x.primero;
    if (x.ultimo >= o.ultimo) { o.ultimo = x.ultimo; o.detalle = x.detalle; o.pasos = x.pasos; o.contexto = x.contexto; }
    if (x.version && vMayor_(x.version, o.version)) o.version = x.version;
    if (x.verResuelto && vMayor_(x.verResuelto, o.verResuelto)) o.verResuelto = x.verResuelto;
    o.negocios.push({ id: x.negocioId, negocio: x.negocio, veces: veces, ultimo: x.ultimo, equipo: x.equipo, version: x.version, estado: x.estado });
  });
  return Object.keys(g).map(k => {
    const o = g[k]; o.estado = o.estados.nuevo ? 'nuevo' : o.estados.visto ? 'visto' : 'resuelto'; delete o.estados;
    o.negocios.sort((a, b) => a.ultimo < b.ultimo ? 1 : -1);
    return o;
  }).sort((a, b) => a.ultimo < b.ultimo ? 1 : -1);
}
// Marca todo el grupo como visto, resuelto o nuevo otra vez. Al marcar resuelto se guarda la versión más nueva en que pasó.
function panelErrorEstado_(d) {
  const est = ['nuevo', 'visto', 'resuelto'].indexOf(d.estado) >= 0 ? d.estado : '';
  if (!est) throw new Error('Estado no válido');
  const fs = mRows_('ErroresApp').filter(x => x.grupo === d.grupo);
  if (!fs.length) throw new Error('Ese error ya no existe');
  const ver = fs.reduce((a, x) => x.version && vMayor_(x.version, a) ? x.version : a, '');
  fs.forEach(x => mSet_('ErroresApp', x, { estado: est, verResuelto: est === 'resuelto' ? ver : '' }));
  erroresLimpiar_();
  return panelErrores_();
}
function erroresLimpiar_() {
  const lim = diaMenos_(ERR_DIAS), s = masterSheet_('ErroresApp');
  const viejas = mRows_('ErroresApp').filter(x => x.estado !== 'nuevo' && String(x.ultimo).slice(0, 10) < lim).map(x => x._fila).sort((a, b) => b - a);
  if (!viejas.length) return;
  viejas.forEach(f => s.deleteRow(f));
  delete MEMO['_m_ErroresApp'];
}
/* ---- Tiendas Catrachas: solicitudes de negocios con tienda propia que quieren aparecer (L 150 al mes) ----
 * La manda el formulario público del sitio: { action:'solicitudDir', data:{ negocio, nombre, whatsapp, tipo, ciudad, enlace, nota } }.
 * Solo se guarda para que Vic la vea en el Panel y los contacte; no publica nada. */
function solicitudDir_(d, ip) {
  if (!MULTI_NEGOCIO) throw new Error('No disponible');
  d = d || {};
  const reg = { negocio: txt_(d.negocio, 80), nombre: txt_(d.nombre, 60), whatsapp: String(d.whatsapp || '').replace(/[^0-9+ -]/g, '').trim().slice(0, 20), tipo: txt_(d.tipo, 50), ciudad: txt_(d.ciudad, 40), enlace: txt_(d.enlace, 200), nota: txt_(d.nota, 300) };
  const tel = reg.whatsapp.replace(/\D/g, '');
  if (reg.negocio.length < 2 || reg.nombre.length < 2 || reg.ciudad.length < 2 || reg.enlace.length < 3) throw new Error('Completa los datos para enviar tu solicitud');
  if (tel.length < 8) throw new Error('Escribe tu número de WhatsApp completo');
  const c = CacheService.getScriptCache(), hoyK = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
  const kd = 'SOD_' + hoyK, nd = Number(c.get(kd) || 0);
  const kip = ip ? 'SOI_' + ip + '_' + hoyK : '', nip = kip ? Number(c.get(kip) || 0) : 0;
  if (kip && nip >= 5) throw new Error('Ya recibimos tus solicitudes de hoy. Si necesitas algo más, escríbenos por WhatsApp.'); // una sola conexión no puede agotar el cupo del día
  if (nd >= 60) throw new Error('Hoy recibimos muchas solicitudes. Inténtalo mañana o escríbenos por WhatsApp.'); // freno contra abusos
  const kt = 'SOT_' + tel.slice(-8) + '_' + hoyK;
  if (c.get(kt)) return true; // el mismo número ya la mandó hoy: no se duplica
  c.put(kd, String(nd + 1), 90000); c.put(kt, '1', 90000); if (kip) c.put(kip, String(nip + 1), 90000);
  mAppend_('Solicitudes', Object.assign(reg, { id: mId_('SO'), fecha: ahora_().replace('T', ' '), estado: 'nueva', creado: ahora_() }));
  return true;
}
/* ---- Tiendas Catrachas: análisis para el Panel (visitas al sitio, clics a las tiendas, búsquedas y solicitudes) ----
 * El sitio manda sus visitas con páginas «tc-…»: tc-inicio, tc-dir, tc-giro-…, tc-gc-…, tc-ciudad-…, tc-t-<código> (ficha),
 * tc-p-<código> (página de un producto de esa tienda), tc-ir-<código> (clic para entrar a una tienda), tc-b-<lo que buscaron>, tc-aparecer, tc-negocio, tc-prog-…, tc-guia-…,
 * tc-plant (lista de plantillas), tc-plant-N (página de la plantilla N), tc-bajar-N (descarga de la plantilla N) y tc-bajar-N-wa (toque a «Comprar la contraseña» de la de pago).
 * Las descargas y los toques no son visitas: se cuentan aparte, en el bloque de plantillas. */
// Plantillas de Excel del sitio, en el mismo orden que el arreglo PLANTILLAS de generar.mjs (repositorio sitio): la N es la posición
const PLANTILLAS_TC = ['Inventario', 'Cierre de caja diario', 'Arqueo de caja', 'Ventas al crédito', 'Calculadora de precio de venta', 'Control de gastos del mes', 'Pedidos por encargo y apartados', 'Plantilla completa para tu negocio'];
// Número de la plantilla de una descarga. Las primeras descargas (22/11/2026) se guardaron con el nombre cortado («tc-bajar-plantilla-completa-pa»)
function plantillaTC_(r) {
  if (/^\d+$/.test(r)) return Number(r);
  if (!r) return 0;
  const i = PLANTILLAS_TC.findIndex(n => slug_(n.replace(/\s+/g, '-'), 60).indexOf(r) === 0);
  return i + 1;
}
function panelCatrachas_(d) {
  // Período: los últimos 7, 30 o 90 días, o un rango de fechas elegido (desde–hasta, máximo un año y nunca después de hoy)
  const esDia = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')), masDias = (k, n) => { const t = new Date(k + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const hoyK = diaMenos_(0); let dias, desde, hasta = hoyK, rango = false;
  if (d && esDia(d.desde) && esDia(d.hasta)) {
    desde = d.desde; hasta = d.hasta; if (hasta > hoyK) hasta = hoyK; if (desde > hasta) desde = hasta;
    dias = Math.round((new Date(hasta + 'T12:00:00Z') - new Date(desde + 'T12:00:00Z')) / 86400000) + 1;
    if (dias > 366) { dias = 366; desde = masDias(hasta, -365); } rango = true;
  } else { dias = [7, 30, 90].indexOf(Number(d && d.dias)) >= 0 ? Number(d.dias) : 30; desde = diaMenos_(dias - 1); }
  const antes = masDias(desde, -dias);
  let todas = []; try { todas = visitasFilas_(60000, 'tc'); } catch (e) {}
  // Robots ya guardados (antes de que el contador del sitio los ignorara): buscadores que recorren el sitio página por página.
  // Cada página les sale con un número de navegador nuevo, así que cada una parecía una «persona». Se descartan los que vienen en ráfaga.
  const robots = robotsTC_(todas); if (robots.n) todas = todas.filter(x => !robots.ids[x.vid]);
  const robotsP = robots.filas.filter(x => { const k = x.fecha.slice(0, 10); return k >= desde && k <= hasta; }).length;
  const f = todas.filter(x => { const k = x.fecha.slice(0, 10); return k >= desde && k <= hasta; }), prev = todas.filter(x => { const k = x.fecha.slice(0, 10); return k >= antes && k < desde; });
  const tipo = p => p.indexOf('tc-ir-') === 0 ? 'ir' : p.indexOf('tc-b-') === 0 ? 'buscar' : p.indexOf('tc-bajar-') === 0 ? 'bajar' : 'vista';
  const unicos = l => { const u = {}; l.forEach(x => { u[x.vid || x.fecha + x.pagina] = 1; }); return Object.keys(u).length; };
  const vistas = f.filter(x => tipo(x.pagina) === 'vista'), clics = f.filter(x => tipo(x.pagina) === 'ir'), busq = f.filter(x => tipo(x.pagina) === 'buscar');
  const seccion = p => p === 'catrachas' || p === 'tc-inicio' ? 'Inicio' : p === 'tc-dir' ? 'Directorio' : /^tc-(giro|gc|ciudad)-/.test(p) ? 'Tipo de negocio y ciudad' : p.indexOf('tc-t-') === 0 ? 'Fichas de tienda' : p.indexOf('tc-p-') === 0 ? 'Páginas de producto'
    : p === 'tc-aparecer' ? '«Aparece aquí»' : p === 'tc-negocio' || p.indexOf('tc-prog') === 0 ? 'Para tu negocio' : p.indexOf('tc-guia') === 0 ? 'Guías' : p.indexOf('tc-plant') === 0 ? 'Plantillas' : 'Otras';
  const contar = (l, fn) => { const o = {}; l.forEach(x => { const k = fn(x) || 'directo'; o[k] = (o[k] || 0) + 1; }); return Object.keys(o).map(k => ({ k: k, n: o[k] })).sort((a, b) => b.n - a.n); };
  // Tiendas: cuántas veces vieron su ficha y cuántas veces tocaron para entrar
  const nombres = {}; mRows_('Licencias').forEach(l => { nombres[String(l.id).toLowerCase()] = l.negocio; });
  const T = {}; const tt = id => (T[id] = T[id] || { id: id.toUpperCase(), negocio: nombres[id] || id.toUpperCase(), vistas: 0, clics: 0 });
  vistas.forEach(x => { if (x.pagina.indexOf('tc-t-') === 0) tt(x.pagina.slice(5)).vistas++; });
  clics.forEach(x => { tt(x.pagina.slice(6)).clics++; });
  const barras = [];
  const porDia = {}; vistas.forEach(x => { const k = x.fecha.slice(0, 10); porDia[k] = (porDia[k] || 0) + 1; });
  if (dias <= 31) { for (let i = dias - 1; i >= 0; i--) { const k = masDias(hasta, -i); barras.push({ k: k, n: porDia[k] || 0 }); } }
  else { for (let w = Math.ceil(dias / 7) - 1; w >= 0; w--) { const a0 = masDias(hasta, -(w * 7 + 6)), b = masDias(hasta, -w * 7), a = a0 < desde ? desde : a0; let n = 0; for (let k = a; k <= b; k = masDias(k, 1)) n += porDia[k] || 0; barras.push({ k: a, n: n, semana: true }); } }
  const sol = mRows_('Solicitudes'), solP = sol.filter(s => { const k = String(s.fecha).slice(0, 10); return k >= desde && k <= hasta; }), est = e => sol.filter(s => s.estado === e).length;
  const personas = unicos(vistas), queEntran = unicos(clics);
  // Plantillas de Excel: vistas de cada página, descargas y toques para comprar la contraseña
  const bajadas = f.filter(x => tipo(x.pagina) === 'bajar'), verPl = vistas.filter(x => seccion(x.pagina) === 'Plantillas');
  const PL = PLANTILLAS_TC.map((n, i) => ({ n: i + 1, nombre: n, vistas: 0, bajadas: 0, wa: 0 }));
  const pl = n => PL[n - 1] || (PL[n - 1] = { n: n, nombre: 'Plantilla ' + n, vistas: 0, bajadas: 0, wa: 0 });
  verPl.forEach(x => { const m = /^tc-plant-(\d+)$/.exec(x.pagina); if (m) pl(Number(m[1])).vistas++; });
  const desc = [], toques = [];
  bajadas.forEach(x => { const r = x.pagina.slice(9), wa = /-wa$/.test(r), n = plantillaTC_(wa ? r.slice(0, -3) : r); if (!n) return; if (wa) { pl(n).wa++; toques.push(x); } else { pl(n).bajadas++; desc.push(x); } });
  const personasPl = unicos(verPl), personasBajan = unicos(desc);
  const plantillas = { vistas: verPl.length, personas: personasPl, bajadas: desc.length, personasBajan: personasBajan, wa: toques.length,
    tasa: personasPl ? Math.min(100, Math.round(personasBajan * 100 / personasPl)) : 0,
    lista: PL.filter(Boolean).sort((a, b) => b.bajadas - a.bajadas || b.vistas - a.vistas || a.n - b.n) };
  return { dias: dias, desde: desde, hasta: hasta, rango: rango, visitas: vistas.length, personas: personas, anterior: prev.filter(x => tipo(x.pagina) === 'vista').length,
    clics: clics.length, personasClic: queEntran, tasa: personas ? Math.round(queEntran * 100 / personas) : 0,
    cel: vistas.length ? Math.round(vistas.filter(x => x.disp !== 'pc').length * 100 / vistas.length) : 0,
    barras: barras, secciones: contar(vistas, x => seccion(x.pagina)), origen: contar(vistas, x => x.origen).slice(0, 8),
    tiendas: Object.keys(T).map(k => T[k]).sort((a, b) => (b.vistas + b.clics) - (a.vistas + a.clics)).slice(0, 20),
    busquedas: contar(busq, x => x.pagina.slice(5).replace(/-/g, ' ')).slice(0, 15), nBusquedas: busq.length,
    duenos: { aparecer: vistas.filter(x => x.pagina === 'tc-aparecer').length, negocio: vistas.filter(x => seccion(x.pagina) === 'Para tu negocio').length, guias: vistas.filter(x => seccion(x.pagina) === 'Guías').length,
      solicitudes: solP.length, total: sol.length, nuevas: est('nueva'), contactadas: est('contactada'), aprobadas: est('aprobada'), descartadas: est('descartada') },
    busc: buscadoresResumen_(desde, hasta), precio: 150, plantillas: plantillas, robots: robotsP };
}
/* Robots en las visitas de Tiendas Catrachas: un número de navegador con una sola visita, desde computadora y sin sitio de origen,
 * que llega con al menos otros 2 iguales a 5 minutos o menos. Así entran los buscadores: muchas páginas seguidas, cada una con número nuevo.
 * Una persona que abre una página suelta sigue contando; con el contador nuevo del sitio, los robots ya ni se guardan. */
function robotsTC_(filas) {
  const n = {}; filas.forEach(x => { if (x.vid) n[x.vid] = (n[x.vid] || 0) + 1; });
  const min = x => { const t = Date.parse(String(x.fecha).slice(0, 16).replace(' ', 'T') + ':00Z'); return isNaN(t) ? null : t / 60000; };
  const c = filas.filter(x => x.vid && n[x.vid] === 1 && x.disp === 'pc' && (x.origen || 'directo') === 'directo' && x.pagina.indexOf('tc-ir-') !== 0 && x.pagina.indexOf('tc-b-') !== 0 && x.pagina.indexOf('tc-bajar-') !== 0)
    .map(x => ({ x: x, m: min(x) })).filter(o => o.m !== null).sort((a, b) => a.m - b.m);
  const ids = {}, out = [];
  c.forEach((o, i) => { let k = 0; for (let j = i - 1; j >= 0 && o.m - c[j].m <= 5; j--) k++; for (let j = i + 1; j < c.length && c[j].m - o.m <= 5; j++) k++; if (k >= 2) { ids[o.x.vid] = 1; out.push(o.x); } });
  return { ids: ids, filas: out, n: out.length };
}
/* ---- Tiendas Catrachas: cómo nos encuentran en Google y Bing (veces que salió el sitio, clics y lugar en la lista, por búsqueda) ----
 * Los buscadores no le dicen al sitio qué escribió la persona: ese dato solo lo dan Search Console y Bing Webmaster.
 * Los totales salen de las filas sin búsqueda (son los reales: los buscadores esconden las búsquedas muy raras). */
function buscadoresResumen_(desde, hasta) {
  let filas = []; try { filas = mRows_('Buscadores'); } catch (e) { return null; }
  const P = PropertiesService.getScriptProperties(); let est = {}; try { est = JSON.parse(P.getProperty('BUSCADORES_ESTADO') || '{}') || {}; } catch (e) {}
  const n = v => Number(v) || 0, r1 = v => Math.round(v * 10) / 10, out = { cuando: est.cuando || '', motores: {}, consultas: [] }, Q = {};
  ['google', 'bing'].forEach(m => {
    const e = est[m] || {}, tot = { imp: 0, clics: 0, pos: 0, dias: 0, hasta: '', ok: e.ok !== false && !!est.cuando, error: e.ok === false ? String(e.error || '') : '' }; let peso = 0, pp = 0;
    filas.forEach(f => {
      if (f.motor !== m) return;
      if (!f.consulta && f.fecha > tot.hasta && (n(f.impresiones) || n(f.clics))) tot.hasta = f.fecha; // último día con datos, aunque quede fuera del período
      if (f.fecha < desde || (hasta && f.fecha > hasta)) return;
      const imp = n(f.impresiones), cl = n(f.clics), pos = n(f.posicion);
      if (!f.consulta) { tot.imp += imp; tot.clics += cl; tot.dias++; if (pos && imp) { pp += pos * imp; peso += imp; } return; }
      if (/\b(site|inurl|intitle):/i.test(f.consulta)) return; // búsquedas de programas automáticos, no de personas
      const q = Q[m + '|' + f.consulta] = Q[m + '|' + f.consulta] || { q: f.consulta, m: m, imp: 0, clics: 0, pp: 0, peso: 0 };
      q.imp += imp; q.clics += cl; if (pos && imp) { q.pp += pos * imp; q.peso += imp; }
    });
    // Bing no da el lugar promedio del día: se saca de sus búsquedas
    if (!peso) Object.keys(Q).forEach(k => { if (Q[k].m === m) { pp += Q[k].pp; peso += Q[k].peso; } });
    tot.pos = peso ? r1(pp / peso) : 0; out.motores[m] = tot;
  });
  out.consultas = Object.keys(Q).map(k => Q[k]).sort((a, b) => b.clics - a.clics || b.imp - a.imp).slice(0, 80)
    .map(q => ({ q: q.q, m: q.m, imp: q.imp, clics: q.clics, pos: q.peso ? r1(q.pp / q.peso) : 0 }));
  return out;
}
function panelSolicitudes_() { return mRows_('Solicitudes').slice().reverse().slice(0, 100); }
function panelSolicitudEstado_(d) {
  const s = mRows_('Solicitudes').find(x => x.id === (d && d.id)); if (!s) throw new Error('Esa solicitud ya no existe');
  mSet_('Solicitudes', s, { estado: ['nueva', 'contactada', 'aprobada', 'descartada'].indexOf(d.estado) >= 0 ? d.estado : 'nueva' });
  return panelSolicitudes_();
}
// Lee solo las columnas fecha, página, origen, disp, vid y ref de las últimas filas (rápido aunque la hoja crezca)
// Con «tiendas» = 'cli', las entradas de clientes a su programa (página «c-…»), que nunca se mezclan con lo demás.
// Sin «tiendas» devuelve las visitas a las páginas de Molina; con «tiendas» = true, solo las de las tiendas en línea de los clientes (página «t-…»)
function visitasFilas_(maxFilas, tiendas) {
  const s = masterSheet_('Visitas'), n = s.getLastRow(); if (n < 2) return [];
  const h = SCHEMA_M.Visitas, cuantas = Math.min(n - 1, maxFilas || 60000), ini = n - cuantas + 1;
  return s.getRange(ini, 2, cuantas, 6).getValues().map(r => ({ fecha: r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd HH:mm') : String(r[0]), pagina: String(r[1]), origen: vendCanal_(r[2]), disp: String(r[3]), vid: String(r[4]), ref: String(r[5] || '') }))
    .filter(x => /^\d{4}-\d{2}-\d{2}/.test(x.fecha) && (tiendas === 'paso' ? esPaso_(x.pagina) : !esPaso_(x.pagina)) && (tiendas === 'paso' ? true : tiendas === 'cli' ? esCli_(x.pagina) : !esCli_(x.pagina) && (tiendas === 'tc' ? esTC_(x.pagina) : !esTC_(x.pagina) && (x.pagina.indexOf('t-') === 0) === !!tiendas)));
}
// Páginas del sitio de Tiendas Catrachas (molinasoluciones.com): se miden aparte, en su propio análisis del Panel
function esTC_(p) { return p === 'catrachas' || String(p).indexOf('tc-') === 0; }
// Pasos del registro («r-form», «r-escribe», «r-enviar», «r-demo»): no son visitas; se leen aparte con visitasFilas_(n, 'paso')
function esPaso_(p) { return String(p).indexOf('r-') === 0; }
function diaMenos_(n) { return Utilities.formatDate(new Date(Date.now() - n * 86400000), TZ, 'yyyy-MM-dd'); }
// Para la tarjeta del resumen: hoy y últimos 7 días
function visitasMini_() {
  try {
    const hoy = hoy_(), d7 = diaMenos_(6), f = visitasFilas_(8000).filter(x => x.fecha.slice(0, 10) >= d7);
    const u = {}; f.forEach(x => { u[x.vid || x.fecha] = 1; });
    const o = {}; f.forEach(x => { const k = x.origen || 'directo'; o[k] = (o[k] || 0) + 1; }); // de dónde vienen (para Marketing en el Panel)
    const origen = Object.keys(o).map(k => ({ k: k, n: o[k] })).sort((a, b) => b.n - a.n).slice(0, 4);
    return { hoy: f.filter(x => x.fecha.slice(0, 10) === hoy).length, semana: f.length, unicos: Object.keys(u).length, origen: origen };
  } catch (e) { return { hoy: 0, semana: 0, unicos: 0, origen: [] }; }
}
function borrarVisitasViejas_() {
  const s = masterSheet_('Visitas'), n = s.getLastRow();
  try { const ex = s.getMaxColumns() - SCHEMA_M.Visitas.length; if (ex > 0) s.deleteColumns(SCHEMA_M.Visitas.length + 1, ex); } catch (e) {} // cada fila ocupa solo sus columnas
  if (n < 3) return;
  const limite = diaMenos_(VISITA_DIAS), col = s.getRange(2, 2, Math.min(n - 1, 20000), 1).getValues();
  let k = 0; while (k < col.length && String(col[k][0] instanceof Date ? Utilities.formatDate(col[k][0], TZ, 'yyyy-MM-dd') : col[k][0]).slice(0, 10) < limite) k++;
  if (k > 0) s.deleteRows(2, k);
}
// Suma días a una fecha 'yyyy-MM-dd' (al mediodía, para que el horario no la corra de día)
function diaMas_(dia, n) { const p = String(dia).split('-').map(Number); return Utilities.formatDate(new Date(p[0], p[1] - 1, p[2] + n, 12), TZ, 'yyyy-MM-dd'); }
// Un solo día: de dónde vinieron, qué página vieron, a qué hora y cada visita (filtro por día del Panel)
function panelVisitasDia_(dia) {
  const hoy = hoy_(), ayer = diaMas_(dia, -1), todas = visitasFilas_();
  const f = todas.filter(x => x.fecha.slice(0, 10) === dia), prev = todas.filter(x => x.fecha.slice(0, 10) === ayer);
  const unicos = l => { const u = {}; l.forEach(x => { u[x.vid || x.fecha + x.pagina] = 1; }); return Object.keys(u).length; };
  const contar = (l, campo) => { const o = {}; l.forEach(x => { const k = x[campo] || 'directo'; o[k] = (o[k] || 0) + 1; }); return Object.keys(o).map(k => ({ k: k, n: o[k] })).sort((a, b) => b.n - a.n); };
  const barras = [];
  for (let h = 0; h < 24; h++) { const hh = (h < 10 ? '0' : '') + h, l = f.filter(x => x.fecha.slice(11, 13) === hh); barras.push({ k: hh, n: l.length, u: unicos(l) }); }
  const regs = mRows_('Licencias').filter(l => !esEliminada_(l) && String(l.estado).toLowerCase() !== 'duplicada' && String(l.registro).slice(0, 10) === dia).length;
  const cel = f.filter(x => x.disp !== 'pc').length, u = unicos(f);
  return { dia: dia, hoy: hoy, total: f.length, unicos: u, anterior: prev.length, registros: regs, conversion: u ? Math.round(regs * 1000 / u) / 10 : 0,
    cel: f.length ? Math.round(cel * 100 / f.length) : 0, barras: barras, origen: contar(f, 'origen'), paginas: contar(f, 'pagina'),
    lista: f.slice(-300).reverse().map(x => ({ h: x.fecha.slice(11, 16), p: x.pagina, o: x.origen || 'directo', d: x.disp, r: x.ref })), mas: Math.max(0, f.length - 300),
    min: diaMenos_(VISITA_DIAS - 1),
    clientes: ingresosClientes_(dia, dia).slice(-300).reverse().map(x => ({ h: x.f.slice(11, 16), id: x.id, n: x.n, q: x.q, rol: x.rol, d: x.d })) };
}
function panelVisitas_(d) {
  try { lock_(() => borrarVisitasViejas_()); } catch (e) {} // borra con candado (la pantalla de visitas ya no lo toma)
  const dia = String((d && d.dia) || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(dia) && dia <= hoy_() && dia >= diaMenos_(VISITA_DIAS - 1)) return panelVisitasDia_(dia);
  // Rango de fechas a elección (desde–hasta, dentro de los 180 días que se guardan); si no, los últimos 7, 30 o 90 días
  const hoy = hoy_(), F = /^\d{4}-\d{2}-\d{2}$/, minimo = diaMenos_(VISITA_DIAS - 1);
  let rango = null;
  if (d && F.test(String(d.desde || '')) && F.test(String(d.hasta || ''))) {
    let a = String(d.desde), b = String(d.hasta); if (a > b) { const t = a; a = b; b = t; }
    if (a < minimo) a = minimo; if (b > hoy) b = hoy;
    if (a <= b) rango = { a: a, b: b };
  }
  const diasEntre = (a, b) => { const p = a.split('-').map(Number), q = b.split('-').map(Number); return Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000); };
  const dias = rango ? diasEntre(rango.a, rango.b) + 1 : [7, 30, 90].indexOf(Number(d && d.dias)) >= 0 ? Number(d.dias) : 7;
  const hasta = rango ? rango.b : hoy, desde = rango ? rango.a : diaMenos_(dias - 1), antes = diaMas_(desde, -dias);
  const todas = visitasFilas_(), f = todas.filter(x => { const k = x.fecha.slice(0, 10); return k >= desde && k <= hasta; }), prev = todas.filter(x => { const k = x.fecha.slice(0, 10); return k >= antes && k < desde; });
  const unicos = l => { const u = {}; l.forEach(x => { u[x.vid || x.fecha + x.pagina] = 1; }); return Object.keys(u).length; };
  const contar = (l, campo) => { const o = {}; l.forEach(x => { const k = x[campo] || 'directo'; o[k] = (o[k] || 0) + 1; }); return Object.keys(o).map(k => ({ k: k, n: o[k] })).sort((a, b) => b.n - a.n); };
  // Barras: por día (7 y 30 días) o por semana (90 días)
  const barras = [];
  if (rango && dias <= 31) { for (let i = 0; i < dias; i++) { const k = diaMas_(desde, i), l = f.filter(x => x.fecha.slice(0, 10) === k); barras.push({ k: k, n: l.length, u: unicos(l) }); } }
  else if (rango) { for (let a = desde; a <= hasta; a = diaMas_(a, 7)) { const b = diaMas_(a, 6) > hasta ? hasta : diaMas_(a, 6), l = f.filter(x => { const k = x.fecha.slice(0, 10); return k >= a && k <= b; }); barras.push({ k: a, n: l.length, u: unicos(l), semana: true }); } }
  else if (dias <= 30) { for (let i = dias - 1; i >= 0; i--) { const k = diaMenos_(i), l = f.filter(x => x.fecha.slice(0, 10) === k); barras.push({ k: k, n: l.length, u: unicos(l) }); } }
  else { for (let w = 12; w >= 0; w--) { const a = diaMenos_(w * 7 + 6), b = diaMenos_(w * 7), l = f.filter(x => { const k = x.fecha.slice(0, 10); return k >= a && k <= b; }); if (b >= desde) barras.push({ k: a < desde ? desde : a, n: l.length, u: unicos(l), semana: true }); } }
  const porHora = new Array(24).fill(0); f.forEach(x => { const h = Number(x.fecha.slice(11, 13)); if (h >= 0 && h < 24) porHora[h]++; });
  const regs = mRows_('Licencias').filter(l => !esEliminada_(l) && String(l.estado).toLowerCase() !== 'duplicada' && String(l.registro).slice(0, 10) >= desde && String(l.registro).slice(0, 10) <= hasta).length;
  const cel = f.filter(x => x.disp !== 'pc').length;
  return { dias: dias, desde: desde, hasta: hasta, rango: !!rango, hoy: hoy, total: f.length, unicos: unicos(f), hoyN: f.filter(x => x.fecha.slice(0, 10) === hoy).length, anterior: prev.length,
    registros: regs, conversion: unicos(f) ? Math.round(regs * 1000 / unicos(f)) / 10 : 0, cel: f.length ? Math.round(cel * 100 / f.length) : 0,
    barras: barras, origen: contar(f, 'origen'), paginas: contar(f, 'pagina'), porHora: porHora, min: minimo, tiendas: visitasTiendas_(desde, hasta),
    clientes: (() => { const o = {}; ingresosClientes_(desde, hasta).forEach(x => { const k = x.id || x.n, y = o[k] = o[k] || { id: x.id, n: x.n, veces: 0, ult: '' }; y.veces++; if (x.f > y.ult) y.ult = x.f; }); return Object.keys(o).map(k => o[k]).sort((a, b) => a.ult < b.ult ? 1 : -1); })() };
}
/* ----- Visitas a la tienda en línea de cada cliente -----
 * La tienda (…/?tienda=CÓDIGO) manda la visita con página «t-código». El negocio las ve en «Mi tienda en línea» y Vic en el Panel. */
function visTiendaPag_(id) { return 't-' + String(id || '').toLowerCase(); }
// Panel: cada negocio con tienda (Plus, prueba o colaborador) y sus visitas desde un día; primero las más visitadas
function visitasTiendas_(desde, hasta) {
  const porPag = {};
  try { visitasFilas_(60000, true).forEach(x => { const k = x.fecha.slice(0, 10); if (k >= desde && (!hasta || k <= hasta)) (porPag[x.pagina] = porPag[x.pagina] || []).push(x); }); } catch (e) {}
  return mRows_('Licencias').filter(l => !esEliminada_(l) && String(l.estado).toLowerCase() !== 'duplicada').map(l => {
    const f = porPag[visTiendaPag_(l.id)] || [], u = {}; f.forEach(x => { u[x.vid || x.fecha] = 1; });
    const est = licNegocio_(l).estado, plus = ['sí', 'si'].indexOf(String(l.plus).toLowerCase()) >= 0 || esColab_(l) || est === 'prueba';
    return { id: l.id, negocio: l.negocio, n: f.length, u: Object.keys(u).length, plus: plus, fuera: est === 'vencida' || est === 'bloqueada' };
  }).filter(t => t.n > 0 || (t.plus && !t.fuera)).sort((a, b) => b.n - a.n || String(a.negocio).localeCompare(String(b.negocio)));
}
// Resumen de una tienda: hoy, ayer, el período y el anterior, por día, de dónde llegaron y celular/PC
function visitasTienda_(id, dias) {
  const pag = visTiendaPag_(id), hoy = hoy_(), ayer = diaMenos_(1), desde = diaMenos_(dias - 1), antes = diaMenos_(2 * dias - 1);
  const todas = visitasFilas_(60000, true).filter(x => x.pagina === pag);
  const f = todas.filter(x => x.fecha.slice(0, 10) >= desde), prev = todas.filter(x => { const k = x.fecha.slice(0, 10); return k >= antes && k < desde; });
  const unicos = l => { const u = {}; l.forEach(x => { u[x.vid || x.fecha] = 1; }); return Object.keys(u).length; };
  const o = {}; f.forEach(x => { const k = x.origen || 'directo'; o[k] = (o[k] || 0) + 1; });
  const barras = [];
  for (let i = dias - 1; i >= 0; i--) { const k = diaMenos_(i); barras.push({ k: k, n: f.filter(x => x.fecha.slice(0, 10) === k).length }); }
  return { dias: dias, desde: desde, hoy: hoy, hoyN: f.filter(x => x.fecha.slice(0, 10) === hoy).length, ayerN: todas.filter(x => x.fecha.slice(0, 10) === ayer).length,
    total: f.length, unicos: unicos(f), anterior: prev.length, cel: f.length ? Math.round(f.filter(x => x.disp !== 'pc').length * 100 / f.length) : 0,
    barras: barras, origen: Object.keys(o).map(k => ({ k: k, n: o[k] })).sort((a, b) => b.n - a.n) };
}
// «Mi tienda en línea»: las visitas de la tienda de este negocio y los pedidos que entraron en el mismo período (solo el administrador)
function tiendaVisitas_(u, d) {
  if (u.rol !== 'admin') throw new Error('Solo el administrador ve las visitas de la tienda');
  const per = String((d && d.dias) || '7'), hoy = hoy_(), dias = per === 'mes' ? Number(hoy.slice(8, 10)) : per === '30' ? 30 : 7;
  const barras = []; if (!MULTI_NEGOCIO) for (let i = dias - 1; i >= 0; i--) barras.push({ k: diaMenos_(i), n: 0 });
  const v = MULTI_NEGOCIO ? visitasTienda_(NEG.id, dias) // en una instalación de un solo negocio no hay contador: sale en cero
    : { dias: dias, desde: diaMenos_(dias - 1), hoy: hoy, hoyN: 0, ayerN: 0, total: 0, unicos: 0, anterior: 0, cel: 0, barras: barras, origen: [] };
  v.periodo = per === 'mes' ? 'mes' : String(dias);
  v.pedidos = rows_('Pedidos').filter(p => String(p.fecha).slice(0, 10) >= v.desde).length;
  return v;
}

