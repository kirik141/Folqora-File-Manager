// Additional UI strings for the newer features (folder compare, activity feed,
// quick preview). Kept apart from the main translation table so the big
// per-language objects stay untouched; Russian and English are full, other
// languages fall back to English.
import { useSettings } from './context/SettingsContext';

export type ExtraKey =
  | 'cmpTitle' | 'cmpHint' | 'cmpLeft' | 'cmpRight' | 'cmpPick' | 'cmpRun' | 'cmpCancelRun'
  | 'cmpBySize' | 'cmpByDate' | 'cmpByHash' | 'cmpScanning' | 'cmpHashing' | 'cmpHashNote'
  | 'cmpDifferent' | 'cmpLeftOnly' | 'cmpRightOnly' | 'cmpSame' | 'cmpAll' | 'cmpOnlyDiff'
  | 'cmpPath' | 'cmpNoDiff' | 'cmpSameFolder' | 'cmpDone' | 'cmpTotal'
  | 'actTitle' | 'actEmpty' | 'actRevert' | 'actReverted' | 'actFailed' | 'actToday'
  | 'actYesterday' | 'actRename' | 'actMove' | 'actDelete' | 'actGroup' | 'actItems'
  | 'trTitle' | 'trEmpty' | 'trRestore' | 'trDelete' | 'trEmptyAll' | 'trTotal' | 'trRestoreFailed'
  | 'trConfirmEmpty' | 'trConfirmDelete' | 'trRestored' | 'trDeleted' | 'trNewer'
  | 'wsTitle' | 'wsEmpty' | 'wsNew' | 'wsName' | 'wsNote' | 'wsAddFolder' | 'wsSave'
  | 'wsDelete' | 'wsConfirmDelete' | 'wsFolders' | 'wsEdit' | 'wsFolderHint' | 'wsFoldersGone'
  | 'fmTitle' | 'fmTags' | 'fmTagHint' | 'fmColor' | 'fmNone' | 'fmApplyTo' | 'fmHint'
  | 'dupTitle' | 'dupHint' | 'dupFolder' | 'dupPick' | 'dupRun' | 'dupStop' | 'dupMinSize'
  | 'dupScanning' | 'dupHashing' | 'dupFound' | 'dupWasted' | 'dupKeepFirst' | 'dupNoDupes'
  | 'dupScanned' | 'dupTruncated' | 'dupConfirmDelete' | 'dupCopies'
  | 'ruTitle' | 'ruEmpty' | 'ruNew' | 'ruName' | 'ruSource' | 'ruDest' | 'ruAction' | 'ruMove'
  | 'ruCopy' | 'ruExt' | 'ruNameContains' | 'ruOlder' | 'ruMinSize' | 'ruSave' | 'ruDelete'
  | 'ruConfirmDelete' | 'ruEnabled' | 'ruDisabled' | 'ruHint' | 'ruApplied' | 'ruAny' | 'ruEdit'
  | 'ppTitle' | 'ppHint';

