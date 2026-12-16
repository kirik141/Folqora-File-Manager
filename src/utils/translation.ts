import { getLang, type Lang } from '../i18n';

// ==================== TRANSLITERATION ====================
const CYR_TO_LAT: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
  'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
};
const LAT_TO_CYR: Record<string, string> = {};
for (const [c, l] of Object.entries(CYR_TO_LAT)) { if (l) LAT_TO_CYR[l] = c; }

// ==================== DICTIONARIES (source → English) ====================
// Each dictionary maps words FROM a language TO English

const RU_EN: Record<string, string> = {};
const ruEnPairs: [string, string][] = [
  // Documents & business
  ['договор','contract'],['документ','document'],['отчёт','report'],['отчет','report'],
  ['счёт','account'],['счет','account'],['фактура','invoice'],['квитанция','receipt'],
  ['презентация','presentation'],['протокол','protocol'],['заявка','application'],
  ['справка','certificate'],['диплом','diploma'],['резюме','resume'],['портфолио','portfolio'],
  ['инструкция','instruction'],['руководство','guide'],['паспорт','passport'],
  ['контракт','contract'],['соглашение','agreement'],['акт','act'],['декларация','declaration'],
  ['доверенность','power of attorney'],['расписка','receipt'],['журнал','journal'],
  ['приказ','order'],['распоряжение','decree'],['свидетельство','certificate'],['лицензия','license'],
  ['патент','patent'],['авторское право','copyright'],['товарный знак','trademark'],
  // Finance
  ['расход','expense'],['расходы','expenses'],['доход','income'],['доходы','income'],
  ['прибыль','profit'],['убыток','loss'],['бюджет','budget'],['финансы','finance'],
  ['налог','tax'],['кредит','credit'],['займ','loan'],['депозит','deposit'],
  ['перевод','transfer'],['банк','bank'],['валюта','currency'],['курс','exchange rate'],
  ['зарплата','salary'],['оклад','salary'],['премия','bonus'],['вычет','deduction'],
  ['баланс','balance'],['активы','assets'],['пассивы','liabilities'],['капитал','capital'],
  ['инвестиция','investment'],['дивиденд','dividend'],['процент','percent'],['ставка','rate'],
  ['задолженность','debt'],['аванс','advance'],['задаток','deposit'],['штраф','fine'],
  // Documents types
  ['статья','article'],['книга','book'],['журнал','magazine'],['газета','newspaper'],
  ['письмо','letter'],['записка','note'],['заметка','memo'],['список','list'],
  ['снимки','photos'],['фотки','photos'],['картинки','pictures'],['изображения','images'],
  ['скриншоты','screenshots'],['загрузки','downloads'],['загрузка','downloads'],
  ['рабочий стол','desktop'],['мои документы','my documents'],['новая папка','new folder'],
  ['музыка','music'],['видео','video'],['таблица','table'],['график','chart'],['диаграмма','diagram'],['схема','scheme'],
  ['чертёж','blueprint'],['рисунок','drawing'],['картинка','picture'],['фото','photo'],
  ['фотография','photography'],['снимок','shot'],['портрет','portrait'],['пейзаж','landscape'],
  ['пресс-релиз','press release'],['анонс','announcement'],['приглашение','invitation'],
  ['бланк','form'],['шаблон','template'],['форма','form'],['анкета','questionnaire'],
  ['опрос','survey'],['голосование','voting'],['протокол','minutes'],
  // Technology
  ['компьютер','computer'],['ноутбук','laptop'],['планшет','tablet'],['телефон','phone'],
  ['смартфон','smartphone'],['принтер','printer'],['сканер','scanner'],['монитор','monitor'],
  ['клавиатура','keyboard'],['мышь','mouse'],['колонки','speakers'],['наушники','headphones'],
  ['флешка','flash drive'],['диск','disk'],['драйвер','driver'],['программа','program'],
  ['приложение','application'],['утилита','utility'],['обновление','update'],['установка','installation'],
  ['настройка','configuration'],['сервер','server'],['сеть','network'],['интернет','internet'],
  ['браузер','browser'],['сайт','website'],['страница','page'],['ссылка','link'],['адрес','address'],
  ['данные','data'],['информация','information'],['файл','file'],['папка','folder'],['архив','archive'],
  ['база данных','database'],['облако','cloud'],['хранилище','storage'],['бэкап','backup'],
  ['репозиторий','repository'],['коммит','commit'],['пульт','branch'],['слияние','merge'],
  ['программист','developer'],['дизайнер','designer'],['аналитик','analyst'],['тестировщик','tester'],
  // Education
  ['школа','school'],['университет','university'],['колледж','college'],['академия','academy'],
  ['учитель','teacher'],['преподаватель','professor'],['студент','student'],['ученик','pupil'],
  ['урок','lesson'],['лекция','lecture'],['семинар','seminar'],['практика','practice'],
  ['экзамен','exam'],['тест','test'],['зачёт','pass'],['экспертиза','expertise'],
  ['курсовая','coursework'],['дипломная','thesis'],['диссертация','dissertation'],
  ['реферат','essay'],['доклад','presentation'],['учебник','textbook'],['тетрадь','notebook'],
  ['оценка','grade'],['дневник','diary'],['конспект','notes'],['шпаргалка','cheat sheet'],
  ['самостоятельная','homework'],['лабораторная','lab work'],['контрольная','test work'],
  ['отчёт по практике','internship report'],
  // Work & business
  ['работа','work'],['профессия','profession'],['должность','position'],
  ['совещание','meeting'],['собрание','meeting'],['конференция','conference'],
  ['проект','project'],['план','plan'],['задача','task'],['задание','assignment'],
  ['дедлайн','deadline'],['приоритет','priority'],['результат','result'],['цель','goal'],
  ['стратегия','strategy'],['тактика','tactics'],['этап','stage'],['веха','milestone'],
  ['анализ','analysis'],['обзор','review'],['аудит','audit'],
  ['маркетинг','marketing'],['реклама','advertising'],['продажи','sales'],['поставки','supplies'],
  ['логистика','logistics'],['склад','warehouse'],['доставка','delivery'],['транспорт','transport'],
  ['клиент','client'],['партнёр','partner'],['поставщик','supplier'],['подрядчик','contractor'],
  ['директор','director'],['менеджер','manager'],['сотрудник','employee'],['руководитель','head'],
  ['коллега','colleague'],['подчинённый','subordinate'],['начальник','boss'],
  // Home & family
  ['дом','house'],['квартира','apartment'],['комната','room'],['кухня','kitchen'],
  ['спальня','bedroom'],['ванная','bathroom'],['гостиная','living room'],['коридор','hallway'],
  ['балкон','balcony'],['гараж','garage'],['подвал','basement'],['чердак','attic'],
  ['сад','garden'],['двор','yard'],['забор','fence'],['ворота','gate'],
  ['семья','family'],['родители','parents'],['дети','children'],['родственники','relatives'],
  ['друг','friend'],['сосед','neighbor'],
  ['свадьба','wedding'],['рождение','birthday'],['юбилей','anniversary'],['похороны','funeral'],
  ['подарок','gift'],['праздник','holiday'],['новый год','new year'],['рождество','christmas'],
  ['пасха','easter'],['день рождения','birthday'],['годовщина','anniversary'],
  // Food & drink
  ['еда','food'],['завтрак','breakfast'],['обед','lunch'],['ужин','dinner'],['перекус','snack'],
  ['кофе','coffee'],['чай','tea'],['сок','juice'],['вода','water'],['молоко','milk'],
  ['хлеб','bread'],['мясо','meat'],['рыба','fish'],['овощи','vegetables'],['фрукты','fruits'],
  ['сыр','cheese'],['масло','butter'],['сахар','sugar'],['соль','salt'],['суп','soup'],
  ['салат','salat'],['пицца','pizza'],['бургер','burger'],['суши','sushi'],['паста','pasta'],
  ['рецепт','recipe'],['меню','menu'],['ресторан','restaurant'],['кафе','cafe'],['бар','bar'],
  ['столовая','canteen'],['доставка еды','food delivery'],['продукты','groceries'],
  // Travel & transport
  ['путешествие','travel'],['отпуск','vacation'],['каникулы','vacation'],['поездка','trip'],
  ['туризм','tourism'],['отель','hotel'],['гостиница','hotel'],['хостел','hostel'],['кемпинг','camping'],
  ['билет','ticket'],['бронирование','booking'],['экскурсия','excursion'],['путеводитель','guidebook'],
  ['аэропорт','airport'],['вокзал','station'],['остановка','bus stop'],['парковка','parking'],
  ['поезд','train'],['автобус','bus'],['метро','subway'],['трамвай','tram'],['такси','taxi'],
  ['самолёт','airplane'],['корабль','ship'],['паром','ferry'],['велосипед','bicycle'],
  ['водитель','driver'],['пассажир','passenger'],['маршрут','route'],['карта','map'],
  // Health
  ['здоровье','health'],['врач','doctor'],['больница','hospital'],['аптека','pharmacy'],
  ['лекарство','medicine'],['рецепт','prescription'],['анализы','tests'],['диагноз','diagnosis'],
  ['лечение','treatment'],['операция','surgery'],['вакцина','vaccine'],['прививка','vaccine'],
  ['аллергия','allergy'],['инфекция','infection'],['температура','temperature'],['давление','pressure'],
  ['физкультура','exercise'],['спорт','sport'],['диета','diet'],['калаории','calories'],
  // Nature & weather
  ['погода','weather'],['дождь','rain'],['снег','snow'],['ветер','wind'],['облако','cloud'],
  ['солнце','sun'],['мороз','frost'],['жара','heat'],['гроза','thunderstorm'],['туман','fog'],
  ['радуга','rainbow'],['молния','lightning'],
  ['гора','mountain'],['река','river'],['озеро','lake'],['море','sea'],['океан','ocean'],
  ['лес','forest'],['поле','field'],['пустыня','desert'],['остров','island'],['пещера','cave'],
  ['водопад','waterfall'],['долина','valley'],['хребет','ridge'],['пляж','beach'],
  // Clothes & accessories
  ['одежда','clothes'],['платье','dress'],['рубашка','shirt'],['брюки','pants'],
  ['джинсы','jeans'],['юбка','skirt'],['куртка','jacket'],['пальто','coat'],
  ['шапка','hat'],['шарф','scarf'],['перчатки','gloves'],['ботинки','boots'],
  ['туфли','shoes'],['кроссовки','sneakers'],['сумка','bag'],['рюкзак','backpack'],
  ['часы','watch'],['кольцо','ring'],['цепочка','chain'],['серьги','earrings'],
  // Sports & hobbies
  ['футбол','football'],['баскетбол','basketball'],['теннис','tennis'],['хоккей','hockey'],
  ['плавание','swimming'],['бег','running'],['йога','yoga'],['фитнес','fitness'],
  ['шахматы','chess'],['настольный теннис','table tennis'],['волейбол','volleyball'],
  ['лыжи','skiing'],['коньки','skating'],['спортзал','gym'],['стадион','stadium'],
  ['музыка','music'],['песня','song'],['альбом','album'],['концерт','concert'],
  ['кино','cinema'],['театр','theater'],['выставка','exhibition'],['музей','museum'],
  ['библиотека','library'],['парк','park'],['зоопарк','zoo'],['аквариум','aquarium'],
  // Common file operations
  ['копия','copy'],['дубликат','duplicate'],['оригинал','original'],['версия','version'],
  ['черновик','draft'],['финал','final'],['промежуточный','intermediate'],['рабочий','working'],
  ['конечный','final'],['исходный','original'],['текущий','current'],['последний','last'],
  ['первый','first'],['второй','second'],['третий','third'],['новый','new'],['старый','old'],
  ['большой','big'],['маленький','small'],['длинный','long'],['короткий','short'],
  ['широкий','wide'],['узкий','narrow'],['высокий','high'],['низкий','low'],
  ['лёгкий','light'],['тяжёлый','heavy'],['быстрый','fast'],['медленный','slow'],
  ['горячий','hot'],['холодный','cold'],['тёплый','warm'],['прохладный','cool'],
  ['яркий','bright'],['тёмный','dark'],['тихий','quiet'],['громкий','loud'],
  ['сладкий','sweet'],['кислый','sour'],['горький','bitter'],['солёный','salty'],
  ['свежий','fresh'],['красивый','beautiful'],['уродливый','ugly'],['хороший','good'],
  ['плохой','bad'],['правильный','correct'],['неправильный','incorrect'],['важный','important'],
  ['неважный','unimportant'],['простой','simple'],['сложный','complex'],['лёгкий','easy'],
  ['трудный','difficult'],['интересный','interesting'],['скучный','boring'],['приятный','pleasant'],
  ['неприятный','unpleasant'],['полезный','useful'],['бесполезный','useless'],['нужный','necessary'],
  ['лишний','unnecessary'],['следующий','next'],['предыдущий','previous'],['будущий','future'],
  ['прошлый','past'],['сегодняшний','today'],['завтрашний','tomorrow'],['вчерашний','yesterday'],
  ['ежедневный','daily'],['еженедельный','weekly'],['ежемесячный','monthly'],['годовой','yearly'],
  ['временный','temporary'],['постоянный','permanent'],['общий','general'],['частный','private'],
  ['личный','personal'],['публичный','public'],['открытый','open'],['закрытый','closed'],
  ['свободный','free'],['занятый','busy'],['активный','active'],['пассивный','passive'],
  ['полный','full'],['пустой','empty'],['целый','whole'],['половина','half'],['четверть','quarter'],
  ['треть','third'],['тысяча','thousand'],['миллион','million'],['миллиард','billion'],
  // Cities & places
  ['город','city'],['село','village'],['деревня','village'],['посёлок','settlement'],
  ['область','region'],['район','district'],['улица','street'],['проспект','avenue'],
  ['площадь','square'],['мост','bridge'],['храм','temple'],['магазин','shop'],['рынок','market'],
  ['гостиница','hotel'],['вокзал','station'],['аэропорт','airport'],['остановка','bus stop'],
  ['парковка','parking'],['банк','bank'],['почта','post office'],['суд','court'],
  ['полиция','police'],['пожарная','fire station'],['военкомат','military office'],
  // Categories
  ['изображение','image'],['видео','video'],['аудио','audio'],['текст','text'],['код','code'],
  ['таблица','table'],['книга','book'],['статья','article'],['заметка','note'],['список','list'],
  ['график','chart'],['диаграмма','diagram'],['скриншот','screenshot'],['логотип','logo'],
  ['иконка','icon'],['эмодзи','emoji'],
  // Time & date
  ['год','year'],['месяц','month'],['неделя','week'],['день','day'],['час','hour'],
  ['минута','minute'],['секунда','second'],['время','time'],['дата','date'],
  ['январь','january'],['февраль','february'],['март','march'],['апрель','april'],
  ['май','may'],['июнь','june'],['июль','july'],['август','august'],
  ['сентябрь','september'],['октябрь','october'],['ноябрь','november'],['декабрь','december'],
  ['понедельник','monday'],['вторник','tuesday'],['среда','wednesday'],
  ['четверг','thursday'],['пятница','friday'],['суббота','saturday'],['воскресенье','sunday'],
  ['утро','morning'],['день','afternoon'],['вечер','evening'],['ночь','night'],
  ['сегодня','today'],['вчера','yesterday'],['завтра','tomorrow'],['позавчера','day before yesterday'],
  ['на прошлой неделе','last week'],['на этой неделе','this week'],['в этом месяце','this month'],
  ['в этом году','this year'],['прошлый год','last year'],
  // Common file operations v2
  ['сохранить','save'],['загрузить','download'],['выгрузить','upload'],['отправить','send'],
  ['получить','receive'],['удалить','delete'],['очистить','clear'],['восстановить','restore'],
  ['скопировать','copy'],['переместить','move'],['переименовать','rename'],['создать','create'],
  ['открыть','open'],['закрыть','close'],['изменить','change'],
  ['добавить','add'],['убрать','remove'],['вставить','paste'],['вырезать','cut'],
  ['выбрать','select'],['отменить','cancel'],['подтвердить','confirm'],['применить','apply'],
  ['поиск','search'],['фильтр','filter'],['сортировка','sort'],['группировка','group'],
  ['настройки','settings'],['параметры','parameters'],['конфигурация','configuration'],
  ['экспорт','export'],['импорт','import'],['синхронизация','synchronization'],
  ['резервное копирование','backup'],['архивация','archiving'],['сжатие','compression'],
  // Emotions & states
  ['важный','important'],['срочный','urgent'],['обычный','normal'],
  ['особый','special'],['особенный','special'],['уникальный','unique'],['типичный','typical'],
  ['нетипичный','atypical'],['стандартный','standard'],['базовый','basic'],['продвинутый','advanced'],
  ['понятный','clear'],['непонятный','unclear'],['корректный','correct'],['некорректный','incorrect'],
  ['актуальный','relevant'],['устаревший','outdated'],['современный','modern'],['классический','classic'],
  ['главный','main'],['дополнительный','additional'],['обязательный','required'],['опциональный','optional'],
  ['входной','input'],['выходной','output'],['промежуточный','intermediate'],['итоговый','final'],
  ['предварительный','preliminary'],['рабочий','working'],
  // Common nouns in file names
  ['проект','project'],['задача','task'],['этап','phase'],['спринт','sprint'],
  ['релиз','release'],['версия','version'],['патч','patch'],['обновление','update'],
  ['исправление','fix'],['улучшение','improvement'],['функция','feature'],['модуль','module'],
  ['компонент','component'],['сервис','service'],['интерфейс','interface'],
  ['кэш','cache'],['очередь','queue'],['лог','log'],['отладка','debug'],['проверка','check'],
  ['сборка','build'],['деплой','deploy'],['миграция','migration'],
  // Common compound patterns
  ['отчёт_по','report on'],['доклад_о','report about'],['список_из','list of'],
  ['план_по','plan for'],['проект_по','project on'],['задача_по','task for'],
];
for (const [ru, en] of ruEnPairs) { if (!RU_EN[ru]) RU_EN[ru] = en; }

