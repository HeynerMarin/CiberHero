import os
import time
import threading
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
import telebot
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

def enviar_paso(chat_id, paso_id, sesion_id):
    try:
        paso = supabase.table('pasos_escenario').select('*').eq('id', paso_id).execute().data[0]
        opciones = supabase.table('opciones_decision').select('*').eq('paso_id', paso_id).execute().data
        
        if not opciones:
            bot.send_message(chat_id, f"🏁 {paso['texto_narrativo']}\n\nHas completado este caso.")
            supabase.table('sesiones_juego').update({'estado': 'completada'}).eq('id', sesion_id).execute()
            return

        markup = InlineKeyboardMarkup()
        for opc in opciones:
            markup.add(InlineKeyboardButton(opc['texto_opcion'], callback_data=opc['id']))
        
        bot.send_message(chat_id, f"📖 {paso['texto_narrativo']}", reply_markup=markup)
        supabase.table('sesiones_juego').update({'paso_actual_id': paso_id}).eq('id', sesion_id).execute()
    except Exception as e:
        print(f"❌ Error enviando paso: {e}")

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
                    bot.reply_to(message, "Hubo un problema con tu sesión. Iniciando de nuevo...")
                    escenario = supabase.table('escenarios').select('id').eq('orden', 1).execute().data[0]
                    paso_1 = supabase.table('pasos_escenario').select('id').eq('escenario_id', escenario['id']).order('orden').limit(1).execute().data[0]
                    enviar_paso(chat_id, paso_1['id'], sesion['id'])
            else:
                completada = supabase.table('sesiones_juego').select('id').eq('participante_id', participante_id).eq('estado', 'completada').execute().data
                if completada:
                    bot.reply_to(message, "Ya completaste el desafío de hoy. El siguiente te llegará automáticamente. ¡Prepárate!")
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

@bot.callback_query_handler(func=lambda call: True)
def handle_decision(call):
    try:
        opcion_id = call.data
        chat_id = str(call.message.chat.id)
        bot.answer_callback_query(call.id, "Decisión registrada")
        
        opcion = supabase.table('opciones_decision').select('*').eq('id', opcion_id).execute().data[0]
        contacto = supabase.table('mapeo_contacto').select('participante_id').eq('telegram_chat_id', chat_id).execute().data
        if not contacto: return
        participante_id = contacto[0]['participante_id']
        
        paso_actual = supabase.table('pasos_escenario').select('escenario_id').eq('id', opcion['paso_id']).execute().data[0]
        sesion = supabase.table('sesiones_juego').select('id').eq('participante_id', participante_id).eq('escenario_id', paso_actual['escenario_id']).eq('estado', 'en_curso').execute().data
        
        if not sesion: return
        sesion_id = sesion[0]['id']
        
        supabase.table('decisiones_jugador').insert({
            'sesion_id': sesion_id, 'paso_id': opcion['paso_id'], 'opcion_id': opcion_id
        }).execute()
        
        bot.edit_message_reply_markup(chat_id, call.message.message_id, reply_markup=None)
        
        if opcion['siguiente_paso_id']:
            enviar_paso(chat_id, opcion['siguiente_paso_id'], sesion_id)
        else:
            bot.send_message(chat_id, f"🏁 Fin del caso.\n\n{opcion['retroalimentacion']}")
            supabase.table('sesiones_juego').update({'estado': 'completada'}).eq('id', sesion_id).execute()
            
            # Programar siguiente caso o enviar post-test
            try:
                escenario = supabase.table('escenarios').select('orden').eq('id', paso_actual['escenario_id']).execute().data[0]
                numero_caso_actual = int(escenario['orden'])
                
                if numero_caso_actual < 3:
                    siguiente_numero = numero_caso_actual + 1
                    sig_escenario = supabase.table('escenarios').select('id').eq('orden', siguiente_numero).execute().data[0]
                    
                    # Programar para mañana a las 8 AM (Hora Bogotá)
                    manana = datetime.now(TZ_BOGOTA) + timedelta(days=1)
                    manana = manana.replace(hour=8, minute=0, second=0, microsecond=0)
                    
                    existente = supabase.table('mensajes_programados').select('id').eq('participante_id', participante_id).eq('numero_caso', siguiente_numero).execute().data
                    
                    if existente:
                        supabase.table('mensajes_programados').update({
                            'estado': 'pendiente',
                            'enviar_despues': manana.isoformat()
                        }).eq('id', existente[0]['id']).execute()
                    else:
                        supabase.table('mensajes_programados').insert({
                            'participante_id': participante_id,
                            'escenario_id': sig_escenario['id'],
                            'numero_caso': siguiente_numero,
                            'tipo': 'caso',
                            'clave_idempotencia': f"caso:{participante_id}:{siguiente_numero}",
                            'estado': 'pendiente',
                            'enviar_despues': manana.isoformat()
                        }).execute()
                    
                    print(f"⏰ Caso {siguiente_numero} programado para {manana.isoformat()} (Hora Bogotá)")
                    bot.send_message(chat_id, "Mañana recibirás el siguiente desafío. ¡Prepárate!")
                
                else:
                    # Caso 3 completado - Enviar mensaje de finalización
                    print(f"🏁 Caso 3 completado. Enviando link del Post-test a {chat_id}")
                    link_post_test = "https://ciberhero.netlify.app/login" 
                    bot.send_message(
                        chat_id, 
                        f"🎉 Gracias por completar los casos en CiberHero.\n\n"
                        f"Para terminar el circuito te invitamos a visitar:\n"
                        f"👉 {link_post_test}\n\n"
                        f"Loguearte y realizar el post-test. ¡Muchas gracias!"
                    )
            except Exception as e:
                print(f"❌ Error programando siguiente caso o enviando post-test: {e}")
    except Exception as e:
        print(f"❌ Error en decisión: {e}")