const ru: Record<ExtraKey, string> = {
  cmpTitle: 'Сравнение папок',
  cmpHint: 'Выберите две папки. Приложение покажет, что есть только слева, только справа и что отличается.',
  cmpLeft: 'Левая папка', cmpRight: 'Правая папка', cmpPick: 'Выбрать',
  cmpRun: 'Сравнить', cmpCancelRun: 'Остановить',
  cmpBySize: 'По размеру', cmpByDate: 'По дате', cmpByHash: 'По хешу',
  cmpScanning: 'Чтение папок', cmpHashing: 'Подсчёт хешей',
  cmpHashNote: 'Хеш читает все файлы. Это медленно на больших папках.',
  cmpDifferent: 'Отличается', cmpLeftOnly: 'Только слева', cmpRightOnly: 'Только справа',
  cmpSame: 'Совпадает', cmpAll: 'Все', cmpOnlyDiff: 'Только отличия',
  cmpPath: 'Путь', cmpNoDiff: 'Папки совпадают', cmpSameFolder: 'Выберите две разные папки',
  cmpDone: 'Готово', cmpTotal: 'Всего',
  actTitle: 'Лента активности', actEmpty: 'Пока нет операций',
  actRevert: 'Отменить', actReverted: 'Отменено', actFailed: 'Не удалось отменить',
  actToday: 'Сегодня', actYesterday: 'Вчера',
  actRename: 'Переименовано', actMove: 'Перемещено', actDelete: 'Удалено',
  actGroup: 'Разложено', actItems: 'файл(ов)',
  trTitle: 'Корзина', trEmpty: 'Корзина пуста', trRestore: 'Восстановить',
  trDelete: 'Удалить навсегда', trEmptyAll: 'Очистить', trTotal: 'Занято',
  trRestoreFailed: 'Не удалось: на месте уже есть файл',
  trConfirmEmpty: 'Удалить всё из корзины навсегда?',
  trConfirmDelete: 'Удалить этот элемент навсегда?',
  trRestored: 'Восстановлено', trDeleted: 'Удалено навсегда',
  trNewer: 'В корзине с',
  wsTitle: 'Пространства', wsEmpty: 'Пока нет пространств', wsNew: 'Новое пространство',
  wsName: 'Название', wsNote: 'Заметка', wsAddFolder: 'Добавить папку', wsSave: 'Сохранить',
  wsDelete: 'Удалить пространство', wsConfirmDelete: 'Удалить это пространство?',
  wsFolders: 'Папки', wsEdit: 'Изменить', wsFolderHint: 'Нажмите на папку, чтобы открыть',
  wsFoldersGone: 'Папки недоступны — проверьте диск',
  fmTitle: 'Теги и цвет', fmTags: 'Теги', fmTagHint: 'Введите тег и нажмите Enter',
  fmColor: 'Цвет метки', fmNone: 'Без цвета', fmApplyTo: 'Файлов выбрано',
  fmHint: 'Теги и цвет хранятся в приложении. Сами файлы не меняются.',
  dupTitle: 'Дубликаты', dupHint: 'Поиск одинаковых файлов по содержимому (хеш). Имена и даты не важны.',
  dupFolder: 'Где искать', dupPick: 'Выбрать', dupRun: 'Искать', dupStop: 'Остановить',
  dupMinSize: 'Минимальный размер', dupScanning: 'Чтение папок', dupHashing: 'Подсчёт хешей',
  dupFound: 'Найдено групп', dupWasted: 'Можно освободить', dupKeepFirst: 'Оставить первый, лишние — в корзину',
  dupNoDupes: 'Дубликатов нет', dupScanned: 'Проверено файлов',
  dupTruncated: 'Папка огромная — проверена только часть',
  dupConfirmDelete: 'Перенести лишние копии в корзину?', dupCopies: 'копий',
  ruTitle: 'Правила', ruEmpty: 'Пока нет правил', ruNew: 'Новое правило', ruName: 'Название',
  ruSource: 'Следить за папкой', ruDest: 'Куда переносить', ruAction: 'Действие',
  ruMove: 'Перенести', ruCopy: 'Скопировать', ruExt: 'Расширения',
  ruNameContains: 'Слово в имени', ruOlder: 'Старше, дней', ruMinSize: 'Больше, МБ',
  ruSave: 'Сохранить', ruDelete: 'Удалить правило', ruConfirmDelete: 'Удалить это правило?',
  ruEnabled: 'Включено', ruDisabled: 'Выключено', ruEdit: 'Изменить',
  ruHint: 'Правило срабатывает на новые файлы в папке, пока приложение открыто. Пустые условия значит «любой».',
  ruApplied: 'Правило сработало', ruAny: 'любой',
  ppTitle: 'Быстрый просмотр', ppHint: 'Пробел — закрыть',
};