const DE_EN_RECORD: Record<string, string> = {};
const deEnPairs: [string, string][] = [
  ['vertrag','contract'],['dokument','document'],['bericht','report'],['rechnung','invoice'],
  ['quittung','receipt'],['präsentation','presentation'],['protokoll','protocol'],
  ['antrag','application'],['zertifikat','certificate'],['anleitung','instruction'],
  ['handbuch','guide'],['notiz','note'],['liste','list'],['tabelle','table'],
  ['ausgaben','expenses'],['einnahmen','income'],['gewinn','profit'],['budget','budget'],
  ['finanzen','finance'],['projekt','project'],['plan','plan'],['aufgabe','task'],
  ['besprechung','meeting'],['vereinbarung','agreement'],['produkt','product'],
  ['dienstleistung','service'],['kunde','client'],['lieferant','supplier'],
  ['bestellung','order'],['lieferung','delivery'],['lager','warehouse'],['logistik','logistics'],
  ['verkauf','sale'],['marketing','marketing'],['werbung','advertising'],
  ['ergebnisse','results'],['statistik','statistics'],['daten','data'],['preis','price'],
  ['rabatt','discount'],['garantie','warranty'],['direktor','director'],['manager','manager'],
  ['mitarbeiter','employee'],['firma','company'],['büro','office'],['kurs','course'],
  ['schule','school'],['universität','university'],['lehrer','teacher'],['student','student'],
  ['foto','photo'],['musik','music'],['video','video'],['film','movie'],['buch','book'],
  ['artikel','article'],['zeitung','newspaper'],['telefon','phone'],['computer','computer'],
  ['internet','internet'],['datei','file'],['ordner','folder'],['archiv','archive'],
  ['system','system'],['programm','program'],['anwendung','application'],['update','update'],
  ['sicherheit','security'],['passwort','password'],['jahr','year'],['monat','month'],
  ['woche','week'],['stunde','hour'],['januar','january'],['februar','february'],
  ['märz','march'],['april','april'],['mai','may'],['juni','june'],['juli','july'],
  ['august','august'],['september','september'],['oktober','october'],['november','november'],
  ['dezember','december'],['montag','monday'],['dienstag','tuesday'],['mittwoch','wednesday'],
  ['donnerstag','thursday'],['freitag','friday'],['samstag','saturday'],['sonntag','sunday'],
  ['arzt','doctor'],['krankenhaus','hospital'],['essen','food'],['arbeit','work'],
  ['wetter','weather'],['urlaub','vacation'],['reise','travel'],['familie','family'],
  ['freund','friend'],['geschäft','store'],['rückgabe','return'],['forschung','research'],
  ['analyse','analysis'],['theorie','theory'],['ergebnis','result'],['autor','author'],['seite','page'],
  ['kapitel','chapter'],['sport','sport'],['fußball','football'],['restaurant','restaurant'],
  ['stadt','city'],['dorf','village'],['straße','street'],['platz','square'],
  ['brücke','bridge'],['park','park'],['museum','museum'],['bibliothek','library'],
  ['schloss','castle'],['kirche','church'],['theater','theater'],['kino','cinema'],
  ['apotheke','pharmacy'],['markt','market'],['café','cafe'],['hotel','hotel'],
  ['bahnhof','station'],['flughafen','airport'],['hafen','harbor'],
  ['präsentation','presentation'],['diagramm','diagram'],['schema','schema'],
];
for (const [de, en] of deEnPairs) { if (!DE_EN_RECORD[de]) DE_EN_RECORD[de] = en; }
const DE_EN: Record<string, string> = DE_EN_RECORD;

