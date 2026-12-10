import { TASK_TYPES, type TaskType } from '../../config';
import { getLocale } from '../../lib/i18n';

type Details = readonly [label: string, description: string];
type Copy = Record<TaskType['id'], Details>;

const en: Copy = {
  test_plan: ['Test Plan', 'Scope, risks and exit criteria'],
  test_cases: ['Test Cases', 'Steps and expected results'],
  automation_code: ['Automation', 'Draft runnable checks'],
  api_tests: ['API Tests', 'Requests, responses and errors'],
  load_test: ['Load Test', 'Traffic profiles and limits'],
  mobile_tests: ['Mobile', 'Devices, interruptions and offline states'],
  ai_model_tests: ['AI Tests', 'Evaluate inputs, outputs and regressions'],
  requirements: ['Requirements', 'Find gaps and testable criteria'],
  observability: ['Observability', 'Logs, metrics and traces'],
  quality_metrics: ['Metrics', 'Choose useful quality indicators'],
  bug_report: ['Bug Report', 'Reproduction steps, expected and actual behavior'],
  code_review: ['Code Review', 'Review changes and missing checks'],
  screenshot_analysis: ['Screenshot', 'Review one attached image'],
  security_check: ['Security', 'Review defensive checks'],
  ci_pipeline: ['CI/CD', 'Plan checks before release'],
  checklist: ['Checklist', 'A compact list for manual review'],
  contract_tests: ['Contracts', 'Check assumptions between services'],
};

const ru: Copy = {
  test_plan: ['План тестирования', 'Объём, риски и критерии завершения'],
  test_cases: ['Тест-кейсы', 'Шаги и ожидаемые результаты'],
  automation_code: ['Автотесты', 'Черновик автоматизированных проверок'],
  api_tests: ['Тесты API', 'Запросы, ответы и ошибки'],
  load_test: ['Нагрузочный тест', 'Профили трафика и пределы нагрузки'],
  mobile_tests: ['Мобильные тесты', 'Устройства, прерывания и работа без сети'],
  ai_model_tests: ['Тесты моделей', 'Ввод, ответы и регрессии'],
  requirements: ['Требования', 'Пробелы и проверяемые условия'],
  observability: ['Наблюдаемость', 'Журналы, метрики и трассировки'],
  quality_metrics: ['Метрики качества', 'Как измерять качество'],
  bug_report: ['Баг-репорт', 'Шаги, ожидаемое и фактическое поведение'],
  code_review: ['Ревью кода', 'Изменения и недостающие проверки'],
  screenshot_analysis: ['Разбор скриншота', 'Проверка одного изображения'],
  security_check: ['Безопасность', 'Проверка защитных мер'],
  ci_pipeline: ['CI/CD', 'Проверки перед публикацией'],
  checklist: ['Чек-лист', 'Короткий список ручных проверок'],
  contract_tests: ['Контрактные тесты', 'Договорённости между сервисами'],
};

const uk: Copy = {
  test_plan: ['План тестування', 'Обсяг, ризики й критерії завершення'],
  test_cases: ['Тест-кейси', 'Кроки та очікувані результати'],
  automation_code: ['Автотести', 'Чернетка автоматизованих перевірок'],
  api_tests: ['Тести API', 'Запити, відповіді й помилки'],
  load_test: ['Навантажувальний тест', 'Профілі трафіку та межі навантаження'],
  mobile_tests: ['Мобільні тести', 'Пристрої, переривання й робота без мережі'],
  ai_model_tests: ['Тести моделей', 'Ввід, відповіді й регресії'],
  requirements: ['Вимоги', 'Прогалини та перевірювані умови'],
  observability: ['Спостережуваність', 'Журнали, метрики й трасування'],
  quality_metrics: ['Метрики якості', 'Як вимірювати якість'],
  bug_report: ['Баг-репорт', 'Кроки, очікувана й фактична поведінка'],
  code_review: ['Рев’ю коду', 'Зміни та відсутні перевірки'],
  screenshot_analysis: ['Розбір знімка екрана', 'Перевірка одного зображення'],
  security_check: ['Безпека', 'Перевірка захисних заходів'],
  ci_pipeline: ['CI/CD', 'Перевірки перед публікацією'],
  checklist: ['Чекліст', 'Короткий список ручних перевірок'],
  contract_tests: ['Контрактні тести', 'Домовленості між сервісами'],
};

const byLanguage = { en, ru, uk };

export function taskLibraryCopy(task: TaskType): Details {
  return byLanguage[getLocale()][task.id] ?? [task.label, ''];
}

export function describeTask(taskId: string): string {
  const task = TASK_TYPES.find(item => item.id === taskId);
  return task ? taskLibraryCopy(task)[1] : '';
}

export function taskDisplayName(taskId: string): string {
  const task = TASK_TYPES.find(item => item.id === taskId);
  return task ? taskLibraryCopy(task)[0] : taskId;
}
