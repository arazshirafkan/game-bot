/*
 * What the party games talk about, in four languages (en | fr | ru | fa), written for this bot. The state of a
 * game holds only numbers of lines here, so that every player reads the game in their own language.
 */
const LANG = { en: 0, fr: 1, ru: 2, fa: 3 };
const table = (text) => text.trim().split('\n').map((l) => l.split('|').map((x) => x.trim()));
/* The text of a line in a language. */
export const say = (row, lang) => row[LANG[lang] || 0];

/* flag, area (thousand km²), then the country and its capital in each language */
const LANDS = table(`
🇫🇷 | 644 | France | France | Франция | فرانسه | Paris | Paris | Париж | پاریس
🇮🇷 | 1648 | Iran | Iran | Иран | ایران | Tehran | Téhéran | Тегеран | تهران
🇷🇺 | 17098 | Russia | Russie | Россия | روسیه | Moscow | Moscou | Москва | مسکو
🇬🇧 | 244 | United Kingdom | Royaume-Uni | Великобритания | بریتانیا | London | Londres | Лондон | لندن
🇩🇪 | 358 | Germany | Allemagne | Германия | آلمان | Berlin | Berlin | Берлин | برلین
🇮🇹 | 301 | Italy | Italie | Италия | ایتالیا | Rome | Rome | Рим | رم
🇪🇸 | 506 | Spain | Espagne | Испания | اسپانیا | Madrid | Madrid | Мадрид | مادرید
🇵🇹 | 92 | Portugal | Portugal | Португалия | پرتغال | Lisbon | Lisbonne | Лиссабон | لیسبون
🇬🇷 | 132 | Greece | Grèce | Греция | یونان | Athens | Athènes | Афины | آتن
🇹🇷 | 784 | Turkey | Turquie | Турция | ترکیه | Ankara | Ankara | Анкара | آنکارا
🇪🇬 | 1002 | Egypt | Égypte | Египет | مصر | Cairo | Le Caire | Каир | قاهره
🇯🇵 | 378 | Japan | Japon | Япония | ژاپن | Tokyo | Tokyo | Токио | توکیو
🇨🇳 | 9597 | China | Chine | Китай | چین | Beijing | Pékin | Пекин | پکن
🇮🇳 | 3287 | India | Inde | Индия | هند | New Delhi | New Delhi | Нью-Дели | دهلی نو
🇧🇷 | 8516 | Brazil | Brésil | Бразилия | برزیل | Brasília | Brasilia | Бразилиа | برازیلیا
🇦🇷 | 2780 | Argentina | Argentine | Аргентина | آرژانتین | Buenos Aires | Buenos Aires | Буэнос-Айрес | بوئنوس آیرس
🇨🇦 | 9985 | Canada | Canada | Канада | کانادا | Ottawa | Ottawa | Оттава | اتاوا
🇺🇸 | 9834 | United States | États-Unis | США | آمریکا | Washington | Washington | Вашингтон | واشنگتن
🇲🇽 | 1964 | Mexico | Mexique | Мексика | مکزیک | Mexico City | Mexico | Мехико | مکزیکوسیتی
🇦🇺 | 7692 | Australia | Australie | Австралия | استرالیا | Canberra | Canberra | Канберра | کانبرا
🇳🇱 | 42 | Netherlands | Pays-Bas | Нидерланды | هلند | Amsterdam | Amsterdam | Амстердам | آمستردام
🇧🇪 | 31 | Belgium | Belgique | Бельгия | بلژیک | Brussels | Bruxelles | Брюссель | بروکسل
🇨🇭 | 41 | Switzerland | Suisse | Швейцария | سوئیس | Bern | Berne | Берн | برن
🇦🇹 | 84 | Austria | Autriche | Австрия | اتریش | Vienna | Vienne | Вена | وین
🇵🇱 | 313 | Poland | Pologne | Польша | لهستان | Warsaw | Varsovie | Варшава | ورشو
🇸🇪 | 450 | Sweden | Suède | Швеция | سوئد | Stockholm | Stockholm | Стокгольм | استکهلم
🇳🇴 | 385 | Norway | Norvège | Норвегия | نروژ | Oslo | Oslo | Осло | اسلو
🇫🇮 | 338 | Finland | Finlande | Финляндия | فنلاند | Helsinki | Helsinki | Хельсинки | هلسینکی
🇩🇰 | 43 | Denmark | Danemark | Дания | دانمارک | Copenhagen | Copenhague | Копенгаген | کپنهاگ
🇮🇪 | 70 | Ireland | Irlande | Ирландия | ایرلند | Dublin | Dublin | Дублин | دوبلین
🇮🇸 | 103 | Iceland | Islande | Исландия | ایسلند | Reykjavik | Reykjavik | Рейкьявик | ریکیاویک
🇺🇦 | 604 | Ukraine | Ukraine | Украина | اوکراین | Kyiv | Kiev | Киев | کی‌یف
🇭🇺 | 93 | Hungary | Hongrie | Венгрия | مجارستان | Budapest | Budapest | Будапешт | بوداپست
🇨🇿 | 79 | Czechia | Tchéquie | Чехия | چک | Prague | Prague | Прага | پراگ
🇰🇷 | 100 | South Korea | Corée du Sud | Южная Корея | کره جنوبی | Seoul | Séoul | Сеул | سئول
🇹🇭 | 513 | Thailand | Thaïlande | Таиланд | تایلند | Bangkok | Bangkok | Бангкок | بانکوک
🇻🇳 | 331 | Vietnam | Viêt Nam | Вьетнам | ویتنام | Hanoi | Hanoï | Ханой | هانوی
🇮🇩 | 1905 | Indonesia | Indonésie | Индонезия | اندونزی | Jakarta | Jakarta | Джакарта | جاکارتا
🇮🇶 | 438 | Iraq | Irak | Ирак | عراق | Baghdad | Bagdad | Багдад | بغداد
🇸🇦 | 2150 | Saudi Arabia | Arabie saoudite | Саудовская Аравия | عربستان | Riyadh | Riyad | Эр-Рияд | ریاض
🇦🇫 | 653 | Afghanistan | Afghanistan | Афганистан | افغانستان | Kabul | Kaboul | Кабул | کابل
🇲🇦 | 447 | Morocco | Maroc | Марокко | مراکش | Rabat | Rabat | Рабат | رباط
🇰🇪 | 580 | Kenya | Kenya | Кения | کنیا | Nairobi | Nairobi | Найроби | نایروبی
🇨🇺 | 110 | Cuba | Cuba | Куба | کوبا | Havana | La Havane | Гавана | هاوانا
🇵🇪 | 1285 | Peru | Pérou | Перу | پرو | Lima | Lima | Лима | لیما
🇨🇱 | 756 | Chile | Chili | Чили | شیلی | Santiago | Santiago | Сантьяго | سانتیاگو
`);
export const COUNTRIES = LANDS.map((r) => ({ flag: r[0], area: Number(r[1]), name: r.slice(2, 6), capital: r.slice(6, 10) }));

