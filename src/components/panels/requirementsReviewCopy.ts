import type { Locale } from '../../lib/i18n';
import type { ReviewDraft, ReviewIssue, ReviewSource, ReviewStatus } from '../../lib/requirementsReview';

interface ReviewCopy {
  title: string;
  description: string;
  format: string;
  guide: string;
  demo: string;
  closeDemo: string;
  demoNotice: string;
  copy: string;
  copied: string;
  copyFailed: string;
  copyDraft: string;
  unsaved: string;
  reload: string;
  empty: string;
  removedOnly: string;
  labels: Record<ReviewSource, string>;
  status: Record<ReviewStatus, string>;
  issue: Record<ReviewIssue['kind'], (id?: string) => string>;
  sample: ReviewDraft;
}

export const reviewCopy: Record<Locale, ReviewCopy> = {
  en: {
    title: 'Compare requirements', description: 'See which checks to revisit. No AI or API key.',
    format: 'One line per ID, for example R1: A customer can change a delivery slot.',
    guide: 'Matching IDs link the two versions. A text change calls for review; it is not proof that behavior changed or a test passed.',
    demo: 'Open example', closeDemo: 'Back to my draft', demoNotice: 'Example only. Changes here will not overwrite your draft.',
    copy: 'Copy review', copied: 'Copied', copyFailed: 'Could not copy. Select and copy the text manually.', copyDraft: 'Copy unsaved inputs',
    unsaved: 'This draft could not be saved. Copy your inputs before leaving; another tab may have changed the stored draft.',
    reload: 'Load saved draft', empty: 'Add a requirement to either version to start.',
    removedOnly: 'The new version is empty. Every requirement from the previous version is marked as removed.',
    labels: { previous: 'Previous requirements', next: 'New requirements', notes: 'QA notes (optional)' },
    status: { added: 'New', changed: 'Review again', removed: 'Requirement removed', unchanged: 'Text unchanged' },
    issue: {
      format: () => 'Use the format R1: text.', duplicate: id => `Duplicate ID ${id}.`,
      unlinked: id => `${id} is not in either version. Keep the note and link it to an existing ID before comparing.`,
      limit: () => 'The input is too long.',
    },
    sample: {
      previous: 'R1: Customers can change the delivery slot before 18:00.\nR2: Keep the old slot if the new one is unavailable.\nR3: Notify the customer by email.',
      next: 'R1: Customers can change the delivery slot until 18:00 inclusive.\nR2: Keep the old slot if the new one is unavailable.\nR4: Customers can change their slot once per calendar day.',
      notes: 'R1: Recheck both sides of the time boundary.\nR2: Confirm that the previous slot still appears after reloading.',
    },
  },
  ru: {
    title: 'Сравнить требования', description: 'Узнайте, какие проверки пересмотреть. Без ИИ и ключа API.',
    format: 'Одна строка на ID, например R1: Клиент может изменить интервал доставки.',
    guide: 'Версии сопоставляются по ID. Изменение текста требует проверки: оно не доказывает изменение поведения или успешный тест.',
    demo: 'Открыть пример', closeDemo: 'Вернуться к черновику', demoNotice: 'Это пример. Изменения здесь не перезапишут ваш черновик.',
    copy: 'Скопировать разбор', copied: 'Скопировано', copyFailed: 'Не удалось скопировать. Выделите нужный текст и скопируйте вручную.',
    copyDraft: 'Скопировать несохранённый ввод',
    unsaved: 'Черновик не сохранился. Скопируйте ввод перед выходом: возможно, сохранённый черновик изменился в другой вкладке.',
    reload: 'Открыть сохранённый черновик', empty: 'Добавьте требование хотя бы в одну версию.',
    removedOnly: 'Новая версия пуста. Все требования предыдущей версии помечены как удалённые.',
    labels: { previous: 'Предыдущие требования', next: 'Новые требования', notes: 'Заметки QA (необязательно)' },
    status: { added: 'Новое', changed: 'Перепроверить', removed: 'Требование удалено', unchanged: 'Текст не изменился' },
    issue: {
      format: () => 'Используйте формат R1: текст.', duplicate: id => `ID ${id} повторяется.`,
      unlinked: id => `ID ${id} нет ни в одной версии. Сохраните заметку и привяжите её к существующему ID перед сравнением.`,
      limit: () => 'Введено слишком много текста.',
    },
    sample: {
      previous: 'R1: Клиент меняет интервал доставки до 18:00.\nR2: Если интервал заняли, прежний должен сохраниться.\nR3: Отправить клиенту письмо о переносе.',
      next: 'R1: Клиент меняет интервал доставки до 18:00 включительно.\nR2: Если интервал заняли, прежний должен сохраниться.\nR4: Перенос возможен один раз в календарный день.',
      notes: 'R1: Перепроверить время по обе стороны границы.\nR2: После обновления страницы должен отображаться прежний интервал.',
    },
  },
  uk: {
    title: 'Порівняти вимоги', description: 'Дізнайтеся, які перевірки переглянути. Без ШІ та ключа API.',
    format: 'Один рядок на ID, наприклад R1: Клієнт може змінити інтервал доставки.',
    guide: 'Версії зіставляються за ID. Зміна тексту вимагає перевірки: вона не доводить зміну поведінки чи успіх тесту.',
    demo: 'Відкрити приклад', closeDemo: 'Повернутися до чернетки', demoNotice: 'Це приклад. Зміни тут не перезапишуть вашу чернетку.',
    copy: 'Скопіювати розбір', copied: 'Скопійовано', copyFailed: 'Не вдалося скопіювати. Виділіть потрібний текст і скопіюйте вручну.',
    copyDraft: 'Скопіювати незбережені дані',
    unsaved: 'Чернетку не збережено. Скопіюйте введені дані перед виходом: можливо, збережену чернетку змінено в іншій вкладці.',
    reload: 'Відкрити збережену чернетку', empty: 'Додайте вимогу хоча б до однієї версії.',
    removedOnly: 'Нова версія порожня. Усі вимоги попередньої версії позначено як видалені.',
    labels: { previous: 'Попередні вимоги', next: 'Нові вимоги', notes: 'Нотатки QA (необов’язково)' },
    status: { added: 'Нова', changed: 'Перевірити знову', removed: 'Вимогу видалено', unchanged: 'Текст не змінився' },
    issue: {
      format: () => 'Використовуйте формат R1: текст.', duplicate: id => `ID ${id} повторюється.`,
      unlinked: id => `ID ${id} немає в жодній версії. Збережіть нотатку й пов’яжіть її з наявним ID перед порівнянням.`,
      limit: () => 'Введено забагато тексту.',
    },
    sample: {
      previous: 'R1: Клієнт змінює інтервал доставки до 18:00.\nR2: Якщо інтервал зайняли, попередній має зберегтися.\nR3: Надіслати клієнту лист про перенесення.',
      next: 'R1: Клієнт змінює інтервал доставки до 18:00 включно.\nR2: Якщо інтервал зайняли, попередній має зберегтися.\nR4: Перенесення можливе раз на календарний день.',
      notes: 'R1: Перевірити час з обох боків межі.\nR2: Після оновлення сторінки має відображатися попередній інтервал.',
    },
  },
};