const FR_EN_RECORD: Record<string, string> = {};
const frEnPairs: [string, string][] = [
  ['contrat','contract'],['document','document'],['rapport','report'],['facture','invoice'],
  ['reçu','receipt'],['présentation','presentation'],['procès-verbal','protocol'],
  ['demande','application'],['certificat','certificate'],['instruction','instruction'],
  ['guide','guide'],['note','note'],['liste','list'],['tableau','table'],
  ['dépenses','expenses'],['revenus','income'],['profit','profit'],['budget','budget'],
  ['finance','finance'],['projet','project'],['plan','plan'],['tâche','task'],
  ['réunion','meeting'],['accord','agreement'],['produit','product'],
  ['service','service'],['client','client'],['fournisseur','supplier'],
  ['commande','order'],['livraison','delivery'],['entrepôt','warehouse'],
  ['vente','sale'],['marketing','marketing'],['publicité','advertising'],
  ['résultats','results'],['statistiques','statistics'],['données','data'],['prix','price'],
  ['remise','discount'],['garantie','warranty'],['directeur','director'],
  ['employé','employee'],['entreprise','company'],['bureau','office'],
  ['école','school'],['université','university'],['enseignant','teacher'],
  ['étudiant','student'],['photo','photo'],['musique','music'],['vidéo','video'],
  ['film','movie'],['livre','book'],['journal','newspaper'],['téléphone','phone'],
  ['ordinateur','computer'],['internet','internet'],['fichier','file'],['dossier','folder'],
  ['archivage','archive'],['système','system'],['programme','program'],
  ['mise à jour','update'],['sécurité','security'],['mot de passe','password'],
  ['année','year'],['mois','month'],['semaine','week'],['heure','hour'],
  ['lundi','monday'],['mardi','tuesday'],['mercredi','wednesday'],['jeudi','thursday'],
  ['vendredi','friday'],['samedi','saturday'],['dimanche','sunday'],
  ['médecin','doctor'],['hôpital','hospital'],['nourriture','food'],['travail','work'],
  ['météo','weather'],['vacances','vacation'],['voyage','travel'],['famille','family'],
  ['ami','friend'],['magasin','store'],['retour','return'],['recherche','research'],
  ['analyse','analysis'],['théorie','theory'],['résultat','result'],['auteur','author'],
  ['ville','city'],['village','village'],['rue','street'],['place','square'],
  ['pont','bridge'],['parc','park'],['musée','museum'],['bibliothèque','library'],
  ['château','castle'],['église','church'],['théâtre','theater'],['cinéma','cinema'],
  ['pharmacie','pharmacy'],['marché','market'],['café','cafe'],['hôtel','hotel'],
  ['gare','station'],['aéroport','airport'],['port','port'],
];
for (const [fr, en] of frEnPairs) { if (!FR_EN_RECORD[fr]) FR_EN_RECORD[fr] = en; }
const FR_EN: Record<string, string> = FR_EN_RECORD;

