import os
import time
import threading
import traceback
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import telebot
from telebot.apihelper import ApiTelegramException
from telebot.types import InlineKeyboardMarkup, InlineKeyboardButton
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

TELEGRAM_TOKEN = os.getenv('TELEGRAM_TOKEN')
SUPABASE_URL = os.getenv('SUPABASE_URL')
SUPABASE_KEY = os.getenv('SUPABASE_SERVICE_ROLE_KEY')

bot = telebot.TeleBot(TELEGRAM_TOKEN)
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

TZ_BOGOTA = ZoneInfo("America/Bogota")
TOTAL_CASOS = 3
LINK_POST_TEST = "https://ciberhero.netlify.app/login"

# ── Recordatorios (nudges) ──
TEXTO_RECORDATORIO = "No te olvides de completar tu entrenamiento en CiberHero, es muy importante para nosotros"
RECORDATORIO_HORAS_INACTIVIDAD = int(os.getenv('RECORDATORIO_HORAS_INACTIVIDAD', '6'))
RECORDATORIO_MAX_POR_CASO = int(os.getenv('RECORDATORIO_MAX_POR_CASO', '3'))
RECORDATORIO_HORA_INICIO = 9    # hora Bogotá (inclusive): nunca de madrugada
RECORDATORIO_HORA_FIN = 20      # hora Bogotá (exclusiva): nunca de noche
CALLBACK_REANUDAR = 'reanudar'

# ── Outbox: reintentos y lease ──
MAX_INTENTOS = 5
LEASE_MINUTOS = 10              # un 'enviando' más viejo que esto se considera huérfano
PAUSA_ENTRE_ENVIOS = 0.05       # ~20 msg/s, por debajo del límite global de Telegram (~30/s)
LOTE_MAXIMO = 1000           # todos los vencidos; antes 100 dejaba filas atascadas delante


def ahora_utc():
    return datetime.now(timezone.utc)


def manana_8am():
    manana = datetime.now(TZ_BOGOTA) + timedelta(days=1)
    return manana.replace(hour=8, minute=0, second=0, microsecond=0)


def barra_progreso(completados):
    return '🟩' * completados + '⬜' * (TOTAL_CASOS - completados)


def trozos(texto, limite=3500):
    """Parte un texto largo por saltos de línea para no superar el límite de Telegram."""
    partes, actual = [], ''
    for linea in texto.split('\n'):
        while len(linea) > limite:
            if actual:
                partes.append(actual)
            actual = ''
            partes.append(linea[:limite])
            linea = linea[limite:]
        if len(actual) + len(linea) + 1 > limite:
            partes.append(actual)
            actual = linea
        else:
            actual = f"{actual}\n{linea}" if actual else linea
    partes.append(actual)
    return [x for x in partes if x.strip()] or [texto]


def enviar_texto(chat_id, texto, reply_markup=None):
    """Envía un texto, partido si hace falta; los botones van en el último trozo."""
    partes = trozos(texto)
    for parte in partes[:-1]:
        bot.send_message(chat_id, parte)
    bot.send_message(chat_id, partes[-1], reply_markup=reply_markup)


def paso_inicial(escenario_id):
    pasos = supabase.table('pasos_escenario').select('id').eq('escenario_id', escenario_id).order('orden').limit(1).execute().data
    return pasos[0]['id'] if pasos else None


def enviar_paso(chat_id, paso_id, sesion_id, lanzar=False):
    """Envía un paso del escenario. Con lanzar=True propaga el error (el worker lo usa para reintentar)."""
    try:
        paso = supabase.table('pasos_escenario').select('*').eq('id', paso_id).execute().data[0]
        opciones = supabase.table('opciones_decision').select('*').eq('paso_id', paso_id).execute().data

        if not opciones:
            # Paso terminal sin opciones: también cierra el caso y programa el siguiente.
            enviar_texto(chat_id, f"🏁 {paso['texto_narrativo']}")
            cerrar_caso(chat_id, sesion_id)
            return

        markup = InlineKeyboardMarkup()
        for opc in opciones:
            markup.add(InlineKeyboardButton(opc['texto_opcion'], callback_data=opc['id']))

        enviar_texto(chat_id, f"📖 {paso['texto_narrativo']}", reply_markup=markup)
        supabase.table('sesiones_juego').update({
            'paso_actual_id': paso_id,
            'ultima_actividad_at': ahora_utc().isoformat(),
        }).eq('id', sesion_id).execute()
    except Exception as e:
        print(f"❌ Error enviando paso: {e}")
        if lanzar:
            raise


