import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type Action = 'invite' | 'activate' | 'deactivate'
type StaffRole = 'kitchen' | 'server'

function response(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return response(405, { error: 'Méthode non autorisée.' })

  const authorization = request.headers.get('Authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return response(401, { error: 'Connexion requise.' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Configuration Supabase manquante pour manage-staff.')
    return response(500, { error: 'Le service de gestion du personnel est mal configuré.' })
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: { user }, error: userError } = await admin.auth.getUser(token)
  if (userError || !user) return response(401, { error: 'Session invalide.' })

  const { data: actor, error: actorError } = await admin
    .from('profiles')
    .select('role,active')
    .eq('id', user.id)
    .maybeSingle()
  if (actorError) {
    console.error('Échec de vérification du rôle administrateur.', actorError)
    return response(500, { error: 'Impossible de vérifier les autorisations.' })
  }
  if (!actor || actor.role !== 'admin' || !actor.active) {
    return response(403, { error: 'Accès administrateur requis.' })
  }

  let body: {
    action?: Action
    display_name?: string
    email?: string
    role?: StaffRole
    user_id?: string
  }
  try {
    body = await request.json()
  } catch {
    return response(400, { error: 'Corps de requête invalide.' })
  }

  if (body.action === 'invite') {
    const name = body.display_name?.trim()
    const email = body.email?.trim()
    const role = body.role
    if (!name || name.length > 120 || !email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return response(400, { error: 'Nom ou adresse e-mail invalide.' })
    }
    if (role !== 'kitchen' && role !== 'server') {
      return response(400, { error: 'Le rôle demandé est invalide.' })
    }

    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { display_name: name },
    })
    if (error) {
      console.error('Échec de l’invitation du membre.', error)
      return response(400, { error: 'Impossible d’envoyer l’invitation. Vérifiez l’adresse e-mail.' })
    }

    const { error: profileError } = await admin.from('profiles').upsert({
      id: data.user.id,
      display_name: name,
      role,
      active: true,
    })
    if (profileError) {
      console.error('Échec de l’affectation du rôle au nouveau compte.', profileError)
      await admin.auth.admin.deleteUser(data.user.id)
      return response(500, { error: 'Le compte a été créé mais son rôle n’a pas pu être défini.' })
    }
    return response(200, { success: true })
  }

  if ((body.action === 'activate' || body.action === 'deactivate') && body.user_id) {
    const { data: target, error: targetError } = await admin
      .from('profiles')
      .select('role')
      .eq('id', body.user_id)
      .maybeSingle()
    if (targetError) {
      console.error('Échec de lecture du profil à modifier.', targetError)
      return response(500, { error: 'Impossible de vérifier le compte demandé.' })
    }
    if (!target || target.role === 'admin') {
      return response(400, { error: 'Ce compte ne peut pas être modifié ici.' })
    }

    const active = body.action === 'activate'
    const { error: profileError } = await admin
      .from('profiles')
      .update({ active })
      .eq('id', body.user_id)
    if (profileError) {
      console.error('Échec de mise à jour de l’état du profil.', profileError)
      return response(500, { error: 'Impossible de modifier le profil.' })
    }

    const { error: authError } = await admin.auth.admin.updateUserById(body.user_id, {
      ban_duration: active ? 'none' : '876000h',
    })
    if (authError) {
      console.error('Échec de mise à jour de l’accès Auth.', authError)
      await admin.from('profiles').update({ active: !active }).eq('id', body.user_id)
      return response(500, { error: 'Impossible de modifier la connexion de ce compte.' })
    }
    return response(200, { success: true })
  }

  return response(400, { error: 'Action inconnue ou paramètres manquants.' })
})