const ES_EN_RECORD: Record<string, string> = {};
const esEnPairs: [string, string][] = [
  ['contrato','contract'],['documento','document'],['informe','report'],['factura','invoice'],
  ['recibo','receipt'],['presentación','presentation'],['protocolo','protocol'],
  ['solicitud','application'],['certificado','certificate'],['instrucción','instruction'],
  ['guía','guide'],['nota','note'],['lista','list'],['tabla','table'],
  ['gastos','expenses'],['ingresos','income'],['ganancia','profit'],['presupuesto','budget'],
  ['finanzas','finance'],['proyecto','project'],['plan','plan'],['tarea','task'],
  ['reunión','meeting'],['acuerdo','agreement'],['producto','product'],
  ['servicio','service'],['cliente','client'],['proveedor','supplier'],
  ['pedido','order'],['entrega','delivery'],['almacén','warehouse'],
  ['venta','sale'],['marketing','marketing'],['publicidad','advertising'],
  ['resultados','results'],['estadísticas','statistics'],['datos','data'],['precio','price'],
  ['descuento','discount'],['garantía','warranty'],['director','director'],
  ['empleado','employee'],['empresa','company'],['oficina','office'],
  ['escuela','school'],['universidad','university'],['profesor','teacher'],
  ['estudiante','student'],['foto','photo'],['música','music'],['vídeo','video'],
  ['película','movie'],['libro','book'],['periódico','newspaper'],['teléfono','phone'],
  ['ordenador','computer'],['internet','internet'],['archivo','file'],['carpeta','folder'],
  ['sistema','system'],['programa','program'],['actualización','update'],
  ['seguridad','security'],['contraseña','password'],['año','year'],['mes','month'],
  ['semana','week'],['hora','hour'],['lunes','monday'],['martes','tuesday'],
  ['miércoles','wednesday'],['jueves','thursday'],['viernes','friday'],['sábado','saturday'],
  ['domingo','sunday'],['médico','doctor'],['hospital','hospital'],['comida','food'],
  ['trabajo','work'],['tiempo','weather'],['vacaciones','vacation'],['viaje','travel'],
  ['familia','family'],['amigo','friend'],['tienda','store'],['devolución','return'],
  ['investigación','research'],['análisis','analysis'],['teoría','theory'],
  ['resultado','result'],['autor','author'],
  ['ciudad','city'],['pueblo','village'],['calle','street'],['plaza','square'],
  ['puente','bridge'],['parque','park'],['museo','museum'],['biblioteca','library'],
  ['castillo','castle'],['iglesia','church'],['teatro','theater'],['cine','cinema'],
  ['farmacia','pharmacy'],['mercado','market'],['café','cafe'],['hotel','hotel'],
  ['estación','station'],['aeropuerto','airport'],['puerto','port'],
];
for (const [es, en] of esEnPairs) { if (!ES_EN_RECORD[es]) ES_EN_RECORD[es] = en; }
const ES_EN: Record<string, string> = ES_EN_RECORD;

const ZH_EN_RECORD: Record<string, string> = {};
const zhEnPairs: [string, string][] = [
  ['合同','contract'],['文档','document'],['报告','report'],['发票','invoice'],
  ['收据','receipt'],['演示','presentation'],['协议','protocol'],['申请','application'],
  ['证书','certificate'],['说明','instruction'],['指南','guide'],['笔记','note'],
  ['列表','list'],['表格','table'],['支出','expenses'],['收入','income'],
  ['利润','profit'],['预算','budget'],['金融','finance'],['项目','project'],
  ['计划','plan'],['任务','task'],['会议','meeting'],['产品','product'],
  ['服务','service'],['客户','client'],['订单','order'],['交付','delivery'],
  ['销售','sale'],['营销','marketing'],['结果','results'],['统计','statistics'],
  ['数据','data'],['价格','price'],['折扣','discount'],['保修','warranty'],
  ['经理','manager'],['员工','employee'],['公司','company'],['办公','office'],
  ['学校','school'],['大学','university'],['老师','teacher'],['学生','student'],
  ['照片','photo'],['音乐','music'],['视频','video'],['电影','movie'],
  ['书','book'],['报纸','newspaper'],['电话','phone'],['电脑','computer'],
  ['文件','file'],['文件夹','folder'],['归档','archive'],['系统','system'],
  ['程序','program'],['更新','update'],['安全','security'],['密码','password'],
  ['年','year'],['月','month'],['周','week'],['小时','hour'],
  ['医生','doctor'],['医院','hospital'],['食物','food'],['工作','work'],
  ['天气','weather'],['假期','vacation'],['旅行','travel'],['家庭','family'],
  ['朋友','friend'],['商店','store'],['研究','research'],['分析','analysis'],
  ['理论','theory'],['结果','result'],['作者','author'],['页','page'],
  ['章','chapter'],['运动','sport'],['餐厅','restaurant'],
  ['城市','city'],['村庄','village'],['街道','street'],['广场','square'],
  ['桥','bridge'],['公园','park'],['博物馆','museum'],['图书馆','library'],
  ['城堡','castle'],['教堂','church'],['剧院','theater'],['电影院','cinema'],
  ['药房','pharmacy'],['市场','market'],['咖啡馆','cafe'],['酒店','hotel'],
  ['车站','station'],['机场','airport'],['港口','port'],
];
for (const [zh, en] of zhEnPairs) { if (!ZH_EN_RECORD[zh]) ZH_EN_RECORD[zh] = en; }
const ZH_EN: Record<string, string> = ZH_EN_RECORD;

const JA_EN_RECORD: Record<string, string> = {};
const jaEnPairs: [string, string][] = [
  ['契約','contract'],['文書','document'],['報告','report'],['請求書','invoice'],
  ['領収書','receipt'],['プレゼン','presentation'],['議事録','protocol'],['申請','application'],
  ['証明書','certificate'],['説明書','instruction'],['ガイド','guide'],['メモ','note'],
  ['リスト','list'],['表','table'],['支出','expenses'],['収入','income'],
  ['利益','profit'],['予算','budget'],['金融','finance'],['プロジェクト','project'],
  ['計画','plan'],['タスク','task'],['会議','meeting'],['製品','product'],
  ['サービス','service'],['クライアント','client'],['注文','order'],['配送','delivery'],
  ['販売','sale'],['マーケティング','marketing'],['結果','results'],['統計','statistics'],
  ['データ','data'],['価格','price'],['割引','discount'],['保証','warranty'],
  ['マネージャー','manager'],['従業員','employee'],['会社','company'],['オフィス','office'],
  ['学校','school'],['大学','university'],['先生','teacher'],['学生','student'],
  ['写真','photo'],['音楽','music'],['動画','video'],['映画','movie'],
  ['本','book'],['新聞','newspaper'],['電話','phone'],['電腦','computer'],
  ['ファイル','file'],['フォルダ','folder'],['アーカイブ','archive'],['システム','system'],
  ['プログラム','program'],['更新','update'],['セキュリティ','security'],['パスワード','password'],
  ['年','year'],['月','month'],['週','week'],['時間','hour'],
  ['医者','doctor'],['病院','hospital'],['食べ物','food'],['仕事','work'],
  ['天気','weather'],['休暇','vacation'],['旅行','travel'],['家族','family'],
  ['友達','friend'],['店','store'],['研究','research'],['分析','analysis'],
  ['理論','theory'],['結果','result'],['著者','author'],['ページ','page'],
  ['章','chapter'],['スポーツ','sport'],['レストラン','restaurant'],
  ['都市','city'],['村','village'],['通り','street'],['広場','square'],
  ['橋','bridge'],['公園','park'],['美術館','museum'],['図書館','library'],
  ['城','castle'],['教会','church'],['劇場','theater'],['映画館','cinema'],
  ['薬局','pharmacy'],['市場','market'],['カフェ','cafe'],['ホテル','hotel'],
  ['駅','station'],['空港','airport'],['港','port'],
];
for (const [ja, en] of jaEnPairs) { if (!JA_EN_RECORD[ja]) JA_EN_RECORD[ja] = en; }
const JA_EN: Record<string, string> = JA_EN_RECORD;

// ==================== ADDITIONAL LANGUAGE DICTIONARIES ====================

