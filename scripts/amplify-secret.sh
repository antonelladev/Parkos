#!/bin/bash
# Lo ejecuta la propietaria. Crea la contraseña de la base, la guarda como secreto en AWS,
# deja en el portapapeles el SQL que la activa en Supabase, comprueba que funcione y publica.
# La contraseña no se muestra ni se escribe en disco.
set -euo pipefail
cd "$(dirname "$0")/.."
clave=$(openssl rand -hex 24)
base="postgresql://parkos_api.dnpcyabskvdjftzrrudm:$clave@aws-1-sa-east-1.pooler.supabase.com:6543/postgres"
(cd apps/web && printf '%s' "$base" |
  aws amplifygen3 var set DATABASE_URL --secret -e preview -e production)
while :; do
  printf "alter role parkos_api password '%s';" "$clave" | pbcopy
  open 'https://supabase.com/dashboard/project/dnpcyabskvdjftzrrudm/sql/new'
  echo
  echo 'Se abrió una página de Supabase con un recuadro para escribir.'
  echo '  1. Haz clic en el recuadro y pega (Cmd+V).'
  echo '  2. Pulsa el botón verde Run y espera a que diga Success.'
  read -r -p '  3. Vuelve aquí y pulsa Enter. '
  echo 'Comprobando...'
  if DATABASE_URL="$base" node scripts/check-database.mjs; then break; fi
  echo 'La contraseña todavía no está activa. Repitamos el paso de Supabase.'
done
printf '' | pbcopy
echo 'La base responde. Publicando...'
aws amplifygen3 deploy --filter apps/web -e production
echo
echo 'Listo. Ya puedes volver a la app y pulsar Reintentar.'