def fila_del_caso(participante_id, numero_caso):
    filas = supabase.table('mensajes_programados').select('id, estado, tipo, enviar_despues') \
        .eq('participante_id', participante_id).eq('numero_caso', numero_caso).execute().data
    filas = [f for f in filas if f.get('tipo') != 'recordatorio']
    return filas[0] if filas else None


def programar_caso(participante_id, escenario_id, numero_caso, cuando=None, reenviar=False):
    """Inserta/reactiva en el outbox el caso N (por defecto, mañana a las 8 AM de Bogotá)."""
    cuando = cuando or manana_8am()
    fila = fila_del_caso(participante_id, numero_caso)
    existente = [fila] if fila else []

    if existente:
        if existente[0]['estado'] == 'enviado' and not reenviar:
            return  # nunca re-entregar un caso que ya se envió
        supabase.table('mensajes_programados').update({
            'estado': 'pendiente',
            'enviar_despues': cuando.isoformat(),
            'intentos': 0,
            'ultimo_error': None,
        }).eq('id', existente[0]['id']).execute()
    else:
        supabase.table('mensajes_programados').insert({
            'participante_id': participante_id,
            'escenario_id': escenario_id,
            'numero_caso': numero_caso,
            'tipo': 'caso',
            'clave_idempotencia': f"caso:{participante_id}:{numero_caso}",
            'estado': 'pendiente',
            'enviar_despues': cuando.isoformat(),
        }).execute()
    print(f"⏰ Caso {numero_caso} programado para {cuando.isoformat()} (Hora Bogotá)")


def asegurar_siguiente_caso(participante_id):
    """Devuelve cuándo llegará el siguiente caso, reprogramándolo si se perdió. None si no aplica."""
    sesiones = supabase.table('sesiones_juego').select('escenario_id, estado, ultima_actividad_at') \
        .eq('participante_id', participante_id).execute().data
    if any(x['estado'] == 'en_curso' for x in sesiones):
        return None
    escenarios = {e['id']: int(e['orden']) for e in supabase.table('escenarios').select('id, orden').execute().data}
    hechas = [x for x in sesiones if x['estado'] == 'completada' and x['escenario_id'] in escenarios]
    if not hechas:
        return None
    ultimo = max(hechas, key=lambda x: escenarios[x['escenario_id']])
    numero = escenarios[ultimo['escenario_id']] + 1
    if numero > TOTAL_CASOS:
        return None
    sig = [eid for eid, o in escenarios.items() if o == numero]
    if not sig:
        return None

    fila = fila_del_caso(participante_id, numero)
    # 'bloqueado' con el caso anterior ya terminado se trata abajo, igual que la reconciliación.
    if fila and fila['estado'] in ('pendiente', 'enviando'):
        return datetime.fromisoformat(fila['enviar_despues']) if fila.get('enviar_despues') else ahora_utc()

    # Falta, falló, se canceló o figura "enviado" sin que exista su sesión: se perdió.
    # Regla de un caso por día: si el anterior se terminó otro día (Bogotá), sale ya; si fue hoy, mañana.
    terminado = ultimo.get('ultima_actividad_at')
    hoy = datetime.now(TZ_BOGOTA).date()
    otro_dia = terminado and datetime.fromisoformat(terminado).astimezone(TZ_BOGOTA).date() < hoy
    cuando = ahora_utc() if otro_dia else manana_8am()
    print(f"🩹 Reprogramando caso {numero} de {participante_id} (estado previo: {fila['estado'] if fila else 'sin fila'})")
    programar_caso(participante_id, sig[0], numero, cuando=cuando, reenviar=True)
    return cuando