// Portuguese (PT) → English
const PT_EN_RECORD: Record<string, string> = {};
const ptEnPairs: [string, string][] = [
  ['contrato','contract'],['documento','document'],['relatório','report'],['fatura','invoice'],
  ['recibo','receipt'],['apresentação','presentation'],['protocolo','protocol'],
  ['solicitação','application'],['certificado','certificate'],['instrução','instruction'],
  ['guia','guide'],['nota','note'],['lista','list'],['tabela','table'],
  ['despesas','expenses'],['receitas','income'],['lucro','profit'],['orçamento','budget'],
  ['finanças','finance'],['projeto','project'],['plano','plan'],['tarefa','task'],
  ['reunião','meeting'],['acordo','agreement'],['produto','product'],
  ['serviço','service'],['cliente','client'],['fornecedor','supplier'],
  ['pedido','order'],['entrega','delivery'],['armazém','warehouse'],
  ['venda','sale'],['marketing','marketing'],['publicidade','advertising'],
  ['resultados','results'],['estatísticas','statistics'],['dados','data'],['preço','price'],
  ['desconto','discount'],['garantia','warranty'],['diretor','director'],
  ['funcionário','employee'],['empresa','company'],['escritório','office'],
  ['escola','school'],['universidade','university'],['professor','teacher'],
  ['estudante','student'],['foto','photo'],['música','music'],['vídeo','video'],
  ['filme','movie'],['livro','book'],['jornal','newspaper'],['telefone','phone'],
  ['computador','computer'],['internet','internet'],['arquivo','file'],['pasta','folder'],
  ['sistema','system'],['programa','program'],['atualização','update'],
  ['segurança','security'],['senha','password'],['ano','year'],['mês','month'],
  ['semana','week'],['hora','hour'],['segunda','monday'],['terça','tuesday'],
  ['quarta','wednesday'],['quinta','thursday'],['sexta','friday'],['sábado','saturday'],
  ['domingo','sunday'],['médico','doctor'],['hospital','hospital'],['comida','food'],
  ['trabalho','work'],['tempo','weather'],['férias','vacation'],['viagem','travel'],
  ['família','family'],['amigo','friend'],['loja','store'],['pesquisa','research'],
  ['análise','analysis'],['teoria','theory'],['resultado','result'],['autor','author'],
  ['cidade','city'],['vila','village'],['rua','street'],['praça','square'],
  ['ponte','bridge'],['parque','park'],['museu','museum'],['biblioteca','library'],
  ['castelo','castle'],['igreja','church'],['teatro','theater'],['cinema','cinema'],
  ['farmácia','pharmacy'],['mercado','market'],['café','cafe'],['hotel','hotel'],
  ['estação','station'],['aeroporto','airport'],['porto','port'],
];
for (const [pt, en] of ptEnPairs) { if (!PT_EN_RECORD[pt]) PT_EN_RECORD[pt] = en; }
const PT_EN: Record<string, string> = PT_EN_RECORD;

// Italian (IT) → English
const IT_EN_RECORD: Record<string, string> = {};
const itEnPairs: [string, string][] = [
  ['contratto','contract'],['documento','document'],['rapporto','report'],['fattura','invoice'],
  ['ricevuta','receipt'],['presentazione','presentation'],['protocollo','protocol'],
  ['richiesta','application'],['certificato','certificate'],['istruzione','instruction'],
  ['guida','guide'],['nota','note'],['elenco','list'],['tabella','table'],
  ['spese','expenses'],['entrate','income'],['profitto','profit'],['bilancio','budget'],
  ['finanze','finance'],['progetto','project'],['piano','plan'],['compito','task'],
  ['riunione','meeting'],['accordo','agreement'],['prodotto','product'],
  ['servizio','service'],['cliente','client'],['fornitore','supplier'],
  ['ordine','order'],['consegna','delivery'],['magazzino','warehouse'],
  ['vendita','sale'],['marketing','marketing'],['pubblicità','advertising'],
  ['risultati','results'],['statistiche','statistics'],['dati','data'],['prezzo','price'],
  ['sconto','discount'],['garanzia','warranty'],['direttore','director'],
  ['dipendente','employee'],['azienda','company'],['ufficio','office'],
  ['scuola','school'],['università','university'],['insegnante','teacher'],
  ['studente','student'],['foto','photo'],['musica','music'],['video','video'],
  ['film','movie'],['libro','book'],['giornale','newspaper'],['telefono','phone'],
  ['computer','computer'],['internet','internet'],['file','file'],['cartella','folder'],
  ['sistema','system'],['programma','program'],['aggiornamento','update'],
  ['sicurezza','security'],['password','password'],['anno','year'],['mese','month'],
  ['settimana','week'],['ora','hour'],['lunedì','monday'],['martedì','tuesday'],
  ['mercoledì','wednesday'],['giovedì','thursday'],['venerdì','friday'],['sabato','saturday'],
  ['domenica','sunday'],['dottore','doctor'],['ospedale','hospital'],['cibo','food'],
  ['lavoro','work'],['tempo','weather'],['vacanze','vacation'],['viaggio','travel'],
  ['famiglia','family'],['amico','friend'],['negozio','store'],['ricerca','research'],
  ['analisi','analysis'],['teoria','theory'],['risultato','result'],['autore','author'],
  ['città','city'],['villaggio','village'],['via','street'],['piazza','square'],
  ['ponte','bridge'],['parco','park'],['museo','museum'],['biblioteca','library'],
  ['castello','castle'],['chiesa','church'],['teatro','theater'],['cinema','cinema'],
  ['farmacia','pharmacy'],['mercato','market'],['café','cafe'],['hotel','hotel'],
  ['stazione','station'],['aeroporto','airport'],['porto','port'],
];
for (const [it, en] of itEnPairs) { if (!IT_EN_RECORD[it]) IT_EN_RECORD[it] = en; }
const IT_EN: Record<string, string> = IT_EN_RECORD;

// Korean (KO) → English
const KO_EN_RECORD: Record<string, string> = {};
const koEnPairs: [string, string][] = [
  ['계약','contract'],['문서','document'],['보고서','report'],['송장','invoice'],
  ['영수증','receipt'],['발표','presentation'],['의사록','protocol'],['신청서','application'],
  ['인증서','certificate'],['설명서','instruction'],['가이드','guide'],['메모','note'],
  ['목록','list'],['표','table'],['지출','expenses'],['수입','income'],
  ['이익','profit'],['예산','budget'],['금융','finance'],['프로젝트','project'],
  ['계획','plan'],['과제','task'],['회의','meeting'],['제품','product'],
  ['서비스','service'],['고객','client'],['공급자','supplier'],
  ['주문','order'],['배송','delivery'],['창고','warehouse'],
  ['판매','sale'],['마케팅','marketing'],['광고','advertising'],
  ['결과','results'],['통계','statistics'],['데이터','data'],['가격','price'],
  ['할인','discount'],['보증','warranty'],['관리자','manager'],
  ['직원','employee'],['회사','company'],['사무실','office'],
  ['학교','school'],['대학교','university'],['선생님','teacher'],
  ['학생','student'],['사진','photo'],['음악','music'],['비디오','video'],
  ['영화','movie'],['책','book'],['신문','newspaper'],['전화','phone'],
  ['컴퓨터','computer'],['인터넷','internet'],['파일','file'],['폴더','folder'],
  ['시스템','system'],['프로그램','program'],['업데이트','update'],
  ['보안','security'],['비밀번호','password'],['년','year'],['월','month'],
  ['주','week'],['시간','hour'],['월요일','monday'],['화요일','tuesday'],
  ['수요일','wednesday'],['목요일','thursday'],['금요일','friday'],['토요일','saturday'],
  ['일요일','sunday'],['의사','doctor'],['병원','hospital'],['음식','food'],
  ['일','work'],['날씨','weather'],['휴가','vacation'],['여행','travel'],
  ['가족','family'],['친구','friend'],['상점','store'],['연구','research'],
  ['분석','analysis'],['이론','theory'],['결과','result'],['저자','author'],
  ['도시','city'],['마을','village'],['거리','street'],['광장','square'],
  ['다리','bridge'],['공원','park'],['박물관','museum'],['도서관','library'],
  ['성','castle'],['교회','church'],['극장','theater'],['영화관','cinema'],
  ['약국','pharmacy'],['시장','market'],['카페','cafe'],['호텔','hotel'],
  ['역','station'],['공항','airport'],['항구','port'],
];
for (const [ko, en] of koEnPairs) { if (!KO_EN_RECORD[ko]) KO_EN_RECORD[ko] = en; }
const KO_EN: Record<string, string> = KO_EN_RECORD;

