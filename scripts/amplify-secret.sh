#!/bin/bash
# Lo ejecuta la propietaria una vez. Crea la contraseña de la base, la guarda como
# secreto en AWS y deja en el portapapeles el SQL que la activa en Supabase.
# La contraseña no se muestra ni se escribe en disco.
set -euo pipefail
cd "$(dirname "$0")/../apps/web"
clave=$(openssl rand -hex 24)
printf 'postgresql://parkos_api.dnpcyabskvdjftzrrudm:%s@aws-1-sa-east-1.pooler.supabase.com:6543/postgres' "$clave" |
  aws amplifygen3 var set DATABASE_URL --secret -e preview -e production
printf "alter role parkos_api password '%s';" "$clave" | pbcopy
open 'https://supabase.com/dashboard/project/dnpcyabskvdjftzrrudm/sql/new'
echo
echo 'En la página de Supabase que se abrió: pega (Cmd+V) y pulsa Run.'
read -r -p 'Cuando Supabase diga Success, vuelve aquí y pulsa Enter. '
printf '' | pbcopy
cd ../..
aws amplifygen3 deploy --filter apps/web -e production