/* Is it true? The answers are kept with the rules (party.js), not here. */
export const FACTS = table(`
Honey can stay good for thousands of years. | Le miel peut se garder des milliers d'années. | Мёд может храниться тысячи лет. | عسل می‌تواند هزاران سال سالم بماند.
An octopus has three hearts. | Une pieuvre a trois cœurs. | У осьминога три сердца. | هشت‌پا سه قلب دارد.
The Sun is a planet. | Le Soleil est une planète. | Солнце это планета. | خورشید یک سیاره است.
Bats are blind. | Les chauves-souris sont aveugles. | Летучие мыши слепые. | خفاش‌ها کور هستند.
Bananas are berries. | Les bananes sont des baies. | Банан с точки зрения ботаники ягода. | موز از نظر گیاه‌شناسی یک توت است.
A day on Venus is longer than its year. | Un jour sur Vénus dure plus que son année. | День на Венере длиннее её года. | یک روز زهره از سالش بلندتر است.
Penguins live at the North Pole. | Les manchots vivent au pôle Nord. | Пингвины живут на Северном полюсе. | پنگوئن‌ها در قطب شمال زندگی می‌کنند.
A snail can have thousands of teeth. | Un escargot peut avoir des milliers de dents. | У улитки могут быть тысячи зубов. | حلزون می‌تواند هزاران دندان داشته باشد.
Water boils at a lower temperature on a high mountain. | L'eau bout à plus basse température en haute montagne. | Высоко в горах вода кипит при меньшей температуре. | آب بالای کوه بلند در دمای کمتری می‌جوشد.
Sharks are mammals. | Les requins sont des mammifères. | Акулы млекопитающие. | کوسه‌ها پستاندارند.
The human body has 206 bones when grown up. | Le corps adulte compte 206 os. | У взрослого человека 206 костей. | بدن آدم بزرگسال ۲۰۶ استخوان دارد.
Gold is lighter than water. | L'or est plus léger que l'eau. | Золото легче воды. | طلا از آب سبک‌تر است.
Chess has 64 squares. | Un échiquier a 64 cases. | На шахматной доске 64 клетки. | صفحه‌ی شطرنج ۶۴ خانه دارد.
Spiders are insects. | Les araignées sont des insectes. | Пауки это насекомые. | عنکبوت‌ها حشره‌اند.
Sound travels faster in water than in air. | Le son va plus vite dans l'eau que dans l'air. | Звук в воде быстрее, чем в воздухе. | صدا در آب سریع‌تر از هوا حرکت می‌کند.
The Moon gives off its own light. | La Lune produit sa propre lumière. | Луна светит своим светом. | ماه از خودش نور دارد.
A marathon is a bit more than 42 kilometres. | Un marathon fait un peu plus de 42 kilomètres. | Марафон чуть больше 42 километров. | ماراتن کمی بیشتر از ۴۲ کیلومتر است.
Ostriches can fly short distances. | Les autruches peuvent voler sur de courtes distances. | Страусы могут немного летать. | شترمرغ می‌تواند مسیر کوتاهی پرواز کند.
Hot water has no taste of salt because salt can't dissolve in it. | Le sel ne se dissout pas dans l'eau chaude. | Соль не растворяется в горячей воде. | نمک در آب داغ حل نمی‌شود.
Koalas sleep most of the day. | Les koalas dorment presque toute la journée. | Коалы спят почти весь день. | کوالا بیشتر روز را می‌خوابد.
Mount Everest is the highest mountain above the sea. | L'Everest est la plus haute montagne au-dessus de la mer. | Эверест самая высокая гора над уровнем моря. | اورست بلندترین کوه از سطح دریاست.
Goldfish forget everything after three seconds. | Un poisson rouge oublie tout en trois secondes. | Золотая рыбка всё забывает за три секунды. | ماهی قرمز بعد از سه ثانیه همه‌چیز را فراموش می‌کند.
Lightning can strike the same place twice. | La foudre peut frapper deux fois au même endroit. | Молния может ударить дважды в одно место. | صاعقه می‌تواند دو بار به یک جا بزند.
A blue whale is the largest animal ever known. | La baleine bleue est le plus grand animal connu. | Синий кит самое большое известное животное. | نهنگ آبی بزرگ‌ترین جانور شناخته‌شده است.
Saturn is the only planet with rings. | Saturne est la seule planète avec des anneaux. | Кольца есть только у Сатурна. | فقط زحل حلقه دارد.
Cows have four parts in their stomach. | L'estomac d'une vache a quatre parties. | Желудок коровы из четырёх частей. | معده‌ی گاو چهار بخش دارد.
Diamonds are made of carbon. | Les diamants sont faits de carbone. | Алмазы состоят из углерода. | الماس از کربن ساخته شده است.
Sugar makes children run wild, science has proved it. | La science a prouvé que le sucre excite les enfants. | Наука доказала, что от сахара дети бесятся. | علم ثابت کرده شکر بچه‌ها را بیش‌فعال می‌کند.
The heart of a shrimp is in its head. | Le cœur d'une crevette est dans sa tête. | Сердце креветки находится в голове. | قلب میگو در سرش است.
Glass is made from sand. | Le verre est fait avec du sable. | Стекло делают из песка. | شیشه را از شن می‌سازند.
Africa is a country. | L'Afrique est un pays. | Африка это страна. | آفریقا یک کشور است.
A football match lasts ninety minutes. | Un match de football dure quatre-vingt-dix minutes. | Футбольный матч длится девяносто минут. | بازی فوتبال نود دقیقه است.
Polar bears have black skin under their fur. | L'ours polaire a la peau noire sous la fourrure. | Под мехом у белого медведя чёрная кожа. | خرس قطبی زیر موهایش پوست سیاه دارد.
Tomatoes came to Europe from America. | Les tomates sont venues d'Amérique en Europe. | Помидоры попали в Европу из Америки. | گوجه‌فرنگی از آمریکا به اروپا آمد.
Snakes can't hear anything at all. | Les serpents n'entendent rien du tout. | Змеи совсем ничего не слышат. | مارها اصلاً چیزی نمی‌شنوند.
A leap year has 366 days. | Une année bissextile a 366 jours. | В високосном году 366 дней. | سال کبیسه ۳۶۶ روز دارد.
Butterflies taste with their feet. | Les papillons goûtent avec leurs pattes. | Бабочки чувствуют вкус лапками. | پروانه با پایش مزه را می‌فهمد.
The Great Wall of China is easy to see from the Moon. | La Grande Muraille se voit facilement depuis la Lune. | Китайскую стену легко увидеть с Луны. | دیوار چین از ماه به‌راحتی دیده می‌شود.
Coffee is made from the seeds of a fruit. | Le café vient des graines d'un fruit. | Кофе делают из семян плода. | قهوه از دانه‌ی یک میوه درست می‌شود.
A strawberry carries its seeds on the outside. | La fraise porte ses graines à l'extérieur. | У клубники семена снаружи. | دانه‌های توت‌فرنگی بیرونش است.
`);