def cerrar_caso(chat_id, sesion_id):
    """Marca la sesión como completada, celebra el avance y programa el siguiente caso o el post-test."""
    try:
        sesion = supabase.table('sesiones_juego').select('participante_id, escenario_id').eq('id', sesion_id).execute().data[0]
        supabase.table('sesiones_juego').update({
            'estado': 'completada',
            'ultima_actividad_at': ahora_utc().isoformat(),
        }).eq('id', sesion_id).execute()

        escenario = supabase.table('escenarios').select('orden').eq('id', sesion['escenario_id']).execute().data[0]
        numero_caso_actual = int(escenario['orden'])

        if numero_caso_actual < TOTAL_CASOS:
            siguiente_numero = numero_caso_actual + 1
            sig_escenario = supabase.table('escenarios').select('id, nombre').eq('orden', siguiente_numero).execute().data[0]
            programar_caso(sesion['participante_id'], sig_escenario['id'], siguiente_numero)
            bot.send_message(
                chat_id,
                f"✅ ¡Caso {numero_caso_actual} superado!\n\n"
                f"Progreso: {barra_progreso(numero_caso_actual)} {numero_caso_actual}/{TOTAL_CASOS}\n\n"
                f"⏰ Mañana a las 8:00 AM te llega el Caso {siguiente_numero}: «{sig_escenario['nombre']}». ¡Prepárate!"
            )
        else:
            print(f"🏁 Caso {TOTAL_CASOS} completado. Enviando link del Post-test a {chat_id}")
            bot.send_message(
                chat_id,
                f"🏆 ¡Completaste los {TOTAL_CASOS} casos de CiberHero!\n"
                f"Progreso: {barra_progreso(TOTAL_CASOS)} {TOTAL_CASOS}/{TOTAL_CASOS}\n\n"
                f"Para terminar el circuito te invitamos a visitar:\n"
                f"👉 {LINK_POST_TEST}\n\n"
                f"Loguearte y realizar el post-test. ¡Muchas gracias!"
            )
    except Exception as e:
        print(f"❌ Error cerrando caso / programando siguiente: {e}")


@bot.message_handler(commands=['start'])
def send_welcome(message):
    chat_id = message.chat.id
    args = message.text.split()
    print(f"\n📥 Recibido /start de {chat_id}. Texto: {message.text}")

    if len(args) > 1:
        codigo = args[1]
        res = supabase.table('participantes').select('id').eq('codigo_participante', codigo).execute()

        if res.data:
            participante_id = res.data[0]['id']
            supabase.table('mapeo_contacto').upsert({
                'participante_id': participante_id,
                'telegram_chat_id': str(chat_id)
            }).execute()

            sesion_activa = supabase.table('sesiones_juego').select('*').eq('participante_id', participante_id).eq('estado', 'en_curso').execute().data

            if sesion_activa:
                sesion = sesion_activa[0]
                if sesion['paso_actual_id']:
                    bot.reply_to(message, "Retomando tu desafío en curso...")
                    enviar_paso(chat_id, sesion['paso_actual_id'], sesion['id'])
                else:
                    paso_1 = paso_inicial(sesion['escenario_id'])
                    if paso_1:
                        bot.reply_to(message, "Aquí tienes tu desafío en curso:")
                        enviar_paso(chat_id, paso_1, sesion['id'])
                    else:
                        print(f"❌ El escenario {sesion['escenario_id']} no tiene pasos")
                        bot.reply_to(message, "Tu caso no está disponible en este momento. El equipo ya fue avisado.")
            else:
                completada = supabase.table('sesiones_juego').select('id').eq('participante_id', participante_id).eq('estado', 'completada').execute().data
                if completada:
                    cuando = asegurar_siguiente_caso(participante_id)
                    if cuando and cuando <= ahora_utc() + timedelta(minutes=5):
                        bot.reply_to(message, "Tu siguiente caso te llegará en unos minutos. ¡Prepárate!")
                    elif cuando:
                        hora = cuando.astimezone(TZ_BOGOTA).strftime('%d/%m a las %I:%M %p')
                        bot.reply_to(message, f"Tu siguiente caso llegará el {hora}. ¡Prepárate!")
                    else:
                        bot.reply_to(message, "Ya completaste los casos disponibles. ¡Gracias por participar!")
                else:
                    escenario = supabase.table('escenarios').select('id').eq('orden', 1).execute().data[0]
                    nueva_sesion = supabase.table('sesiones_juego').insert({
                        'participante_id': participante_id,
                        'escenario_id': escenario['id'],
                        'estado': 'en_curso'
                    }).execute()
                    paso_1 = supabase.table('pasos_escenario').select('id').eq('escenario_id', escenario['id']).order('orden').limit(1).execute().data[0]
                    bot.reply_to(message, f"¡Hola CiberHéroe {codigo}! Bienvenido a tu entrenamiento.\n\nAquí tienes tu primer desafío:")
                    enviar_paso(chat_id, paso_1['id'], nueva_sesion.data[0]['id'])
        else:
            bot.reply_to(message, "❌ Código no encontrado. Verifica que esté bien escrito.")
    else:
        bot.reply_to(message, "¡Hola! Para comenzar, necesito tu código. Envía: `/start CH-XXXX`", parse_mode='Markdown')


