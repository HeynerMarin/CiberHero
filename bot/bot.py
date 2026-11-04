import os
import time
import threading
from datetime import datetime, timezone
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

# ==========================================
# 1. ENVIAR UN PASO (CON BOTONES SIMPLIFICADOS)
# ==========================================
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
            # SOLO enviamos el ID de la opción (36 chars) para evitar el error de 64 caracteres
            callback_data = opc['id'] 
            markup.add(InlineKeyboardButton(opc['texto_opcion'], callback_data=callback_data))
        
        bot.send_message(chat_id, f"📖 {paso['texto_narrativo']}", reply_markup=markup)
        supabase.table('sesiones_juego').update({'paso_actual_id': paso_id}).eq('id', sesion_id).execute()
        
    except Exception as e:
        print(f"Error enviando paso: {e}")

# ==========================================
# 2. COMANDO /start (Vinculación)
# ==========================================
@bot.message_handler(commands=['start'])
def send_welcome(message):
    chat_id = message.chat.id
    args = message.text.split()
    
    if len(args) > 1:
        codigo = args[1]
        res = supabase.table('participantes').select('id').eq('codigo_participante', codigo).execute()
        
        if res.data:
            participante_id = res.data[0]['id']
            supabase.table('mapeo_contacto').upsert({
                'participante_id': participante_id,
                'telegram_chat_id': str(chat_id)
            }).execute()
            
            # Buscar o crear sesión para el Caso 1
            escenario = supabase.table('escenarios').select('id').eq('orden', 1).execute().data[0]
            sesion = supabase.table('sesiones_juego').select('id').eq('participante_id', participante_id).eq('escenario_id', escenario['id']).execute()
            
            if not sesion.data:
                nueva_sesion = supabase.table('sesiones_juego').insert({
                    'participante_id': participante_id,
                    'escenario_id': escenario['id'],
                    'estado': 'en_curso'
                }).execute()
                sesion_id = nueva_sesion.data[0]['id']
            else:
                sesion_id = sesion.data[0]['id']
            
            paso_1 = supabase.table('pasos_escenario').select('id').eq('escenario_id', escenario['id']).order('orden').limit(1).execute().data[0]
            
            bot.reply_to(message, f"¡Hola CiberHéroe {codigo}! Bienvenido a tu entrenamiento.\n\nAquí tienes tu primer desafío:")
            enviar_paso(chat_id, paso_1['id'], sesion_id)
        else:
            bot.reply_to(message, "❌ Código no encontrado. Regístrate primero en la web.")
    else:
        bot.reply_to(message, "¡Hola! Bienvenido. Para empezar, ve a la web, regístrate y usa el enlace de vinculación.")

# ==========================================
# 3. MANEJADOR DE DECISIONES (Busca la sesión en la BD)
# ==========================================
@bot.callback_query_handler(func=lambda call: True)
def handle_decision(call):
    try:
        opcion_id = call.data
        chat_id = str(call.message.chat.id)
        
        bot.answer_callback_query(call.id, "Decisión registrada")
        
        # 1. Obtener datos de la opción elegida
        opcion = supabase.table('opciones_decision').select('*').eq('id', opcion_id).execute().data[0]
        
        # 2. Buscar al participante por su chat_id de Telegram
        contacto = supabase.table('mapeo_contacto').select('participante_id').eq('telegram_chat_id', chat_id).execute().data
        if not contacto:
            bot.send_message(chat_id, "Error: No estás registrado.")
            return
        participante_id = contacto[0]['participante_id']
        
        # 3. Buscar la sesión activa de este participante para este escenario
        paso_actual = supabase.table('pasos_escenario').select('escenario_id').eq('id', opcion['paso_id']).execute().data[0]
        sesion = supabase.table('sesiones_juego').select('id').eq('participante_id', participante_id).eq('escenario_id', paso_actual['escenario_id']).eq('estado', 'en_curso').execute().data
        
        if not sesion:
            bot.send_message(chat_id, "No se encontró una sesión activa para este caso.")
            return
        sesion_id = sesion[0]['id']
        
        # 4. Registrar la decisión
        supabase.table('decisiones_jugador').insert({
            'sesion_id': sesion_id,
            'paso_id': opcion['paso_id'],
            'opcion_id': opcion_id
        }).execute()
        
        # Eliminar botones del mensaje anterior
        bot.edit_message_reply_markup(chat_id, call.message.message_id, reply_markup=None)
        
        # 5. Avanzar al siguiente paso
        if opcion['siguiente_paso_id']:
            enviar_paso(chat_id, opcion['siguiente_paso_id'], sesion_id)
        else:
            bot.send_message(chat_id, f"🏁 Fin del caso.\n\n{opcion['retroalimentacion']}")
            supabase.table('sesiones_juego').update({'estado': 'completada'}).eq('id', sesion_id).execute()
            
    except Exception as e:
        print(f"Error en decisión: {e}")

# ==========================================
# 4. WORKER (Outbox) - Revisa cada minuto
# ==========================================
def worker_outbox():
    while True:
        try:
            ahora = datetime.now(timezone.utc).isoformat()
            pendientes = supabase.table('mensajes_programados').select('*').eq('estado', 'pendiente').lte('enviar_despues', ahora).execute().data
            
            for msg in pendientes:
                contacto = supabase.table('mapeo_contacto').select('telegram_chat_id').eq('participante_id', msg['participante_id']).execute().data
                
                if contacto and contacto[0]['telegram_chat_id']:
                    chat_id = contacto[0]['telegram_chat_id']
                    escenario = supabase.table('escenarios').select('id').eq('id', msg['escenario_id']).execute().data[0]
                    paso_1 = supabase.table('pasos_escenario').select('id').eq('escenario_id', escenario['id']).order('orden').limit(1).execute().data[0]
                    
                    nueva_sesion = supabase.table('sesiones_juego').insert({
                        'participante_id': msg['participante_id'],
                        'escenario_id': escenario['id'],
                        'estado': 'en_curso'
                    }).execute()
                    
                    enviar_paso(chat_id, paso_1['id'], nueva_sesion.data[0]['id'])
                    supabase.table('mensajes_programados').update({'estado': 'enviado'}).eq('id', msg['id']).execute()
        except Exception as e:
            print(f"Error en worker: {e}")
        time.sleep(60)

print("Iniciando bot y worker...")
threading.Thread(target=worker_outbox, daemon=True).start()
bot.infinity_polling()