/* Prompts with a gap (___), and cards to fill it with. */
export const PROMPTS = table(`
The secret of a happy family is ___. | Le secret d'une famille heureuse, c'est ___. | Секрет счастливой семьи: ___. | راز یک خانواده‌ی خوشبخت: ___.
Doctors now say you should start the day with ___. | Les médecins conseillent de commencer la journée par ___. | Врачи советуют начинать день так: ___. | پزشک‌ها می‌گویند روز را باید با این شروع کرد: ___.
I opened the fridge at midnight and found ___. | J'ai ouvert le frigo à minuit et j'ai trouvé ___. | Открываю в полночь холодильник, а там ___. | نصف‌شب در یخچال را باز کردم و دیدم: ___.
The new sport at the Olympic Games: ___. | La nouvelle épreuve des Jeux olympiques : ___. | Новый вид спорта на Олимпиаде: ___. | رشته‌ی تازه‌ی المپیک: ___.
My cat is planning ___. | Mon chat prépare ___. | Мой кот замышляет ___. | گربه‌ام دارد نقشه می‌کشد برای: ___.
The teacher took away my phone and gave me ___. | Le prof a pris mon téléphone et m'a donné ___. | Учитель забрал телефон и дал мне взамен: ___. | معلم گوشی‌ام را گرفت و به جایش داد: ___.
The first thing aliens will ask us about is ___. | La première question des extraterrestres : ___. | Первое, о чём спросят инопланетяне: ___. | اولین چیزی که آدم‌فضایی‌ها می‌پرسند: ___.
What really killed the dinosaurs? ___. | Ce qui a vraiment tué les dinosaures : ___. | Что на самом деле погубило динозавров? ___. | واقعاً چه چیزی دایناسورها را نابود کرد؟ ___.
Grandma's soup has one secret ingredient: ___. | La soupe de mamie a un ingrédient secret : ___. | Секрет бабушкиного супа: ___. | راز سوپ مادربزرگ: ___.
On my first day at work they asked me for ___. | Le premier jour au travail, on m'a demandé ___. | В первый день на работе с меня спросили ___. | روز اول کار از من خواستند: ___.
Nothing says "I love you" like ___. | Rien ne dit « je t'aime » comme ___. | Лучшее признание в любви: ___. | هیچ‌چیز مثل این نمی‌گوید «دوستت دارم»: ___.
The museum's strangest exhibit: ___. | L'objet le plus étrange du musée : ___. | Самый странный экспонат музея: ___. | عجیب‌ترین چیز موزه: ___.
This year's fashion is all about ___. | Cette année, la mode, c'est ___. | В этом году в моде ___. | مُد امسال: ___.
I was late because of ___. | Je suis en retard à cause de ceci : ___. | Я опоздал, и причина тому ___. | دیر رسیدم و دلیلش این بود: ___.
The superhero nobody asked for has the power of ___. | Le super-héros dont personne ne veut a ce pouvoir : ___. | Сила самого ненужного супергероя: ___. | قدرت ابرقهرمانی که هیچ‌کس نمی‌خواست: ___.
Under my bed there is ___. | Sous mon lit, il y a ___. | У меня под кроватью ___. | زیر تخت من این هست: ___.
The wedding was perfect until ___. | Le mariage était parfait, puis il y a eu ___. | Свадьба шла прекрасно, а потом началось: ___. | عروسی عالی بود تا اینکه پیدا شد: ___.
Scientists have taught a robot ___. | Des savants ont appris ceci à un robot : ___. | Учёные научили робота: ___. | دانشمندها به یک ربات یاد دادند: ___.
The best excuse for no homework: ___. | La meilleure excuse pour les devoirs : ___. | Лучшее оправдание без домашки: ___. | بهترین بهانه برای مشق ننوشتن: ___.
If I were king, everyone would get ___. | Si j'étais roi, tout le monde aurait ___. | Будь я королём, все получили бы ___. | اگر شاه بودم به همه می‌دادم: ___.
The bank robbers left behind only ___. | Les voleurs n'ont laissé que ___. | Грабители банка оставили только ___. | دزدهای بانک فقط این را جا گذاشتند: ___.
The app everybody will have next year: one for ___. | L'appli de l'année prochaine sert à ceci : ___. | Приложение будущего года: ___. | برنامه‌ای که سال بعد همه نصب می‌کنند: ___.
The hotel was five stars except for ___. | Un hôtel cinq étoiles, à part ceci : ___. | Отель пять звёзд, если бы не ___. | هتل پنج‌ستاره بود، به‌جز: ___.
My autobiography will be called "___". | Mon autobiographie s'appellera « ___ ». | Моя автобиография будет называться «___». | اسم زندگی‌نامه‌ام می‌شود: «___».
The dragon doesn't guard gold but ___. | Le dragon ne garde pas de l'or mais ___. | Дракон стережёт не золото, а ___. | اژدها از طلا نگهبانی نمی‌کند، از این می‌کند: ___.
What keeps me awake at night? ___. | Ce qui m'empêche de dormir : ___. | Что не даёт мне спать? ___. | چه چیزی شب‌ها بیدارم نگه می‌دارد؟ ___.
The neighbours complained about ___. | Les voisins se plaignent de ceci : ___. | Соседи жалуются на такое: ___. | همسایه‌ها از این شکایت کردند: ___.
For my birthday I only want ___. | Pour mon anniversaire, je veux seulement ___. | На день рождения хочу только ___. | برای تولدم فقط این را می‌خواهم: ___.
The weather tomorrow: sunny, with a chance of ___. | Demain : du soleil, avec un risque de ___. | Завтра солнечно, местами ___. | هوای فردا: آفتابی، همراه با ___.
A good leader must never forget ___. | Un bon chef n'oublie jamais ceci : ___. | Хороший начальник всегда помнит: ___. | رئیس خوب هیچ‌وقت این را فراموش نمی‌کند: ___.
The treasure chest was full of ___. | Le coffre au trésor était rempli de ceci : ___. | Сундук с сокровищами, а внутри ___. | صندوق گنج پر بود از: ___.
Step one of every great plan: ___. | Première étape de tout grand plan : ___. | Первый шаг великого плана: ___. | قدم اول هر نقشه‌ی بزرگ: ___.
`);
export const ANSWERS = table(`
a very angry goose | une oie très fâchée | очень злой гусь | یک غاز خیلی عصبانی
cold pizza | de la pizza froide | холодная пицца | پیتزای سرد
three days without sleep | trois jours sans sommeil | три дня без сна | سه روز بی‌خوابی
a dancing potato | une pomme de terre qui danse | танцующая картошка | سیب‌زمینی رقصان
my mother's slipper | la pantoufle de ma mère | мамин тапок | دمپایی مامانم
the last biscuit | le dernier biscuit | последнее печенье | آخرین بیسکویت
a hundred unread messages | cent messages non lus | сто непрочитанных сообщений | صد پیام نخوانده
an invisible friend | un ami invisible | невидимый друг | یک دوست نامرئی
singing in the shower | chanter sous la douche | пение в душе | آواز خواندن زیر دوش
socks with sandals | des chaussettes dans les sandales | носки с сандалиями | جوراب با صندل
a moustache | une moustache | усы | سبیل
too much garlic | beaucoup trop d'ail | слишком много чеснока | یک عالمه سیر
a nap | une sieste | дневной сон | یک چرت
a talking parrot | un perroquet bavard | говорящий попугай | طوطی سخنگو
free Wi-Fi | du Wi-Fi gratuit | бесплатный Wi-Fi | وای‌فای رایگان
a suspicious smell | une odeur suspecte | подозрительный запах | یک بوی مشکوک
my ex's wedding photos | les photos de mariage de mon ex | свадебные фото моей бывшей любви | عکس‌های عروسی عشق قدیمی‌ام
crying in the car | pleurer dans la voiture | слёзы в машине | گریه توی ماشین
a llama in a hat | un lama avec un chapeau | лама в шляпе | یک لاما با کلاه
the wrong trousers | le mauvais pantalon | не те штаны | شلوار اشتباهی
eleven cups of tea | onze tasses de thé | одиннадцать чашек чая | یازده فنجان چای
a plan with no second step | un plan sans deuxième étape | план без второго шага | نقشه‌ای که قدم دوم ندارد
pretending to work | faire semblant de travailler | вид бурной деятельности | تظاهر به کار کردن
a broken lift | un ascenseur en panne | сломанный лифт | آسانسور خراب
glitter everywhere | des paillettes partout | блёстки повсюду | اکلیل همه‌جا
an apology from a cat | les excuses d'un chat | извинения от кота | عذرخواهی یک گربه
wild dancing at 7 a.m. | danser comme un fou à 7 heures | дикие танцы в семь утра | رقص دیوانه‌وار ساعت هفت صبح
a pickle | un cornichon | солёный огурец | خیارشور
someone else's umbrella | le parapluie d'un autre | чужой зонт | چتر یکی دیگر
the group chat | le groupe de discussion | общий чат | گروه خانوادگی
a trampoline | un trampoline | батут | ترامپولین
doing nothing, but well | ne rien faire, mais bien | ничегонеделание высшего класса | هیچ کاری نکردن، ولی حرفه‌ای
a very small horse | un tout petit cheval | очень маленькая лошадь | یک اسب خیلی کوچک
two left shoes | deux chaussures gauches | два левых ботинка | دو لنگه کفش چپ
grandma's advice | les conseils de mamie | бабушкины советы | نصیحت‌های مادربزرگ
bubble wrap | du papier bulle | пузырчатая плёнка | نایلون حباب‌دار
an owl with glasses | un hibou à lunettes | сова в очках | جغد عینکی
one more episode | encore un épisode | ещё одна серия | فقط یک قسمت دیگر
a mysterious button | un mystérieux bouton | таинственная кнопка | یک دکمه‌ی مرموز
dramatic music | une musique dramatique | драматичная музыка | موسیقی حماسی
the world's longest queue | la plus longue file du monde | самая длинная очередь в мире | طولانی‌ترین صف دنیا
an army of ducks | une armée de canards | армия уток | لشکر اردک‌ها
an old potato chip | une vieille chips | старый чипс | یک چیپس قدیمی
tax papers | les papiers des impôts | налоговая декларация | برگه‌ی مالیات
a high five from a stranger | un « tope là » d'un inconnu | «дай пять» от незнакомца | بزن‌قدش با یک غریبه
a haircut done at home | une coupe de cheveux maison | домашняя стрижка | موی کوتاه‌شده در خانه
the sound of chewing | le bruit de quelqu'un qui mâche | громкое чавканье | صدای ملچ‌مولوچ
twenty-seven alarms | vingt-sept réveils | двадцать семь будильников | بیست‌وهفت زنگ بیدارباش
an elephant in the lift | un éléphant dans l'ascenseur | слон в лифте | فیل توی آسانسور
kindness | la gentillesse | доброта | مهربانی
a ninja in slippers | un ninja en pantoufles | ниндзя в тапочках | نینجای دمپایی‌پوش
falling asleep in a meeting | s'endormir en réunion | сон на совещании | خواب رفتن وسط جلسه
lots and lots of cheese | énormément de fromage | очень много сыра | یک عالمه پنیر
my browser history | l'historique de mon navigateur | история моего браузера | تاریخچه‌ی مرورگرم
a snowman in summer | un bonhomme de neige en été | снеговик летом | آدم‌برفی در تابستان
karaoke | un karaoké | караоке | کارائوکه
an unexpected item | un objet inattendu | неопознанный предмет | یک چیز غیرمنتظره
a chicken crossing the road | une poule qui traverse la route | курица, переходящая дорогу | مرغی که از خیابان رد می‌شود
the smell of new books | l'odeur des livres neufs | запах новых книг | بوی کتاب نو
a very long goodbye | des adieux interminables | очень долгое прощание | خداحافظی خیلی طولانی
the neighbour's drum kit | la batterie du voisin | барабаны соседа | درام همسایه
a wizard on a scooter | un magicien en trottinette | волшебник на самокате | جادوگر اسکوترسوار
burnt toast | du pain grillé brûlé | подгоревший тост | نان سوخته
a bathtub full of jelly | une baignoire de gelée | ванна желе | وان پر از ژله
the moon, but bigger | la Lune, en plus grand | луна, только больше | ماه، ولی بزرگ‌تر
my forgotten password | mon mot de passe oublié | мой забытый пароль | رمزی که یادم رفته
someone named Steve | un certain Steve | некий Стив | یک نفر به اسم استیو
an emergency cake | un gâteau d'urgence | экстренный торт | کیک اضطراری
a goat with a diploma | une chèvre diplômée | коза с дипломом | بز مدرک‌دار
jumping in puddles | sauter dans les flaques | прыжки по лужам | پریدن توی چاله‌ی آب
forty-two balloons | quarante-deux ballons | сорок два шарика | چهل‌ودو بادکنک
awkward silence | un silence gênant | неловкое молчание | سکوت معذب‌کننده
a pirate's homework | les devoirs d'un pirate | домашка пирата | مشق یک دزد دریایی
the good scissors | les bons ciseaux | хорошие ножницы | قیچی خوبه
a sneeze at the wrong time | un éternuement au mauvais moment | чих не вовремя | عطسه‌ی بی‌موقع
extra spicy sauce | une sauce extra-piquante | очень острый соус | سس خیلی تند
a hedgehog's hug | le câlin d'un hérisson | объятия ежа | بغل جوجه‌تیغی
a robot who is afraid of the dark | un robot qui a peur du noir | робот, который боится темноты | رباتی که از تاریکی می‌ترسد
three wishes and a sandwich | trois vœux et un sandwich | три желания и бутерброд | سه آرزو و یک ساندویچ
the end of the holidays | la fin des vacances | конец каникул | آخر تعطیلات
`);