// Polish (PL) → English
const PL_EN_RECORD: Record<string, string> = {};
const plEnPairs: [string, string][] = [
  ['kontrakt','contract'],['dokument','document'],['raport','report'],['faktura','invoice'],
  ['paragon','receipt'],['prezentacja','presentation'],['protokół','protocol'],
  ['wniosek','application'],['certyfikat','certificate'],['instrukcja','instruction'],
  ['poradnik','guide'],['notatka','note'],['lista','list'],['tabela','table'],
  ['wydatki','expenses'],['dochody','income'],['zysk','profit'],['budżet','budget'],
  ['finanse','finance'],['projekt','project'],['plan','plan'],['zadanie','task'],
  ['spotkanie','meeting'],['umowa','agreement'],['produkt','product'],
  ['usługa','service'],['klient','client'],['dostawca','supplier'],
  ['zamówienie','order'],['dostawa','delivery'],['magazyn','warehouse'],
  ['sprzedaż','sale'],['marketing','marketing'],['reklama','advertising'],
  ['wyniki','results'],['statystyki','statistics'],['dane','data'],['cena','price'],
  ['rabat','discount'],['gwarancja','warranty'],['dyrektor','director'],
  ['pracownik','employee'],['firma','company'],['biuro','office'],
  ['szkoła','school'],['uczelnia','university'],['nauczyciel','teacher'],
  ['uczeń','student'],['zdjęcie','photo'],['muzyka','music'],['wideo','video'],
  ['film','movie'],['książka','book'],['gazeta','newspaper'],['telefon','phone'],
  ['komputer','computer'],['internet','internet'],['plik','file'],['folder','folder'],
  ['system','system'],['program','program'],['aktualizacja','update'],
  ['bezpieczeństwo','security'],['hasło','password'],['rok','year'],['miesiąc','month'],
  ['tydzień','week'],['godzina','hour'],['poniedziałek','monday'],['wtorek','tuesday'],
  ['środa','wednesday'],['czwartek','thursday'],['piątek','friday'],['sobota','saturday'],
  ['niedziela','sunday'],['lekarz','doctor'],['szpital','hospital'],['jedzenie','food'],
  ['praca','work'],['pogoda','weather'],['wakacje','vacation'],['podróż','travel'],
  ['rodzina','family'],['przyjaciel','friend'],['sklep','store'],['badać','research'],
  ['analiza','analysis'],['teoria','theory'],['wynik','result'],['autor','author'],
  ['miasto','city'],['wieś','village'],['ulica','street'],['plac','square'],
  ['most','bridge'],['park','park'],['muzeum','museum'],['biblioteka','library'],
  ['zamek','castle'],['kościół','church'],['teatr','theater'],['kino','cinema'],
  ['apteka','pharmacy'],['rynek','market'],['kawiarnia','cafe'],['hotel','hotel'],
  ['stacja','station'],['lotnisko','airport'],['port','port'],
];
for (const [pl, en] of plEnPairs) { if (!PL_EN_RECORD[pl]) PL_EN_RECORD[pl] = en; }
const PL_EN: Record<string, string> = PL_EN_RECORD;

// Turkish (TR) → English
const TR_EN_RECORD: Record<string, string> = {};
const trEnPairs: [string, string][] = [
  ['sözleşme','contract'],['belge','document'],['rapor','report'],['fatura','invoice'],
  ['makbuz','receipt'],['sunum','presentation'],['tutanak','protocol'],['başvuru','application'],
  ['sertifika','certificate'],['talimat','instruction'],['rehber','guide'],['not','note'],
  ['liste','list'],['tablo','table'],['giderler','expenses'],['gelirler','income'],
  ['kâr','profit'],['bütçe','budget'],['finans','finance'],['proje','project'],
  ['plan','plan'],['görev','task'],['toplantı','meeting'],['anlaşma','agreement'],
  ['ürün','product'],['hizmet','service'],['müşteri','client'],['tedarikçi','supplier'],
  ['sipariş','order'],['teslimat','delivery'],['depo','warehouse'],
  ['satış','sale'],['pazarlama','marketing'],['reklam','advertising'],
  ['sonuçlar','results'],['istatistikler','statistics'],['veri','data'],['fiyat','price'],
  ['indirim','discount'],['garanti','warranty'],['müdür','director'],
  ['çalışan','employee'],['şirket','company'],['ofis','office'],
  ['okul','school'],['üniversite','university'],['öğretmen','teacher'],
  ['öğrenci','student'],['fotoğraf','photo'],['müzik','music'],['video','video'],
  ['film','movie'],['kitap','book'],['gazete','newspaper'],['telefon','phone'],
  ['bilgisayar','computer'],['internet','internet'],['dosya','file'],['klasör','folder'],
  ['sistem','system'],['program','program'],['güncelleme','update'],
  ['güvenlik','security'],['şifre','password'],['yıl','year'],['ay','month'],
  ['hafta','week'],['saat','hour'],['pazartesi','monday'],['salı','tuesday'],
  ['çarşamba','wednesday'],['perşembe','thursday'],['cuma','friday'],['cumartesi','saturday'],
  ['pazar','sunday'],['doktor','doctor'],['hastane','hospital'],['yemek','food'],
  ['iş','work'],['hava','weather'],['tatil','vacation'],['seyahat','travel'],
  ['aile','family'],['arkadaş','friend'],['mağaza','store'],['araştırma','research'],
  ['analiz','analysis'],['teori','theory'],['sonuç','result'],['yazar','author'],
  ['şehir','city'],['köy','village'],['sokak','street'],['meydan','square'],
  ['köprü','bridge'],['park','park'],['müze','museum'],['kütüphane','library'],
  ['kale','castle'],['kilise','church'],['tiyatro','theater'],['sinema','cinema'],
  ['eczane','pharmacy'],['pazar','market'],['kafe','cafe'],['otel','hotel'],
  ['istasyon','station'],['havalimanı','airport'],['liman','port'],
];
for (const [tr, en] of trEnPairs) { if (!TR_EN_RECORD[tr]) TR_EN_RECORD[tr] = en; }
const TR_EN: Record<string, string> = TR_EN_RECORD;

// Dutch (NL) → English
const NL_EN_RECORD: Record<string, string> = {};
const nlEnPairs: [string, string][] = [
  ['contract','contract'],['document','document'],['rapport','report'],['factuur','invoice'],
  ['kwitantie','receipt'],['presentatie','presentation'],['protocol','protocol'],
  ['aanvraag','application'],['certificaat','certificate'],['instructie','instruction'],
  ['handleiding','guide'],['notitie','note'],['lijst','list'],['tabel','table'],
  ['uitgaven','expenses'],['inkomsten','income'],['winst','profit'],['budget','budget'],
  ['financiën','finance'],['project','project'],['plan','plan'],['taak','task'],
  ['vergadering','meeting'],['overeenkomst','agreement'],['product','product'],
  ['dienst','service'],['klant','client'],['leverancier','supplier'],
  ['bestelling','order'],['levering','delivery'],['magazijn','warehouse'],
  ['verkoop','sale'],['marketing','marketing'],['reclame','advertising'],
  ['resultaten','results'],['statistieken','statistics'],['gegevens','data'],['prijs','price'],
  ['korting','discount'],['garantie','warranty'],['directeur','director'],
  ['werknemer','employee'],['bedrijf','company'],['kantoor','office'],
  ['school','school'],['universiteit','university'],['leraar','teacher'],
  ['student','student'],['foto','photo'],['muziek','music'],['video','video'],
  ['film','movie'],['boek','book'],['krant','newspaper'],['telefoon','phone'],
  ['computer','computer'],['internet','internet'],['bestand','file'],['map','folder'],
  ['systeem','system'],['programma','program'],['update','update'],
  ['beveiliging','security'],['wachtwoord','password'],['jaar','year'],['maand','month'],
  ['week','week'],['uur','hour'],['maandag','monday'],['dinsdag','tuesday'],
  ['woensdag','wednesday'],['donderdag','thursday'],['vrijdag','friday'],['zaterdag','saturday'],
  ['zondag','sunday'],['dokter','doctor'],['ziekenhuis','hospital'],['eten','food'],
  ['werk','work'],['weer','weather'],['vakantie','vacation'],['reis','travel'],
  ['familie','friend'],['vriend','friend'],['winkel','store'],['onderzoek','research'],
  ['analyse','analysis'],['theorie','theory'],['resultaat','result'],['auteur','author'],
  ['stad','city'],['dorp','village'],['straat','street'],['plein','square'],
  ['brug','bridge'],['park','park'],['museum','museum'],['bibliotheek','library'],
  ['kasteel','castle'],['kerk','church'],['theater','theater'],['bioscoop','cinema'],
  ['apotheek','pharmacy'],['markt','market'],['café','cafe'],['hotel','hotel'],
  ['station','station'],['luchthaven','airport'],['haven','port'],
];
for (const [nl, en] of nlEnPairs) { if (!NL_EN_RECORD[nl]) NL_EN_RECORD[nl] = en; }
const NL_EN: Record<string, string> = NL_EN_RECORD;