# Debe registrarse ANTES del handler genérico: telebot usa el primer handler que coincide.
@bot.callback_query_handler(func=lambda call: call.data == CALLBACK_REANUDAR)
def handle_reanudar(call):
    """Botón 'Continuar' del recordatorio: re-envía el paso exacto donde quedó (no es un caso nuevo)."""
    try:
        bot.answer_callback_query(call.id)
        chat_id = str(call.message.chat.id)
        contacto = supabase.table('mapeo_contacto').select('participante_id').eq('telegram_chat_id', chat_id).execute().data
        if not contacto:
            return
        sesion = supabase.table('sesiones_juego').select('id, paso_actual_id, escenario_id') \
            .eq('participante_id', contacto[0]['participante_id']).eq('estado', 'en_curso').execute().data

        bot.edit_message_reply_markup(chat_id, call.message.message_id, reply_markup=None)
        paso = (sesion[0]['paso_actual_id'] or paso_inicial(sesion[0]['escenario_id'])) if sesion else None
        if not paso:
            asegurar_siguiente_caso(contacto[0]['participante_id'])
            bot.send_message(chat_id, "No tienes un caso pendiente ahora mismo. El siguiente te llegará automáticamente. 🙌")
            return
        enviar_paso(chat_id, paso, sesion[0]['id'])
    except Exception as e:
        print(f"❌ Error reanudando: {e}")


@bot.callback_query_handler(func=lambda call: call.data != CALLBACK_REANUDAR)
def handle_decision(call):
    try:
        opcion_id = call.data
        chat_id = str(call.message.chat.id)

        opcion = supabase.table('opciones_decision').select('*').eq('id', opcion_id).execute().data[0]
        contacto = supabase.table('mapeo_contacto').select('participante_id').eq('telegram_chat_id', chat_id).execute().data
        if not contacto:
            bot.answer_callback_query(call.id)
            return
        participante_id = contacto[0]['participante_id']

        paso_actual = supabase.table('pasos_escenario').select('escenario_id').eq('id', opcion['paso_id']).execute().data[0]
        sesion = supabase.table('sesiones_juego').select('id, paso_actual_id').eq('participante_id', participante_id).eq('escenario_id', paso_actual['escenario_id']).eq('estado', 'en_curso').execute().data

        if not sesion:
            bot.answer_callback_query(call.id, "Esta decisión ya no está activa. Envía /start para continuar.", show_alert=True)
            return
        sesion_id = sesion[0]['id']

        # Botón viejo (p. ej. tras "Continuar" hay dos copias del paso): no registrar decisiones dobles.
        if sesion[0]['paso_actual_id'] and opcion['paso_id'] != sesion[0]['paso_actual_id']:
            bot.answer_callback_query(call.id, "Esta decisión ya no está activa")
            bot.edit_message_reply_markup(chat_id, call.message.message_id, reply_markup=None)
            return

        bot.answer_callback_query(call.id, "Decisión registrada")
        supabase.table('decisiones_jugador').insert({
            'sesion_id': sesion_id, 'paso_id': opcion['paso_id'], 'opcion_id': opcion_id
        }).execute()

        bot.edit_message_reply_markup(chat_id, call.message.message_id, reply_markup=None)

        if opcion['siguiente_paso_id']:
            enviar_paso(chat_id, opcion['siguiente_paso_id'], sesion_id)
        else:
            bot.send_message(chat_id, f"🏁 Fin del caso.\n\n{opcion['retroalimentacion']}")
            cerrar_caso(chat_id, sesion_id)
    except Exception as e:
        print(f"❌ Error en decisión: {e}")