/* What is drawn and guessed. Several spellings are split with a slash. */
export const DRAWN = table(`
sun | soleil | солнце | خورشید
house | maison | дом | خانه
tree | arbre | дерево | درخت
flower | fleur | цветок | گل
fish | poisson | рыба | ماهی
star | étoile | звезда | ستاره
heart | cœur | сердце | قلب
boat / ship | bateau | лодка / корабль | قایق / کشتی
snowman | bonhomme de neige | снеговик | آدم برفی
umbrella | parapluie | зонт / зонтик | چتر
ladder | échelle | лестница | نردبان
cup / mug | tasse | чашка / кружка | فنجان / لیوان
moon | lune | луна / месяц | ماه
balloon | ballon | шар / шарик | بادکنک
key | clé / clef | ключ | کلید
mountain | montagne | гора / горы | کوه
cat | chat | кот / кошка | گربه
dog | chien | собака / пёс | سگ
car | voiture | машина / автомобиль | ماشین
apple | pomme | яблоко | سیب
banana | banane | банан | موز
bicycle / bike | vélo / bicyclette | велосипед | دوچرخه
plane / airplane | avion | самолёт | هواپیما
train | train | поезд | قطار
bird | oiseau | птица | پرنده
butterfly | papillon | бабочка | پروانه
snake | serpent | змея | مار
elephant | éléphant | слон | فیل
giraffe | girafe | жираф | زرافه
rabbit | lapin | кролик / заяц | خرگوش
mouse | souris | мышь | موش
turtle | tortue | черепаха | لاک پشت
spider | araignée | паук | عنکبوت
duck | canard | утка | اردک
hat | chapeau | шляпа | کلاه
shoe | chaussure | ботинок / туфля | کفش
glasses | lunettes | очки | عینک
book | livre | книга | کتاب
pencil | crayon | карандаш | مداد
scissors | ciseaux | ножницы | قیچی
clock / watch | horloge / montre | часы | ساعت
phone | téléphone | телефон | تلفن / موبایل
television / tv | télévision / télé | телевизор | تلویزیون
chair | chaise | стул | صندلی
table | table | стол | میز
bed | lit | кровать | تخت / تختخواب
lamp | lampe | лампа | لامپ / چراغ
door | porte | дверь | در
window | fenêtre | окно | پنجره
bridge | pont | мост | پل
castle | château | замок | قلعه
rocket | fusée | ракета | موشک
robot | robot | робот | ربات
ghost | fantôme | привидение / призрак | روح / شبح
pizza | pizza | пицца | پیتزا
ice cream | glace | мороженое | بستنی
cake | gâteau | торт | کیک
egg | œuf | яйцо | تخم مرغ
carrot | carotte | морковь / морковка | هویج
mushroom | champignon | гриб | قارچ
cactus | cactus | кактус | کاکتوس
rain | pluie | дождь | باران
rainbow | arc-en-ciel | радуга | رنگین کمان
cloud | nuage | облако / туча | ابر
fire | feu | огонь / костёр | آتش
candle | bougie | свеча / свечка | شمع
guitar | guitare | гитара | گیتار
drum | tambour | барабан | طبل
ball | ballon / balle | мяч | توپ
crown | couronne | корона | تاج
sword | épée | меч | شمشیر
flag | drapeau | флаг | پرچم
island | île | остров | جزیره
volcano | volcan | вулкан | آتشفشان
camel | chameau | верблюд | شتر
lion | lion | лев | شیر
crab | crabe | краб | خرچنگ
octopus | pieuvre / poulpe | осьминог | هشت پا
whale | baleine | кит | نهنگ
penguin | manchot / pingouin | пингвин | پنگوئن
tent | tente | палатка | چادر
suitcase | valise | чемодан | چمدان
toothbrush | brosse à dents | зубная щётка | مسواک
spoon | cuillère | ложка | قاشق
fork | fourchette | вилка | چنگال
bottle | bouteille | бутылка | بطری
camera | appareil photo | камера / фотоаппарат | دوربین
kite | cerf-volant | воздушный змей | بادبادک
snail | escargot | улитка | حلزون
eye | œil | глаз | چشم
hand | main | рука / ладонь | دست
tooth | dent | зуб | دندان
helicopter | hélicoptère | вертолёт | هلیکوپتر
bus | bus / autobus | автобус | اتوبوس
watermelon | pastèque | арбуз | هندوانه
pineapple | ananas | ананас | آناناس
anchor | ancre | якорь | لنگر
magnet | aimant | магнит | آهنربا
gift / present | cadeau | подарок | هدیه / کادو
bee | abeille | пчела | زنبور
`);