// Swedish (SV) → English
const SV_EN_RECORD: Record<string, string> = {};
const svEnPairs: [string, string][] = [
  ['kontrakt','contract'],['dokument','document'],['rapport','report'],['faktura','invoice'],
  ['kvitto','receipt'],['presentation','presentation'],['protokoll','protocol'],
  ['ansökan','application'],['intyg','certificate'],['instruktion','instruction'],
  ['handbok','guide'],['anteckning','note'],['lista','list'],['tabell','table'],
  ['utgifter','expenses'],['inkomster','income'],['vinst','profit'],['budget','budget'],
  ['ekonomi','finance'],['projekt','project'],['plan','plan'],['uppgift','task'],
  ['möte','meeting'],['avtal','agreement'],['produkt','product'],
  ['tjänst','service'],['kund','client'],['leverantör','supplier'],
  ['beställning','order'],['leverans','delivery'],['lager','warehouse'],
  ['försäljning','sale'],['marknadsföring','marketing'],['reklam','advertising'],
  ['resultat','results'],['statistik','statistics'],['data','data'],['pris','price'],
  ['rabatt','discount'],['garanti','warranty'],['direktör','director'],
  ['anställd','employee'],['företag','company'],['kontor','office'],
  ['skola','school'],['universitet','university'],['lärare','teacher'],
  ['elev','student'],['foto','photo'],['musik','music'],['video','video'],
  ['film','movie'],['bok','book'],['tidning','newspaper'],['telefon','phone'],
  ['dator','computer'],['internet','internet'],['fil','file'],['mapp','folder'],
  ['system','system'],['program','program'],['uppdatering','update'],
  ['säkerhet','security'],['lösenord','password'],['år','year'],['månad','month'],
  ['vecka','week'],['timme','hour'],['måndag','monday'],['tisdag','tuesday'],
  ['onsdag','wednesday'],['torsdag','thursday'],['fredag','friday'],['lördag','saturday'],
  ['söndag','sunday'],['läkare','doctor'],['sjukhus','hospital'],['mat','food'],
  ['arbete','work'],['väder','weather'],['semester','vacation'],['resa','travel'],
  ['familj','family'],['vän','friend'],['butik','store'],['forskning','research'],
  ['analys','analysis'],['teori','theory'],['resultat','result'],['författare','author'],
  ['stad','city'],['by','village'],['gata','street'],['torg','square'],
  ['bro','bridge'],['park','park'],['museum','museum'],['bibliotek','library'],
  ['slott','castle'],['kyrka','church'],['teater','theater'],['bio','cinema'],
  ['apotek','pharmacy'],['marknad','market'],['café','cafe'],['hotell','hotel'],
  ['station','station'],['flygplats','airport'],['hamn','port'],
];
for (const [sv, en] of svEnPairs) { if (!SV_EN_RECORD[sv]) SV_EN_RECORD[sv] = en; }
const SV_EN: Record<string, string> = SV_EN_RECORD;

// Ukrainian (UK) → English
const UK_EN_RECORD: Record<string, string> = {};
const ukEnPairs: [string, string][] = [
  ['договір','contract'],['документ','document'],['звіт','report'],['рахунок','invoice'],
  ['квитанція','receipt'],['презентація','presentation'],['протокол','protocol'],
  ['заява','application'],['свідоцтво','certificate'],['інструкція','instruction'],
  ['посібник','guide'],['нотатка','note'],['список','list'],['таблиця','table'],
  ['витрати','expenses'],['доходи','income'],['прибуток','profit'],['бюджет','budget'],
  ['фінанси','finance'],['проект','project'],['план','plan'],['завдання','task'],
  ['зустріч','meeting'],['угода','agreement'],['продукт','product'],
  ['послуга','service'],['клієнт','client'],['постачальник','supplier'],
  ['замовлення','order'],['доставка','delivery'],['склад','warehouse'],
  ['продаж','sale'],['маркетинг','marketing'],['реклама','advertising'],
  ['результати','results'],['статистика','statistics'],['дані','data'],['ціна','price'],
  ['знижка','discount'],['гарантія','warranty'],['директор','director'],
  ['працівник','employee'],['компанія','company'],['офіс','office'],
  ['школа','school'],['університет','university'],['вчитель','teacher'],
  ['учень','student'],['фото','photo'],['музика','music'],['відео','video'],
  ['фільм','movie'],['книга','book'],['газета','newspaper'],['телефон','phone'],
  ['комп\'ютер','computer'],['інтернет','internet'],['файл','file'],['папка','folder'],
  ['система','system'],['програма','program'],['оновлення','update'],
  ['безпека','security'],['пароль','password'],['рік','year'],['місяць','month'],
  ['тиждень','week'],['година','hour'],['понеділок','monday'],['вівторок','tuesday'],
  ['середа','wednesday'],['четвер','thursday'],['п\'ятниця','friday'],['субота','saturday'],
  ['неділя','sunday'],['лікар','doctor'],['лікарня','hospital'],['їжа','food'],
  ['робота','work'],['погода','weather'],['відпустка','vacation'],['подорож','travel'],
  ['сім\'я','family'],['друг','friend'],['магазин','store'],['дослідження','research'],
  ['аналіз','analysis'],['теорія','theory'],['результат','result'],['автор','author'],
  ['місто','city'],['село','village'],['вулиця','street'],['площа','square'],
  ['міст','bridge'],['парк','park'],['музей','museum'],['бібліотека','library'],
  ['замок','castle'],['церква','church'],['театр','theater'],['кінотеатр','cinema'],
  ['аптека','pharmacy'],['ринок','market'],['кафе','cafe'],['готель','hotel'],
  ['станція','station'],['аеропорт','airport'],['порт','port'],
];
for (const [uk, en] of ukEnPairs) { if (!UK_EN_RECORD[uk]) UK_EN_RECORD[uk] = en; }
const UK_EN: Record<string, string> = UK_EN_RECORD;

// ==================== TRANSLATION ENGINE ====================

export function transliterateToLatin(text: string): string {
  return text.toLowerCase().split('').map((ch) => CYR_TO_LAT[ch] ?? ch).join('');
}

export function transliterateToCyrillic(text: string): string {
  const lower = text.toLowerCase();
  let result = '';
  let i = 0;
  while (i < lower.length) {
    let matched = false;
    for (let len = 4; len >= 2; len--) {
      const sub = lower.slice(i, i + len);
      if (LAT_TO_CYR[sub]) { result += LAT_TO_CYR[sub]; i += len; matched = true; break; }
    }
    if (!matched) { result += lower[i]; i++; }
  }
  return result;
}

function translateWord(word: string, dict: Record<string, string>): string | null {
  const lower = word.toLowerCase();
  if (dict[lower]) return dict[lower];

  // Try Russian suffixes (ordered by length, longest first for better matching)
  const ruSuffixes = [
    'ами','ями','ов','ев','ий','ый','ой','ая','ое','ые','ие','ию','ей',
    'ам','ом','ем','ах','ях','ый','ий','ой','ая','ое','ые','ие',
    'ы','и','а','о','е','у','ю',
  ];
  for (const suffix of ruSuffixes) {
    if (lower.length > suffix.length + 3 && lower.endsWith(suffix)) {
      const stem = lower.slice(0, -suffix.length);
      if (dict[stem]) return dict[stem];
      // Try without final consonant doubling
      if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
        const stem2 = stem.slice(0, -1);
        if (dict[stem2]) return dict[stem2];
      }
    }
  }

  // Try English suffixes (ordered by length, longest first)
  const enSuffixes = [
    'ation','tion','ment','ness','able','ible','ful','less','ous','ive',
    'al','ly','ed','er','est','s','ing',
  ];
  for (const suffix of enSuffixes) {
    if (lower.length > suffix.length + 3 && lower.endsWith(suffix)) {
      const stem = lower.slice(0, -suffix.length);
      if (dict[stem]) return dict[stem];
      // Special handling for -ing: try dropping doubled consonant
      if (suffix === 'ing' && stem.length > 2) {
        const last = stem[stem.length - 1];
        const prev = stem[stem.length - 2];
        if (last === prev && /[bcdfghjklmnpqrstvwxyz]/.test(last)) {
          const stem2 = stem.slice(0, -1);
          if (dict[stem2]) return dict[stem2];
        }
        // Try adding 'e' (e.g., "mak" from "making" -> "make")
        if (dict[stem + 'e']) return dict[stem + 'e'];
      }
    }
  }

  // Try compound word splitting (e.g., "отчёт_по_практике")
  const parts = lower.split(/[_\s-]+/);
  if (parts.length > 1) {
    const translatedParts: string[] = [];
    for (const part of parts) {
      const t = translateWord(part, dict);
      translatedParts.push(t || part);
    }
    const result = translatedParts.join('_');
    if (result !== lower) return result;
  }

  return null;
}

