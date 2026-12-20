// Guía de uso: qué hace cada pantalla y cuál es el siguiente paso.
// Solo lee el estado; no cambia datos ni reglas de cobro.
export type Section =
  'instalaciones' | 'plazas' | 'tarifas' | 'caja' | 'consola';
export type GuideState = {
  role: string;
  facility: boolean;
  spaces: boolean;
  rates: boolean;
  /** null cuando el rol no cobra. */
  shift: boolean | null;
  unpaid?: number;
};
export type Step = {
  section: Section;
  label: string;
  done: boolean;
  optional?: boolean;
};
export type Next = {
  section: Section;
  /** true cuando el paso se hace en la pantalla actual. */
  here: boolean;
  text: string;
  action?: string;
};
export const purpose: Record<Section, string> = {
  instalaciones:
    'Una instalación es cada estacionamiento que administras. Todo lo demás (plazas, tarifas, caja y consola) se configura por instalación.',
  plazas:
    'Aquí defines los lugares de tu estacionamiento. Son opcionales: sirven para saber qué lugar ocupa cada vehículo y cuáles quedan libres.',
  tarifas:
    'Aquí defines cuánto se cobra por tipo de vehículo. Sin tarifa no se pueden registrar entradas de ese tipo. Cada cambio crea una versión nueva y solo afecta a entradas nuevas.',
  caja: 'La caja es tu turno de cobro. Ábrela al empezar con el efectivo que tienes y ciérrala al terminar contando el efectivo: Parkos te dice si cuadra.',
  consola:
    'Es la pantalla del día a día. Registra cuándo llega un vehículo y cuándo se va. Al registrar la salida, Parkos calcula el total y el vehículo pasa a «Pendientes de cobro».',
};
export const manages = (role: string) => ['owner', 'admin'].includes(role);
export const collects = (role: string) =>
  ['owner', 'admin', 'cashier', 'operator'].includes(role);
export function steps(s: GuideState): Step[] {
  const list: Step[] = [
    {
      section: 'instalaciones',
      label: 'Crear la instalación',
      done: s.facility,
    },
    {
      section: 'plazas',
      label: 'Crear las plazas',
      done: s.spaces,
      optional: true,
    },
    { section: 'tarifas', label: 'Definir las tarifas', done: s.rates },
  ];
  if (s.shift !== null)
    list.push({ section: 'caja', label: 'Abrir la caja', done: s.shift });
  list.push({
    section: 'consola',
    label: 'Registrar entradas y cobrar salidas',
    done: false,
  });
  return list;
}
export function next(current: Section, s: GuideState): Next {
  const admin = manages(s.role);
  const ask = 'Pide a un administrador que ';
  if (!s.facility)
    return current === 'instalaciones' && admin
      ? {
          section: 'instalaciones',
          here: true,
          text: 'Completa el formulario «Nueva instalación» con el nombre, la zona horaria y la moneda, y pulsa «Crear instalación».',
        }
      : {
          section: 'instalaciones',
          here: current === 'instalaciones',
          text: admin
            ? 'Primero crea una instalación: es el estacionamiento que vas a administrar.'
            : ask + 'cree una instalación.',
          action: admin ? 'Ir a Instalaciones' : undefined,
        };
  // Las plazas son opcionales: solo se sugieren antes de tener tarifas.
  if (!s.spaces && !s.rates && admin)
    return current === 'plazas'
      ? {
          section: 'plazas',
          here: true,
          text: 'Elige zona, prefijo y cantidad, y pulsa «Crear plazas». Si no numeras tus lugares, puedes saltar este paso.',
        }
      : {
          section: 'plazas',
          here: false,
          text: 'Crea las plazas de tu estacionamiento (opcional).',
          action: 'Ir a Plazas',
        };
  if (!s.rates)
    return current === 'tarifas' && admin
      ? {
          section: 'tarifas',
          here: true,
          text: 'Elige el tipo de vehículo, completa los precios y pulsa «Guardar tarifa». Repite para cada tipo de vehículo que recibes.',
        }
      : {
          section: 'tarifas',
          here: current === 'tarifas',
          text: admin
            ? 'Define cuánto se cobra. Sin tarifa no se pueden registrar entradas.'
            : ask +
              'defina las tarifas. Sin tarifa no se pueden registrar entradas.',
          action: admin ? 'Ir a Tarifas' : undefined,
        };
  if (s.shift === false)
    return current === 'caja'
      ? {
          section: 'caja',
          here: true,
          text: 'Escribe el efectivo con el que empiezas el turno (fondo inicial; puede ser 0) y pulsa «Abrir caja».',
        }
      : {
          section: 'caja',
          here: false,
          text:
            current === 'consola'
              ? 'Puedes registrar entradas, pero para cobrar salidas primero debes abrir la caja.'
              : 'Abre la caja para poder cobrar.',
          action: 'Ir a Caja',
        };
  if (!collects(s.role))
    return {
      section: current,
      here: true,
      text: 'Con tu rol puedes consultar la información, pero no registrar entradas ni cobrar.',
    };
  if (current === 'consola')
    return {
      section: 'consola',
      here: true,
      text: s.unpaid
        ? 'Hay ' +
          (s.unpaid === 1 ? '1 salida' : s.unpaid + ' salidas') +
          ' por cobrar: cóbralas en «Pendientes de cobro», aquí abajo.'
        : 'Cuando llega un vehículo, escribe la placa y pulsa «Registrar entrada». Cuando se va, búscalo en «Vehículos dentro», pulsa «Registrar salida» y cóbralo en «Pendientes de cobro».',
    };
  return {
    section: 'consola',
    here: false,
    text:
      current === 'caja'
        ? 'La caja está abierta. Ve a la Consola para registrar entradas y cobrar. Al terminar el turno, vuelve aquí y pulsa «Cerrar caja».'
        : 'Todo listo para operar. Ve a la Consola para registrar entradas y salidas.',
    action: 'Ir a la Consola',
  };
}