# ==========================================
# WORKER (Outbox) CON RECONCILIACIÓN AUTOMÁTICA CORREGIDA
# ==========================================
def worker_outbox():
    while True:
        try:
            ahora = datetime.now(timezone.utc).isoformat()
            
            # ── FASE 1: RECONCILIACIÓN AUTOMÁTICA ──
            # Buscar mensajes 'bloqueado' cuyo caso anterior ya esté 'completada'
            bloqueados = supabase.table('mensajes_programados').select('*').eq('estado', 'bloqueado').execute().data
            
            for msg in bloqueados:
                if msg['numero_caso'] > 1:
                    caso_anterior = msg['numero_caso'] - 1
                    escenario_anterior = supabase.table('escenarios').select('id').eq('orden', caso_anterior).execute().data[0]
                    sesion_anterior = supabase.table('sesiones_juego').select('id').eq('participante_id', msg['participante_id']).eq('escenario_id', escenario_anterior['id']).eq('estado', 'completada').execute().data
                    
                    if sesion_anterior:
                        # El usuario ya terminó el caso anterior. Desbloquear y programar para MAÑANA a las 8 AM
                        manana = datetime.now(TZ_BOGOTA) + timedelta(days=1)
                        manana = manana.replace(hour=8, minute=0, second=0, microsecond=0)
                        
                        print(f"🔄 Reconciliación: Desbloqueando Caso {msg['numero_caso']} para participante {msg['participante_id']} (Programado para mañana a las 8 AM)")
                        supabase.table('mensajes_programados').update({
                            'estado': 'pendiente',
                            'enviar_despues': manana.isoformat()
                        }).eq('id', msg['id']).execute()
            
            # ── FASE 2: ENVÍO NORMAL ──
            # Solo enviar los pendientes cuya fecha ya pasó
            pendientes = supabase.table('mensajes_programados').select('*').eq('estado', 'pendiente').lte('enviar_despues', ahora).execute().data
            
            if pendientes:
                print(f"🔍 Worker: Encontré {len(pendientes)} mensaje(s) pendiente(s) para enviar.")
            
            for msg in pendientes:
                contacto = supabase.table('mapeo_contacto').select('telegram_chat_id').eq('participante_id', msg['participante_id']).execute().data
                
                if contacto and contacto[0]['telegram_chat_id']:
                    chat_id = contacto[0]['telegram_chat_id']
                    if len(chat_id) < 9: continue 
                    
                    # Candado de seguridad: no enviar si el caso anterior no está completado
                    if msg['numero_caso'] > 1:
                        caso_anterior = msg['numero_caso'] - 1
                        escenario_anterior = supabase.table('escenarios').select('id').eq('orden', caso_anterior).execute().data[0]
                        sesion_anterior = supabase.table('sesiones_juego').select('id').eq('participante_id', msg['participante_id']).eq('escenario_id', escenario_anterior['id']).eq('estado', 'completada').execute().data
                        
                        if not sesion_anterior:
                            print(f"🛑 Bloqueado: Caso {msg['numero_caso']} esperando que termine el Caso {caso_anterior} (Participante: {msg['participante_id']}).")
                            continue
                    
                    escenario = supabase.table('escenarios').select('id').eq('id', msg['escenario_id']).execute().data[0]
                    paso_1 = supabase.table('pasos_escenario').select('id').eq('escenario_id', escenario['id']).order('orden').limit(1).execute().data[0]
                    
                    sesion_existente = supabase.table('sesiones_juego').select('id').eq('participante_id', msg['participante_id']).eq('escenario_id', escenario['id']).eq('estado', 'en_curso').execute().data
                    
                    if not sesion_existente:
                        try:
                            nueva_sesion = supabase.table('sesiones_juego').insert({
                                'participante_id': msg['participante_id'],
                                'escenario_id': escenario['id'],
                                'estado': 'en_curso'
                            }).execute()
                            sesion_id = nueva_sesion.data[0]['id']
                        except Exception as e:
                            print(f"❌ Error creando sesión para caso {msg['numero_caso']}: {e}")
                            continue
                    else:
                        sesion_id = sesion_existente[0]['id']
                    
                    print(f"🚀 Worker: Enviando Caso {msg['numero_caso']} a {chat_id}")
                    enviar_paso(chat_id, paso_1['id'], sesion_id)
                    supabase.table('mensajes_programados').update({'estado': 'enviado'}).eq('id', msg['id']).execute()
                else:
                    print(f"⚠️ Worker: Participante {msg['participante_id']} no tiene chat_id de Telegram.")
                    
        except Exception as e:
            print(f"❌ Error crítico en worker: {e}")
        
        time.sleep(60)

print("Iniciando bot y worker con Reconciliación Automática Corregida...")
threading.Thread(target=worker_outbox, daemon=True).start()
bot.infinity_polling()