# ==========================================
# WORKER (Outbox): reconciliación, recordatorios y envío con reintentos
# ==========================================
def _clasificar_error(e):
    """('fallido', None) si no tiene sentido reintentar; ('reintentar', segundos|None) si sí."""
    if isinstance(e, ApiTelegramException):
        if e.error_code == 429:
            retry_after = ((e.result_json or {}).get('parameters') or {}).get('retry_after', 30)
            return 'reintentar', int(retry_after)
        if e.error_code in (400, 403):
            # 403: el usuario bloqueó el bot · 400: chat no encontrado / mensaje inválido
            return 'fallido', None
    # 5xx de Telegram, timeouts, errores de red o de Supabase
    return 'reintentar', None


def _registrar_fallo(msg, e):
    """Actualiza el mensaje tras un error. Devuelve segundos de pausa global (solo para 429)."""
    accion, retry_after = _clasificar_error(e)
    intentos = (msg.get('intentos') or 0) + 1
    error_txt = str(e)[:500]

    if accion == 'fallido' or intentos >= MAX_INTENTOS:
        supabase.table('mensajes_programados').update({
            'estado': 'fallido', 'intentos': intentos, 'ultimo_error': error_txt, 'reclamado_at': None,
        }).eq('id', msg['id']).execute()
        print(f"💀 Mensaje {msg['id']} marcado como fallido ({intentos} intentos): {error_txt}")
        return 0

    espera = retry_after if retry_after is not None else min(60 * 2 ** intentos, 3600)  # 2, 4, 8, 16 min…
    supabase.table('mensajes_programados').update({
        'estado': 'pendiente',
        'intentos': intentos,
        'ultimo_error': error_txt,
        'reclamado_at': None,
        'enviar_despues': (ahora_utc() + timedelta(seconds=espera)).isoformat(),
    }).eq('id', msg['id']).execute()
    print(f"🔁 Mensaje {msg['id']} reintentará en {espera}s (intento {intentos}/{MAX_INTENTOS})")
    return retry_after or 0


def _reclamar(msg_id):
    """Compare-and-set: solo un worker puede pasar un mensaje de 'pendiente' a 'enviando'."""
    res = supabase.table('mensajes_programados').update({
        'estado': 'enviando', 'reclamado_at': ahora_utc().isoformat(),
    }).eq('id', msg_id).eq('estado', 'pendiente').execute()
    return bool(res.data)


def _caso_anterior_completado(participante_id, numero_caso, escenarios):
    numero_caso = int(numero_caso)
    if numero_caso <= 1:
        return True
    escenario_anterior = escenarios.get(numero_caso - 1)
    if not escenario_anterior:
        return False
    return bool(supabase.table('sesiones_juego').select('id').eq('participante_id', participante_id)
                .eq('escenario_id', escenario_anterior).eq('estado', 'completada').execute().data)


def _entregar_caso(chat_id, msg):
    paso_1 = paso_inicial(msg['escenario_id'])
    if not paso_1:
        raise RuntimeError(f"El escenario {msg['escenario_id']} (caso {msg['numero_caso']}) no tiene pasos")
    sesion_existente = supabase.table('sesiones_juego').select('id').eq('participante_id', msg['participante_id']) \
        .eq('escenario_id', msg['escenario_id']).eq('estado', 'en_curso').execute().data

    if sesion_existente:
        sesion_id = sesion_existente[0]['id']
    else:
        sesion_id = supabase.table('sesiones_juego').insert({
            'participante_id': msg['participante_id'],
            'escenario_id': msg['escenario_id'],
            'estado': 'en_curso',
        }).execute().data[0]['id']

    print(f"🚀 Worker: Enviando Caso {msg['numero_caso']} a {chat_id}")
    enviar_paso(chat_id, paso_1, sesion_id, lanzar=True)


def _entregar_recordatorio(chat_id):
    markup = InlineKeyboardMarkup()
    markup.add(InlineKeyboardButton("▶️ Continuar mi caso", callback_data=CALLBACK_REANUDAR))
    bot.send_message(chat_id, TEXTO_RECORDATORIO, reply_markup=markup)
    print(f"🔔 Worker: Recordatorio enviado a {chat_id}")