/* Questions of Quick Wits: everyone writes an answer, the group votes. Nothing here has a right answer. */
export const QUESTIONS = table(`
What would a cat order in a restaurant? | Que commanderait un chat au restaurant ? | Что кот закажет в ресторане? | یک گربه در رستوران چه سفارش می‌دهد؟
The worst thing to hear from your pilot | La pire chose à entendre de votre pilote | Худшее, что можно услышать от пилота | بدترین چیزی که می‌شود از خلبان شنید
What is really on the far side of the Moon? | Qu'y a-t-il vraiment sur la face cachée de la Lune ? | Что на самом деле на обратной стороне Луны? | واقعاً پشت ماه چه خبر است؟
A bad name for a hotel | Un mauvais nom d'hôtel | Плохое название для гостиницы | یک نام بد برای هتل
The first thing robots will ban | La première chose que les robots interdiront | Первое, что запретят роботы | اولین چیزی که ربات‌ها ممنوع می‌کنند
What does a snowman dream about? | À quoi rêve un bonhomme de neige ? | О чём мечтает снеговик? | آدم‌برفی چه رؤیایی دارد؟
The strangest gift for a wedding | Le cadeau de mariage le plus étrange | Самый странный подарок на свадьбу | عجیب‌ترین هدیهٔ عروسی
Why is the teacher late today? | Pourquoi le prof est-il en retard ? | Почему учитель сегодня опоздал? | چرا معلم امروز دیر کرد؟
A new flavour of ice cream nobody asked for | Un parfum de glace que personne n'a demandé | Вкус мороженого, о котором никто не просил | یک طعم تازهٔ بستنی که هیچ‌کس نخواسته بود
What do fish say about us? | Que disent les poissons de nous ? | Что рыбы говорят о нас? | ماهی‌ها دربارهٔ ما چه می‌گویند؟
The title of your life story | Le titre de l'histoire de votre vie | Название книги о вашей жизни | نام کتاب زندگی شما
What is hidden in grandma's cupboard? | Que cache le placard de grand-mère ? | Что спрятано в бабушкином шкафу? | در کمد مادربزرگ چه چیزی پنهان است؟
The worst superpower | Le pire des super-pouvoirs | Худшая суперспособность | به‌دردنخورترین قدرت ماورایی
What should never be said at a job interview? | Que ne faut-il jamais dire à un entretien d'embauche ? | Чего нельзя говорить на собеседовании? | در مصاحبهٔ کاری چه چیزی را هرگز نباید گفت؟
A message in a bottle says only this | Le seul message dans la bouteille | В бутылке записка, а в ней только это | در بطریِ روی دریا فقط همین نوشته شده بود
What woke the whole street at four in the morning? | Qu'est-ce qui a réveillé toute la rue à quatre heures ? | Что разбудило всю улицу в четыре утра? | ساعت چهار صبح چه چیزی کل کوچه را بیدار کرد؟
The new rule in our house | La nouvelle règle à la maison | Новое правило в нашем доме | قانون تازهٔ خانهٔ ما
What would a dinosaur post online? | Que publierait un dinosaure ? | Что выложил бы в сеть динозавр? | یک دایناسور در اینترنت چه می‌گذاشت؟
The last thing a magician should lose | La dernière chose qu'un magicien devrait perdre | Чего фокуснику точно нельзя терять | شعبده‌باز چه چیزی را هرگز نباید گم کند؟
An honest slogan for the gym | Un slogan honnête pour la salle de sport | Честный лозунг спортзала | یک شعار صادقانه برای باشگاه ورزشی
What is the king really afraid of? | De quoi le roi a-t-il vraiment peur ? | Чего на самом деле боится король? | پادشاه واقعاً از چه می‌ترسد؟
A reason to stay in bed all day | Une raison de rester au lit toute la journée | Причина весь день не вставать с кровати | یک دلیل خوب برای تمام روز در رختخواب ماندن
What did the astronaut forget at home? | Qu'est-ce que l'astronaute a oublié chez lui ? | Что космонавт забыл дома? | فضانورد چه چیزی را در خانه جا گذاشت؟
The most useless invention | L'invention la plus inutile | Самое бесполезное изобретение | بی‌فایده‌ترین اختراع دنیا
`);

/*
 * The odd word (secret.js): two words that are close, then clues: some that fit both, some for the first only, some
 * for the second only. In each language: first; second; both; first only; second only.
 */