const en: Record<ExtraKey, string> = {
  cmpTitle: 'Compare folders',
  cmpHint: 'Pick two folders. The app shows what is only on the left, only on the right, and what differs.',
  cmpLeft: 'Left folder', cmpRight: 'Right folder', cmpPick: 'Pick',
  cmpRun: 'Compare', cmpCancelRun: 'Stop',
  cmpBySize: 'By size', cmpByDate: 'By date', cmpByHash: 'By hash',
  cmpScanning: 'Reading folders', cmpHashing: 'Hashing files',
  cmpHashNote: 'Hashing reads every file. It is slow on large folders.',
  cmpDifferent: 'Different', cmpLeftOnly: 'Left only', cmpRightOnly: 'Right only',
  cmpSame: 'Same', cmpAll: 'All', cmpOnlyDiff: 'Differences only',
  cmpPath: 'Path', cmpNoDiff: 'The folders match', cmpSameFolder: 'Pick two different folders',
  cmpDone: 'Done', cmpTotal: 'Total',
  actTitle: 'Activity', actEmpty: 'No operations yet',
  actRevert: 'Revert', actReverted: 'Reverted', actFailed: 'Could not revert',
  actToday: 'Today', actYesterday: 'Yesterday',
  actRename: 'Renamed', actMove: 'Moved', actDelete: 'Deleted',
  actGroup: 'Sorted', actItems: 'file(s)',
  trTitle: 'Trash', trEmpty: 'The trash is empty', trRestore: 'Restore',
  trDelete: 'Delete forever', trEmptyAll: 'Empty', trTotal: 'Used',
  trRestoreFailed: 'Failed: the file already exists',
  trConfirmEmpty: 'Delete everything in the trash forever?',
  trConfirmDelete: 'Delete this item forever?',
  trRestored: 'Restored', trDeleted: 'Deleted forever',
  trNewer: 'In trash since',
  wsTitle: 'Workspaces', wsEmpty: 'No workspaces yet', wsNew: 'New workspace',
  wsName: 'Name', wsNote: 'Note', wsAddFolder: 'Add folder', wsSave: 'Save',
  wsDelete: 'Delete workspace', wsConfirmDelete: 'Delete this workspace?',
  wsFolders: 'Folders', wsEdit: 'Edit', wsFolderHint: 'Click a folder to open it',
  wsFoldersGone: 'Folders are not available — check the disk',
  fmTitle: 'Tags and colour', fmTags: 'Tags', fmTagHint: 'Type a tag and press Enter',
  fmColor: 'Label colour', fmNone: 'No colour', fmApplyTo: 'Files selected',
  fmHint: 'Tags and colour are kept in the app. The files themselves do not change.',
  dupTitle: 'Duplicates', dupHint: 'Finds files with the same content (hash). Names and dates do not matter.',
  dupFolder: 'Where to look', dupPick: 'Pick', dupRun: 'Find', dupStop: 'Stop',
  dupMinSize: 'Minimum size', dupScanning: 'Reading folders', dupHashing: 'Hashing files',
  dupFound: 'Groups found', dupWasted: 'Can be freed', dupKeepFirst: 'Keep the first, send the rest to trash',
  dupNoDupes: 'No duplicates', dupScanned: 'Files checked',
  dupTruncated: 'The folder is huge — only a part was checked',
  dupConfirmDelete: 'Move the extra copies to the trash?', dupCopies: 'copies',
  ruTitle: 'Rules', ruEmpty: 'No rules yet', ruNew: 'New rule', ruName: 'Name',
  ruSource: 'Watch folder', ruDest: 'Move to', ruAction: 'Action',
  ruMove: 'Move', ruCopy: 'Copy', ruExt: 'Extensions',
  ruNameContains: 'Word in the name', ruOlder: 'Older than, days', ruMinSize: 'Bigger than, MB',
  ruSave: 'Save', ruDelete: 'Delete rule', ruConfirmDelete: 'Delete this rule?',
  ruEnabled: 'On', ruDisabled: 'Off', ruEdit: 'Edit',
  ruHint: 'A rule works on new files in the folder while the app is open. Empty conditions mean "any".',
  ruApplied: 'Rule applied', ruAny: 'any',
  ppTitle: 'Quick look', ppHint: 'Space to close',
};

export function useExtraT(): (key: ExtraKey) => string {
  const { settings } = useSettings();
  return (key: ExtraKey) => (settings.lang === 'ru' ? ru[key] : en[key]);
}