def procesar_mensaje(msg, escenarios):
    """Procesa un mensaje del outbox. Devuelve segundos de pausa global (>0 solo tras un 429)."""
    tipo = msg.get('tipo') or 'caso'

    contacto = supabase.table('mapeo_contacto').select('telegram_chat_id').eq('participante_id', msg['participante_id']).execute().data
    chat_id = contacto[0]['telegram_chat_id'] if contacto else None
    if not chat_id:
        # Sigue pendiente (llegará cuando haga /start), pero se aparta 1 hora para no tapar la cola.
        supabase.table('mensajes_programados').update({
            'enviar_despues': (ahora_utc() + timedelta(hours=1)).isoformat(),
        }).eq('id', msg['id']).eq('estado', 'pendiente').execute()
        print(f"⚠️ Worker: Participante {msg['participante_id']} no tiene chat_id de Telegram.")
        return 0
    if not str(chat_id).lstrip('-').isdigit():
        supabase.table('mensajes_programados').update({'estado': 'fallido', 'ultimo_error': f'chat_id inválido: {chat_id}'}).eq('id', msg['id']).execute()
        return 0

    # Precondiciones (antes de reclamar, para no consumir intentos)
    if tipo == 'caso':
        numero = int(msg['numero_caso'])
        if not _caso_anterior_completado(msg['participante_id'], numero, escenarios):
            # La reconciliación lo vuelve a 'pendiente' cuando termine el caso anterior.
            supabase.table('mensajes_programados').update({'estado': 'bloqueado'}) \
                .eq('id', msg['id']).eq('estado', 'pendiente').execute()
            print(f"🛑 Bloqueado: Caso {numero} esperando el Caso {numero - 1} (Participante: {msg['participante_id']}).")
            return 0
        # Nunca re-entregar un caso ya jugado: el caso 1 empieza con /start y uno completado no se repite.
        previas = supabase.table('sesiones_juego').select('id, estado, paso_actual_id')             .eq('participante_id', msg['participante_id']).eq('escenario_id', msg['escenario_id']).execute().data
        if any(x['estado'] == 'completada' for x in previas) or (numero == 1 and previas):
            supabase.table('mensajes_programados').update({'estado': 'cancelado', 'ultimo_error': 'caso ya iniciado o completado'})                 .eq('id', msg['id']).eq('estado', 'pendiente').execute()
            print(f"⏭️ Worker: Caso {numero} ya iniciado/completado por {msg['participante_id']}; se cancela el envío.")
            return 0
        if any(x['estado'] == 'en_curso' and x['paso_actual_id'] for x in previas):
            supabase.table('mensajes_programados').update({'estado': 'enviado', 'enviado_at': ahora_utc().isoformat()})                 .eq('id', msg['id']).eq('estado', 'pendiente').execute()
            print(f"⏭️ Worker: Caso {numero} ya está en curso para {msg['participante_id']}; no se reinicia.")
            return 0
    elif tipo == 'recordatorio':
        sigue_atorado = supabase.table('sesiones_juego').select('id').eq('participante_id', msg['participante_id']) \
            .eq('escenario_id', msg['escenario_id']).eq('estado', 'en_curso').execute().data
        if not sigue_atorado:  # terminó el caso entre que se generó y se envía
            supabase.table('mensajes_programados').update({'estado': 'cancelado'}).eq('id', msg['id']).eq('estado', 'pendiente').execute()
            return 0
    else:
        print(f"⚠️ Worker: tipo desconocido '{tipo}' en mensaje {msg['id']}")
        return 0

    if not _reclamar(msg['id']):
        print(f"⚠️ Worker: no se pudo reclamar el mensaje {msg['id']} (otra instancia o la actualización no devolvió filas).")
        return 0

    try:
        if tipo == 'caso':
            _entregar_caso(chat_id, msg)
        else:
            _entregar_recordatorio(chat_id)
    except Exception as e:
        return _registrar_fallo(msg, e)

    supabase.table('mensajes_programados').update({
        'estado': 'enviado', 'enviado_at': ahora_utc().isoformat(), 'reclamado_at': None, 'ultimo_error': None,
    }).eq('id', msg['id']).execute()
    time.sleep(PAUSA_ENTRE_ENVIOS)
    return 0


