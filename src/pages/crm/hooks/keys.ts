/* Todas las keys del CRM bajo ['crm', …]: el realtime y las mutaciones invalidan por prefijo, y
   Equipo comparte la cache con el CRM (mismas keys = una sola request). */
export const CRM_KEYS = {
  leads: ['crm', 'leads'] as const,
  /** Un lead solo (la Agenda, al agendar una demo). Cuelga de `leads`: lo que la invalida, lo refresca. */
  lead: (leadId: string) => ['crm', 'leads', 'uno', leadId] as const,
  catalogos: ['crm', 'catalogos'] as const,
  usuarios: ['crm', 'usuarios'] as const,
  accesos: ['crm', 'accesos'] as const,
  /** Quién es Account Executive de qué SDR (`crm_account_executives`). */
  accountExecutives: ['crm', 'account-executives'] as const,
  tareasPendientes: ['crm', 'tareas-pendientes'] as const,
  /** Prefijo de todos los detalles abiertos. */
  detalles: ['crm', 'lead'] as const,
  detalle: (leadId: string) => ['crm', 'lead', leadId] as const,
  reuniones: (desde: string) => ['crm', 'reuniones', desde] as const,
  /** Las de los próximos días del resumen de /crm (todas las que veo): cuelga de `['crm', 'reuniones']`. */
  reunionesProximas: (desde: string, hasta: string) => ['crm', 'reuniones', 'proximas', desde, hasta] as const,
  /** Todas las demos, para la página Demos y el aviso de demo nueva (solo SUPERADMIN). */
  demos: ['crm', 'reuniones', 'todas'] as const,
  /** Prefijo de todo lo de `crm_emails`: el realtime invalida esto. */
  emails: ['crm', 'emails'] as const,
  /** Los emails que no llegaron (campana de la cabecera y cartel del lead). */
  emailsQueNoLlegaron: ['crm', 'emails', 'no-llegaron'] as const,
  /** Todo lo enviado (Herramientas › «Emails enviados»). */
  historialDeEmails: ['crm', 'emails', 'historial'] as const,
  /** El estado de un envío recién hecho, por el id de Resend (la pastilla del pie del mail). */
  envio: (resendId: string) => ['crm', 'emails', 'envio', resendId] as const,
  /** El último enviado de cada plantilla, que es con lo que arranca el diálogo. */
  plantillasGuardadas: ['crm', 'emails', 'plantillas'] as const,
  /** Los avisos para la SDR pendientes (`crm_lead_avisos`): campana, toast y cartel del lead. */
  avisos: ['crm', 'avisos'] as const,
  /** Prefijo del contador de llamadas del día. */
  llamadas: ['crm', 'llamadas'] as const,
  /** Las llamadas de `autor` desde el día `desde` (incluido) hasta `hasta` (excluido). */
  llamadasEntre: (autor: string, desde: string, hasta: string) => ['crm', 'llamadas', autor, desde, hasta] as const,
  /** «Hacia la próxima demo» de `autor`: las llamadas desde su última demo, sin corte por día.
   *  Cuelga de `llamadas`: lo que invalida el contador (actividad y reuniones) lo refresca. */
  haciaLaProximaDemo: (autor: string) => ['crm', 'llamadas', 'hacia-demo', autor] as const,
  minutosSinLlamar: (persona: string, dia: string) => ['crm', 'minutos-sin-llamar', persona, dia] as const,
  /** El Dashboard SDR de `persona`: los últimos 12 meses desde `desde`. */
  dashboardSdr: (persona: string, desde: string) => ['crm', 'dashboard-sdr', persona, desde] as const,
  /** La meta de demos realizadas por mes (fila `crm-meta-sdr` de `roadmap_notas`). */
  metaSdr: ['crm', 'meta-sdr'] as const,
  /** Los commits de llamadas contestadas y demos por persona y día (fila `crm-commits` de `roadmap_notas`). */
  commits: ['crm', 'commits'] as const,
  /** Qué leads del Dashboard gestionó un SUPERADMIN ese día (fila `crm-gestion-dashboard-<día>`). */
  gestion: (dia: string) => ['crm', 'gestion', dia] as const,
}
