export const TELEGRAM_BOT_NAME = 'CiberHeroeESEIT_bot'

/** Enlace que abre el bot y envía "/start <código>" al pulsar "Iniciar". */
export const enlaceTelegram = (codigo: string) => `https://t.me/${TELEGRAM_BOT_NAME}?start=${encodeURIComponent(codigo)}`