function splitCompoundWord(word: string): string[] {
  const parts: string[] = [];
  let current = '';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    // Treat special characters as separators
    if (/[ `%~#@!$%^&*()=+\[\]{}|\\:;"'<>,.?/_\-\d]/.test(ch) && current.length > 0) {
      parts.push(current);
      current = '';
      continue;
    }
    const isUpper = ch >= 'A' && ch <= 'Z';
    const isNumber = ch >= '0' && ch <= '9';
    const isTransition = i > 0 && (
      (isUpper && word[i-1] >= 'a' && word[i-1] <= 'z') ||
      (isNumber && word[i-1] >= 'a' && word[i-1] <= 'z') ||
      (!isNumber && !isUpper && word[i-1] >= '0' && word[i-1] <= '9')
    );
    if (isTransition && current.length > 0) {
      parts.push(current);
      current = ch;
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts.filter((p) => p.length > 0);
}

// Build reverse dictionaries (EN → target language)
function buildReverseDict(sourceDict: Record<string, string>): Record<string, string> {
  const rev: Record<string, string> = {};
  for (const [src, en] of Object.entries(sourceDict)) {
    if (!rev[en]) rev[en] = src;
  }
  return rev;
}

const REVERSED: Record<string, Record<string, string>> = {
  ru: buildReverseDict(RU_EN),
  de: buildReverseDict(DE_EN),
  fr: buildReverseDict(FR_EN),
  es: buildReverseDict(ES_EN),
  zh: buildReverseDict(ZH_EN),
  ja: buildReverseDict(JA_EN),
  pt: buildReverseDict(PT_EN),
  it: buildReverseDict(IT_EN),
  ko: buildReverseDict(KO_EN),
  pl: buildReverseDict(PL_EN),
  tr: buildReverseDict(TR_EN),
  nl: buildReverseDict(NL_EN),
  sv: buildReverseDict(SV_EN),
  uk: buildReverseDict(UK_EN),
};

// Get dictionary for source language
function getSourceDict(lang: string): Record<string, string> | null {
  switch (lang) {
    case 'ru': return RU_EN;
    case 'de': return DE_EN;
    case 'fr': return FR_EN;
    case 'es': return ES_EN;
    case 'zh': return ZH_EN;
    case 'ja': return JA_EN;
    case 'pt': return PT_EN;
    case 'it': return IT_EN;
    case 'ko': return KO_EN;
    case 'pl': return PL_EN;
    case 'tr': return TR_EN;
    case 'nl': return NL_EN;
    case 'sv': return SV_EN;
    case 'uk': return UK_EN;
    default: return null;
  }
}

// Get reverse dictionary for target language
function getTargetDict(lang: string): Record<string, string> | null {
  return REVERSED[lang] || null;
}

// ==================== PUBLIC API ====================

export type DetectedLang = 'cyrillic' | 'latin' | 'cjk' | 'arabic' | 'other';

export function detectLanguage(text: string): DetectedLang {
  const base = text.includes('.') ? text.slice(0, text.lastIndexOf('.')) : text;
  if (/[а-яёіїєґ]/i.test(base)) return 'cyrillic';
  if (/[\u4e00-\u9fff]/.test(base)) return 'cjk';
  if (/[\u0600-\u06ff]/.test(base)) return 'arabic';
  if (/[\uac00-\ud7af]/.test(base)) return 'cjk'; // Korean
  if (/[a-z]/i.test(base)) return 'latin';
  return 'other';
}

// Языки с латинской письменностью: их видно только по словарю.
const LATIN_LANGS = ['de', 'fr', 'es', 'pt', 'it', 'nl', 'sv', 'pl', 'tr'];

// Сколько слов имени есть в словаре языка.
function countDictHits(words: string[], lang: string): number {
  const dict = getSourceDict(lang);
  if (!dict) return 0;
  let hits = 0;
  for (const w of words) if (translateWord(w, dict)) hits++;
  return hits;
}

export function detectSourceLang(text: string): string {
  // Буквы, которые есть только в одном из языков, решают сразу.
  if (/[іїєґ]/i.test(text)) return 'uk';
  if (/[а-яё]/i.test(text)) return 'ru';
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  if (/[\u0600-\u06ff]/.test(text)) return 'ar';

  if (/[a-z]/i.test(text)) {
    // Имя без диакритики: смотрим, в какой словарь попадают его слова.
    const words = text.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 2);
    let bestLang = 'en';
    let bestHits = 0;
    for (const lang of LATIN_LANGS) {
      const hits = countDictHits(words, lang);
      if (hits > bestHits) { bestHits = hits; bestLang = lang; }
    }
    // Своим считаем язык, если словарь знает хотя бы половину слов.
    if (bestHits > 0 && bestHits * 2 >= words.length) return bestLang;
    return 'en';
  }
  return 'en';
}

// Сравнение без учёта регистра, разделителей и окончания "s".
function normalizeForCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
    .join(' ');
}

// Перевод, который совпадает с именем, не показываем: он ничего не добавляет.
function sameAsName(translated: string, base: string): boolean {
  return normalizeForCompare(translated) === normalizeForCompare(base);
}

export function translateFileNameToLang(name: string, targetLang: string): string | null {
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
  const base = ext ? name.slice(0, name.length - ext.length) : name;

  const srcLang = detectSourceLang(base);

  // Имя уже на языке пользователя: переводить нечего.
  if (srcLang === targetLang) return null;

  // Split by ALL separators: whitespace, underscores, hyphens, dots, special chars, numbers
  const rawWords = base.split(/[\s_\-.,;!?()%~#@!$%^&*()=+\[\]{}|\\:"'<>\/\d]+/).filter(Boolean);
  const words: string[] = [];
  for (const w of rawWords) {
    words.push(...splitCompoundWord(w));
  }

  // Filter out very short noise words (1-2 chars that aren't in any dict)
  const filteredWords = words.filter((w) => w.length >= 2);

  // If no translatable words found, return null
  if (filteredWords.length === 0) return null;

  // Дальше имя на другом языке. Strategy 1: Direct translation via EN pivot
  const srcDict = getSourceDict(srcLang);
  const tgtDict = getTargetDict(targetLang);

  // For English source: translate directly from EN to target using reverse dict
  if (srcLang === 'en' && tgtDict) {
    const translated: string[] = [];
    let anyTranslated = false;
    for (const w of filteredWords) {
      const lower = w.toLowerCase();
      const targetWord = tgtDict[lower];
      if (targetWord) { translated.push(targetWord); anyTranslated = true; continue; }
      // Try English suffixes for compound words
      const enStemWord = translateWord(lower, {} as Record<string, string>);
      if (enStemWord) {
        const targetWord2 = tgtDict[enStemWord];
        if (targetWord2) { translated.push(targetWord2); anyTranslated = true; continue; }
      }
      translated.push(w);
    }
    if (anyTranslated) return sameAsName(translated.join(' '), base) ? null : translated.join(' ');
  }

  if (srcDict && tgtDict) {
    const translated: string[] = [];
    let anyTranslated = false;
    for (const w of filteredWords) {
      const enWord = translateWord(w, srcDict);
      if (enWord) {
        const targetWord = tgtDict[enWord];
        if (targetWord) { translated.push(targetWord); anyTranslated = true; continue; }
      }
      // Not in the dictionary: keep the word as written. Never transliterate,
      // because "Снимки" must not become "snimki".
      translated.push(w);
    }
    if (anyTranslated) return sameAsName(translated.join(' '), base) ? null : translated.join(' ');
  }

  // Strategy 2: Direct translation
  if (srcDict) {
    const translated: string[] = [];
    let anyTranslated = false;
    for (const w of filteredWords) {
      const t = translateWord(w, srcDict);
      if (t) { translated.push(t); anyTranslated = true; }
      else translated.push(w);
    }
    if (anyTranslated) return sameAsName(translated.join(' '), base) ? null : translated.join(' ');
  }

  // Nothing matched a dictionary: show no translation at all. Transliterating
  // here would turn the name into a fake English word.
  return null;
}
