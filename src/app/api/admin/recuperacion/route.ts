import { clienteServicio, esAdmin, leerTodo } from '@/lib/admin-servidor'

const HORAS_ENTRE_ENVIOS = 24

type Servicio = ReturnType<typeof clienteServicio>

async function listarUsuarios(servicio: Servicio) {
  const usuarios = []
  for (let page = 1; ; page++) {
    const { data, error } = await servicio.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    usuarios.push(...data.users)
    if (data.users.length < 1000) return usuarios
  }
}

/** Estudiantes que necesitan entrar a la web: les falta el post-test o nunca vincularon Telegram. */
export async function GET() {
  if (!(await esAdmin())) return Response.json({ error: 'No autorizado' }, { status: 403 })

  try {
    const s = clienteServicio()
    const { data: ultimo, error: errUlt } = await s
      .from('escenarios').select('id').order('orden', { ascending: false }).limit(1).single()
    if (errUlt) throw errUlt
    const { data: post, error: errPost } = await s.from('instrumentos').select('id').eq('tipo', 'post')
    if (errPost) throw errPost
    const postIds = post.map((i) => i.id)

    const [usuarios, participantes, contactos, finales, posts] = await Promise.all([
      listarUsuarios(s),
      leerTodo<{ id: string; user_id: string | null }>((a, b) =>
        s.from('participantes').select('id, user_id').order('id').range(a, b)),
      leerTodo<{ participante_id: string }>((a, b) =>
        s.from('mapeo_contacto').select('participante_id')
          .not('telegram_chat_id', 'is', null).order('participante_id').range(a, b)),
      leerTodo<{ participante_id: string }>((a, b) =>
        s.from('sesiones_juego').select('participante_id')
          .eq('escenario_id', ultimo.id).eq('estado', 'completada').order('id').range(a, b)),
      leerTodo<{ participante_id: string }>((a, b) =>
        s.from('intentos_test').select('participante_id')
          .in('instrumento_id', postIds).not('completado_at', 'is', null).order('id').range(a, b)),
    ])

    const porUsuario = new Map(usuarios.map((u) => [u.id, u]))
    const conTelegram = new Set(contactos.map((c) => c.participante_id))
    const terminaron = new Set(finales.map((f) => f.participante_id))
    const hicieronPost = new Set(posts.map((p) => p.participante_id))

    const estudiantes = participantes.flatMap((p) => {
      const u = p.user_id ? porUsuario.get(p.user_id) : undefined
      if (!u?.email || hicieronPost.has(p.id)) return []
      const grupo = terminaron.has(p.id) ? 'post-test' : conTelegram.has(p.id) ? null : 'sin-telegram'
      if (!grupo) return [] // está jugando en Telegram: no necesita contraseña
      return [{
        userId: u.id,
        email: u.email,
        grupo,
        ultimoIngreso: u.last_sign_in_at ?? null,
        ultimoEnvio: u.recovery_sent_at ?? null,
      }]
    })

    return Response.json({ estudiantes })
  } catch (e) {
    console.error('Error listando estudiantes para recuperación:', e)
    return Response.json({ error: 'No se pudo cargar la lista' }, { status: 500 })
  }
}

/** Envía UN correo de recuperación. La página llama una vez por estudiante. */
export async function POST(request: Request) {
  if (!(await esAdmin())) return Response.json({ error: 'No autorizado' }, { status: 403 })

  const body = await request.json().catch(() => null)
  if (typeof body?.userId !== 'string') return Response.json({ error: 'Falta userId' }, { status: 400 })

  const s = clienteServicio()
  const { data: participante, error: errPart } = await s
    .from('participantes').select('id').eq('user_id', body.userId).maybeSingle()
  if (errPart) return Response.json({ error: 'Error consultando el participante' }, { status: 500 })
  if (!participante) return Response.json({ error: 'No es un participante' }, { status: 404 })

  const { data, error } = await s.auth.admin.getUserById(body.userId)
  if (error || !data.user.email) return Response.json({ error: 'Usuario no encontrado' }, { status: 404 })

  const ultimo = data.user.recovery_sent_at
  if (ultimo && Date.now() - Date.parse(ultimo) < HORAS_ENTRE_ENVIOS * 3600_000) {
    return Response.json({ estado: 'omitido' })
  }

  const { error: errEnvio } = await s.auth.resetPasswordForEmail(data.user.email)
  if (errEnvio) {
    return Response.json({ error: errEnvio.message }, { status: errEnvio.status === 429 ? 429 : 502 })
  }
  return Response.json({ estado: 'enviado' })
}