export const PAIRS = table(`
coffee; tea; hot,in a cup,in the morning,a break; beans,espresso; leaves,with lemon | café; thé; chaud,dans une tasse,le matin,une pause; grains,expresso; feuilles,avec du citron | кофе; чай; горячий,в чашке,по утрам,перерыв; зёрна,эспрессо; листья,с лимоном | قهوه; چای; داغ,توی فنجان,صبح‌ها,وقت استراحت; دانه,اسپرسو; برگ,با لیمو
cat; dog; four legs,soft fur,at home,a tail; climbs trees,sleeps all day; on a lead,guards the house | chat; chien; quatre pattes,poil doux,à la maison,une queue; grimpe aux arbres,dort tout le jour; en laisse,garde la maison | кошка; собака; четыре лапы,мягкая шерсть,дома,хвост; лазает по деревьям,спит весь день; на поводке,сторожит дом | گربه; سگ; چهار پا,موی نرم,توی خانه,دم دارد; از درخت بالا می‌رود,همه‌اش خواب است; قلاده دارد,نگهبان خانه
train; bus; a ticket,many seats,stops often,a driver; rails,a whistle; on the road,stuck in traffic | train; bus; un billet,beaucoup de sièges,des arrêts,un conducteur; des rails,un sifflet; sur la route,dans les bouchons | поезд; автобус; билет,много мест,остановки,водитель; рельсы,гудок; по дороге,стоит в пробке | قطار; اتوبوس; بلیت,صندلی زیاد,ایستگاه,راننده دارد; ریل,سوت; توی جاده,پشت ترافیک
apple; pear; a fruit,on a tree,sweet,juice; red,pie; narrow on top,green and soft | pomme; poire; un fruit,sur un arbre,sucré,du jus; rouge,tarte; étroite en haut,verte et tendre | яблоко; груша; фрукт,на дереве,сладкое,сок; красное,шарлотка; узкая сверху,зелёная и мягкая | سیب; گلابی; میوه,روی درخت,شیرین,آبش را می‌گیرند; قرمز,مثل صورت خجالتی; بالایش باریک,سبز و نرم
moon; sun; in the sky,round,far away,light; at night,changes its shape; by day,burns the skin | lune; soleil; dans le ciel,rond,très loin,lumière; la nuit,change de forme; le jour,brûle la peau | луна; солнце; на небе,круглая форма,далеко,свет; ночью,меняет форму; днём,обжигает кожу | ماه; خورشید; توی آسمان,گرد,خیلی دور,نور; شب‌ها,شکلش عوض می‌شود; روزها,پوست را می‌سوزاند
guitar; violin; music,strings,made of wood,on a stage; by the camp fire,six of them; under the chin,a bow | guitare; violon; musique,des cordes,en bois,sur scène; au feu de camp,il y en a six; sous le menton,un archet | гитара; скрипка; музыка,струны,из дерева,на сцене; у костра,их шесть; под подбородком,смычок | گیتار; ویولن; موسیقی,سیم,چوبی,روی صحنه; کنار آتش,شش‌تا دارد; زیر چانه,آرشه
snow; rain; from the clouds,cold,weather,in winter; white,a ball of it; an umbrella,puddles | neige; pluie; des nuages,froid,la météo,en hiver; blanc,une boule; s'abriter,des flaques | снег; дождь; из облаков,холодно,погода,зимой; белый,лепят шар; зонт,лужи | برف; باران; از ابر می‌آید,سرد,هواشناسی,زمستان; سفید,گلوله‌اش می‌کنند; چتر,چاله‌ی آب
football; basketball; a ball,two teams,a referee,running; eleven players,with the feet; very tall people,with the hands | football; basket; un ballon,deux équipes,un arbitre,courir; onze joueurs,avec les pieds; des gens très grands,avec les mains | футбол; баскетбол; мяч,две команды,судья,бегают; одиннадцать игроков,ногами; очень высокие люди,руками | فوتبال; بسکتبال; توپ,دو تیم,داور,دویدن; یازده نفر,با پا; آدم‌های قدبلند,با دست
doctor; dentist; a white coat,a waiting room,helps people,sometimes it hurts; listens to the heart,a prescription; a big chair,a drill | médecin; dentiste; blouse blanche,salle d'attente,aide les gens,parfois ça fait mal; écoute le cœur,une ordonnance; un grand fauteuil,une roulette | врач; стоматолог; белый халат,приёмная,помогает людям,иногда больно; слушает сердце,рецепт; большое кресло,бормашина | پزشک; دندان‌پزشک; روپوش سفید,اتاق انتظار,به مردم کمک می‌کند,گاهی درد دارد; به قلب گوش می‌دهد,نسخه; صندلی بزرگ,مته
sea; lake; water,swimming,fish,a boat; salty,big waves; calm,between mountains | mer; lac; de l'eau,nager,des poissons,un bateau; salée,grandes vagues; calme,entre les montagnes | море; озеро; вода,плавать,рыба,лодка; солёное,большие волны; спокойное,между гор | دریا; دریاچه; آب,شنا,ماهی,قایق; شور,موج بزرگ; آرام,بین کوه‌ها
pizza; sandwich; quick to eat,bread,cheese,with the hands; round,from the oven; two slices,in a lunch box | pizza; sandwich; vite mangé,du pain,du fromage,avec les mains; ronde,sort du four; deux tranches,dans un sac | пицца; бутерброд; быстрая еда,хлеб,сыр,руками; круглая,из печи; два ломтика,с собой в школу | پیتزا; ساندویچ; غذای فوری,نان,پنیر,با دست می‌خورند; گرد,از فر می‌آید; دو تکه نان,توی کیف مدرسه
bee; butterfly; flies,on flowers,small,in summer; stings,honey; colourful wings,was a caterpillar | abeille; papillon; vole,sur les fleurs,petit,en été; pique,du miel; ailes colorées,était une chenille | пчела; бабочка; летает,на цветах,маленькая,летом; жалит,мёд; яркие крылья,была гусеницей | زنبور; پروانه; پرواز می‌کند,روی گل,کوچک,تابستان; نیش,عسل; بال رنگی,قبلاً کرم بوده
book; newspaper; paper,you read it,letters,pictures inside; chapters,on a shelf; every day,the news | livre; journal; du papier,on le lit,des lettres,des images; des chapitres,sur une étagère; tous les jours,les nouvelles | книга; газета; бумага,читают,буквы,картинки внутри; главы,на полке; каждый день,новости | کتاب; روزنامه; کاغذ,می‌خوانند,حروف,عکس دارد; فصل دارد,توی قفسه; هر روز,خبر
chair; sofa; to sit,in the living room,legs,soft sometimes; for one,at the table; for three,a nap | chaise; canapé; s'asseoir,au salon,des pieds,parfois mou; pour un,à table; pour trois,une sieste | стул; диван; сидеть,в комнате,ножки,бывает мягкий; для одного,за столом; для троих,вздремнуть | صندلی; مبل; نشستن,توی خانه,پایه دارد,گاهی نرم; یک‌نفره,پشت میز; سه‌نفره,چرت زدن
plane; helicopter; flies,a pilot,loud,high above; long wings,a runway; can stand still,turns on top | avion; hélicoptère; vole,un pilote,bruyant,très haut; longues ailes,une piste; reste sur place,tourne au-dessus | самолёт; вертолёт; летает,пилот,громкий,высоко; длинные крылья,взлётная полоса; может зависнуть,крутится сверху | هواپیما; هلیکوپتر; پرواز,خلبان,پر سروصدا,بالای ابر; بال بلند,باند; توی هوا می‌ایستد,بالایش می‌چرخد
king; president; power,a big house,guards,on the news; a crown,his father was one; elections,a suit | roi; président; le pouvoir,une grande maison,des gardes,aux infos; une couronne,comme son père; des élections,un costume | король; президент; власть,большой дом,охрана,в новостях; корона,как его отец; выборы,костюм | پادشاه; رئیس‌جمهور; قدرت,خانه‌ی بزرگ,محافظ,توی اخبار; تاج,پدرش هم بود; انتخابات,کت‌وشلوار
glasses; camera; a lens,you look through it,careful with it,in a case; on the nose,to read better; photos,on a tripod | lunettes; appareil photo; une lentille,on regarde à travers,fragile,dans un étui; sur le nez,pour mieux lire; des clichés,sur un trépied | очки; фотоаппарат; линза,в них смотрят,хрупкая вещь,в футляре; на носу,чтобы читать; снимки,на штативе | عینک; دوربین; عدسی,از تویش نگاه می‌کنی,شکستنی,توی قاب; روی بینی,برای خواندن; عکس,سه‌پایه
ice cream; yoghurt; milk,cold,with a spoon,with fruit; in a cone,melts; at breakfast,healthy | glace; yaourt; du lait,froid,à la cuillère,aux fruits; en cornet,ça fond; au petit-déjeuner,c'est sain | мороженое; йогурт; молоко,холодное,ложкой,с фруктами; в рожке,тает; на завтрак,полезно | بستنی; ماست; شیر,سرد,با قاشق,با میوه; قیفی,آب می‌شود; کنار غذا,با خیار
school; university; lessons,exams,students,holidays; children,a bell; adults,a thesis | école; université; des cours,des examens,des élèves,des vacances; des enfants,une cloche; des adultes,une thèse | школа; университет; уроки,экзамены,учатся,каникулы; дети,звонок; взрослые,диплом | مدرسه; دانشگاه; درس,امتحان,تعطیلات,کلاس; بچه‌ها,زنگ تفریح; بزرگ‌ترها,پایان‌نامه
candle; lamp; light,on the table,in the evening,warm; wax,birthday; a switch,a bulb | bougie; lampe; lumière,sur la table,le soir,chaud; de la cire,anniversaire; un bouton,une ampoule | свеча; лампа; свет,на столе,вечером,тепло; воск,день рождения; выключатель,провод | شمع; چراغ; نور,روی میز,شب,گرم; موم,تولد; کلید دارد,برق
tiger; lion; a big cat,dangerous,in a zoo,hunts; stripes,alone in the forest; a mane,the king of animals | tigre; lion; un grand félin,dangereux,au zoo,chasse; des rayures,seul dans la forêt; une crinière,le roi des animaux | тигр; лев; большая кошка,опасный,в зоопарке,охотится; полосы,один в лесу; грива,царь зверей | ببر; شیر; گربه‌ی بزرگ,خطرناک,باغ‌وحش,شکار می‌کند; راه‌راه,تنها توی جنگل; یال,سلطان جنگل
bread; cake; flour,from the oven,you cut it,at the baker's; every day,with butter; sweet,with candles on it | pain; gâteau; de la farine,sort du four,on le coupe,chez le boulanger; tous les jours,avec du beurre; sucré,avec des bougies | хлеб; торт; мука,из печи,его режут,в пекарне; каждый день,с маслом; сладкий,со свечками | نان; کیک; آرد,از فر می‌آید,می‌بُرند,مهمانی; هر روز,با پنیر; شیرین,رویش شمع می‌گذارند
`).map((row) => row.map((x) => { const [a, b, both, one, two] = x.split(';').map((y) => y.trim()); return { words: [a, b], clues: both.split(',').concat(one.split(','), two.split(',')) }; }));
/* how the clues of a pair are divided: 0 to 3 fit both words, 4 and 5 the first, 6 and 7 the second */
export const clueFits = (i, side) => i < 4 || (i < 6) === (side === 0);

