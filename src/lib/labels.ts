export const CURRENCIES = ["RUB", "USD", "EUR", "GBP", "KZT"] as const;

export const PROJECT_STATUS = {
  draft: "Черновик",
  active: "В работе",
  on_hold: "Пауза",
  completed: "Завершён",
  cancelled: "Отменён",
} as const;

export const REQUEST_STATUS = {
  draft: "Черновик",
  pending_approval: "Ждёт ответа",
  approved: "Согласован",
  declined: "Отклонён",
  cancelled: "Отменён",
  completed: "Сделан",
} as const;

export const VERSION_STATUS = {
  draft: "Черновик",
  sent: "Отправлена",
  superseded: "Заменена новой версией",
  approved: "Согласована",
  declined: "Отклонена",
} as const;

export const CATEGORIES = {
  feature: "Новая функция",
  revision_overage: "Правки сверх включённых",
  content: "Контент",
  integration: "Интеграция",
  design: "Дизайн",
  out_of_scope_fix: "Исправление вне объёма",
  timeline: "Срок",
  other: "Другое",
} as const;

export const INITIATORS = {
  client: "Клиент",
  studio: "Студия",
} as const;

export const ITEM_KINDS = {
  deliverable: "Результат",
  task: "Работа",
} as const;

export function requestLabel(
  status: keyof typeof REQUEST_STATUS,
  complimentary: boolean,
  hasApproval: boolean,
): string {
  if (!hasApproval && complimentary && (status === "approved" || status === "completed")) {
    return status === "completed" ? "Сделана, зафиксирована студией" : "Зафиксирована студией";
  }
  return REQUEST_STATUS[status];
}

export const NOTICES: Record<string, string> = {
  locked: "Исходный объём зафиксирован. Эта версия больше не редактируется.",
  amended: "Текстовое изменение объёма зафиксировано. Исходная цена не изменилась.",
  sent: "Ссылка для клиента готова. Условия этой версии зафиксированы.",
  withdrawn: "Ссылка отозвана. Чтобы отправить другие условия, сохраните черновик и отправьте его снова.",
  revised: "Начата новая версия. Прежнее решение остаётся в истории и не действует для новых условий.",
  cancelled: "Запрос отменён.",
  completed: "Работа отмечена как сделанная.",
  complimentary: "Бесплатная работа зафиксирована без отправки клиенту.",
  saved: "Черновик сохранён.",
  demo: "Демонстрационные данные загружены. Они отделены от рабочих сумм.",
  "demo-cleared": "Демонстрационные данные удалены. Рабочие проекты не затронуты.",
  member: "Участник добавлен.",
  removed: "Участник удалён.",
};