def generar_recordatorios():
    """Encola (máx. 1 por día) un recordatorio para quien lleva X horas sin avanzar su caso en curso."""
    ahora_bogota = datetime.now(TZ_BOGOTA)
    if not (RECORDATORIO_HORA_INICIO <= ahora_bogota.hour < RECORDATORIO_HORA_FIN):
        return

    candidatos = supabase.rpc('candidatos_recordatorio', {
        'p_horas_inactividad': RECORDATORIO_HORAS_INACTIVIDAD,
        'p_max_por_caso': RECORDATORIO_MAX_POR_CASO,
    }).execute().data or []

    fecha = ahora_bogota.date().isoformat()
    for c in candidatos:
        # El UNIQUE de clave_idempotencia garantiza 1/día aunque haya dos workers vivos.
        supabase.table('mensajes_programados').upsert({
            'participante_id': c['participante_id'],
            'escenario_id': c['escenario_id'],
            'numero_caso': c['numero_caso'],
            'tipo': 'recordatorio',
            'clave_idempotencia': f"recordatorio:{c['participante_id']}:{fecha}",
            'estado': 'pendiente',
            'enviar_despues': ahora_utc().isoformat(),
        }, on_conflict='clave_idempotencia', ignore_duplicates=True).execute()

    if candidatos:
        print(f"🔔 Recordatorios encolados: {len(candidatos)}")


def worker_outbox():
    while True:
        try:
            escenarios = {int(e['orden']): e['id'] for e in supabase.table('escenarios').select('id, orden').execute().data}

            # ── FASE 0: recuperar mensajes huérfanos (el proceso murió a mitad de envío) ──
            limite_lease = (ahora_utc() - timedelta(minutes=LEASE_MINUTOS)).isoformat()
            supabase.table('mensajes_programados').update({'estado': 'pendiente', 'reclamado_at': None}) \
                .eq('estado', 'enviando').lt('reclamado_at', limite_lease).execute()

            # ── FASE 1: RECONCILIACIÓN de casos bloqueados ──
            bloqueados = supabase.table('mensajes_programados').select('*').eq('estado', 'bloqueado').eq('tipo', 'caso').execute().data
            for msg in bloqueados:
                if int(msg['numero_caso']) > 1 and _caso_anterior_completado(msg['participante_id'], msg['numero_caso'], escenarios):
                    manana = manana_8am()
                    print(f"🔄 Reconciliación: Desbloqueando Caso {msg['numero_caso']} para participante {msg['participante_id']} (Programado para {manana.isoformat()})")
                    supabase.table('mensajes_programados').update({
                        'estado': 'pendiente',
                        'enviar_despues': manana.isoformat(),
                    }).eq('id', msg['id']).execute()

            # ── FASE 2: GENERAR RECORDATORIOS ──
            try:
                generar_recordatorios()
            except Exception as e:
                print(f"❌ Error generando recordatorios: {e}")

            # ── FASE 3: ENVÍO (casos y recordatorios) ──
            pendientes = supabase.table('mensajes_programados').select('*').eq('estado', 'pendiente') \
                .lte('enviar_despues', ahora_utc().isoformat()).order('enviar_despues').limit(LOTE_MAXIMO).execute().data

            if pendientes:
                print(f"🔍 Worker: Encontré {len(pendientes)} mensaje(s) pendiente(s) para enviar.")

            for msg in pendientes:
                try:
                    pausa = procesar_mensaje(msg, escenarios)
                except Exception as e:
                    print(f"❌ Error procesando mensaje {msg.get('id')} (caso {msg.get('numero_caso')}): {e}\n{traceback.format_exc()}")
                    continue
                if pausa:
                    print(f"⏳ Telegram pidió esperar {pausa}s (429). Pausando el lote.")
                    time.sleep(pausa)
                    break

        except Exception as e:
            print(f"❌ Error crítico en worker: {e}\n{traceback.format_exc()}")

        time.sleep(60)


print("Iniciando bot y worker (outbox v3: sin filas atascadas, autorreparación con /start)...")
threading.Thread(target=worker_outbox, daemon=True).start()
bot.infinity_polling()