/* Name, city, animal … (party.js): what the computer knows in each language; such an answer can't be refused. */
const words = (x) => x.trim().split(/\s*,\s*/);
export const KINDS = ['name', 'city', 'country', 'animal', 'food', 'thing'];
const KNOWN = {
  en: {
    name: words('Adam, Alice, Anna, Ben, Brian, Carla, Carol, Daniel, David, Diana, Emma, Eric, Fiona, Frank, George, Grace, Hannah, Henry, Ian, Irene, Jack, Julia, Kate, Kevin, Laura, Lucas, Maria, Martin, Nancy, Nina, Oliver, Olga, Paul, Paula, Rachel, Robert, Sam, Sarah, Thomas, Tina, Victor, Wendy, William'),
    city: words('Amsterdam, Barcelona, Birmingham, Boston, Chicago, Copenhagen, Dallas, Dubai, Edinburgh, Florence, Geneva, Glasgow, Hamburg, Houston, Istanbul, Jakarta, Kyoto, Liverpool, Lyon, Manchester, Milan, Munich, Naples, New York, Oxford, Philadelphia, Prague, Rotterdam, San Francisco, Seattle, Sydney, Toronto, Venice, Warsaw'),
    animal: words('ant, antelope, bear, beaver, bee, camel, cat, cow, crocodile, deer, dog, dolphin, donkey, duck, eagle, elephant, falcon, fish, flamingo, fox, frog, giraffe, goat, goose, hamster, hedgehog, horse, iguana, jaguar, kangaroo, koala, lion, lizard, monkey, mouse, octopus, otter, owl, panda, parrot, penguin, rabbit, rat, shark, sheep, snake, tiger, turtle, whale, wolf'),
    food: words('apple, banana, beans, bread, burger, butter, cake, carrot, cheese, chocolate, cucumber, dates, doughnut, egg, fig, fries, garlic, grapes, ham, honey, ice cream, jam, kebab, lasagne, lemon, lettuce, mango, meat, mushroom, noodles, nuts, olive, onion, orange, pancake, pasta, peach, pizza, potato, rice, salad, sandwich, soup, strawberry, tomato, tuna, waffle, watermelon'),
    thing: words('ball, bag, bed, book, bottle, box, camera, candle, chair, clock, comb, desk, door, drum, fork, fridge, glass, glove, guitar, hammer, hat, iron, jar, key, knife, ladder, lamp, mirror, mug, nail, needle, oven, paper, pen, pencil, phone, pillow, plate, radio, ring, rope, scissors, sofa, spoon, table, towel, umbrella, vase, wallet, watch, window'),
  },
  fr: {
    name: words('Adrien, Alice, Anne, Benoît, Bernard, Camille, Chloé, Claire, Daniel, David, Denis, Élise, Emma, Éric, Fabien, François, Gabriel, Gérard, Hélène, Henri, Inès, Isabelle, Jacques, Jeanne, Julie, Karim, Laura, Louis, Lucas, Marc, Marie, Martin, Nadia, Nicolas, Olivier, Pascal, Paul, Pierre, Rachel, Robert, Sarah, Simon, Sophie, Thomas, Valérie, Victor'),
    city: words('Amiens, Annecy, Avignon, Barcelone, Bordeaux, Brest, Cannes, Clermont, Dijon, Dubaï, Évian, Florence, Genève, Grenoble, Istanbul, Lille, Limoges, Lyon, Marseille, Metz, Milan, Montpellier, Nantes, Naples, New York, Nice, Orléans, Perpignan, Poitiers, Reims, Rennes, Rouen, Strasbourg, Toulon, Toulouse, Tours, Venise, Versailles'),
    animal: words('abeille, aigle, âne, antilope, baleine, biche, canard, castor, cerf, chat, cheval, chien, cochon, crocodile, dauphin, dindon, écureuil, éléphant, faucon, flamant, fourmi, girafe, gorille, grenouille, hamster, hérisson, hibou, iguane, jaguar, kangourou, koala, lama, lapin, lion, loup, mouton, mouche, oie, ours, panda, papillon, perroquet, pingouin, poisson, poule, renard, requin, serpent, singe, souris, tigre, tortue, vache, zèbre'),
    food: words('abricot, ail, ananas, baguette, banane, beurre, biscuit, carotte, cerise, chocolat, citron, concombre, confiture, crêpe, datte, épinards, figue, fraise, frites, fromage, gâteau, glace, haricots, huile, jambon, kiwi, lait, lasagnes, lentilles, mangue, melon, miel, nouilles, noix, œuf, oignon, olive, orange, pain, pâtes, pêche, pizza, pomme, poulet, raisin, riz, salade, saucisse, soupe, tarte, tomate, thon, yaourt'),
    thing: words('aiguille, armoire, assiette, bague, balle, bougie, bouteille, brosse, canapé, chaise, chapeau, clé, ciseaux, couteau, dé, échelle, écharpe, fenêtre, four, fourchette, gant, gomme, guitare, horloge, lampe, livre, lit, lunettes, marteau, miroir, montre, nappe, ordinateur, oreiller, papier, parapluie, peigne, porte, radio, règle, sac, savon, serviette, stylo, table, tasse, tapis, téléphone, valise, vase, verre'),
  },
  ru: {
    name: words('Алексей, Алиса, Анна, Антон, Борис, Вадим, Валерия, Вера, Виктор, Галина, Глеб, Дарья, Денис, Дмитрий, Ева, Евгений, Егор, Елена, Иван, Игорь, Ирина, Кирилл, Ксения, Лариса, Лев, Людмила, Максим, Мария, Михаил, Надежда, Наталья, Никита, Олег, Ольга, Павел, Полина, Пётр, Роман, Руслан, Светлана, Сергей, Софья, Тамара, Татьяна, Тимур'),
    city: words('Архангельск, Астрахань, Барнаул, Брянск, Владивосток, Волгоград, Воронеж, Грозный, Дубай, Екатеринбург, Иваново, Иркутск, Казань, Калуга, Кострома, Краснодар, Липецк, Милан, Мурманск, Нальчик, Неаполь, Новосибирск, Омск, Орёл, Пенза, Пермь, Псков, Ростов, Рязань, Самара, Саратов, Смоленск, Сочи, Тамбов, Тверь, Томск, Тула'),
    animal: words('акула, антилопа, баран, барсук, белка, бобр, волк, верблюд, ворона, голубь, горилла, гусь, дельфин, дятел, ёж, енот, еж, индюк, игуана, кабан, кенгуру, кит, коза, конь, корова, кошка, крокодил, кролик, лев, лиса, лось, лягушка, медведь, муравей, мышь, носорог, норка, овца, олень, орёл, осёл, павлин, панда, паук, попугай, пчела, рысь, рыба, свинья, слон, собака, сова, тигр, тюлень, черепаха, утка'),
    food: words('абрикос, ананас, арбуз, банан, борщ, блины, булка, варенье, ветчина, виноград, вишня, гречка, груша, гуляш, дыня, драники, ежевика, изюм, икра, йогурт, капуста, картофель, каша, колбаса, котлета, лапша, лимон, лук, макароны, малина, мёд, молоко, морковь, мясо, нектарин, огурец, окрошка, оливки, омлет, пельмени, перец, персик, пирог, помидор, рис, рыба, редис, салат, сахар, свёкла, сметана, суп, сыр, творог, торт, тыква, хлеб, яблоко'),
    thing: words('альбом, аквариум, бутылка, блокнот, бинокль, ваза, веник, вилка, ведро, гвоздь, гитара, градусник, дверь, диван, доска, ежедневник, игла, игрушка, карандаш, ключ, книга, ковёр, кресло, кровать, лампа, линейка, ложка, лестница, молоток, мыло, мяч, нож, ножницы, нитка, окно, очки, одеяло, пальто, письмо, подушка, пила, ручка, радио, расчёска, стакан, стол, стул, сумка, тарелка, телефон, тетрадь, утюг, фонарь, часы, чашка, шкаф, щётка'),
  },
  fa: {
    name: words('آرش, آرمان, آزاده, احمد, اکبر, الهام, امیر, ایمان, بابک, بهار, بهرام, بیژن, پریسا, پروین, پویا, پیمان, ترانه, تینا, تورج, جعفر, جمشید, جواد, حامد, حسین, حمید, خسرو, داریوش, داوود, دنیا, رامین, رضا, رویا, زهرا, زیبا, سارا, سعید, سهراب, شادی, شهرام, شیرین, علی, فاطمه, فرهاد, کامران, کاوه, کیان, لاله, لیلا, مریم, مهدی, مینا, نازنین, نیما, نسرین, هادی, هومن, یاسر, یاسمن'),
    city: words('آبادان, آمل, اراک, اردبیل, ارومیه, اصفهان, اهواز, ایلام, بابل, بندرعباس, بوشهر, بیرجند, پاکدشت, تبریز, تربت حیدریه, جهرم, جیرفت, خرم‌آباد, خوی, دزفول, دبی, رامسر, رشت, رفسنجان, زابل, زاهدان, زنجان, ساری, سبزوار, سمنان, سنندج, شاهرود, شهرکرد, شیراز, قزوین, قم, کاشان, کرج, کرمان, کرمانشاه, کیش, گرگان, گنبد, لاهیجان, لنگرود, مراغه, مشهد, ملایر, میلان, نیشابور, نوشهر, نجف‌آباد, همدان, یاسوج, یزد'),
    animal: words('آهو, اسب, اردک, الاغ, ببر, بز, بلبل, بوقلمون, پلنگ, پروانه, پنگوئن, تمساح, تیهو, توله‌سگ, جغد, جوجه‌تیغی, جیرجیرک, خرس, خرگوش, خروس, خفاش, دلفین, دارکوب, راسو, روباه, زرافه, زنبور, زاغ, سگ, سنجاب, سوسمار, شیر, شتر, شترمرغ, فیل, فلامینگو, قناری, قورباغه, کبوتر, کرگدن, کلاغ, کوسه, گاو, گربه, گرگ, گوسفند, گوزن, لاک‌پشت, لک‌لک, مار, ماهی, مرغ, مورچه, موش, میمون, نهنگ, هدهد, یوزپلنگ'),
    food: words('آش, آبگوشت, آلبالو, آلو, انار, انگور, املت, اسفناج, باقالی‌پلو, برنج, بستنی, بادمجان, بریانی, پنیر, پیتزا, پیاز, پسته, تخم‌مرغ, تمشک, ته‌دیگ, توت, جوجه‌کباب, جگر, خربزه, خرما, خیار, خورش, دلمه, دوغ, دیزی, رشته, ریحان, رب, زردآلو, زعفران, زرشک‌پلو, زیتون, سیب, سالاد, سوپ, ساندویچ, شیرینی, شلغم, شله‌زرد, فسنجان, فلافل, قیمه, قورمه‌سبزی, قارچ, کباب, کوفته, کیک, کره, گردو, گوجه, گلابی, گیلاس, لوبیا, لیمو, لازانیا, لواشک, ماست, ماکارونی, موز, مربا, نان, نارنگی, نخود, هلو, هندوانه, هویج, یخ‌در‌بهشت'),
    thing: words('آینه, آچار, اتو, اجاق, ارّه, انگشتر, بالش, بشقاب, بطری, بیل, پتو, پنجره, پرده, پارچ, پاک‌کن, تخت, تلفن, تلویزیون, توپ, تابلو, جارو, جعبه, جوراب, چاقو, چتر, چراغ, خودکار, خط‌کش, خمیردندان, دفتر, در, دوربین, دوچرخه, رادیو, روسری, ریسمان, زنگ, زنجیر, زیرانداز, ساعت, سبد, سطل, سوزن, شانه, شمع, شیشه, شال, فرش, فنجان, فندک, قاشق, قلم, قفل, قیچی, کتاب, کلید, کمد, کیف, کفش, گلدان, گوشی, گیتار, لامپ, لیوان, لباس, مداد, میز, مبل, میخ, نردبان, نخ, ناخن‌گیر, هدفون, هاون, یخچال, یقه'),
  },
};
/* All the computer knows of a kind in a language. */
export const known = (lang, kind) => {
  const l = KNOWN[lang] ? lang : 'en';
  if (kind === 'country') return COUNTRIES.map((c) => say(c.name, l));
  return kind === 'city' ? KNOWN[l].city.concat(COUNTRIES.map((c) => say(c.capital, l))) : KNOWN[l][kind];
};
